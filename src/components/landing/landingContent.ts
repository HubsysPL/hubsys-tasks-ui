export type LandingLocale = 'pl' | 'en';

export const DOCS_BASE = 'https://docs.hubsys.pl/tasks';
export const GITHUB_REPO = 'https://github.com/HubsysPL/hubsys-tasks-ui';
export const GITHUB_RELEASE = 'https://github.com/HubsysPL/hubsys-tasks-ui/releases/tag/v2.0.0';
export const STATUS_URL = 'https://status.hubsys.pl/status/infrastruktura';

export interface QuickstartTab {
  id: 'docker' | 'cli' | 'mcp';
  label: string;
  filename: string;
  code: string;
  docUrl: string;
  docLabel: string;
}

export interface LandingCopy {
  nav: {
    features: string;
    workflow: string;
    quickstart: string;
    pricing: string;
    docs: string;
    github: string;
    signIn: string;
  };
  hero: {
    badge: string;
    title: string;
    titleHighlight: string;
    subtitle: string;
    primaryCta: string;
    secondaryCta: string;
    apiKeyLink: string;
    trustLine: string;
    previewTabBoard: string;
    previewTabTerminal: string;
  };
  features: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: Array<{
      icon: string;
      tag: string;
      title: string;
      description: string;
      docUrl: string;
      docLabel: string;
    }>;
  };
  workflow: {
    eyebrow: string;
    title: string;
    subtitle: string;
    steps: Array<{
      step: string;
      title: string;
      description: string;
      snippet: string;
    }>;
  };
  quickstart: {
    eyebrow: string;
    title: string;
    subtitle: string;
    copy: string;
    copied: string;
    tabs: QuickstartTab[];
  };
  pricing: {
    eyebrow: string;
    title: string;
    subtitle: string;
    selfHosted: {
      badge: string;
      title: string;
      price: string;
      priceNote: string;
      description: string;
      cta: string;
      secondaryCta: string;
      features: string[];
    };
    cloud: {
      badge: string;
      title: string;
      price: string;
      priceNote: string;
      description: string;
      cta: string;
      secondaryCta: string;
      features: string[];
    };
  };
  docsBanner: {
    eyebrow: string;
    title: string;
    subtitle: string;
    cta: string;
    links: Array<{ title: string; desc: string; url: string }>;
  };
  footer: {
    tagline: string;
    product: string;
    docs: string;
    resources: string;
    copyright: string;
    license: string;
  };
}

