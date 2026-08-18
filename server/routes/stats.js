import { Router } from 'express';
import db from '../db.js';

const router = Router();

// GET /api/stats — zagregowane statystyki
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

  res.json({
    data: {
      total,
      by_status: Object.fromEntries(byStatus.map(r => [r.status, r.c])),
      by_project: Object.fromEntries(byProject.map(r => [r.project, r.c])),
      by_priority: Object.fromEntries(byPriority.map(r => [r.priority, r.c])),
      recent,
    },
  });
});

export default router;
