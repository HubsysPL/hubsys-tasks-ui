#!/usr/bin/env bash
# Hubsys Tasks — provision na Debian 12 LXC (homelab, 192.168.100.50)
# Uruchom: sudo bash provision.sh
set -euo pipefail

# ---- Konfiguracja ----
UI_DOMAIN="${1:-tasks.hub.lan}"          # WebUI (OAuth przez Hubsys / Basic fallback)
API_DOMAIN="${2:-api.tasks.hub.lan}"     # REST API (Bearer auth, dla agentów)
API_HOST="127.0.0.1"
UI_PORT="8090"
API_PORT="8091"
TASKS_BIN="/usr/local/bin/tasks"
TASKS_TEMPLATE_DIR="/usr/local/share/tasks"
DB_DIR="/opt/hubsys-tasks/.hubsys-tasks"
DB_PATH="${TASKS_DB_PATH:-$DB_DIR/tasks.db}"
# Basic Auth fallback (gdy OAuth nie skonfigurowany / nie działa)
UI_BASIC_USER="${HUBSYS_TASKS_UI_USER:-admin}"
UI_BASIC_PASS="${HUBSYS_TASKS_UI_PASSWORD:-}"

echo "==> [1/6] Instalacja pakietów"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y \
  php-cli php-pgsql php-sqlite3 php-mbstring php-xml \
  curl ca-certificates unzip git \
  nodejs npm \
  python3 python3-pip python3-venv \
  caddy \
  nano mc

echo "==> [2/6] Katalogi i pliki tasks CLI"
mkdir -p "$TASKS_TEMPLATE_DIR" "$DB_DIR" /opt/hubsys-tasks/tasks-ui
install -m 0755 /opt/hubsys-tasks/tasks "$TASKS_BIN"
install -m 0755 /opt/hubsys-tasks/tasks-pg "$TASKS_BIN-pg" 2>/dev/null || true
install -m 0644 /opt/hubsys-tasks/api_router.php.template "$TASKS_TEMPLATE_DIR/api_router.php.template"
grep -q 'api_router.php.template' "$TASKS_BIN" || echo "UWAGA: brak referencji do template w CLI"

echo "==> [3/6] tasks-ui (Node)"
cd /opt/hubsys-tasks/tasks-ui
if [ ! -d node_modules ]; then
  npm ci --omit=dev 2>/dev/null || npm install --omit=dev
fi

echo "==> [4/6] Systemd units"
# Backend: PostgreSQL (Supabase) jeśli SUPABASE_URL ustawione, inaczej SQLite (legacy)
if [ -n "${SUPABASE_URL:-}" ]; then
  PG_ENV="Environment=TASKS_DB_PG_DSN=${SUPABASE_URL}\nEnvironment=TASKS_DB_PG_USER=${SUPABASE_USER:-postgres}\nEnvironment=TASKS_DB_PG_PASSWORD=${SUPABASE_PASSWORD:-}"
  UI_DB_ENV="Environment=HUBSYS_TASKS_DB=${SUPABASE_URL}"
else
  PG_ENV="Environment=TASKS_DB=$DB_PATH"
  UI_DB_ENV="Environment=HUBSYS_TASKS_DB=$DB_PATH"
  echo "  ⚠ Uwaga: brak SUPABASE_URL — używam SQLite (ustaw env vars dla PG)"
fi

cat > /etc/systemd/system/tasks-api.service <<EOF
[Unit]
Description=Hubsys Tasks REST API (PHP)
After=network.target

[Service]
Type=simple
$PG_ENV
Environment=TASKS_AGENT_NAME=api:hubsys
ExecStart=/usr/local/bin/tasks api --port=$API_PORT --host=$API_HOST
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/tasks-ui.service <<EOF
[Unit]
Description=Hubsys Tasks UI (Express)
After=network.target