export const LANDING_COPY: Record<LandingLocale, LandingCopy> = {
  pl: {
    nav: {
      features: 'Funkcje',
      workflow: 'Workflow AI',
      quickstart: 'Quickstart',
      pricing: 'Open-Core & Early Access',
      docs: 'Dokumentacja',
      github: 'GitHub',
      signIn: 'Zaloguj się',
    },
    hero: {
      badge: 'v2.0.0 · Open-Core (MIT) · Early Access',
      title: 'Szybki Kanban i menedżer zadań',
      titleHighlight: 'stworzony pod zespoły z agentami AI',
      subtitle:
        'Lekka, open-source alternatywa dla Jiry z modularnym API Laravel 13, ścisłą izolacją multi-tenancy, natywnym CLI, serwerem MCP i portalem klienta RODO-safe.',
      primaryCta: 'Uruchom w chmurze (Early Access)',
      secondaryCta: 'Self-Host w 60 s',
      apiKeyLink: 'Masz klucz API (htk_*)? Zaloguj się tokenem',
      trustLine: 'Licencja MIT · Jeden obraz Docker · PostgreSQL 16 & Cloudflare R2 · Zero haseł (OIDC / WDO)',
      previewTabBoard: 'Tablica Kanban',
      previewTabTerminal: 'Terminal CLI & MCP',
    },
    features: {
      eyebrow: 'Architektura v2',
      title: 'Wszystko, czego potrzebuje zespół inżynierski — bez ociężałości',
      subtitle:
        'Zaprojektowany od zera dla szybkiej pracy ludzi i autonomicznych agentów kodujących w jednej wspólnej przestrzeni.',
      items: [
        {
          icon: '🤖',
          tag: 'CLI + 12 narzędzi MCP',
          title: 'Natywny dla agentów AI',
          description:
            'Claude Code, Cursor, Antigravity i Aider czytają kontekst sesji, zakładają zadania, dopisują decyzje i zamykają prace przez CLI oraz serwer MCP.',
          docUrl: `${DOCS_BASE}/cli-and-mcp`,
          docLabel: 'Przewodnik CLI i MCP →',
        },
        {
          icon: '🏢',
          tag: 'UUID + X-Organization',
          title: 'Twarde Multi-Tenancy i RBAC',
          description:
            'Pełna izolacja danych per organizacja wymuszana przed bindowaniem tras, role owner/admin/member/viewer oraz klucze API htk_* szyfrowane SHA-256.',
          docUrl: `${DOCS_BASE}/auth-and-rbac`,
          docLabel: 'Autoryzacja i RBAC →',
        },
        {
          icon: '🛡️',
          tag: 'RODO-safe /share/{token}',
          title: 'Portal klienta bez konta',
          description:
            'Udostępniaj klientom czytelny podgląd postępu projektu jednym linkiem. Notatki wewnętrzne zespołu i audyt pozostają odfiltrowane po stronie API.',
          docUrl: `${DOCS_BASE}/features-and-migration`,
          docLabel: 'Portal klienta i R2 →',
        },
        {
          icon: '🔔',
          tag: 'HNS v2 · Real-time',
          title: 'Powiadomienia Hubsys Flow',
          description:
            'Natychmiastowe powiadomienia DM i do pokoju projektu przy przypisaniach, zmianach statusu, komentarzach i zaproszeniach — bez spamu i bez blokowania zapisu.',
          docUrl: `${DOCS_BASE}/features-and-migration`,
          docLabel: 'Konfiguracja Flow →',
        },
      ],
    },
    workflow: {
      eyebrow: 'Człowiek + Agent AI',
      title: 'Jedno źródło prawdy między przeglądarką a terminalem',
      subtitle:
        'Każda operacja wykonana przez agenta w terminalu natychmiast pojawia się na tablicy Kanban, trafia do audytu i powiadamia zespół na Flow.',
      steps: [
        {
          step: '01',
          title: 'Agent pobiera kontekst i otwiera zadanie',
          description:
            'Na starcie sesji narzędzie MCP tasks_context ładuje aktywne i zablokowane zadania, a tasks_add tworzy nowy wpis z prefiksem projektu.',
          snippet: '$ tasks add "Dodać testy OIDC PKCE" --project=tasks\n✓ Utworzono zadanie TAS-42 [TODO]',
        },
        {
          step: '02',
          title: 'Zespół widzi postęp i decyduje na tablicy',
          description:
            'Karta przeskakuje do IN_PROGRESS, dopisują się notatki z komendami i wynikami testów, a załączniki trafiają bezpiecznie do Cloudflare R2.',
          snippet: '$ tasks note TAS-42 "Pest 33/33 PASS, Pint OK"\n→ Kanban + Audit Log zaktualizowane',
        },
        {
          step: '03',
          title: 'Powiadomienie na Flow i podgląd dla klienta',
          description:
            'Po zamknięciu zadania zespół dostaje alert na Hubsys Flow, a klient widzi zaktualizowany status na linku /share/{token} — bez wewnętrznych notatek.',
          snippet: '$ tasks done TAS-42 "Wdrożone na produkcji v2.0.0"\n✓ HNS Flow DM wysłany · Portal klienta zaktualizowany',
        },
      ],
    },
    quickstart: {
      eyebrow: 'Start w 60 sekund',
      title: 'Uruchom na własnym serwerze lub podepnij terminal pod chmurę',
      subtitle: 'Jeden obraz multi-arch FrankenPHP 8.5 (amd64/arm64) lub bezpośrednie podłączenie CLI i MCP do tasks.hubsys.pl.',
      copy: 'Kopiuj',
      copied: 'Skopiowano!',
      tabs: [
        {
          id: 'docker',
          label: 'Docker Compose (MIT)',
          filename: 'docker-compose.yml',
          docUrl: `${DOCS_BASE}/quickstart-selfhosted`,
          docLabel: 'Pełny poradnik Self-Hosted →',
          code: `git clone https://github.com/HubsysPL/hubsys-tasks-ui.git
cd hubsys-tasks-ui
cp backend/.env.example .env

# Uruchom aplikację + PostgreSQL 16 (migracje startują automatycznie)
docker compose up -d

# Zweryfikuj zdrowie instancji
curl -fsS http://localhost:8080/api/health`,
        },
        {
          id: 'cli',
          label: 'CLI (REST API v2)',
          filename: '~/.config/tasks/config.php',
          docUrl: `${DOCS_BASE}/cli-and-mcp`,
          docLabel: 'Dokumentacja CLI →',
          code: `<?php
putenv('TASKS_API_URL=https://tasks.hubsys.pl');
putenv('TASKS_API_KEY=htk_twoj_klucz_api');

# W terminalu:
# tasks context
# tasks add "Nowa funkcja" --project=tasks`,
        },
        {
          id: 'mcp',
          label: 'Serwer MCP (AI)',
          filename: '~/.mcp.json',
          docUrl: `${DOCS_BASE}/cli-and-mcp`,
          docLabel: 'Lista 12 narzędzi MCP →',
          code: `{
  "mcpServers": {
    "tasks": {
      "command": "python3",
      "args": ["/path/to/hubsys-tasks-ui/bin/tasks_mcp_server.py"],
      "env": {
        "TASKS_BIN": "/usr/local/bin/tasks",
        "TASKS_AGENT_NAME": "mcp:claude-code"
      }
    }
  }
}`,
        },
      ],
    },
    pricing: {
      eyebrow: 'Open-Core & Early Access',
      title: 'Wybierz pełną niezależność lub zarządzaną chmurę',
      subtitle:
        'Ten sam kod, ta sama szybkość. Self-hosting na licencji MIT jest darmowy na zawsze, a chmura Hubsys Tasks działa obecnie w otwartym Early Access.',
      selfHosted: {
        badge: 'MIT · Darmowy na zawsze',
        title: 'Self-Hosted (Open-Source)',
        price: '0 zł',
        priceNote: 'na zawsze · pełny kod na MIT',
        description: 'Dla zespołów i homelabów, które chcą hostować Hubsys Tasks na własnej infrastrukturze z dowolnym dostawcą SSO.',
        cta: 'Instrukcja Docker Compose',
        secondaryCta: 'Kod na GitHubie',
        features: [
          'Jeden obraz Docker (ghcr.io/hubsyspl/hubsys-tasks:2.0.0)',
          'Dowolny OIDC / OAuth 2.0 (Authentik, Authelia, Keycloak, Pocket ID)',
          'Logowanie Google, GitHub, Facebook, opcjonalnie WDO lub tryb otwarty',
          'PostgreSQL 16 lub SQLite + załączniki lokalne albo S3 / R2',
          'Pełne multi-tenancy, RBAC, portal klienta RODO-safe, CLI i MCP',
        ],
      },
      cloud: {
        badge: 'Early Access · Darmowy start',
        title: 'Hubsys Tasks Cloud',
        price: 'Early Access',
        priceNote: 'bezpłatnie w trakcie wczesnego dostępu',
        description: 'Gotowa, zarządzana przestrzeń multi-tenant w UE na tasks.hubsys.pl — logujesz się kontem Hubsys WDO i zaczynasz w 10 sekund.',
        cta: 'Zaloguj przez Hubsys WDO',
        secondaryCta: 'Zobacz dokumentację',
        features: [
          'Zero konfiguracji — gotowy hosting w UE z TLS i Cloudflare',
          'Bezhasłowe logowanie kontem Hubsys WDO i organizacje',
          'Prywatne załączniki na Cloudflare R2 (EU) i backupy co 4h',
          'Wbudowane powiadomienia Hubsys Flow (HNS v2) w czasie rzeczywistym',
          'Pełne REST API v2, klucze htk_*, CLI, serwer MCP i portal klienta',
        ],
      },
    },
    docsBanner: {
      eyebrow: 'Centralna baza wiedzy · docs.hubsys.pl',
      title: 'Kompletna dokumentacja w jednym miejscu',
      subtitle:
        'Cała dokumentacja Hubsys Tasks — od szybkiego startu Dockerem po OIDC, REST API v2, MCP i migrację z v1 — mieszka w centralnym portalu docs.hubsys.pl.',
      cta: 'Otwórz dokumentację →',
      links: [
        {
          title: 'Self-Hosted: Docker & .env',
          desc: 'Docker Compose, Redis, PostgreSQL 16 i Cloudflare R2',
          url: `${DOCS_BASE}/quickstart-selfhosted`,
        },
        {
          title: 'Autoryzacja OIDC / WDO & RBAC',
          desc: 'Konfiguracja SSO, PKCE, multi-tenancy i ról zespołu',
          url: `${DOCS_BASE}/auth-and-rbac`,
        },
        {
          title: 'CLI, MCP & AGENTS.md',
          desc: 'Podpięcie terminala i 12 narzędzi MCP dla agentów AI',
          url: `${DOCS_BASE}/cli-and-mcp`,
        },
        {
          title: 'REST API v2 & Migracja',
          desc: 'Endpointy, klucze htk_*, powiadomienia Flow i import v1',
          url: `${DOCS_BASE}/rest-api-v2`,
        },
      ],
    },
    footer: {
      tagline: 'Otwartoźródłowy menedżer zadań i Kanban dla zespołów inżynierskich oraz agentów AI.',
      product: 'Produkt',
      docs: 'Dokumentacja',
      resources: 'Ekosystem',
      copyright: 'Hubsys Ecosystem',
      license: 'Licencja MIT',
    },
  },
  en: {
    nav: {
      features: 'Features',
      workflow: 'AI Workflow',
      quickstart: 'Quickstart',
      pricing: 'Open-Core & Early Access',
      docs: 'Docs',
      github: 'GitHub',
      signIn: 'Sign in',
    },
    hero: {
      badge: 'v2.0.0 · Open-Core (MIT) · Early Access',
      title: 'Fast Kanban & task manager',
      titleHighlight: 'built for teams coding with AI agents',
      subtitle:
        'A lightweight, open-source Jira alternative powered by a modular Laravel 13 API, strict multi-tenancy, zero-dependency CLI, native MCP server, and GDPR-safe client portal.',
      primaryCta: 'Launch Cloud (Early Access)',
      secondaryCta: 'Self-Host in 60s',
      apiKeyLink: 'Have an API key (htk_*)? Sign in with token',
      trustLine: 'MIT License · Single Docker Image · PostgreSQL 16 & Cloudflare R2 · Passwordless OIDC / WDO',
      previewTabBoard: 'Kanban Board',
      previewTabTerminal: 'CLI & MCP Terminal',
    },
    features: {
      eyebrow: 'v2 Architecture',
      title: 'Everything an engineering team needs — zero bloat',
      subtitle:
        'Rebuilt from the ground up so developers and autonomous coding agents share the exact same board without friction.',
      items: [
        {
          icon: '🤖',
          tag: 'CLI + 12 MCP tools',
          title: 'AI-Agent First',
          description:
            'Claude Code, Cursor, Antigravity, and Aider load session context, create tasks, log architectural decisions, and close work over CLI or StdIO MCP.',
          docUrl: `${DOCS_BASE}/cli-and-mcp`,
          docLabel: 'CLI & MCP guide →',
        },
        {
          icon: '🏢',
          tag: 'UUID + X-Organization',
          title: 'Strict Multi-Tenancy & RBAC',
          description:
            'Per-organization data isolation enforced before route model binding, owner/admin/member/viewer Policies, and SHA-256 organization-scoped htk_* keys.',
          docUrl: `${DOCS_BASE}/auth-and-rbac`,
          docLabel: 'Auth & RBAC docs →',
        },
        {
          icon: '🛡️',
          tag: 'GDPR-safe /share/{token}',
          title: 'Accountless Client Portal',
          description:
            'Share live project progress with external stakeholders via a single token link. Internal team notes and audit history stay strictly server-filtered.',
          docUrl: `${DOCS_BASE}/features-and-migration`,
          docLabel: 'Client portal & R2 →',
        },
        {
          icon: '🔔',
          tag: 'HNS v2 · Real-time',
          title: 'Hubsys Flow Notifications',
          description:
            'Real-time direct messages and project room alerts for assignments, status changes, notes, and invitations — dispatched after commit without blocking writes.',
          docUrl: `${DOCS_BASE}/features-and-migration`,
          docLabel: 'Flow notifications →',
        },
      ],
    },
    workflow: {
      eyebrow: 'Human + AI Agent',
      title: 'One source of truth across browser and terminal',
      subtitle:
        'Every action taken by an AI agent in the terminal updates the Kanban board instantly, writes an audit entry, and alerts the team.',
      steps: [
        {
          step: '01',
          title: 'Agent loads context and opens a task',
          description:
            'At session start, tasks_context retrieves active and blocked work while tasks_add opens a tracked task with your project prefix.',
          snippet: '$ tasks add "Add OIDC PKCE tests" --project=tasks\n✓ Created task TAS-42 [TODO]',
        },
        {
          step: '02',
          title: 'Team tracks progress and reviews on Kanban',
          description:
            'Cards move to IN_PROGRESS, timestamped decision notes capture test output, and attachments upload cleanly to local storage or Cloudflare R2.',
          snippet: '$ tasks note TAS-42 "Pest 33/33 PASS, Pint clean"\n→ Kanban + Audit Log updated',
        },
        {
          step: '03',
          title: 'Flow alerts fire and client portal stays live',
          description:
            'Closing the task notifies assignees on Hubsys Flow and updates the GDPR-safe /share/{token} board without exposing internal notes.',
          snippet: '$ tasks done TAS-42 "Deployed to production v2.0.0"\n✓ HNS Flow DM sent · Client portal synced',
        },
      ],
    },
    quickstart: {
      eyebrow: '60-Second Setup',
      title: 'Self-host with one command or connect CLI to Cloud',
      subtitle: 'Single multi-arch FrankenPHP 8.5 image (amd64/arm64) or direct REST API v2 access to tasks.hubsys.pl.',
      copy: 'Copy',
      copied: 'Copied!',
      tabs: [
        {
          id: 'docker',
          label: 'Docker Compose (MIT)',
          filename: 'docker-compose.yml',
          docUrl: `${DOCS_BASE}/quickstart-selfhosted`,
          docLabel: 'Full Self-Hosted Guide →',
          code: `git clone https://github.com/HubsysPL/hubsys-tasks-ui.git
cd hubsys-tasks-ui
cp backend/.env.example .env

# Start the app + PostgreSQL 16 (migrations run automatically on boot)
docker compose up -d

# Verify health
curl -fsS http://localhost:8080/api/health`,
        },
        {
          id: 'cli',
          label: 'CLI (REST API v2)',
          filename: '~/.config/tasks/config.php',
          docUrl: `${DOCS_BASE}/cli-and-mcp`,
          docLabel: 'CLI Documentation →',
          code: `<?php
putenv('TASKS_API_URL=https://tasks.hubsys.pl');
putenv('TASKS_API_KEY=htk_your_api_key');

# In your terminal:
# tasks context
# tasks add "Ship v2 feature" --project=tasks`,
        },
        {
          id: 'mcp',
          label: 'MCP Server (AI)',
          filename: '~/.mcp.json',
          docUrl: `${DOCS_BASE}/cli-and-mcp`,
          docLabel: 'All 12 MCP Tools →',
          code: `{
  "mcpServers": {
    "tasks": {
      "command": "python3",
      "args": ["/path/to/hubsys-tasks-ui/bin/tasks_mcp_server.py"],
      "env": {
        "TASKS_BIN": "/usr/local/bin/tasks",
        "TASKS_AGENT_NAME": "mcp:claude-code"
      }
    }
  }
}`,
        },
      ],
    },
    pricing: {
      eyebrow: 'Open-Core & Early Access',
      title: 'Own your infrastructure or start instantly in the cloud',
      subtitle:
        'Same codebase, same performance. Self-hosting is MIT-licensed and free forever; Hubsys Tasks Cloud is open in free Early Access.',
      selfHosted: {
        badge: 'MIT · Free Forever',
        title: 'Self-Hosted (Open-Source)',
        price: '$0',
        priceNote: 'forever · full MIT codebase',
        description: 'For engineering teams and homelabs who want complete data ownership and their own SSO provider.',
        cta: 'Docker Compose Guide',
        secondaryCta: 'View on GitHub',
        features: [
          'Single Docker image (ghcr.io/hubsyspl/hubsys-tasks:2.0.0)',
          'Any OIDC / OAuth 2.0 IdP (Authentik, Authelia, Keycloak, Pocket ID)',
          'Google, GitHub, Facebook, optional WDO, or local open mode',
          'PostgreSQL 16 or SQLite + local or S3 / R2 attachments',
          'Full multi-tenancy, RBAC, GDPR-safe client portal, CLI & MCP',
        ],
      },
      cloud: {
        badge: 'Early Access · Free Start',
        title: 'Hubsys Tasks Cloud',
        price: 'Early Access',
        priceNote: 'free during early access',
        description: 'Managed EU multi-tenant workspace at tasks.hubsys.pl — sign in with Hubsys WDO and start tracking in 10 seconds.',
        cta: 'Sign in with Hubsys WDO',
        secondaryCta: 'Read Documentation',
        features: [
          'Zero maintenance — EU hosting with TLS & Cloudflare edge',
          'Passwordless Hubsys WDO sign-in & multi-org workspaces',
          'Private Cloudflare R2 (EU) attachments & 4-hour DB backups',
          'Built-in real-time Hubsys Flow notifications (HNS v2)',
          'Full REST API v2, htk_* API keys, CLI, MCP server & client portal',
        ],
      },
    },
    docsBanner: {
      eyebrow: 'Central Knowledge Base · docs.hubsys.pl',
      title: 'Complete documentation in one place',
      subtitle:
        'All Hubsys Tasks guides — Docker self-hosting, OIDC/WDO auth, REST API v2, MCP setup, and v1 migration — live on our central docs.hubsys.pl portal.',
      cta: 'Open Documentation →',
      links: [
        {
          title: 'Self-Hosted: Docker & .env',
          desc: 'Docker Compose, optional Redis, PostgreSQL 16 & R2 storage',
          url: `${DOCS_BASE}/quickstart-selfhosted`,
        },
        {
          title: 'OIDC / WDO Auth & RBAC',
          desc: 'SSO discovery, PKCE, multi-tenancy & team roles',
          url: `${DOCS_BASE}/auth-and-rbac`,
        },
        {
          title: 'CLI, MCP & AGENTS.md',
          desc: 'Terminal client & 12 MCP tools for AI coding agents',
          url: `${DOCS_BASE}/cli-and-mcp`,
        },
        {
          title: 'REST API v2 & Migration',
          desc: 'Endpoints, htk_* keys, Flow alerts & v1 importer',
          url: `${DOCS_BASE}/rest-api-v2`,
        },
      ],
    },
    footer: {
      tagline: 'Open-source task manager & Kanban workspace for software engineering teams and AI agents.',
      product: 'Product',
      docs: 'Documentation',
      resources: 'Ecosystem',
      copyright: 'Hubsys Ecosystem',
      license: 'MIT License',
    },
  },
};
