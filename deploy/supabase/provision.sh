#!/usr/bin/env bash
# Hubsys Tasks + Supabase (self-hosted) — provision na Debian 12 LXC
# Wymagania LXC: Debian 12, 4GB+ RAM, 4 cores, 40GB SSD
# Adres: 192.168.100.50 (homelab)
set -euo pipefail

# ---- Konfiguracja ----
LXC_HOST="192.168.100.50"
UI_DOMAIN="${1:-tasks.hub.lan}"
API_DOMAIN="${2:-api.tasks.hub.lan}"
API_HOST="127.0.0.1"
UI_PORT="8090"
API_PORT="8091"
TASKS_BIN="/usr/local/bin/tasks"
TASKS_TEMPLATE_DIR="/usr/local/share/tasks"
DB_DIR="/opt/hubsys-tasks/.hubsys-tasks"
DB_PATH="${TASKS_DB_PATH:-$DB_DIR/tasks.db}"
SUPABASE_DIR="/opt/supabase"
SUPABASE_DOMAIN="$LXC_HOST"   # IP LXC; użyj hosta bez DNS (dla testów)
SUPABASE_PORT="8000"

UI_BASIC_USER="${HUBSYS_TASKS_UI_USER:-admin}"
UI_BASIC_PASS="${HUBSYS_TASKS_UI_PASSWORD:-}"

echo "==> [1/8] Instalacja pakietów (apt)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y \
  php-cli php-pgsql php-sqlite3 php-mbstring php-xml \
  curl ca-certificates unzip git \
  nodejs npm \
  python3 python3-pip python3-venv \
  caddy \
  nano mc \
  jq openssl

echo "==> [2/8] Docker + docker compose"
if ! command -v docker >/dev/null; then
  # Debian 13 ma docker.io w repo, użyj go zamiast skryptu (który instaluje z testing)
  apt-get install -y docker.io
  systemctl enable --now docker
fi
# Debian 13 nie ma docker-compose-plugin, tylko docker-compose (standalone)
if ! command -v docker-compose >/dev/null; then
  apt-get install -y docker-compose
fi

echo "==> [3/8] Supabase self-hosted"
if [ ! -d "$SUPABASE_DIR" ]; then
  mkdir -p "$SUPABASE_DIR"
  cd "$SUPABASE_DIR"
  # Sparse checkout docker/ z najnowszej wersji self-hosted
  git clone --filter=blob:none --no-checkout --depth=1 --branch master https://github.com/supabase/supabase.git
  cd supabase
  git sparse-checkout init --cone
  git sparse-checkout set docker
  git checkout
  cp -rf docker/. "$SUPABASE_DIR/"
  rm -rf "$SUPABASE_DIR/supabase"
  cd "$SUPABASE_DIR"
  printf 'ref=master\n' > .supabase-version
  echo "  ✓ Supabase stack pobrany"
else
  cd "$SUPABASE_DIR"
  echo "  ⚠ Supabase już istnieje w $SUPABASE_DIR (pominąłem pobieranie)"
fi

if [ ! -f "$SUPABASE_DIR/.env" ]; then
  cd "$SUPABASE_DIR"
  echo "  Generuję klucze i hasła..."
  cp .env.example .env
  sh utils/generate-keys.sh 2>/dev/null || echo "    warn: generate-keys.sh nie istnieje - klucze w .env są domyślne (ZMIEŃ PRZED PRODUKCJĄ!)"
  if [ -f utils/add-new-auth-keys.sh ]; then
    sh utils/add-new-auth-keys.sh || true
  fi
  # Ustaw URL-e i hasło dashboardu
  sed -i "s|^SUPABASE_PUBLIC_URL=.*|SUPABASE_PUBLIC_URL=http://${SUPABASE_DOMAIN}:${SUPABASE_PORT}|" .env
  sed -i "s|^API_EXTERNAL_URL=.*|API_EXTERNAL_URL=http://${SUPABASE_DOMAIN}:${SUPABASE_PORT}|" .env
  sed -i "s|^SITE_URL=.*|SITE_URL=http://${SUPABASE_DOMAIN}:${UI_PORT}|" .env
  sed -i "s|^DASHBOARD_USERNAME=.*|DASHBOARD_USERNAME=${UI_BASIC_USER}|" .env
  sed -i "s|^DASHBOARD_PASSWORD=.*|DASHBOARD_PASSWORD=${UI_BASIC_PASS}|" .env
  echo "  ✓ .env wygenerowane"
