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

// Rate limit na API
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

// Prosty Basic Auth w produkcji (hasło z env) — w dev bez auth
if (isProd && process.env.HUBSYS_TASKS_UI_PASSWORD) {
  const USER = process.env.HUBSYS_TASKS_UI_USER || 'admin';
  const PASS = process.env.HUBSYS_TASKS_UI_PASSWORD;
  app.use('/api', (req, res, next) => {
    const header = req.headers.authorization || '';
    const [scheme, b64] = header.split(' ');
    if (scheme === 'Basic' && b64) {
      const decoded = Buffer.from(b64, 'base64').toString('utf8');
      const [u, p] = decoded.split(':');
      if (u === USER && p === PASS) return next();
    }
    res.setHeader('WWW-Authenticate', 'Basic realm="hubsys-tasks"');
    return res.status(401).json({ error: 'auth_required' });
  });
}

// Routes
app.use('/api/tasks', tasksRouter);
app.use('/api/stats', statsRouter);
app.get('/api/health', (_req, res) => res.json({ ok: true, ts: Date.now() }));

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

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[server] Hubsys Tasks UI → http://0.0.0.0:${PORT} (${isProd ? 'prod' : 'dev'})`);
});
