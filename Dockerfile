# Multi-stage build: build frontend, serwuj z express

# ---- Stage 1: Build frontendu (Vite) ----
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --legacy-peer-deps || npm install

COPY . .
RUN npm run build

# ---- Stage 2: Runtime (Express + static) ----
FROM node:22-alpine AS runtime

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080
# Ścieżka do SQLite — domyślnie /data/tasks.db (volume mount z hosta)
ENV HUBSYS_TASKS_DB=/data/tasks.db

RUN apk add --no-cache python3 make g++ \
    && rm -rf /var/cache/apk/*

COPY package.json package-lock.json* ./
RUN npm install --omit=dev --legacy-peer-deps || npm install --omit=dev

COPY --from=builder /app/dist ./dist
COPY server ./server

RUN mkdir -p /data

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://localhost:8080/api/health > /dev/null || exit 1

CMD ["node", "server/index.js"]
