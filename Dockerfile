# syntax=docker/dockerfile:1.7

# ==============================================================================
# Stage 1: Frontend SPA build (React 18 + Vite + Tailwind CSS)
# ==============================================================================
FROM docker.io/library/node:22-alpine AS frontend-builder

WORKDIR /frontend

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund --legacy-peer-deps

COPY index.html postcss.config.js tailwind.config.js tsconfig.json tsconfig.node.json vite.config.ts ./
COPY public ./public
COPY src ./src

RUN npm run build


# ==============================================================================
# Stage 2: Shared FrankenPHP 8.5 Alpine base (minimal runtime, Trivy-clean)
# ==============================================================================
FROM docker.io/dunglas/frankenphp:php8.5-alpine AS php-base

ARG TZ=UTC
ENV TZ=${TZ}

COPY --from=ghcr.io/mlocati/php-extension-installer:2 /usr/bin/install-php-extensions /usr/local/bin/

RUN apk update \
    && apk upgrade --no-cache \
    && apk add --no-cache ca-certificates tzdata \
    && install-php-extensions \
        pdo_pgsql \
        intl \
        bcmath \
        zip \
        redis \
        pcntl \
    && rm -f /usr/local/bin/install-php-extensions \
    && rm -rf /var/cache/apk/* /tmp/*


# ==============================================================================
# Stage 3: Backend production dependencies (Laravel 13 + Composer)
# ==============================================================================
FROM php-base AS backend-builder

ENV COMPOSER_ALLOW_SUPERUSER=1 \
    COMPOSER_NO_INTERACTION=1

COPY --from=docker.io/library/composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /app

COPY backend/composer.json backend/composer.lock ./

RUN composer install \
        --no-dev \
        --no-interaction \
        --no-scripts \
        --no-autoloader \
        --prefer-dist

COPY backend/ ./

RUN mkdir -p \
        storage/app/private \
        storage/app/public \
        storage/framework/cache/data \
        storage/framework/sessions \
        storage/framework/views \
        storage/logs \
        bootstrap/cache \
    && composer dump-autoload --no-dev --optimize --classmap-authoritative \
    && APP_KEY=base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= php artisan package:discover --ansi \
    && rm -rf \
        tests \
        storage/logs/* \
        storage/framework/cache/data/* \
        storage/framework/sessions/* \
        storage/framework/views/* \
        database/*.sqlite \
        database/*.sqlite-* \
        bootstrap/cache/config.php \
        bootstrap/cache/routes-v7.php \
        .env \
        .env.*


# ==============================================================================
# Stage 4: Production runtime image (non-root www-data, port 8080)
# ==============================================================================
FROM php-base AS runtime

LABEL org.opencontainers.image.title="Hubsys Tasks" \
      org.opencontainers.image.description="Open-Core project & task management (Laravel 13 API + React SPA)" \
      org.opencontainers.image.url="https://tasks.hubsys.pl" \
      org.opencontainers.image.source="https://github.com/HubsysPL/hubsys-tasks-ui" \
      org.opencontainers.image.licenses="MIT"

ENV PORT=8080 \
    APP_ENV=production \
    APP_DEBUG=false \
    APP_MODE=selfhosted \
    LOG_CHANNEL=stderr \
    XDG_CONFIG_HOME=/config \
    XDG_DATA_HOME=/data

WORKDIR /app

COPY deploy/docker/php.ini /usr/local/etc/php/conf.d/99-hubsys-tasks.ini
COPY deploy/docker/Caddyfile /etc/caddy/Caddyfile
COPY --chmod=0755 deploy/docker/entrypoint.sh /usr/local/bin/entrypoint.sh

COPY --from=backend-builder --chown=www-data:www-data /app /app
COPY --from=frontend-builder --chown=www-data:www-data /frontend/dist /srv/frontend

RUN mkdir -p \
        /app/storage/app/private \
        /app/storage/app/public \
        /app/storage/framework/cache/data \
        /app/storage/framework/sessions \
        /app/storage/framework/views \
        /app/storage/logs \
        /app/bootstrap/cache \
        /config/caddy \
        /data/caddy \
    && chown -R www-data:www-data /app/storage /app/bootstrap/cache /config /data \
    && chmod -R ug+rwX /app/storage /app/bootstrap/cache /config /data

USER www-data

VOLUME ["/app/storage/app"]

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8080/api/health >/dev/null || exit 1

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
