import { Router } from 'express';
import crypto from 'node:crypto';
import db from '../db.js';

const router = Router();

// GET /api/keys — lista wszystkich kluczy API
router.get('/', (_req, res) => {
  try {
    const rows = db.prepare(`
      SELECT id, agent_name, key_prefix, created_at, last_used_at, revoked_at
      FROM api_keys
      ORDER BY created_at DESC
    `).all();
    res.json({
      data: rows.map(r => ({
        ...r,
        is_active: !r.revoked_at,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/keys — generuj nowy klucz API (PAT lub Token Agenta)
router.post('/', (req, res) => {
  const { name, type = 'agent' } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Nazwa klucza jest wymagana' });
  }

  const rawName = String(name).trim();
  let agentName = rawName;
  if (type === 'pat' && !agentName.startsWith('pat:')) {
    agentName = `pat:${agentName}`;
  } else if (type === 'agent' && !agentName.startsWith('agent:') && !agentName.startsWith('mcp:') && !agentName.startsWith('cli:')) {
    agentName = `agent:${agentName}`;
  }

  // Sprawdź czy istnieje aktywny klucz o tej nazwie
  const existing = db.prepare('SELECT id, revoked_at FROM api_keys WHERE agent_name = ?').get(agentName);
  if (existing && !existing.revoked_at) {
    return res.status(409).json({
      error: `Aktywny klucz o nazwie "${agentName}" już istnieje. Zrevokuj go najpierw lub użyj innej nazwy.`,
    });
  }

  // Jeśli istnieje zrevokowany stary wpis o tej nazwie, usuń go przed ponownym utworzeniem
  if (existing && existing.revoked_at) {
    db.prepare('DELETE FROM api_keys WHERE id = ?').run(existing.id);
  }

  // Generuj bezpieczny token htk_ + 32 znaki hex
  const secret = crypto.randomBytes(16).toString('hex');
  const plainToken = `htk_${secret}`;
  const keyHash = crypto.createHash('sha256').update(plainToken).digest('hex');
  const keyPrefix = `${plainToken.substring(0, 10)}...`;

  try {
    const info = db.prepare(`
      INSERT INTO api_keys (agent_name, key_hash, key_prefix)
      VALUES (?, ?, ?)
    `).run(agentName, keyHash, keyPrefix);

    const created = db.prepare('SELECT id, agent_name, key_prefix, created_at, last_used_at, revoked_at FROM api_keys WHERE id = ?').get(info.lastInsertRowid);

    res.status(201).json({
      data: {
        ...created,
        token: plainToken, // Zwracany TYLKO RAZ przy utworzeniu!
        is_active: true,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/keys/:id/revoke — unieważnij klucz
router.post('/:id/revoke', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.prepare('SELECT * FROM api_keys WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Klucz nie istnieje' });

  db.prepare("UPDATE api_keys SET revoked_at = datetime('now') WHERE id = ?").run(id);
  const updated = db.prepare('SELECT id, agent_name, key_prefix, created_at, last_used_at, revoked_at FROM api_keys WHERE id = ?').get(id);
  res.json({
    data: {
      ...updated,
      is_active: false,
    },
  });
});

// DELETE /api/keys/:id — usuń klucz
router.delete('/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.prepare('SELECT * FROM api_keys WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Klucz nie istnieje' });

  db.prepare('DELETE FROM api_keys WHERE id = ?').run(id);
  res.json({ ok: true, id });
});

export default router;