[Service]
Type=simple
Environment=PORT=$UI_PORT
$UI_DB_ENV
Environment=NODE_ENV=production
Environment=HUBSYS_OAUTH_CLIENT_ID=${HUBSYS_OAUTH_CLIENT_ID:-}
Environment=HUBSYS_OAUTH_CLIENT_SECRET=${HUBSYS_OAUTH_CLIENT_SECRET:-}
Environment=HUBSYS_OAUTH_REDIRECT_URI=https://$UI_DOMAIN/api/auth/callback
Environment=HUBSYS_OAUTH_AUTHORIZE_URL=https://hubsys.pl/oauth/authorize
Environment=HUBSYS_OAUTH_TOKEN_URL=https://hubsys.pl/api/m2m/v1/flow/token
Environment=HUBSYS_OAUTH_USER_URL=https://hubsys.pl/api/m2m/v1/flow/userinfo
Environment=HUBSYS_TASKS_UI_SESSION_SECRET=${HUBSYS_TASKS_UI_SESSION_SECRET:-change-me-in-production}
Environment=HUBSYS_TASKS_UI_USER=$UI_BASIC_USER
Environment=HUBSYS_TASKS_UI_PASSWORD=$UI_BASIC_PASS
WorkingDirectory=/opt/hubsys-tasks/tasks-ui
ExecStart=/usr/bin/env node server/index.js
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload

echo "==> [5/6] Caddy reverse proxy (dwie subdomeny)"
cat > /etc/caddy/Caddyfile <<EOF
# Hubsys Tasks — homelab
# Technitium DNS:
#   $UI_DOMAIN   A 192.168.100.50
#   $API_DOMAIN  A 192.168.100.50

# WebUI — sesja OAuth przez Hubsys (login w przeglądarce)
$UI_DOMAIN {
	reverse_proxy 127.0.0.1:$UI_PORT
}

# REST API — Bearer token dla agentów (tasks key create <agent>)
$API_DOMAIN {
	reverse_proxy 127.0.0.1:$API_PORT
}
EOF

systemctl enable --now tasks-api tasks-ui caddy

echo "==> [6/6] Weryfikacja"
sleep 2
systemctl --no-pager status tasks-api | head -3 || true
systemctl --no-pager status tasks-ui | head -3 || true
echo ""
if [ -n "${SUPABASE_URL:-}" ]; then
  echo "  ✅ tasks-api:  127.0.0.1:$API_PORT  (PostgreSQL/Supabase — https://$API_DOMAIN)"
  echo "  ✅ tasks-ui:   127.0.0.1:$UI_PORT   (OAuth/Basic — https://$UI_DOMAIN)"
  echo "  ✅ DB:         PostgreSQL (Supabase self-hosted)"
  echo ""
  echo "  Klucz API:        /usr/local/bin/tasks-pg '$SUPABASE_URL' $SUPABASE_USER ... key create <agent>"
  echo "  Migracja z SQLite: php /opt/hubsys-tasks/migrate-sqlite-to-pg.php --yes ..."
  echo "  Studio (GUI):     http://192.168.100.50:8000"
else
  echo "  ✅ tasks-api:  127.0.0.1:$API_PORT  (Bearer auth — https://$API_DOMAIN)"
  echo "  ✅ tasks-ui:   127.0.0.1:$UI_PORT   (OAuth/Basic — https://$UI_DOMAIN)"
  echo "  ✅ DB:         SQLite ($DB_PATH)"
  echo ""
  echo "  Klucz API dla agentów:  TASKS_DB=$DB_PATH /usr/local/bin/tasks key create <agent>"
  echo "  Audit:                 TASKS_DB=$DB_PATH /usr/local/bin/tasks audit"
  echo ""
  echo "  💡 Aby przejść na PostgreSQL/Supabase, uruchom:"
  echo "     bash provision.sh ... z SUPABASE_URL=... SUPABASE_USER=... SUPABASE_PASSWORD=..."
fi