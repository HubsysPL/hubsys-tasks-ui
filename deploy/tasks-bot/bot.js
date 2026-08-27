const http = require('http');
const crypto = require('crypto');
const fs = require('fs');

// FLW-21: allowlista userow Matrix (admin = pelnia, user = tylko odczyt)
const ALLOWED_PATH = '/opt/tasks-bot/allowed-users.json';
const READ_ONLY_CMDS = new Set(['list', 'show', 'search', 'help', 'start', 'menu', 'commands']);
function loadAllowed() {
  try { return JSON.parse(fs.readFileSync(ALLOWED_PATH, 'utf8')); }
  catch { return { admins: [], users: [] }; }
}
function roleOf(sender) {
  if (!sender) return null;
  const a = loadAllowed();
  if ((a.admins || []).includes(sender)) return 'admin';
  if ((a.users || []).includes(sender)) return 'user';
  return null;
}
const deniedNotified = new Map(); // room|sender -> ts (odpowiedz raz na godzine)
function denyOnce(roomId, sender, text) {
  const k = roomId + '|' + sender;
  const now = Date.now();
  if ((deniedNotified.get(k) || 0) < now - 3600000) {
    deniedNotified.set(k, now);
    sendText(roomId, text).catch(() => {});
  }
}

const {
  PORT = '3000',
  MATRIX_BASE_URL = 'https://flow.hubsys.pl',
  AS_TOKEN,
  HS_TOKEN,
  BOT_USER_ID = '@tasks-bot:flow.hubsys.pl',
  TASKS_API_URL = 'https://tasks.hub.lan/api',
  TASKS_API_KEY,
  LIST_DEFAULT_LIMIT = '15',
} = process.env;

if (!AS_TOKEN || !HS_TOKEN || !TASKS_API_KEY) {
  console.error('Missing AS_TOKEN, HS_TOKEN or TASKS_API_KEY');
  process.exit(1);
}

const STATUS_ORDER = { IN_PROGRESS: 1, BLOCKED: 2, TODO: 3, REVIEW: 4, DONE: 5 };
const ICONS = { DONE: '✅', IN_PROGRESS: '🔄', BLOCKED: '⛔', TODO: '⬜', REVIEW: '👀' };
const PRIO = { CRITICAL: '🔴', HIGH: '🟠', MEDIUM: '🟡', LOW: '🟢' };

let txnCounter = Math.floor(Date.now() / 1000);
const joinedRooms = new Set();
const greetedRooms = new Set(); // rooms where welcome message has been sent

const BOT_INFO = {
  username: 'Tasks Bot',
  bio: 'Oficjalny bot Hubsys do zarządzania taskami. Twórz, przeglądaj i zamykaj zadania prosto z czatu.',
  avatarMxc: 'mxc://flow.hubsys.pl/xpQXKOsWbeAZCThQHNoSxxqJ',
  website: 'https://tasks.hub.lan',
};

