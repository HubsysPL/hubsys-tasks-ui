import { Router } from 'express';
import db from '../db.js';

const router = Router();

// GET /api/tasks — lista zadań (z opcjonalnym filtrem ?project=HUBSYS&status=TODO)
// Projekt i status porównywane case-insensitive (CLI `tasks` trzyma lowercase,
// ale UI może wysyłać uppercase — oba muszą działać).
router.get('/', (req, res) => {
  const { project, status } = req.query;
  let query = 'SELECT * FROM tasks';
  const conditions = [];
  const params = [];
  if (project) { conditions.push('LOWER(project) = LOWER(?)'); params.push(String(project)); }
  if (status) { conditions.push('LOWER(status) = LOWER(?)'); params.push(String(status)); }
  if (conditions.length) query += ' WHERE ' + conditions.join(' AND ');
  query += " ORDER BY CAST(substr(id, instr(id, '-') + 1) AS INTEGER) ASC";
  const rows = db.prepare(query).all(...params);
  const withAssignees = rows.map(t => ({ ...t, assignees: assigneesFor(t.id) }));
  res.json({ data: withAssignees });
});

// GET /api/tasks/:id — szczegóły + notatki
router.get('/:id', (req, res) => {
  const id = String(req.params.id).toUpperCase();
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  if (!task) return res.status(404).json({ error: 'not_found' });
  const notes = db.prepare('SELECT * FROM task_notes WHERE task_id = ? ORDER BY id DESC').all(id);
  res.json({ data: { ...task, notes, assignees: assigneesFor(id) } });
});

// POST /api/tasks — utwórz nowe zadanie
router.post('/', (req, res) => {
  const { title, project, description, priority, tags, branch, status } = req.body || {};
  if (!title || !project) {
    return res.status(400).json({ error: 'title i project są wymagane' });
  }
  // Normalizuj projekt do lowercase (spójne z CLI `tasks` PHP)
  const proj = String(project).toLowerCase();
  const prefix = PROJECT_PREFIXES[proj.toUpperCase()] || proj.substring(0, 3).toUpperCase();
  const nextId = nextIdFor(prefix);
  const finalStatus = (status || 'TODO').toUpperCase();
  const finalPriority = (priority || 'MEDIUM').toUpperCase();
  db.prepare(`
    INSERT INTO tasks (id, project, title, description, status, priority, tags, branch)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(nextId, proj, String(title), description || null, finalStatus, finalPriority, tags || null, branch || null);
  const created = db.prepare('SELECT * FROM tasks WHERE id = ?').get(nextId);
  res.status(201).json({ data: created });
});

// PATCH /api/tasks/:id — aktualizuj zadanie (status, priority, title, description, tags, branch)
router.patch('/:id', (req, res) => {
  const id = String(req.params.id).toUpperCase();
  const current = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  if (!current) return res.status(404).json({ error: 'not_found' });

  const fields = ['title', 'description', 'project', 'status', 'priority', 'tags', 'branch'];
  const updates = [];
  const params = [];
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      let v = req.body[f];
      if (f === 'project') v = String(v).toLowerCase();
      if (f === 'status') v = String(v).toUpperCase();
      if (f === 'priority') v = String(v).toUpperCase();
      updates.push(`${f} = ?`);
      params.push(v);
    }
  }
  if (updates.length === 0) {
    return res.json({ data: current });
  }
  // If status transitioning to DONE, set completed_at
  if (req.body.status?.toUpperCase() === 'DONE' && current.status !== 'DONE') {
    updates.push("completed_at = datetime('now')");
  } else if (req.body.status?.toUpperCase() !== 'DONE' && current.status === 'DONE') {
    updates.push('completed_at = NULL');
  }
  updates.push("updated_at = datetime('now')");
  params.push(id);
  db.prepare(`UPDATE tasks SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  res.json({ data: updated });
});

// DELETE /api/tasks/:id — usuń zadanie
router.delete('/:id', (req, res) => {
  const id = String(req.params.id).toUpperCase();
  const info = db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'not_found' });
  res.json({ ok: true, id });
});

