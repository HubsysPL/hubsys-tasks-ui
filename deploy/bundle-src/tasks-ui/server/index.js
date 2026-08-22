import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

import tasksRouter from './routes/tasks.js';
import statsRouter from './routes/stats.js';
import keysRouter from './routes/keys.js';
import searchRouter from './routes/search.js';
import db from './db.js';
import authRouter, { sessionMiddleware, oauthEnabled } from './auth.js';
import crypto from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 8080;
const isProd = process.env.NODE_ENV === 'production';

const app = express();

// Reverse proxy (Coolify Traefik / Caddy)
app.set('trust proxy', 1);

app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: false }));
app.use(compression());
app.use(express.json({ limit: '256kb' }));
app.use(express.urlencoded({ extended: true }));

// CORS: w produkcji same-origin (API i statyczne pliki z tego samego hosta)
if (!isProd) {
  app.use(cors({ origin: true, credentials: true }));
}

// Logowanie
app.use(morgan(isProd ? 'combined' : 'dev'));

// Sesja (dla OAuth logowania)
app.use(sessionMiddleware());

// Auth OAuth — publiczne endpointy (login/callback), reszta API pod ochroną
app.use('/api/auth', authRouter);

// Rate limit na API
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

// Autoryzacja API w produkcji:
// 1) OAuth sesja (login przez Hubsys) — jeśli skonfigurowany
// 2) Bearer API Key (htk_...)
// 3) Fallback: Basic Auth z env (gdy OAuth nie skonfigurowany)
if (isProd) {
  const useBasic = !!process.env.HUBSYS_TASKS_UI_PASSWORD;
  const USER = process.env.HUBSYS_TASKS_UI_USER || 'admin';
  const PASS = process.env.HUBSYS_TASKS_UI_PASSWORD || '';

  app.use('/api', (req, res, next) => {
    // OAuth sesja zwalnia z autoryzacji
    if (req.session?.user) return next();

    // Bearer token auth (htk_...)
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer htk_')) {
      const token = authHeader.substring(7).trim();
      const hash = crypto.createHash('sha256').update(token).digest('hex');
      try {
        const row = db.prepare('SELECT agent_name FROM api_keys WHERE key_hash = ? AND revoked_at IS NULL').get(hash);
        if (row) {
          db.prepare("UPDATE api_keys SET last_used_at = datetime('now') WHERE key_hash = ?").run(hash);
          req.agent = row.agent_name;
          return next();
        }
      } catch (_) {}
    }

    if (useBasic) {
      const [scheme, b64] = authHeader.split(' ');
      if (scheme === 'Basic' && b64) {
        const decoded = Buffer.from(b64, 'base64').toString('utf8');
        const [u, p] = decoded.split(':');
        if (u === USER && p === PASS) return next();
      }
      res.setHeader('WWW-Authenticate', 'Basic realm="hubsys-tasks"');
      return res.status(401).json({ error: 'auth_required' });
    }

    // Brak OAuth, Bearer token i Basic Auth
    res.status(401).json({ error: 'auth_required', message: oauthEnabled() ? 'Zaloguj się przez Hubsys' : 'Skonfiguruj HUBSYS_OAUTH_CLIENT_ID lub HUBSYS_TASKS_UI_PASSWORD' });
  });
}

// Routes
app.use('/api/tasks', tasksRouter);
app.use('/api/stats', statsRouter);
app.use('/api/keys', keysRouter);
app.use('/api/tokens', keysRouter);
app.use('/api/search', searchRouter);
app.get('/api/health', (_req, res) => res.json({ ok: true, ts: Date.now() }));

// Projekty i członkowie — odsłaniane pod /api/projects i /api/members
const projectsRouter = express.Router();

