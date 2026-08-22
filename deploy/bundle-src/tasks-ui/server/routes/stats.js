import { Router } from 'express';
import db from '../db.js';

const router = Router();

// GET /api/stats — zagregowane statystyki + projekty z tabeli projects
router.get('/', (_req, res) => {
  const total = db.prepare('SELECT COUNT(*) as c FROM tasks').get().c;
  const byStatus = db.prepare("SELECT status, COUNT(*) as c FROM tasks GROUP BY status").all();
  const byProject = db.prepare("SELECT project, COUNT(*) as c FROM tasks GROUP BY project ORDER BY c DESC").all();
  const byPriority = db.prepare("SELECT priority, COUNT(*) as c FROM tasks GROUP BY priority").all();
  const recent = db.prepare(`
    SELECT id, project, title, status, updated_at
    FROM tasks
    ORDER BY datetime(updated_at) DESC
    LIMIT 5
  `).all();

  // Projekty z tabeli projects (z kolorami i postępem) + fallback dla projectów bez wpisu
  const projects = db.prepare('SELECT slug, name, prefix, color, is_active FROM projects ORDER BY slug').all();
  const projectList = projects.map(p => {
    const tasks = byProject.find(b => b.project === p.slug)?.c || 0;
    const done = db.prepare('SELECT COUNT(*) as c FROM tasks WHERE project = ? AND status = ?').get(p.slug, 'DONE').c;
    return {
      slug: p.slug,
      name: p.name,
      prefix: p.prefix,
      color: p.color,
      is_active: !!p.is_active,
      task_count: tasks,
      done_count: done,
    };
  });

  // Członkowie zespołów z licznikami
  const members = db.prepare(`
    SELECT m.id, m.project_slug, m.name, m.role,
      (SELECT COUNT(*) FROM task_assignees a WHERE a.member_id = m.id) AS task_count
    FROM team_members m ORDER BY m.project_slug, m.name
  `).all();

  res.json({
    data: {
      total,
      by_status: Object.fromEntries(byStatus.map(r => [r.status, r.c])),
      by_project: Object.fromEntries(byProject.map(r => [r.project, r.c])),
      by_priority: Object.fromEntries(byPriority.map(r => [r.priority, r.c])),
      projects: projectList,
      members,
      recent,
    },
  });
});

// GET /api/stats/projects — lista projektów (do filtrów + zarządzania)
router.get('/projects', (_req, res) => {
  const projects = db.prepare(`
    SELECT p.slug, p.name, p.prefix, p.color, p.is_active, p.description,
      (SELECT COUNT(*) FROM tasks t WHERE t.project = p.slug) AS task_count,
      (SELECT COUNT(*) FROM tasks t WHERE t.project = p.slug AND t.status = 'DONE') AS done_count
    FROM projects p ORDER BY p.slug
  `).all();
  res.json({ data: projects.map(p => ({ ...p, is_active: !!p.is_active })) });
});

// GET /api/stats/members — lista członków zespołów
router.get('/members', (_req, res) => {
  const members = db.prepare(`
    SELECT m.id, m.project_slug, m.name, m.role,
      (SELECT COUNT(*) FROM task_assignees a WHERE a.member_id = m.id) AS task_count
    FROM team_members m ORDER BY m.project_slug, m.name
  `).all();
  res.json({ data: members });
});

export default router;