// POST /api/tasks/:id/notes — dodaj notatkę
router.post('/:id/notes', (req, res) => {
  const id = String(req.params.id).toUpperCase();
  const task = db.prepare('SELECT id FROM tasks WHERE id = ?').get(id);
  if (!task) return res.status(404).json({ error: 'not_found' });
  const note = String(req.body?.note || '');
  if (!note) return res.status(400).json({ error: 'note wymagane' });
  const info = db.prepare('INSERT INTO task_notes (task_id, note) VALUES (?, ?)').run(id, note);
  const created = db.prepare('SELECT * FROM task_notes WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ data: created });
});

// DELETE /api/tasks/:id/notes/:noteId — usuń notatkę
router.delete('/:id/notes/:noteId', (req, res) => {
  const id = String(req.params.id).toUpperCase();
  const noteId = Number(req.params.noteId);
  const info = db.prepare('DELETE FROM task_notes WHERE id = ? AND task_id = ?').run(noteId, id);
  if (info.changes === 0) return res.status(404).json({ error: 'not_found' });
  res.json({ ok: true });
});

// POST /api/tasks/:id/assign — przydziel członka (auto-dodaje do zespołu projektu)
router.post('/:id/assign', (req, res) => {
  const id = String(req.params.id).toUpperCase();
  const name = String(req.body?.member || '').trim();
  if (!name) return res.status(400).json({ error: 'member wymagany' });
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  if (!task) return res.status(404).json({ error: 'not_found' });

  let member = db.prepare('SELECT * FROM team_members WHERE project_slug = ? AND name = ?').get(task.project, name);
  if (!member) {
    const info = db.prepare("INSERT INTO team_members (project_slug, name, role) VALUES (?, ?, 'member')").run(task.project, name);
    member = db.prepare('SELECT * FROM team_members WHERE id = ?').get(info.lastInsertRowid);
  }
  db.prepare('INSERT OR IGNORE INTO task_assignees (task_id, member_id) VALUES (?, ?)').run(id, member.id);
  db.prepare("UPDATE tasks SET updated_at = datetime('now') WHERE id = ?").run(id);
  res.json({ data: { ...task, assignees: assigneesFor(id) } });
});

// DELETE /api/tasks/:id/assign/:memberId — usuń przydział
router.delete('/:id/assign/:memberId', (req, res) => {
  const id = String(req.params.id).toUpperCase();
  const memberId = Number(req.params.memberId);
  const info = db.prepare('DELETE FROM task_assignees WHERE task_id = ? AND member_id = ?').run(id, memberId);
  if (info.changes === 0) return res.status(404).json({ error: 'not_found' });
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  db.prepare("UPDATE tasks SET updated_at = datetime('now') WHERE id = ?").run(id);
  res.json({ data: { ...task, assignees: assigneesFor(id) } });
});

// ---- helpers ----
const PROJECT_PREFIXES = {
  HUBSYS: 'HUB',
  NEXA: 'NEX',
  OFFERINO: 'OFF',
  PORTAL: 'POR',
  STREAM: 'STR',
  INFRA: 'INF',
  FLOW: 'FLW',
};

function assigneesFor(taskId) {
  return db.prepare(`
    SELECT m.id, m.name, m.role
    FROM task_assignees a JOIN team_members m ON m.id = a.member_id
    WHERE a.task_id = ? ORDER BY m.name
  `).all(taskId);
}

function nextIdFor(prefix) {
  const row = db.prepare(`SELECT id FROM tasks WHERE id LIKE ? ORDER BY CAST(substr(id, instr(id, '-') + 1) AS INTEGER) DESC LIMIT 1`).get(`${prefix}-%`);
  if (!row) return `${prefix}-1`;
  const num = parseInt(row.id.split('-')[1], 10) + 1;
  return `${prefix}-${num}`;
}

export default router;
