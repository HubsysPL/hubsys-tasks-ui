import Database from 'better-sqlite3';
import { resolve } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';

const DB_PATH = process.env.HUBSYS_TASKS_DB || resolve(process.env.HOME || '/root', '.hubsys-tasks', 'tasks.db');
const DB_DIR = resolve(DB_PATH, '..');

if (!existsSync(DB_DIR)) {
  mkdirSync(DB_DIR, { recursive: true });
}

let db;
try {
  db = new Database(DB_PATH, { fileMustExist: false });
  // WAL mode wyłączony — better-sqlite3 11.x + Node 24 ma race condition
  // w RemoveEnvironmentCleanupHook przy init z WAL. Bez WAL działa stabilnie.
  // Trade-off: brak concurrent readers (ale tasks-ui to single-process Node serwer).
  // db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
} catch (err) {
  console.error(`[db] Nie można otworzyć ${DB_PATH}: ${err.message}`);
  process.exit(1);
}

// Idempotent schema (zgodne z CLI `tasks` PHP)
db.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    project TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'TODO',
    priority TEXT NOT NULL DEFAULT 'MEDIUM',
    tags TEXT,
    branch TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME
  );
  CREATE TABLE IF NOT EXISTS task_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id TEXT NOT NULL,
    note TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS projects (
    slug TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prefix TEXT NOT NULL DEFAULT 'HUB',
    description TEXT,
    color TEXT NOT NULL DEFAULT 'blue',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS team_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_slug TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT DEFAULT 'member',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(project_slug, name)
  );
  CREATE TABLE IF NOT EXISTS task_assignees (
    task_id TEXT NOT NULL,
    member_id INTEGER NOT NULL,
    PRIMARY KEY (task_id, member_id),
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (member_id) REFERENCES team_members(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS api_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_name TEXT UNIQUE NOT NULL,
    key_hash TEXT NOT NULL,
    key_prefix TEXT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_used_at DATETIME,
    revoked_at DATETIME
  );
  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_name TEXT NOT NULL,
    action TEXT NOT NULL,
    target_id TEXT,
    method TEXT,
    path TEXT,
    before_json TEXT,
    after_json TEXT,
    ip TEXT,
    status_code INTEGER,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project);
  CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
`);

// Migracje idempotentne — dodaj nowe kolumny do projects jeśli nie istnieją
const projectCols = db.prepare("PRAGMA table_info(projects)").all().map((c) => c.name);
const projectMigrations = [
  ['status', "TEXT NOT NULL DEFAULT 'active'"],
  ['logo_url', 'TEXT'],
  ['repository_url', 'TEXT'],
  ['website', 'TEXT'],
  ['contact_email', 'TEXT'],
  ['matrix_room_id', 'TEXT'],
  ['sort_order', 'INTEGER DEFAULT 0'],
];
for (const [col, def] of projectMigrations) {
  if (!projectCols.includes(col)) {
    try {
      db.exec(`ALTER TABLE projects ADD COLUMN ${col} ${def}`);
    } catch (e) {
      // ignore (kolumna może istnieć w starszych wersjach)
    }
  }
}

console.log(`[db] SQLite: ${DB_PATH}`);

export default db;
