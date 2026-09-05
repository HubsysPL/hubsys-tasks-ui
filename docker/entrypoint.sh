#!/bin/bash
set -e

# Data directory & SQLite setup
DATA_DIR="${DATA_DIR:-/data}"
mkdir -p "$DATA_DIR"
TASKS_DB="${TASKS_DB:-$DATA_DIR/tasks.db}"
export TASKS_DB

# Render template to temporary runtime router
TMP_ROUTER=$(mktemp /tmp/tasks_api_XXXXXX.php)
sed "s|{{DB_PATH}}|$TASKS_DB|g" /usr/local/share/tasks/api_router.php.template > "$TMP_ROUTER"

# Start PHP built-in API router on background port 8091
echo "🚀 Starting Tasks API Router (PHP) on 127.0.0.1:8091..."
php -S 127.0.0.1:8091 "$TMP_ROUTER" &
PHP_PID=$!

# Trap signals to cleanly shutdown PHP and Caddy
cleanup() {
    echo "Shutting down..."
    kill -TERM "$PHP_PID" 2>/dev/null || true
    rm -f "$TMP_ROUTER"
    exit 0
}
trap cleanup SIGINT SIGTERM

# Start Caddy reverse proxy & static file server
echo "🌐 Starting Tasks WebUI & Caddy Proxy on port 8080..."
caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