async function matrix(method, path, body) {
  const res = await fetch(MATRIX_BASE_URL + path, {
    method,
    headers: {
      Authorization: `Bearer ${AS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Matrix ${method} ${path} -> ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json();
}

async function tasksApi(path, { method = 'GET', body } = {}) {
  const res = await fetch(TASKS_API_URL + path, {
    method,
    headers: {
      Authorization: `Bearer ${TASKS_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `API ${res.status}`);
  return json;
}

function fmtTask(t) {
  return `${ICONS[t.status] || '❓'} ${t.id} ${PRIO[t.priority] || ''}${t.assignee ? ' @' + t.assignee : ''}\n   ${t.title}`;
}

function fmtTaskFull(t) {
  const lines = [
    `**${t.id}** — ${t.title}`,
    `  Status: ${t.status} | Priority: ${t.priority} | Project: ${t.project}`,
  ];
  if (t.assignee) lines.push(`  Assignee: ${t.assignee}`);
  if (t.due_date) lines.push(`  Due: ${t.due_date}`);
  if (t.tags) lines.push(`  Tags: ${t.tags}`);
  if (t.description) lines.push(`\n  ${t.description.slice(0, 400)}`);
  return lines.join('\n');
}

// Minimalny konwerter Markdown -> HTML dla formatted_body (bezpieczny: najpierw escape)
function mdToHtml(md) {
  if (!md) return '';
  let s = String(md)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // Bloki kodu ```
  s = s.replace(/```([\s\S]*?)```/g, (_, code) => `<pre><code>${code.replace(/^\n/, '')}</code></pre>`);
  // Inline code
  s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  // Bold, italic
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
  s = s.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<i>$2</i>');
  s = s.replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, '$1<i>$2</i>');
  // Listy bullet (• lub -)
  s = s.replace(/^\s*[•\-]\s+(.+)$/gm, '<li>$1</li>');
  s = s.replace(/(<li>[\s\S]*?<\/li>)(?!\s*<li>)/g, '<ul>$1</ul>');
  // Nowe linie
  s = s.replace(/\n/g, '<br/>');
  return s;
}

async function cmdHelp() {
  return [
    '🤖 **Hubsys Tasks Bot — komendy**',
    '',
    '📋 `!tasks list [projekt]` — lista otwartych tasków',
    '🔍 `!tasks show <ID>` — szczegóły taska (np. `!tasks show FLW-1`)',
    '🔎 `!tasks search <fraza>` — wyszukaj po tytule/opisie',
    '✨ `!tasks new <projekt> <tytuł>` — utwórz nowy task',
    '✅ `!tasks done <ID>` — zamknij task (status DONE)',
    '',
    'Skróty: `/help`, `/menu`, `/start`',
    'Bez prefiksu: `list`, `show 1`, `done FLW-1` (auto-`!tasks`)',
  ].join('\n');
}

async function cmdStart() {
  // Bogata wiadomość powitalna (HTML + plaintext fallback)
  const body = [
    '👋 **Witaj w Hubsys Tasks Bot**',
    '',
    `${BOT_INFO.bio}`,
    '',
    '**Szybki start:**',
    '• `/help` — pełna lista komend',
    '• `!tasks list` — pokaż otwarte taski',
    '• `!tasks new <projekt> <tytuł>` — utwórz task',
    '• `!tasks show <ID>` — szczegóły taska',
    '',
    'Ta wiadomość jest przypięta — zawsze pod ręką.',
  ].join('\n');
  const formattedBody = [
    '<h3>👋 Witaj w <b>Hubsys Tasks Bot</b></h3>',
    `<p>${BOT_INFO.bio}</p>`,
    '<h4>Szybki start</h4>',
    '<ul>',
    '<li><code>/help</code> — pełna lista komend</li>',
    '<li><code>!tasks list</code> — pokaż otwarte taski</li>',
    '<li><code>!tasks new &lt;projekt&gt; &lt;tytuł&gt;</code> — utwórz task</li>',
    '<li><code>!tasks show &lt;ID&gt;</code> — szczegóły taska</li>',
    '</ul>',
    '<p><small>Ta wiadomość jest przypięta — zawsze pod ręką.</small></p>',
  ].join('');
  return { body, formattedBody };
}

async function cmdList(project, status) {
  const qs = new URLSearchParams();
  if (project) qs.set('project', project);
  if (status) qs.set('status', status);
  const { data } = await tasksApi(`/tasks?${qs.toString()}`);
  const open = data
    .filter((t) => t.status !== 'DONE')
    .sort((a, b) => (STATUS_ORDER[a.status] || 9) - (STATUS_ORDER[b.status] || 9));
  const list = open.slice(0, Number(LIST_DEFAULT_LIMIT));
  if (!list.length) return `Brak otwartych tasków${project ? ' w projekcie **' + project + '**' : ''}.`;
  const header = `Otwarte taski${project ? ' — projekt **' + project + '**' : ''} (${open.length}):`;
  const footer = open.length > list.length ? `\n… i ${open.length - list.length} więcej` : '';
  return `${header}\n${list.map(fmtTask).join('\n')}${footer}`;
}

async function cmdShow(id) {
  const { data } = await tasksApi(`/tasks/${id}`);
  const t = data.task;
  const parts = [fmtTaskFull(t)];
  if (data.subtasks && data.subtasks.length) {
    parts.push(`\n  Subtaski (${data.subtasks.length}):\n` + data.subtasks.map((s) => `    • ${s.id} ${s.status === 'DONE' ? '✅' : ''} ${s.title}`).join('\n'));
  }
  if (data.notes && data.notes.length) {
    parts.push(`\n  Notatki (${data.notes.length}):`);
    for (const n of data.notes.slice(0, 5)) parts.push(`    • [${n.created_at}] ${n.note.slice(0, 200)}`);
    if (data.notes.length > 5) parts.push(`    … i ${data.notes.length - 5} więcej`);
  }
  return parts.join('\n');
}

async function cmdSearch(q) {
  const qs = new URLSearchParams({ q });
  const { data } = await tasksApi(`/tasks?${qs.toString()}`);
  const open = data
    .filter((t) => t.status !== 'DONE')
    .sort((a, b) => (STATUS_ORDER[a.status] || 9) - (STATUS_ORDER[b.status] || 9));
  if (!open.length) return `Brak wyników dla „${q}”.`;
  return `Wyniki dla „${q}”:\n` + open.slice(0, Number(LIST_DEFAULT_LIMIT)).map(fmtTask).join('\n');
}

async function cmdNew(project, title) {
  if (!project || !title) return 'Użycie: `!tasks new <project> <tytuł>`';
  const isBug = title.toLowerCase().includes('bug') || title.toLowerCase().includes('błąd') || title.includes('BUG-');
  const priority = isBug ? 'HIGH' : 'MEDIUM';
  const { data } = await tasksApi('/tasks', { method: 'POST', body: { project, title, priority } });
  return `✅ Utworzono **${data.id}** [${priority}] w projekcie ${project}: ${data.title}`;
}

async function cmdDone(id) {
  const { data } = await tasksApi(`/tasks/${id}`, { method: 'PATCH', body: { status: 'DONE' } });
  return `✅ **${data.id}** zamknięty: ${data.title}`;
}

async function sendText(roomId, body, formattedBody) {
  txnCounter += 1;
  const content = {
    msgtype: 'm.text',
    body,
  };
  if (formattedBody) {
    content.format = 'org.matrix.custom.html';
    content.formatted_body = formattedBody;
  }
  const res = await matrix('PUT', `/_matrix/client/v3/rooms/${roomId}/send/m.room.message/${txnCounter}`, content);
  return res.event_id;
}
async function getDmRoom(recipientUserId) {
    const meKey = encodeURIComponent(BOT_USER_ID);
    let direct = {};
    try {
        const cur = await matrix('GET', `/_matrix/client/v3/user/${meKey}/account_data/m.direct`);
        if (cur && typeof cur === 'object') direct = cur;
    } catch {}
    if (direct[recipientUserId]) return direct[recipientUserId];
    const room = await matrix('POST', '/_matrix/client/v3/createRoom', {
        preset: 'trusted_private_chat',
        is_direct: true,
        invite: [recipientUserId],
        name: '',
    });
    const newRoom = room.room_id;
    direct[recipientUserId] = newRoom;
    try {
        await matrix('PUT', `/_matrix/client/v3/user/${meKey}/account_data/m.direct`, direct);
    } catch (e) {
        console.warn(`m.direct update failed: ${e.message}`);
    }
    return newRoom;
}

async function sendToUser(recipientUserId, body, formattedBody) {
    const roomId = await getDmRoom(recipientUserId);
    return await sendText(roomId, body, formattedBody);
}


async function pinMessage(roomId, eventId) {
  let existing = [];
  try {
    const cur = await matrix('GET', `/_matrix/client/v3/rooms/${roomId}/state/m.room.pinned_events`);
    if (Array.isArray(cur?.pinned)) existing = cur.pinned;
  } catch (e) {
    // brak istniejącego state — traktuj jako puste
  }
  const pinned = [eventId, ...existing.filter((id) => id !== eventId)].slice(0, 5);
  try {
    await matrix('PUT', `/_matrix/client/v3/rooms/${roomId}/state/m.room.pinned_events`, { pinned });
    console.log(`Pinned ${eventId} in ${roomId}`);
  } catch (e) {
    console.error(`Pin failed for ${eventId} in ${roomId}:`, e.message);
  }
}

async function dispatch(text, roomId, role = 'admin') {
  const t = text.trim();
  if (!t) return;
  console.log(`[dispatch] room=${roomId} role=${role} text=${JSON.stringify(t.slice(0, 80))}`);

  // Rozpoznaj prefixy: '!tasks X', '/start', '/help', '/menu', '/commands'
  // oraz auto-prefix gdy brak: 'list', 'show 1', 'done FLW-1', 'help'
  let cmd = null;
  let args = [];
  let argStr = '';

  if (t.startsWith('!tasks')) {
    const rest = t.slice(6).trim();
    args = rest.split(/\s+/).filter(Boolean);
    cmd = (args.shift() || 'help').toLowerCase();
    argStr = rest.slice(rest.length - args.join(' ').length).trim();
  } else if (t.startsWith('/start') || t.startsWith('/menu') || t.startsWith('/help') || t.startsWith('/commands')) {
    cmd = t.startsWith('/start') ? 'start' : 'help';
    args = [];
    argStr = '';
  } else {
    // Auto-prefix: gdy pierwsze słowo to znana komenda
    const first = t.split(/\s+/)[0].toLowerCase();
    if (['list', 'show', 'search', 'new', 'done', 'help'].includes(first)) {
      cmd = first;
      args = t.split(/\s+/).slice(1);
      argStr = args.join(' ');
    } else {
      return;
    }
  }

  // FLW-21: role 'user' ma tylko odczyt
  if (role !== 'admin' && !READ_ONLY_CMDS.has(cmd)) {
    return sendText(roomId, '⛔ Ta komenda wymaga roli administratora bota.');
  }

  try {
    let reply;
    let formatted = undefined;
    if (cmd === 'help') {
      reply = await cmdHelp();
    } else if (cmd === 'start' || cmd === 'menu') {
      const w = await cmdStart();
      reply = w.body;
      formatted = w.formattedBody;
    } else if (cmd === 'list') {
      reply = await cmdList(args[0] || '', args[1] || '');
    } else if (cmd === 'show') {
      reply = args[0] ? await cmdShow(args[0]) : 'Podaj ID taska: `!tasks show FLW-1`';
    } else if (cmd === 'search') {
      reply = argStr ? await cmdSearch(argStr) : 'Podaj frazę: `!tasks search <q>`';
    } else if (cmd === 'new') {
      reply = await cmdNew(args[0], argStr.slice(args[0] ? args[0].length : 0).trim());
    } else if (cmd === 'done') {
      reply = args[0] ? await cmdDone(args[0]) : 'Podaj ID taska: `!tasks done FLW-1`';
    } else {
      reply = `Nieznana komenda **${cmd}**. Wpisz \`/help\` lub \`/start\`.`;
    }
    if (Array.isArray(reply)) reply = reply.join('\n');
    if (!formatted && typeof reply === 'string') formatted = mdToHtml(reply);
    await sendText(roomId, reply, formatted);
  } catch (err) {
    console.error(`Command ${cmd} failed:`, err.message);
    await sendText(roomId, `⚠️ Błąd: ${err.message}`).catch(() => {});
  }
}

async function handleEvent(ev) {
  if (!ev || !ev.type) return;
  if (ev.type === 'm.room.member') {
    if (ev.state_key === BOT_USER_ID && ev.content && ev.content.membership === 'invite') {
      try {
        await matrix('POST', `/_matrix/client/v3/rooms/${ev.room_id}/join`, {});
        joinedRooms.add(ev.room_id);
        console.log(`Joined ${ev.room_id}`);
        // Welcome message (wysyłany raz na room). Pin pomijamy — AS bot nie ma
        // domyślnie uprawnień do ustawiania m.room.pinned_events w cudzych pokojach.
        if (!greetedRooms.has(ev.room_id)) {
          const w = await cmdStart();
          const eid = await sendText(ev.room_id, w.body, w.formattedBody).catch((e) => {
            console.error('welcome send failed', e.message);
            return null;
          });
          if (eid) greetedRooms.add(ev.room_id);
        }
      } catch (e) {
        console.error('Join failed', ev.room_id, e.message);
      }
    }
    return;
  }
  if (ev.type !== 'm.room.message') return;
  if (ev.sender === BOT_USER_ID) return;
  const content = ev.content || {};
  if (content.msgtype !== 'm.text' && content.msgtype !== 'm.notice') return;
  if (typeof content.body !== 'string') return;
  const body = content.body.trim();
  if (!body) return;
  // FLW-21: autoryzacja nadawcy — allowlista z allowed-users.json
  const role = roleOf(ev.sender);
  if (!role) {
    denyOnce(ev.room_id, ev.sender, '⛔ Brak dostępu do Tasks Bota. Poproś administratora o dodanie Twojego ID do allowlisty.');
    return;
  }
  // Akceptuj '!tasks X', '/start|/help|/menu|/commands', lub auto-prefix
  dispatch(body, ev.room_id, role).catch((e) => console.error('dispatch error', e));
}

function authorized(req) {
  const u = new URL(req.url, `http://localhost:${PORT}`);
  const qtok = u.searchParams.get('access_token');
  const htok = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const tok = qtok || htok;
  const ok = tok === HS_TOKEN;
  console.log(`AUTH ${req.method} ${u.pathname} src=${qtok ? 'query' : 'header'} ${ok ? 'OK' : 'FAIL'}`);
  return ok;
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (!authorized(req)) {
    res.writeHead(403);
    return res.end(JSON.stringify({ errcode: 'M_FORBIDDEN', error: 'Invalid hs_token' }));
  }
  const u = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (u.pathname === '/_matrix/app/v1/ping') {
      res.writeHead(200);
      return res.end('{}');
    }
    const txnMatch = u.pathname.match(/^\/_matrix\/app\/v1\/transactions\/([^/]+)$/);
    if (txnMatch) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
      const events = (body.events || []).filter((e) => e.room_id);
      for (const ev of events) {
        await handleEvent(ev).catch((e) => console.error('event error', e.message));
      }
      res.writeHead(200);
      return res.end('{}');
    }
    if (u.pathname.startsWith('/_matrix/app/v1/users/') || u.pathname.startsWith('/_matrix/app/v1/rooms/')) {
      res.writeHead(200);
      return res.end('{}');
    }
    if (u.pathname === '/notify' && req.method === 'POST') {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        let body;
        try { body = JSON.parse(Buffer.concat(chunks).toString() || '{}'); }
        catch (e) {
            res.writeHead(400);
            return res.end(JSON.stringify({ error: 'invalid json' }));
        }
        const { event_type, task_id, title, status, priority, project, assignee, recipient, message } = body;
        if (!recipient || !message) {
            res.writeHead(400);
            return res.end(JSON.stringify({ error: 'recipient and message required' }));
        }
        try {
            const eventId = await sendToUser(recipient, message, mdToHtml(message));
            console.log(`NOTIFY ${event_type || '?'} → ${recipient} (room ok, event ${eventId})`);
            res.writeHead(200);
            return res.end(JSON.stringify({ ok: true, event_id: eventId }));
        } catch (e) {
            console.error(`notify failed: ${e.message}`);
            res.writeHead(500);
            return res.end(JSON.stringify({ error: e.message }));
        }
    }
    res.writeHead(404);
    return res.end(JSON.stringify({ errcode: 'M_UNRECOGNIZED', error: 'Unknown endpoint' }));
  } catch (e) {
    console.error('request error', e.message);
    res.writeHead(500);
    return res.end(JSON.stringify({ errcode: 'M_UNKNOWN', error: e.message }));
  }
});

server.listen(Number(PORT), '0.0.0.0', () => {
  console.log(`✅ AS bot listening on :${PORT} as ${BOT_USER_ID}`);
  console.log(`   Matrix: ${MATRIX_BASE_URL} | Tasks: ${TASKS_API_URL}`);
});