fi

echo "==> [4/8] Tasks CLI + template"
mkdir -p "$TASKS_TEMPLATE_DIR" "$DB_DIR" /opt/hubsys-tasks/tasks-ui
install -m 0755 /opt/hubsys-tasks/tasks "$TASKS_BIN" 2>/dev/null || true
install -m 0755 /opt/hubsys-tasks/tasks-pg "$TASKS_BIN-pg" 2>/dev/null || true
install -m 0644 /opt/hubsys-tasks/api_router.php.template "$TASKS_TEMPLATE_DIR/" 2>/dev/null || true

echo "==> [5/8] Pull Supabase images (może chwilę potrwać)"
cd "$SUPABASE_DIR"
docker compose pull 2>&1 | tail -5 || echo "    warn: docker compose pull nie powiódł się - sprawdź logi"

echo "==> [6/8] Start Supabase"
cd "$SUPABASE_DIR"
docker compose up -d 2>&1 | tail -10 || echo "    warn: docker compose up nie powiódł się - sprawdź logi"

echo "==> [7/8] Migracja SQLite → PostgreSQL"
# Wygeneruj connection params z .env
if [ -f "$SUPABASE_DIR/.env" ]; then
  PG_PASS=$(grep '^POSTGRES_PASSWORD=' "$SUPABASE_DIR/.env" | cut -d= -f2)
  PG_USER=$(grep '^POSTGRES_USER=' "$SUPABASE_DIR/.env" | cut -d= -f2 | head -1)
  PG_USER=${PG_USER:-postgres}
  echo "  PG user: $PG_USER"
  echo "  PG pass: ${PG_PASS:0:4}... (długość: ${#PG_PASS})"
  echo ""
  echo "  >>> URUCHOM MIGRACJĘ RECZNIE <<<"
  echo "  /opt/hubsys-tasks/migrate-sqlite-to-pg.php --yes \\"
  echo "    --dsn=\"pgsql:host=127.0.0.1;port=5432;dbname=postgres\" \\"
  echo "    --user=\"$PG_USER\" \\"
  echo "    --pass=\"$PG_PASS\" \\"
  echo "    --sqlite=\"$DB_PATH\""
  echo ""
fi

echo "==> [8/8] tasks-api systemd service (PostgreSQL)"
cat > /etc/systemd/system/tasks-api.service <<EOF
[Unit]
Description=Hubsys Tasks REST API (PHP/PostgreSQL)
After=network.target docker.service
Wants=docker.service

[Service]
Type=simple
Environment=TASKS_DB_PG_DSN=pgsql:host=127.0.0.1;port=5432;dbname=postgres
Environment=TASKS_DB_PG_USER=$PG_USER
Environment=TASKS_DB_PG_PASSWORD=$PG_PASS
EnvironmentFile=-/opt/supabase/.env
ExecStart=/usr/local/bin/tasks api --port=$API_PORT --host=$API_HOST
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now tasks-api

echo ""
echo "================================================"
echo "  ✅ DEPLOY ZAKOŃCZONY"
echo "================================================"
echo ""
echo "  Supabase Studio : http://${SUPABASE_DOMAIN}:8000  (login: DASHBOARD_USERNAME/PASSWORD z /opt/supabase/.env)"
echo "  Postgres        : 127.0.0.1:5432  (user: $PG_USER, pass: \$POSTGRES_PASSWORD)"
echo "  Tasks CLI       : TASKS_DB_PG_DSN=\"pgsql:host=127.0.0.1;port=5432;dbname=postgres\" /usr/local/bin/tasks-pg list"
echo "  Tasks API       : 127.0.0.1:${API_PORT}  (Bearer: /usr/local/bin/tasks-pg key create <agent>)"
echo "  Tasks UI        : /opt/hubsys-tasks/tasks-ui (osobny deploy)"
echo ""
echo "  NASTĘPNE KROKI:"
echo "  1. Poczekaj aż Supabase wystartuje (docker compose ps w /opt/supabase)"
echo "  2. Uruchom migrację SQLite→PG (komenda powyżej)"
echo "  3. Przetestuj: /usr/local/bin/tasks-pg list"
echo "  4. Deploy tasks-ui + Caddy (osobny provision.sh w tasks-ui/deploy/)"
echo ""
