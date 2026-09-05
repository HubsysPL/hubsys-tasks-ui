# Multi-stage build for Hubsys Tasks (Frontend + PHP API Router + Caddy)

# ---- Stage 1: Build Frontend (Vite) ----
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install

COPY . .
RUN npm run build

# ---- Stage 2: Production Runtime ----
FROM alpine:3.20

WORKDIR /app

# Install PHP 8.3 with required extensions, Caddy, bash, curl, sqlite
RUN apk add --no-cache \
    caddy \
    bash \
    curl \
    sqlite \
    php83 \
    php83-cli \
    php83-pdo \
    php83-pdo_sqlite \
    php83-pdo_pgsql \
    php83-sqlite3 \
    php83-pgsql \
    php83-curl \
    php83-mbstring \
    php83-json \
    php83-openssl \
    php83-session \
    php83-ctype \
    && ln -sf /usr/bin/php83 /usr/bin/php \
    && mkdir -p /data /app/dist /etc/caddy /usr/local/share/tasks /usr/local/bin

# Copy built frontend from Stage 1
COPY --from=builder /app/dist /app/dist

# Copy API Router template & CLI
COPY api/api_router.php.template /usr/local/share/tasks/api_router.php.template
COPY bin/tasks /usr/local/bin/tasks
RUN chmod +x /usr/local/bin/tasks

# Copy Caddyfile and entrypoint
COPY docker/Caddyfile /etc/caddy/Caddyfile
COPY docker/entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

ENV PORT=8080
ENV TASKS_DB=/data/tasks.db
ENV TASKS_AUTH_DISABLED=false

VOLUME ["/data"]
EXPOSE 8080

HEALTHCHECK --interval=20s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -fs http://localhost:8080/api/health || exit 1

ENTRYPOINT ["/app/entrypoint.sh"]
