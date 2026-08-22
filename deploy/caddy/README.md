# Hubsys Tasks — Caddy reverse proxy + static UI

## Pliki

- `Caddyfile` — konfiguracja reverse proxy dla `tasks.hub.lan`
- `tasks.hub.lan.crt` — cert dla `tasks.hub.lan, localhost, 192.168.100.50`
- `tasks.hub.lan.key` — klucz prywatny (w gitignored)
- `tasks-caddy-bundle.pem` — DEPRECATED (stary internal Caddy CA, usuwany)

## Cert: mkcert (współdzielony z lerd)

`tasks.hub.lan` używa certyfikatu podpisanego przez **mkcert development CA** — tego samego CA co `wdo.hubsys.test`. Przeglądarka (Firefox/Chrome) musi mieć mkcert CA w swoim NSS DB (lub system trust).

### Generowanie / odnowienie (na hoście .9):

```bash
# Generuj nowy cert
mkcert -cert-file /tmp/tasks.hub.lan.crt \
       -key-file /tmp/tasks.hub.lan.key \
       tasks.hub.lan 192.168.100.50 localhost

# Deploy na CT200
scp /tmp/tasks.hub.lan.{crt,key} root@192.168.100.50:/etc/hubsys/

# Restart Caddy
ssh root@192.168.100.50 systemctl restart caddy
```

## Topologia

```
Klient (przeglądarka/curl)
   │
   ▼ HTTPS 443 (mkcert cert)
┌─────────────────────────────────────────────┐
│ Caddy (tasks.hub.lan)                       │
│   - tls /etc/hubsys/tasks.hub.lan.crt/.key  │
│   - /api/*  → reverse_proxy 127.0.0.1:8091  │
│   - inne   → SPA fallback do dist/index.html│
└──────────────┬──────────────────────────────┘
               │ 127.0.0.1:8091
               ▼
┌─────────────────────────────────────────────┐
│ tasks-api (PHP built-in server)             │
│   - tasks add/api → /usr/local/bin/tasks    │
│   - /usr/local/share/tasks/api_router.php   │
│   - OAuth flow: → https://wdo.hubsys.test   │
└──────────────┬──────────────────────────────┘
               │ TASKS_DB_PG_DSN pgsql:host=172.18.0.4
               ▼
┌─────────────────────────────────────────────┐
│ supabase-db (PostgreSQL 15 + WAL)            │
│   - 9 tabel (tasks, projects, notes, ...)    │
│   - 109 tasks, 8 projects, 51 notes         │
└─────────────────────────────────────────────┘
```

## OAuth (WDO)

- `client_id`: `019e3b2c-1c31-7000-a001-0000000000aa`
- `redirect_uri`: `https://tasks.hub.lan/api/auth/callback`
- `scope`: `profile.read`
- WDO URL: `https://wdo.hubsys.test` (rozwiązywane przez lerd-dns na .9:5300)
- `prompt=consent` zmusza consent screen za każdym razem

## Instalacja CA w przeglądarce

```bash
# Firefox NSS (per-user)
certutil -A -n "mkcert development CA" -t "CT,C,C" \
  -i /home/lukasz/.local/share/mkcert/rootCA.pem \
  -d sql:/home/lukasz/.config/mozilla/firefox/PROFILE

# Chrome/Chromium (NSS)
certutil -A -n "mkcert development CA" -t "C,," \
  -i /home/lukasz/.local/share/mkcert/rootCA.pem \
  -d sql:/home/lukasz/.pki/nssdb
```

## Użycie z curl (poza przeglądarką)

```bash
# Bez CA (gdy curl ufa mkcert system-wide)
curl -H "Authorization: Bearer htk_..." https://tasks.hub.lan/api/projects
```

## Backup PostgreSQL (co 4h)

Systemd timer `tasks-pg-backup.timer` → `backup-tasks-pg.py` → lerd-rustfs S3
- Bucket: `tasks-pg-backups/postgres/`
- Retention: 14 dni
- Log: `/var/log/tasks-pg-backup.log`
