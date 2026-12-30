# Hubsys Tasks

**Open-source, agent-first task manager and Kanban workspace for software engineering teams.**

Built with a modular **Laravel 13 API (PHP 8.5)** backend, a **React 18 + Vite + Tailwind CSS** frontend, a zero-dependency **CLI**, and a native **Model Context Protocol (MCP)** server for AI coding agents.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Backend](https://img.shields.io/badge/Backend-Laravel_13_%7C_PHP_8.5-FF2D20)](#architecture)
[![Frontend](https://img.shields.io/badge/Frontend-React_18_%7C_Vite_%7C_Tailwind-38BDF8)](#architecture)
[![Docker](https://img.shields.io/badge/Container-GHCR-2496ED)](#quickstart-docker-compose)

---

## Why Hubsys Tasks

- **Open-Core & Self-Hostable (MIT):** Run the complete application on your own infrastructure with a single container image (`ghcr.io/hubsyspl/hubsys-tasks:latest`) and PostgreSQL 16 or SQLite, or use the managed multi-tenant cloud at [tasks.hubsys.pl](https://tasks.hubsys.pl).
- **Strict Multi-Tenancy:** Every resource is UUID-keyed and isolated per organization via the `X-Organization` header, global tenant scoping, and role-based policies (`owner`, `admin`, `member`, `viewer`).
- **Flexible Authentication:** Self-hosted deployments support any OIDC / OAuth 2.0 identity provider (Authentik, Authelia, Keycloak, Zitadel, Pocket ID), Google, GitHub, Facebook, optional Hubsys WDO, scoped API keys (`htk_*`), and an optional open mode (`TASKS_OPEN_MODE=true`) for local homelabs.
- **GDPR-Safe Client Portal:** Share read-only project boards with external clients via token links (`/share/{token}`) — tasks and progress are visible while internal team notes stay private.
- **Built for AI Coding Agents:** Native CLI (`bin/tasks`) and StdIO MCP server (`bin/tasks_mcp_server.py`) let agents like Claude Code, Cursor, Antigravity, and Aider read context, create tasks, log decisions, and close work without leaving the terminal.

---

## Open-Core Model: Self-Hosted (MIT) vs Cloud (SaaS)

| Feature | Self-Hosted (MIT — Free Forever) | Hubsys Tasks Cloud (`tasks.hubsys.pl`) |
| :--- | :--- | :--- |
| **License & Cost** | MIT License, free forever | Managed SaaS for teams & organizations |
| **Deployment** | Single Docker image (`ghcr.io/hubsyspl/hubsys-tasks:latest`) + `docker compose up -d` | Fully hosted & managed |
| **Deployment Mode** | `APP_MODE=selfhosted` | `APP_MODE=saas` |
| **Database** | PostgreSQL 16 or SQLite | Managed PostgreSQL with automated backups |
| **Authentication** | Generic OIDC / OAuth 2.0 (Authentik, Authelia, Keycloak, Zitadel, Pocket ID), Google, GitHub, Facebook, optional Hubsys WDO | Passwordless Hubsys WDO account (WDO-only) |
| **Local Homelab Open Mode** | Supported (`TASKS_OPEN_MODE=true`) | Disabled by design |
| **API Keys (`htk_*`)** | Scoped per organization (SHA-256 hashed) | Scoped per organization (SHA-256 hashed) |
| **Multi-Tenancy & RBAC** | Full (`owner` / `admin` / `member` / `viewer`) | Full (`owner` / `admin` / `member` / `viewer`) |
| **Client Portal (GDPR-Safe)** | Included | Included |
| **CLI & MCP Server** | Included | Included |
| **Backups, Updates & Support** | Self-managed | Automated backups, upgrades & support |

---

## Architecture

Hubsys Tasks v2 separates the modular REST API, the React SPA, and developer/agent tooling into clean layers:

```text
                      ┌────────────────────────────────────────┐
                      │         DEVELOPERS & AI AGENTS         │
                      │   WebUI  •  CLI  •  MCP  •  REST API   │
                      └───────────────────┬────────────────────┘
                                          │
          ┌───────────────────────────────┼───────────────────────────────┐
          │                               │                               │
          ▼                               ▼                               ▼
┌───────────────────┐           ┌───────────────────┐           ┌───────────────────┐
│  WebUI (React 18) │           │  REST API Clients │           │   CLI & MCP       │
│  src/ (Vite SPA)  │           │  Bearer htk_*     │           │   bin/tasks       │
│  Kanban + List    │           │  X-Organization   │           │   tasks_mcp_...py │
└─────────┬─────────┘           └─────────┬─────────┘           └─────────┬─────────┘
          │                               │                               │
          └───────────────┬───────────────┘                               │
                          │ HTTP / REST (/api/*)                          │
                          ▼                                               │
┌───────────────────────────────────────────────────┐                     │
│          Laravel 13 API (backend/, PHP 8.5)       │                     │
│  • Open-Core Auth (Socialite: OIDC/OAuth2/WDO)    │                     │
│  • Multi-Tenant Middleware (X-Organization)       │                     │
│  • UUID Models, Global Scopes & Role Policies     │                     │
│  • Attachments, Audit Log, GDPR-Safe Shares       │                     │
└─────────────────────────┬─────────────────────────┘                     │
                          │                                               │
                          └───────────────────────┬───────────────────────┘
                                                  ▼
                                ┌───────────────────────────────────┐
                                │    PostgreSQL 16  (or SQLite)     │
                                │     + Local / S3 Attachments      │
                                └───────────────────────────────────┘
```

### Repository Structure

- **`backend/`** — Modular Laravel 13 API (PHP 8.5): UUID migrations, multi-tenant global scoping (`BelongsToOrganization` + `ResolveOrganization`), role Policies (`owner`, `admin`, `member`, `viewer`), Socialite OAuth/OIDC/WDO authentication, `UserIdentity` account linking, and Pest 4 feature tests.
- **`src/`** — React 18 + TypeScript + Vite + Tailwind CSS SPA: Kanban board (`@dnd-kit`), List view, `OrganizationSwitcher`, dynamic `LoginGate`, modular `TaskModal` (Markdown descriptions, subtasks, links, notes, time tracking, drag-and-drop attachments), member/invitation manager, API key manager, and GDPR-safe Client Portal.
- **`bin/`** — Executable PHP CLI (`bin/tasks`) and Python StdIO MCP server (`bin/tasks_mcp_server.py`).
- **`deploy/`** — Container and deployment templates.

---

## Quickstart (Docker Compose)

Run a complete self-hosted stack with PostgreSQL 16 using Docker Compose:

```bash
# 1. Clone the repository
git clone https://github.com/HubsysPL/hubsys-tasks-ui.git
cd hubsys-tasks-ui

# 2. Create your environment file from the template
cp backend/.env.example .env

# 3. Generate an APP_KEY and configure your URL, DB password, and auth provider
#    Example key generation:
echo "APP_KEY=base64:$(openssl rand -base64 32)"
```

Edit `.env` to match your environment:

```dotenv
APP_ENV=production
APP_DEBUG=false
APP_URL=https://tasks.example.com
APP_KEY=base64:replace-with-generated-key

APP_MODE=selfhosted
# For quick local evaluation without an IdP, set TASKS_OPEN_MODE=true
TASKS_OPEN_MODE=false

DB_CONNECTION=pgsql
DB_HOST=postgres
DB_PORT=5432
DB_DATABASE=tasks
DB_USERNAME=tasks
DB_PASSWORD=change-me-strong-password

# Configure at least one auth provider (OIDC, Google, GitHub, Facebook, or WDO)
OIDC_LABEL="SSO"
OIDC_ISSUER=https://auth.example.com/application/o/tasks/
OIDC_CLIENT_ID=your-client-id
OIDC_CLIENT_SECRET=your-client-secret
OIDC_REDIRECT_URI="${APP_URL}/api/auth/callback/oidc"
```

Start the stack:

```bash
# 4. Start the containers (uses ghcr.io/hubsyspl/hubsys-tasks:latest or local build)
docker compose up -d

# Optional: enable Redis for sessions and cache
CACHE_STORE=redis SESSION_DRIVER=redis docker compose --profile redis up -d

# 5. Verify health (default host port: APP_PORT=8080)
curl -fsS http://localhost:8080/api/health
```

> **Tip:** To pull a pinned release image directly without building locally:
> ```bash
> docker pull ghcr.io/hubsyspl/hubsys-tasks:2.0.0
> ```

---

## Configuration & Environment Variables

All backend settings are documented in [`backend/.env.example`](backend/.env.example).

### Core & Open-Core Mode

| Variable | Default | Description |
| :--- | :--- | :--- |
| `APP_NAME` | `"Hubsys Tasks"` | Application display name |
| `APP_ENV` | `local` | Runtime environment (`local`, `production`) |
| `APP_KEY` | *(required)* | 32-byte Laravel encryption key (`base64:...`) |
| `APP_URL` | `http://localhost:8000` | Public base URL of your instance |
| `APP_MODE` | `selfhosted` | Deployment mode: `selfhosted` (MIT) or `saas` (WDO-only) |
| `TASKS_OPEN_MODE` | `false` | Bypass login gate for trusted local homelabs (ignored in `saas` mode) |
| `TASKS_DEFAULT_ORG_SLUG` | `default` | Slug of the default organization |
| `TASKS_FRONTEND_URL` | `/` | Frontend redirect target after OAuth callback |
| `TASKS_FIRST_USER_SUPERADMIN` | `true` | Promote the first registered user to superadmin (`selfhosted` only) |
| `TASKS_AUTO_CREATE_PERSONAL_ORG` | `true` | Automatically create a personal organization for new users |
| `TASKS_AUTO_JOIN_DEFAULT_ORG` | `false` | Automatically add new users to the default organization |
| `TASKS_ALLOWED_ORIGINS` | *(empty)* | Comma-separated allowed `Origin` values for cookie-authenticated mutations |
| `TASKS_ATTACHMENTS_DISK` | `local` | Laravel filesystem disk for task attachments (`local`, `s3`) |
| `TASKS_ATTACHMENT_MAX_KB` | `10240` | Maximum attachment upload size in KB |
| `APP_PORT` / `PORT` | `8080` | Published host port (`docker-compose.yml`) / internal container HTTP port |
| `RUN_MIGRATIONS` / `OPTIMIZE_ON_BOOT` | `true` / `true` | Container entrypoint flags to run `migrate --force` and warm Laravel caches on boot |
| `DB_WAIT_TIMEOUT` | `30` | Seconds the container entrypoint waits for PostgreSQL readiness before migrating |

### Database, Cache, Sessions & Object Storage

| Variable | Default | Description |
| :--- | :--- | :--- |
| `DB_CONNECTION` | `sqlite` | Database driver: `pgsql` (recommended for production) or `sqlite` |
| `DB_HOST` | `127.0.0.1` | PostgreSQL host |
| `DB_PORT` | `5432` | PostgreSQL port |
| `DB_DATABASE` | `tasks` | Database name (or SQLite file path) |
| `DB_USERNAME` | `postgres` | PostgreSQL user |
| `DB_PASSWORD` | *(empty)* | PostgreSQL password |
| `SESSION_DRIVER` | `database` | Session storage driver (`database`, `redis`, `file`) |
| `CACHE_STORE` | `database` | Cache backend (`database`, `redis`, `file`) |
| `QUEUE_CONNECTION` | `database` | Queue backend (`database`, `redis`, `sync`) |
| `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD` | `127.0.0.1` / `6379` / `null` | Optional Redis connection settings |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | *(empty)* | Credentials for S3 / Cloudflare R2 when `TASKS_ATTACHMENTS_DISK=s3` |
| `AWS_BUCKET` / `AWS_ENDPOINT` | *(empty)* | Target S3 / R2 bucket name and endpoint URL |
| `AWS_DEFAULT_REGION` / `AWS_USE_PATH_STYLE_ENDPOINT` | `auto` / `true` | S3 / R2 region and path-style endpoint flag |

### Authentication Providers

#### Generic OIDC / OAuth 2.0 (`APP_MODE=selfhosted`)

Works with Authentik, Authelia, Keycloak, Zitadel, Pocket ID, and any OIDC-compliant IdP. When `OIDC_ISSUER` is set, endpoints are auto-discovered via `.well-known/openid-configuration` (cached); you can also specify explicit endpoint URLs.

| Variable | Default | Description |
| :--- | :--- | :--- |
| `OIDC_LABEL` | `"SSO (OIDC)"` | Button label rendered in `LoginGate` |
| `OIDC_ISSUER` | *(empty)* | OIDC issuer base URL for discovery |
| `OIDC_CLIENT_ID` | *(empty)* | OIDC client ID |
| `OIDC_CLIENT_SECRET` | *(empty)* | OIDC client secret |
| `OIDC_REDIRECT_URI` | `${APP_URL}/api/auth/callback/oidc` | OAuth callback URL registered in your IdP |
| `OIDC_AUTHORIZE_URL` / `OIDC_TOKEN_URL` / `OIDC_USERINFO_URL` | *(empty)* | Optional manual endpoint overrides when discovery is unavailable |
| `OIDC_SCOPES` | `"openid profile email"` | Requested OAuth scopes |
| `OIDC_USE_PKCE` | `true` | Enable PKCE (`S256`) |
| `OIDC_VERIFY_SSL` | `true` | Verify TLS certificates when calling the IdP |

#### Social OAuth Providers (`APP_MODE=selfhosted`)

| Provider | Variables | Callback URI |
| :--- | :--- | :--- |
| **Google** | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | `${APP_URL}/api/auth/callback/google` |
| **GitHub** | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_REDIRECT_URI` | `${APP_URL}/api/auth/callback/github` |
| **Facebook** | `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET`, `FACEBOOK_REDIRECT_URI` | `${APP_URL}/api/auth/callback/facebook` |

#### Hubsys WDO (`APP_MODE=saas` required, `selfhosted` optional)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `WDO_CLIENT_ID` | *(empty)* | Hubsys WDO OAuth client ID |
| `WDO_CLIENT_SECRET` | *(empty)* | Hubsys WDO OAuth client secret |
| `WDO_REDIRECT_URI` | `${APP_URL}/api/auth/callback/wdo` | OAuth callback URL |
| `WDO_BASE_URI` | `https://wdo.hubsys.pl` | Public WDO URL used for browser redirects |
| `WDO_INTERNAL_URL` | `https://wdo.hubsys.pl` | Internal URL for server-to-server token exchange |
| `WDO_USER_ENDPOINT` | `/api/v1/user` | User profile endpoint path |
| `WDO_SCOPES` | `"profile.read hids.read"` | Requested WDO scopes |
| `WDO_USE_PKCE` | `false` | Enable PKCE for WDO flows |
| `WDO_VERIFY_SSL` | `true` | Verify TLS certificates |

> **Security guarantees:**
> - In `APP_MODE=saas`, only `wdo` is accepted (`403 provider_not_allowed` for all other providers) and `TASKS_OPEN_MODE` is ignored.
> - Account linking across providers matches by verified email or explicit link flow (`/api/auth/link/{provider}`), blocking unverified email takeover (`409 unverified_email_conflict`).

---

## API & Multi-Tenancy

All tenant endpoints under `/api/*` require either a browser session cookie (verified via `GET /api/auth/me`) or an organization-scoped API key (`Authorization: Bearer htk_...`):

```bash
# List tasks in a specific organization
curl -fsS https://tasks.example.com/api/tasks \
  -H "Authorization: Bearer htk_your_api_key" \
  -H "X-Organization: acme-engineering"
```

- **Organization Scoping:** Pass `X-Organization: <slug-or-uuid>` on requests. API keys are permanently bound to a single organization; spoofing a different `X-Organization` returns `403 organization_mismatch`.
- **Role-Based Access Control:** `owner` and `admin` manage organizations, members, invitations, API keys, and project shares; `member` creates and updates tasks, notes, time entries, and attachments; `viewer` has strict read-only access.
- **GDPR-Safe Client Portal:** `GET /api/public/project/{token}` serves project metadata and task progress without exposing internal notes or private member data.

---

## CLI, MCP Server & AI Agent Workflow

### CLI (`bin/tasks`)

Install the standalone PHP CLI locally:

```bash
chmod +x bin/tasks
sudo ln -sf "$(pwd)/bin/tasks" /usr/local/bin/tasks

tasks help
```

Configure the CLI via environment variables or `~/.config/tasks/config.php`:

```php
<?php
// PostgreSQL (recommended for shared team instances)
putenv('TASKS_DB_PG_DSN=pgsql:host=db.example.com;port=5432;dbname=tasks');
putenv('TASKS_DB_PG_USER=tasks');
putenv('TASKS_DB_PG_PASSWORD=change-me');

// Or SQLite for local standalone usage:
// putenv('TASKS_DB=/path/to/tasks.db');
```

Common CLI commands:

| Command | Description | Example |
| :--- | :--- | :--- |
| `tasks context` | Session snapshot (`IN_PROGRESS`, `BLOCKED`, stats) | `tasks context` |
| `tasks list` | List tasks with filters | `tasks list --status=TODO,IN_PROGRESS` |
| `tasks board` | Terminal Kanban view | `tasks board` |
| `tasks add "Title"` | Create a task (auto-detects project prefix) | `tasks add "Add OIDC discovery cache" --project=tasks` |
| `tasks show <ID>` | Inspect task details, assignees, and notes | `tasks show TAS-12` |
| `tasks start <ID>` | Move task to `IN_PROGRESS` | `tasks start TAS-12` |
| `tasks note <ID> "..."` | Append a timestamped breadcrumb or decision note | `tasks note TAS-12 "Added PKCE S256 test"` |
| `tasks review <ID>` | Move task to `REVIEW` | `tasks review TAS-12` |
| `tasks block <ID> "..."` | Mark task as `BLOCKED` with reason | `tasks block TAS-12 "Waiting for IdP metadata"` |
| `tasks done <ID> "..."` | Mark task as `DONE` with resolution summary | `tasks done TAS-12 "Merged and verified"` |
| `tasks subtask <ID> "..."` | Create a subtask linked to a parent task | `tasks subtask TAS-12 "Write Pest test"` |
| `tasks assign <ID> <member>` | Assign a team member to a task | `tasks assign TAS-12 alice` |
| `tasks key create <agent>` | Generate a scoped `htk_*` API key | `tasks key create claude-code` |
| `tasks stats` | Show task metrics across projects | `tasks stats` |

### MCP Server (`bin/tasks_mcp_server.py`)

Expose Hubsys Tasks directly to MCP-compatible AI coding tools (Claude Code, Claude Desktop, Cursor, Antigravity, Aider, etc.) over StdIO.

Add to your `~/.mcp.json` or `.vscode/mcp.json`:

```json
{
  "mcpServers": {
    "tasks": {
      "command": "python3",
      "args": ["/absolute/path/to/hubsys-tasks-ui/bin/tasks_mcp_server.py"],
      "env": {
        "TASKS_BIN": "/usr/local/bin/tasks",
        "TASKS_AGENT_NAME": "mcp:claude-code"
      }
    }
  }
}
```

Exposed MCP tools:

| Tool | Purpose |
| :--- | :--- |
| `tasks_context` | Load active `IN_PROGRESS` / `BLOCKED` tasks and daily stats at session start |
| `tasks_list` | Filter tasks by `project`, `status`, `priority`, or free-text `q` |
| `tasks_show` | Read full task details, tags, branch, assignees, and notes history |
| `tasks_add` | Create a new task and receive its generated key (e.g. `TAS-13`) |
| `tasks_start` / `tasks_done` / `tasks_block` | Transition task lifecycle states with optional notes or block reasons |
| `tasks_note` | Append a timestamped progress or decision note |
| `tasks_assign` | Assign a team member to a task |
| `tasks_search` | Full-text search across titles, descriptions, and notes |
| `tasks_projects` / `tasks_stats` | Inspect projects, progress, and overall metrics |

### AI Agent Workflow (`AGENTS.md`)

Drop this snippet into your repository's `AGENTS.md` (or agent system instructions) so every coding session stays synchronized with the board:

```markdown
### Task tracking workflow
1. At session start, call `tasks_context` (or `tasks context`) to inspect active and blocked work.
2. Before writing code, create a task with `tasks_add` (or `tasks add "..."`) and move it to `IN_PROGRESS` via `tasks_start`.
3. Log key architectural decisions, commands, and blockers with `tasks_note <ID> "..."`.
4. Close completed work with `tasks_done <ID> "<summary>"` or flag impediments with `tasks_block <ID> "<reason>"`.
```

---

## Local Development

### Prerequisites

- **PHP 8.5+** (with `pdo_pgsql`, `pdo_sqlite`, `mbstring`, `xml`, `curl`) and **Composer 2**
- **Node.js 22+** and **npm**
- **PostgreSQL 16** (or **SQLite** for quick local development)
- **Python 3.10+** (optional, for the MCP server)

### 1. Run the Backend (`backend/`)

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate

# Default .env uses SQLite; create the file or configure PostgreSQL
touch database/database.sqlite
php artisan migrate

# Start the Laravel API on port 8090 (matched by Vite's default /api proxy)
php artisan serve --port=8090
```

> To work locally without configuring an OAuth provider, set `APP_MODE=selfhosted` and `TASKS_OPEN_MODE=true` in `backend/.env`.

### 2. Run the Frontend (Repository Root)

```bash
# From the repository root
npm install

# Start Vite dev server on http://localhost:5173 (proxies /api -> http://localhost:8090)
npx vite

# Type-check and build the production SPA bundle into dist/
npm run build
```

> If your Laravel API runs on another port (e.g. `8000`), pass it via `PORT`:
> ```bash
> PORT=8000 npx vite
> ```

### 3. Tests & Code Style

```bash
cd backend

# Run the Pest 4 test suite (multi-tenant isolation, auth modes, OIDC/WDO, shares)
./vendor/bin/pest

# Check and format PHP code with Laravel Pint
./vendor/bin/pint --test
```

---

## Changelog & License

- Release history is tracked in [`CHANGELOG.md`](CHANGELOG.md).
- Hubsys Tasks is open-source software licensed under the **MIT License**. See [`LICENSE`](LICENSE) for full details.
