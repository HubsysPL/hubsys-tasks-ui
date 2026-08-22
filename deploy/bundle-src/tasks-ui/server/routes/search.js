import { Router } from 'express';
import db from '../db.js';

const router = Router();

// GET /api/search?q=... — global search across tasks, projects, members, tags
router.get('/', (req, res) => {
  const query = String(req.query.q || '').trim();
  if (!query) {
    return res.json({
      data: {
        tasks: [],
        projects: [],
        members: [],
        tags: [],
      },
    });
  }

  const like = `%${query}%`;

  try {
    // 1. Tasks
    const tasks = db.prepare(`
      SELECT * FROM tasks
      WHERE id LIKE ? OR title LIKE ? OR description LIKE ? OR tags LIKE ? OR branch LIKE ? OR project LIKE ?
      ORDER BY CAST(substr(id, instr(id, '-') + 1) AS INTEGER) DESC
      LIMIT 30
    `).all(like, like, like, like, like, like);

    // 2. Projects
    const projects = db.prepare(`
      SELECT p.slug, p.name, p.prefix, p.color, p.is_active, p.description, p.status,
        (SELECT COUNT(*) FROM tasks t WHERE t.project = p.slug) AS task_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.project = p.slug AND t.status = 'DONE') AS done_count
      FROM projects p
      WHERE slug LIKE ? OR name LIKE ? OR prefix LIKE ? OR description LIKE ?
      ORDER BY p.sort_order ASC, p.slug
      LIMIT 10
    `).all(like, like, like, like);

    // 3. Team members
    const members = db.prepare(`
      SELECT m.id, m.project_slug, m.name, m.role,
        (SELECT COUNT(*) FROM task_assignees a WHERE a.member_id = m.id) AS task_count
      FROM team_members m
      WHERE name LIKE ? OR role LIKE ? OR project_slug LIKE ?
      ORDER BY m.project_slug, m.name
      LIMIT 15
    `).all(like, like, like);

    // 4. Tags
    const allTagsRows = db.prepare('SELECT tags FROM tasks WHERE tags IS NOT NULL AND tags != ""').all();
    const tagCountMap = new Map();
    const qLower = query.toLowerCase().replace(/^#/, '');

    for (const row of allTagsRows) {
      if (!row.tags) continue;
      const splitTags = String(row.tags)
        .split(/[\s,]+/)
        .map(t => t.trim().replace(/^#/, ''))
        .filter(Boolean);

      for (const t of splitTags) {
        if (!qLower || t.toLowerCase().includes(qLower)) {
          tagCountMap.set(t, (tagCountMap.get(t) || 0) + 1);
        }
      }
    }

    const tags = Array.from(tagCountMap.entries())
      .map(([tag, count]) => ({ tag: `#${tag}`, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    res.json({
      data: {
        tasks,
        projects: projects.map(p => ({ ...p, is_active: !!p.is_active })),
        members,
        tags,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
