import { Router } from 'express';
import crypto from 'node:crypto';
import session from 'express-session';
import { Agent, setGlobalDispatcher } from 'undici';

// Dev: mkcert (hubsys.test) nie jest zaufany przez Node — pozwala na niezaufane certy dla OAuth fetches
if (process.env.HUBSYS_OAUTH_INSECURE === '1') {
  setGlobalDispatcher(new Agent({ connect: { rejectUnauthorized: false } }));
}

const router = Router();

const SESSION_SECRET = process.env.HUBSYS_TASKS_UI_SESSION_SECRET || 'hubsys-tasks-ui-dev-secret';

export function sessionMiddleware() {
  return session({
    name: 'hubsys_tasks_ui',
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  });
}

const oauth = {
  clientId: process.env.HUBSYS_OAUTH_CLIENT_ID || '',
  clientSecret: process.env.HUBSYS_OAUTH_CLIENT_SECRET || '',
  authorizeUrl: process.env.HUBSYS_OAUTH_AUTHORIZE_URL || 'https://hubsys.pl/oauth/authorize',
  tokenUrl: process.env.HUBSYS_OAUTH_TOKEN_URL || 'http://hubsys/oauth/token',
  userUrl: process.env.HUBSYS_OAUTH_USER_URL || 'http://hubsys/api/v1/user',
  redirectUri: process.env.HUBSYS_OAUTH_REDIRECT_URI || '',
  scope: process.env.HUBSYS_OAUTH_SCOPE || 'profile.read profile',
};

export function oauthEnabled() {
  return Boolean(oauth.clientId && oauth.clientSecret && oauth.redirectUri);
}

// GET /api/auth/login — inicjuje przepływ OAuth (redirect do Hubsys authorize)
router.get('/login', (req, res) => {
  if (!oauthEnabled()) {
    return res.status(503).json({ error: 'OAuth nie skonfigurowany (brak HUBSYS_OAUTH_CLIENT_ID)' });
  }
  const state = crypto.randomBytes(24).toString('hex');
  req.session.oauthState = state;

  const params = new URLSearchParams({
    client_id: oauth.clientId,
    redirect_uri: oauth.redirectUri,
    response_type: 'code',
    scope: oauth.scope,
    state,
  });
  res.redirect(`${oauth.authorizeUrl}?${params.toString()}`);
});

// GET /api/auth/callback — Hubsys przekierowuje tu z kodem
router.get('/callback', async (req, res) => {
  const { code, state, error, error_description } = req.query;

  if (error) {
    return res.redirect(`/?auth_error=${encodeURIComponent(String(error_description || error))}`);
  }
  if (!code || !state || state !== req.session.oauthState) {
    return res.redirect('/?auth_error=invalid_state');
  }
  delete req.session.oauthState;

  try {
    const tokenRes = await fetch(oauth.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: oauth.clientId,
        client_secret: oauth.clientSecret,
        redirect_uri: oauth.redirectUri,
        code: String(code),
      }),
    });
    if (!tokenRes.ok) {
      const body = await tokenRes.text();
      console.error('[oauth] token exchange failed:', tokenRes.status, body);
      return res.redirect('/?auth_error=token_exchange');
    }
    const tokens = await tokenRes.json();

    const userRes = await fetch(oauth.userUrl, {
      headers: { Authorization: `Bearer ${tokens.access_token}`, Accept: 'application/json' },
    });
    if (!userRes.ok) {
      console.error('[oauth] user fetch failed:', userRes.status);
      return res.redirect('/?auth_error=user_fetch');
    }
    const userData = await userRes.json();
    const user = userData.data || userData;

    req.session.user = {
      id: user.id,
      name: user.name || `${user.first_name || ''} ${user.last_name || ''}`.trim(),
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      hid: user.hid || null,
    };
    req.session.save((err) => {
      if (err) console.error('[oauth] session save error:', err);
      res.redirect('/');
    });
  } catch (e) {
    console.error('[oauth] callback error:', e);
    res.redirect('/?auth_error=callback_error');
  }
});

// GET /api/auth/me — aktualny użytkownik
router.get('/me', (req, res) => {
  if (!req.session?.user) return res.json({ data: null });
  res.json({ data: req.session.user });
});

// POST /api/auth/logout — wylogowanie
router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('hubsys_tasks_ui');
    res.json({ ok: true });
  });
});

export default router;