// GET /api/projects — lista z task_count, done_count
projectsRouter.get('/', (_req, res) => {
  const projects = db.prepare(`
    SELECT p.slug, p.name, p.prefix, p.color, p.is_active, p.description,
      p.status, p.logo_url, p.repository_url, p.website, p.contact_email, p.matrix_room_id, p.sort_order,
      (SELECT COUNT(*) FROM tasks t WHERE t.project = p.slug) AS task_count,
      (SELECT COUNT(*) FROM tasks t WHERE t.project = p.slug AND t.status = 'DONE') AS done_count
    FROM projects p ORDER BY p.sort_order ASC, p.slug
  `).all();
  res.json({ data: projects.map(p => ({ ...p, is_active: !!p.is_active })) });
});

// POST /api/projects — utwórz projekt
projectsRouter.post('/', (req, res) => {
  const { slug, name, prefix, description, color, is_active, status, logo_url, repository_url, website, contact_email, matrix_room_id, sort_order } = req.body || {};
  if (!slug || !name) return res.status(400).json({ error: 'slug i name są wymagane' });
  const s = String(slug).toLowerCase().trim();
  if (!/^[a-z0-9_-]+$/.test(s)) return res.status(400).json({ error: 'slug może zawierać tylko a-z, 0-9, _, -' });
  const exists = db.prepare('SELECT slug FROM projects WHERE slug = ?').get(s);
  if (exists) return res.status(409).json({ error: 'projekt o tym slug już istnieje' });
  db.prepare(`
    INSERT INTO projects (slug, name, prefix, description, color, is_active, status, logo_url, repository_url, website, contact_email, matrix_room_id, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(s, String(name), (prefix || s.substring(0, 3).toUpperCase()).substring(0, 3), description || null, color || 'blue', is_active === false ? 0 : 1, status || 'active', logo_url || null, repository_url || null, website || null, contact_email || null, matrix_room_id || null, sort_order || 0);
  const created = db.prepare('SELECT * FROM projects WHERE slug = ?').get(s);
  res.status(201).json({ data: { ...created, is_active: !!created.is_active } });
});

// PATCH /api/projects/:slug — aktualizuj projekt
projectsRouter.patch('/:slug', (req, res) => {
  const s = String(req.params.slug).toLowerCase();
  const existing = db.prepare('SELECT * FROM projects WHERE slug = ?').get(s);
  if (!existing) return res.status(404).json({ error: 'not_found' });
  const fields = ['name', 'prefix', 'description', 'color', 'status', 'logo_url', 'repository_url', 'website', 'contact_email', 'matrix_room_id', 'sort_order'];
  const updates = [];
  const params = [];
  for (const f of fields) {
    if (req.body && Object.prototype.hasOwnProperty.call(req.body, f)) {
      updates.push(`${f} = ?`);
      params.push(req.body[f]);
    }
  }
  if (req.body && Object.prototype.hasOwnProperty.call(req.body, 'is_active')) {
    updates.push('is_active = ?');
    params.push(req.body.is_active ? 1 : 0);
  }
  if (!updates) return res.json({ data: { ...existing, is_active: !!existing.is_active } });
  params.push(s);
  db.prepare(`UPDATE projects SET ${updates.join(', ')} WHERE slug = ?`).run(...params);
  const updated = db.prepare('SELECT * FROM projects WHERE slug = ?').get(s);
  res.json({ data: { ...updated, is_active: !!updated.is_active } });
});

// DELETE /api/projects/:slug — usuń lub zdezaktywuj (jeśli ma zadania)
projectsRouter.delete('/:slug', (req, res) => {
  const s = String(req.params.slug).toLowerCase();
  const existing = db.prepare('SELECT * FROM projects WHERE slug = ?').get(s);
  if (!existing) return res.status(404).json({ error: 'not_found' });
  const taskCount = db.prepare('SELECT COUNT(*) AS c FROM tasks WHERE project = ?').get(s).c;
  if (taskCount > 0) {
    // Soft delete — dezaktywuj
    db.prepare('UPDATE projects SET is_active = 0 WHERE slug = ?').run(s);
    return res.json({ data: { slug: s, deactivated: true, reason: `${taskCount} tasks use this project` } });
  }
  db.prepare('DELETE FROM projects WHERE slug = ?').run(s);
  res.json({ data: { slug: s, deleted: true } });
});

app.use('/api/projects', projectsRouter);

const membersRouter = express.Router();

// GET /api/members — lista członków
membersRouter.get('/', (req, res) => {
  const { project } = req.query;
  let query = `
    SELECT m.id, m.project_slug, m.name, m.role,
      (SELECT COUNT(*) FROM task_assignees a WHERE a.member_id = m.id) AS task_count
    FROM team_members m
  `;
  const params = [];
  if (project) {
    query += ' WHERE m.project_slug = ?';
    params.push(String(project));
  }
  query += ' ORDER BY m.project_slug, m.name';
  res.json({ data: db.prepare(query).all(...params) });
});

// POST /api/members — utwórz członka
membersRouter.post('/', (req, res) => {
  const { project_slug, name, role } = req.body || {};
  if (!project_slug || !name) return res.status(400).json({ error: 'project_slug i name są wymagane' });
  const ps = String(project_slug).toLowerCase();
  const exists = db.prepare('SELECT slug FROM projects WHERE slug = ?').get(ps);
  if (!exists) return res.status(404).json({ error: 'projekt nie istnieje' });
  try {
    const info = db.prepare("INSERT INTO team_members (project_slug, name, role) VALUES (?, ?, ?)").run(ps, String(name).trim(), role || 'member');
    const created = db.prepare('SELECT * FROM team_members WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ data: created });
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'członek o tej nazwie już istnieje w projekcie' });
    }
    throw e;
  }
});

// PATCH /api/members/:id — aktualizuj (zmień nazwę/rolę)
membersRouter.patch('/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.prepare('SELECT * FROM team_members WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'not_found' });
  const updates = [];
  const params = [];
  if (req.body && Object.prototype.hasOwnProperty.call(req.body, 'name')) {
    updates.push('name = ?');
    params.push(String(req.body.name));
  }
  if (req.body && Object.prototype.hasOwnProperty.call(req.body, 'role')) {
    updates.push('role = ?');
    params.push(req.body.role);
  }
  if (!updates) return res.json({ data: existing });
  params.push(id);
  db.prepare(`UPDATE team_members SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  res.json({ data: db.prepare('SELECT * FROM team_members WHERE id = ?').get(id) });
});

// DELETE /api/members/:id — usuń
membersRouter.delete('/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.prepare('SELECT * FROM team_members WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'not_found' });
  db.prepare('DELETE FROM team_members WHERE id = ?').run(id);
  res.json({ data: { id, deleted: true } });
});

