# Changelog

All notable changes to **Hubsys Tasks** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - 2026-12-30

### Added
- **Modular Laravel 13 API (`backend/`, PHP 8.5):** Full architectural rewrite replacing the legacy single-file router, supporting PostgreSQL 16 and SQLite with UUID primary keys, FormRequests, JsonResources, Audit Logs, and Pest 4 feature test coverage.
- **Strict Multi-Tenancy & RBAC:** Organization scoping via the `X-Organization` header and global tenant scopes enforced before route model binding, role-based Policies (`owner`, `admin`, `member`, `viewer`), and organization-scoped SHA-256 API keys (`htk_*`).
- **Open-Core Authentication (`APP_MODE=selfhosted` | `saas`):**
  - Generic OIDC / OAuth 2.0 provider with `.well-known/openid-configuration` discovery and PKCE `S256` (Authentik, Authelia, Keycloak, Zitadel, Pocket ID, etc.).
  - Socialite providers for Google, GitHub, Facebook, and Hubsys WDO.
  - Multi-provider account linking (`UserIdentity`) with verified-email conflict protection (`409 unverified_email_conflict`).
  - Optional local homelab open mode (`TASKS_OPEN_MODE=true`, strictly ignored in `APP_MODE=saas`).
- **Refactored React 18 + Vite + Tailwind UI (`src/`):**
  - `OrganizationSwitcher` with inline workspace creation and automatic `X-Organization` propagation.
  - Dynamic `LoginGate` driven by `GET /api/auth/providers`.
  - Modular `TaskModal` (Markdown descriptions, subtasks, links, notes, time tracking, assignees, drag-and-drop attachments) and `TaskListView`.
  - Inline confirmations (`InlineConfirm`) replacing all native browser `alert()`/`confirm()` dialogs.
  - Member & project invitation workflows and linked identity management in user profile.
  - GDPR-safe public Client Portal (`/share/{token}`) exposing project progress without internal notes.
- **S3 / Cloudflare R2 Attachment Storage:** Optional S3-compatible attachment disk (`TASKS_ATTACHMENTS_DISK=s3`) alongside local storage.
- **Single-Container Docker & GHCR Distribution:** Multi-stage non-root FrankenPHP 8.5 Alpine image (`ghcr.io/hubsyspl/hubsys-tasks`), `docker-compose.yml` with PostgreSQL 16 and optional `--profile redis`, plus Coolify SaaS deployment templates (`deploy/coolify/`) and GitHub Actions multi-arch CI with Trivy scanning.
- **MCP Server & CLI Improvements:** Bundled StdIO MCP server (`bin/tasks_mcp_server.py`) with 12 agent tools alongside updated `bin/tasks` CLI prefix and argument parsing fixes.

### Changed
- Standardized documentation for open-source distribution in `README.md` with clear Self-Hosted (MIT) vs Cloud (`tasks.hubsys.pl`) comparison, Docker Compose quickstart, and complete environment variable reference.
- Standardized Hubsys WDO scopes to `profile.read hids.read`.
- Replaced native browser date formatting options (`dateStyle`/`timeStyle`) with cross-browser helpers verified in Chrome and Firefox.

### Security
- Removed all private infrastructure references, local paths, and sample credentials from repository templates and documentation.
- Enforced strict `APP_MODE=saas` provider isolation (WDO-only, `403 provider_not_allowed` for all other providers) and same-origin verification for cookie-authenticated API mutations.

[2.0.0]: https://github.com/HubsysPL/hubsys-tasks-ui/releases/tag/v2.0.0
