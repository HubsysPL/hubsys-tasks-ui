#!/bin/sh
set -eu

cd /app

# Ensure writable Laravel runtime directories exist (including mounted storage/app volume)
mkdir -p \
    /app/storage/app/private \
    /app/storage/app/public \
    /app/storage/framework/cache/data \
    /app/storage/framework/sessions \
    /app/storage/framework/views \
    /app/storage/logs \
    /app/bootstrap/cache

# Resolve APP_KEY safely:
# - In SaaS mode (APP_MODE=saas), APP_KEY must be provided explicitly via environment.
# - In self-hosted mode, generate and persist one in storage/app/.app_key if omitted.
if [ -z "${APP_KEY:-}" ]; then
    if [ "${APP_MODE:-selfhosted}" = "saas" ]; then
        echo "[entrypoint] ERROR: APP_KEY must be set explicitly when APP_MODE=saas." >&2
        exit 1
    fi

    KEY_FILE="/app/storage/app/.app_key"
    if [ -f "$KEY_FILE" ] && [ -s "$KEY_FILE" ]; then
        APP_KEY="$(cat "$KEY_FILE")"
        export APP_KEY
        echo "[entrypoint] WARN: Loaded persisted APP_KEY from ${KEY_FILE}. Set APP_KEY in environment for production." >&2
    else
        APP_KEY="base64:$(php -r 'echo base64_encode(random_bytes(32));')"
        export APP_KEY
        if (umask 077 && printf '%s' "$APP_KEY" > "$KEY_FILE") 2>/dev/null; then
            echo "[entrypoint] WARN: Generated and persisted APP_KEY in ${KEY_FILE}. Set APP_KEY explicitly in your environment." >&2
        else
            echo "[entrypoint] WARN: Generated ephemeral APP_KEY (sessions will reset on restart). Set APP_KEY explicitly in your environment." >&2
        fi
    fi
fi

# Prepare SQLite database file or wait for network database readiness
DB_CONN="${DB_CONNECTION:-sqlite}"
if [ "$DB_CONN" = "sqlite" ]; then
    SQLITE_PATH="${DB_DATABASE:-/app/storage/app/database.sqlite}"
    if [ "$SQLITE_PATH" != ":memory:" ]; then
        mkdir -p "$(dirname "$SQLITE_PATH")"
        if [ ! -f "$SQLITE_PATH" ]; then
            touch "$SQLITE_PATH"
        fi
        export DB_DATABASE="$SQLITE_PATH"
    fi
elif [ "$DB_CONN" = "pgsql" ] || [ "$DB_CONN" = "mysql" ] || [ "$DB_CONN" = "mariadb" ]; then
    DB_WAIT_TIMEOUT="${DB_WAIT_TIMEOUT:-30}"
    echo "[entrypoint] Waiting for ${DB_CONN} database (${DB_HOST:-127.0.0.1}:${DB_PORT:-5432})..."
    i=0
    while [ "$i" -lt "$DB_WAIT_TIMEOUT" ]; do
        if php -r '
            $conn = getenv("DB_CONNECTION") ?: "pgsql";
            $host = getenv("DB_HOST") ?: "127.0.0.1";
            $port = getenv("DB_PORT") ?: ($conn === "pgsql" ? "5432" : "3306");
            $db   = getenv("DB_DATABASE") ?: "tasks";
            $user = getenv("DB_USERNAME") ?: "postgres";
            $pass = getenv("DB_PASSWORD") ?: "";
            $driver = $conn === "mariadb" ? "mysql" : $conn;
            $dsn = "{$driver}:host={$host};port={$port};dbname={$db}";
            try {
                new PDO($dsn, $user, $pass, [PDO::ATTR_TIMEOUT => 2]);
                exit(0);
            } catch (Throwable $e) {
                exit(1);
            }
        '; then
            echo "[entrypoint] Database is ready."
            break
        fi
        i=$((i + 1))
        sleep 1
    done

    if [ "$i" -ge "$DB_WAIT_TIMEOUT" ]; then
        echo "[entrypoint] ERROR: Timed out after ${DB_WAIT_TIMEOUT}s waiting for ${DB_CONN} database." >&2
        exit 1
    fi
fi

# Run database migrations when enabled (default: true; disable for dedicated queue workers)
if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
    echo "[entrypoint] Running database migrations..."
    php artisan migrate --force --no-interaction
fi

# Rebuild runtime caches for current container environment variables
if [ "${OPTIMIZE_ON_BOOT:-true}" = "true" ]; then
    php artisan config:cache --no-interaction
    php artisan view:cache --no-interaction
    # Route caching may be skipped if web.php contains closure routes
    if ! php artisan route:cache --no-interaction 2>/dev/null; then
        php artisan route:clear --no-interaction >/dev/null 2>&1 || true
    fi
fi

# Allow overriding container command (e.g. queue worker or artisan CLI)
if [ "$#" -gt 0 ]; then
    exec "$@"
fi

exec frankenphp run --config /etc/caddy/Caddyfile --adapter caddyfile