app.use('/api/members', membersRouter);

// Servowanie zbudowanego frontendu (Vite build → dist/)
const distDir = resolve(__dirname, '..', 'dist');
if (existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(resolve(distDir, 'index.html'));
  });
} else if (isProd) {
  console.warn(`[server] dist/ nie istnieje (${distDir}) — uruchom \`npm run build\` przed startem`);
}

// Nasłuchuj na IPv6 '::' z bindv6only=0 → dual-stack IPv4+IPv6 (Firefox domyślnie próbuje ::1).
// Dzięki temu oba 'localhost' (rozwiązuje się na ::1 IPv6) i '127.0.0.1' działają.
// '::' z bindv6only=0 = dual-stack IPv4+IPv6 (Firefox domyślnie próbuje ::1)
const httpServer = app.listen(PORT, '::', () => {
  console.log(`[server] Hubsys Tasks UI → http://localhost:${PORT} (${isProd ? 'prod' : 'dev'}) [dual-stack IPv4+IPv6]`);

  // Workaround dla better-sqlite3 + Node 24 cleanup hook crash
  const cleanup = () => {
    try { db.close(); } catch (_) {}
    process.kill(process.pid, 'SIGKILL');
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
  process.on('exit', () => { try { db.close(); } catch (_) {} });
});
