# 𝕳 Hubsys Tasks

> **Ultra-fast, Agent-First Task Manager & Kanban for AI-Assisted Software Engineering Teams**  
> *CLI • WebUI • MCP • PostgreSQL • Single instance on CT200*

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Stack](https://img.shields.io/badge/Stack-React_18_%7C_PHP_8.3_%7C_Caddy-6366f1)](#architecture)

---

## 🌟 Highlights

- 🤖 **AI-Agent Ready**: Built from the ground up for seamless coordination of parallel AI coding agents (Claude, Cursor, Antigravity, Aider, OpenCode, Junie) with strict task lifecycle tracking (`TODO` → `IN_PROGRESS` → `DONE` / `BLOCKED`).
- ⚡ **Zero-Lag & Minimal Footprint**: Single-file PHP API router delivering sub-millisecond response times paired with a snappy React 18 + Tailwind Kanban board.
- 🔄 **Bidirectional CLI ↔ WebUI Sync**: Any action taken in your terminal (`tasks add "..."`, `tasks done <ID>`) is instantly mirrored on the Kanban board and vice versa.
- 🔌 **Model Context Protocol (MCP)**: First-class MCP toolset for Claude Desktop, Cursor, and agent sidecars.
- 🗄️ **Single Source of Truth**: One PostgreSQL instance on CT200 (`192.168.100.50:5433`) serves the CLI, the WebUI and the MCP server.
- 🛡️ **Flexible Security**: Supports Bearer API keys (`htk_...`), OAuth 2.0 / IdP authentication, or open homelab mode.

---

## 📐 Architecture

```
                      ┌────────────────────────────────────────┐
                      │            DEVELOPER / AI              │
                      │  (Terminal, Cursor, Claude, WebUI)     │
                      └──────────────────┬─────────────────────┘
                                         │
                 ┌───────────────────────┴───────────────────────┐
                 │                                               │
                 ▼                                               ▼
      ┌─────────────────────┐                         ┌─────────────────────┐
      │   CLI Client (PHP)  │                         │   Kanban UI (React) │
      │     `bin/tasks`     │                         │   `src/` (Vite SPA) │
      └──────────┬──────────┘                         └──────────┬──────────┘
                 │                                               │
                 │ Direct / Local                                │ HTTP / REST (/api)
                 ▼                                               ▼
      ┌─────────────────────────────────────────────────────────────────────┐
      │                      CADDY REVERSE PROXY                            │
      │              (Static file serving + /api routing)                   │
      └──────────────────────────────────┬──────────────────────────────────┘
                                         │
                                         ▼
      ┌─────────────────────────────────────────────────────────────────────┐
      │                    PHP API ROUTER (Backend)                         │
      │                  `api/api_router.php.template`                      │
      └──────────────────────────────────┬──────────────────────────────────┘
                                         │
                        ┌─────────────────┴─────────────────┐
                        ▼                                   ▼
             ┌─────────────────────┐             ┌─────────────────────┐
             │     PostgreSQL      │             │       SQLite        │
             │  (CT200 — jedyna    │             │  (tylko testy CLI)  │
             │     instancja)      │             │                    │
             └─────────────────────┘             └─────────────────────┘

```

---

## 🏠 Jedna instancja (CT200)

Hubsys Tasks działa jako **jedna instancja** na CT200 (`192.168.100.50`):

| Element | Gdzie |
| :--- | :--- |
| REST API (PHP router) | `https://tasks.hub.lan/api` — usługa `tasks-api` na porcie 8091 |
| WebUI (React + Vite) | `https://tasks.hub.lan` — pliki statyczne serwowane przez Caddy |
| PostgreSQL | `supabase-db` na CT200, port 5433 (kontener) / 5432 (pooler) |
| CLI i MCP | łączą się wprost z tą bazą przez `~/.config/tasks/config.php` |

Nie ma lokalnych kopii bazy ani drugiego API — CLI, MCP i przeglądarka widzą te same
zadania. Szczegóły: `docs/` oraz `deploy/`.

### Release na GitHubie

Release powstaje automatycznie po wypchnięciu taga `v*` (workflow `Release` buduje
WebUI i pakuje bundle homelab `hubsys-tasks-v<wersja>.tar.gz`).

Jeśli w repo nie są włączone Actions (**Settings → Actions → General → Enable
Actions**), release można odpalić ręcznie: zakładka **Actions → Release → Run
workflow**, pole `tag` = np. `v1.1.3`.

```sh
tar -xzf hubsys-tasks-v1.1.3.tar.gz
cd tasks-ui && sudo bash provision.sh
```

### Kopia zapasowa

`tasks-pg-backup.timer` na CT200 zapisuje pełny dump PostgreSQL w
`/var/backups/tasks-pg` (rotacja 30 plików). Druga kopia powstaje na hoście, który
udostępnia `lerd-rustfs`: cykliczny `tasks-pg-backup-sync.timer` pobiera dump przez
SSH i wysyła go do bucketu S3 `tasks-pg-backups`. Upload do S3 jest best-effort —
kopia lokalna powstaje niezależnie od jego dostępności.

## 🚀 Quickstart

Hubsys Tasks runs as a **single instance on CT200** (`192.168.100.50`):

```bash
# 1. Clone repository
git clone https://github.com/HubsysPL/hubsys-tasks-ui.git
cd hubsys-tasks-ui

# 2. Point the CLI at the CT200 database (single source of truth)
mkdir -p ~/.config/tasks
cat > ~/.config/tasks/config.php <<'PHP'
<?php
putenv('TASKS_DB_PG_DSN=pgsql:host=192.168.100.50;port=5433;dbname=postgres');
putenv('TASKS_DB_PG_USER=postgres');
putenv('TASKS_DB_PG_PASSWORD=<password>');
PHP

# 3. Verify
./bin/tasks list
```

The WebUI is served by Caddy on CT200 at `https://tasks.hub.lan`, the REST API at `https://tasks.hub.lan/api`.

---

## 💻 CLI Installation & Usage

The `tasks` CLI is a single, zero-dependency executable script.

### 1. Install CLI locally
```bash
# Make executable and symlink to your PATH:
chmod +x bin/tasks
sudo ln -sf "$(pwd)/bin/tasks" /usr/local/bin/tasks

# Verify installation
tasks help
```

### 2. Common CLI Commands

| Command | Description | Example |
| :--- | :--- | :--- |
| `tasks list` | List active tasks across projects | `tasks list --status=TODO,IN_PROGRESS` |
| `tasks add "Title"` | Create a new task (auto-detects project prefix) | `tasks add "Fix auth cookie header"` |
| `tasks start <ID>` | Mark task as `IN_PROGRESS` | `tasks start INF-19` |
| `tasks note <ID> "..."`| Add a breadcrumb / decision log to a task | `tasks note INF-19 "Deployed to CT200"` |
| `tasks done <ID> "..."`| Mark task as completed with a summary | `tasks done INF-19 "Published to GitHub"` |
| `tasks block <ID> "..."`| Mark task as blocked with reason | `tasks block INF-19 "Waiting for DNS"` |
| `tasks subtask <ID> "..."`| Create a subtask linked to parent | `tasks subtask INF-19 "Write unit tests"` |
| `tasks key create <agent>`| Generate a new API token for an AI agent | `tasks key create antigravity` |
| `tasks update` | Self-update CLI binary & template to latest release | `tasks update` (or `tasks update --check`) |
| `tasks version` | Show CLI version, PHP runtime & DB dialect | `tasks version` |
| `tasks rpc <method> [args]` | Call mRPC management method directly | `tasks rpc system.version` |

---

## ⚡ Self-Update & mRPC (Micro-RPC)

Hubsys Tasks comes equipped with a lightweight management protocol (**mRPC**) and self-update engine:

### 1. CLI Self-Update
Upgrade your local installation seamlessly:
```bash
# Check if an update is available:
tasks update --check

# Perform atomic self-update:
tasks update
```

### 2. JSON-RPC 2.0 Management API (`POST /api/rpc`)
Remotely query telemetry or trigger backups from scripts and CI/CD pipelines:
```bash
# Query system telemetry
curl -X POST http://localhost:8080/api/rpc \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer htk_your_key" \
  -d '{"jsonrpc":"2.0","id":1,"method":"system.version"}'

# Export complete tasks backup
curl -X POST http://localhost:8080/api/rpc \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer htk_your_key" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tasks.export"}'
```

---

## 🤖 AI Agent Workflow (`AGENTS.md`)

When running AI coding assistants (Claude Code, Antigravity, Cursor Composer, Aider), place this rule in your workspace `AGENTS.md` or system prompt:

```markdown
### Task tracking is mandatory
1. Session start: `tasks list` to load board state.
2. New work: `tasks add "title"` BEFORE starting; use returned ID.
3. While working: `tasks note <ID> "..."` for decisions, commands, blockers.
4. Done: `tasks done <ID> "summary"`.
5. Blocked: `tasks block <ID> "reason"`.
```

---

## ⚙️ Configuration & Environment

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `8091` | Port the PHP API router listens on (behind Caddy) |
| `TASKS_DB` | *(unset)* | Path to a SQLite file — only for throwaway CLI tests |
| `TASKS_DB_PG_DSN` | *(unset)* | PostgreSQL PDO DSN (CT200: `pgsql:host=192.168.100.50;port=5433;dbname=postgres`) |
| `TASKS_ATTACHMENTS_DIR` | `/var/lib/tasks-api/attachments` | Writable directory for task attachments |
| `TASKS_DB_PG_USER`| *(empty)* | PostgreSQL user |
| `TASKS_DB_PG_PASSWORD` | *(empty)* | PostgreSQL password |
| `TASKS_AUTH_DISABLED` | `false` | Set to `true` to disable auth gate for local homelabs |
| `TASKS_BOT_WEBHOOK_SECRET` | *(empty)* | Shared secret for Matrix/Flow bot event notifications |

---

## 🛠️ Local Development

```bash
# Install frontend dependencies
npm install

# Build the WebUI bundle
npm run build

# Point the CLI at the CT200 instance (no local copies!)
./bin/tasks list
```

> There is no second local instance: the CLI, the MCP server and the WebUI all talk to the PostgreSQL on CT200.

---

## 📄 License

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for more information.
