# Hubsys Tasks → Supabase (PostgreSQL) — migracja

Migracja z SQLite na Supabase self-hosted uruchomiony na homelab LXC.

## Architektura docelowa

```
�─────────────────────────────────────────────────┐
│  LXC 192.168.100.50  (4GB+ RAM, Debian 12)     │
│  ┌─────────────────────────────────────────┐    │
│  │  Supabase self-hosted (docker compose)  │    │
│  │  ┌──────────┐ �──────┐ ┌────────────┐   │    │
│  │  │ Postgres │ │ Auth │ │ PostgREST  │   │    │
│  │  └──────────┘ └──────┘ └────────────┘   │    │
│  │  ┌──────────┐ ┌─────────┐ ┌─────────┐  │    │
│  │  │ Storage  │ │ Realtime│ │ Studio  │  │    │
│  │  └──────────┘ └─────────┘ └─────────┘  │    │
│  └─────────────────────────────────────────┘    │
│  ┌─────────────────────────────────────────┐    │
│  │  tasks-api (PHP, port 8091)              │    │
│  │  tasks-ui  (Node, port 8090)             │    │
│  │  Caddy     (HTTPS + domeny .hub.lan)     │    │
│  └─────────────────────────────────────────┘    │
└─────────────────────────────────────────────────┘
         ▲                  ▲
         │ DNS 192.168.100.50
         │ Bearer tokens (htk_*)
         │
   ┌─────┴─────�
   │  LAN/PC   │
   │  agenci   │
   └───────────�
```

## Kroki deploy (wykonujesz ręcznie)

### 1. LXC na Proxmox

Przez GUI Proxmox (https://192.168.100.2:8006):
- Kliknij **Create CT** w nodzie
- **Hostname**: `tasks-pg` (lub dowolna)
- **Resources**: 4GB RAM, 4 cores, 40GB SSD
- **OS**: Debian 12 template
- **Network**: static 192.168.100.50/24, gateway 192.168.100.1
- **DNS**: 192.168.100.12 (Technitium na RPi)
- Start CT, zaloguj się przez konsolę Proxmox jako root

### 2. Provision skrypt (na LXC)

```bash
# Skopiuj pliki z /home/lukasz/herd-sites/hubsys-tasks-ui/deploy/bundle-src/ na LXC
scp -r bundle-src root@192.168.100.50:/tmp/

# Na LXC:
mkdir -p /opt/hubsys-tasks
cp /tmp/bundle-src/tasks /opt/hubsys-tasks/tasks
cp /tmp/bundle-src/tasks-pg /opt/hubsys-tasks/tasks-pg
cp /tmp/bundle-src/api_router.php.template /opt/hubsys-tasks/api_router.php.template
cp -r /tmp/bundle-src/tasks-ui /opt/hubsys-tasks/tasks-ui
cp /tmp/bundle-src/migrate-sqlite-to-pg.php /opt/hubsys-tasks/migrate-sqlite-to-pg.php

# Uruchom provision Supabase:
bash /tmp/bundle-src/provision.sh tasks.hub.lan api.tasks.hub.lan
```

Lub pobrany ręcznie:
```bash
scp root@192.168.100.50:/home/lukasz/herd-sites/hubsys-tasks-ui/deploy/supabase/provision.sh /tmp/
scp root@192.168.100.50:/home/lukasz/herd-sites/hubsys-tasks-ui/deploy/supabase/migrate-sqlite-to-pg.php /opt/hubsys-tasks/
bash /tmp/provision.sh
```

Provision.sh:
- instaluje Docker
- pobiera Supabase docker compose (master)
- generuje klucze (`utils/generate-keys.sh`)
- startuje kontenery
- tworzy systemd unit dla tasks-api

### 3. Migracja danych SQLite → PostgreSQL

Po deploy sprawdź czy kontenery Supabase są zdrowe:
```bash
cd /opt/supabase
docker compose ps
# Wszystkie powinny mieć status "healthy" lub "Up"
```

Pobierz aktualną bazę SQLite:
```bash
# Z tej maszyny (192.168.100.9) - wyślij SQLite na LXC:
scp /home/lukasz/.hubsys-tasks/tasks.db root@192.168.100.50:/tmp/tasks-old.db
```

Na LXC uruchom migrację:
```bash
# Pobierz POSTGRES_PASSWORD z .env
cd /opt/supabase
PG_PASS=$(grep '^POSTGRES_PASSWORD=' .env | cut -d= -f2)

# Sprawdź nazwę usera (zależy od wersji Supabase)
PG_USER=$(grep '^POSTGRES_USER=' .env | cut -d= -f2)
PG_USER=${PG_USER:-postgres}

# Uruchom migrację
php /opt/hubsys-tasks/migrate-sqlite-to-pg.php --yes \
  --sqlite=/tmp/tasks-old.db \
  --dsn="pgsql:host=127.0.0.1;port=5432;dbname=postgres" \
  --user="$PG_USER" \
  --pass="$PG_PASS"
```

Powinno wypisać raport z liczbą wierszy (96 tasks, 50 notes, itp.). Weryfikacja `✓` przy każdej tabeli.

### 4. Tasks CLI/API z PostgreSQL

Na LXC:
```bash
# Test CLI
TASKS_DB_PG_DSN="pgsql:host=127.0.0.1;port=5432;dbname=postgres" \
TASKS_DB_PG_USER="$PG_USER" \
TASKS_DB_PG_PASSWORD="$PG_PASS" \
/usr/local/bin/tasks-pg list
```

Lub przez wrapper (łatwiejsze):
```bash
/usr/local/bin/tasks-pg "pgsql:host=127.0.0.1;port=5432;dbname=postgres" $PG_USER "$PG_PASS" list
```

### 5. Stary SQLite (rollback safety)

`/home/lukasz/.hubsys-tasks/tasks.db` na tej maszynie pozostaje nienaruszony jako backup.
CLI domyślnie używa SQLite (gdy brak `TASKS_DB_PG_DSN`), więc możesz swobodnie przełączać.

### 6. Tasks-UI (osobny deploy)

Jeśli chcesz UI z nowej bazy:
```bash
# Na LXC
cd /opt/hubsys-tasks/tasks-ui
npm ci --omit=dev
# ustaw HUBSYS_TASKS_DB na connection string PG (nie plik .db)
# odpal Node server
```

## Pliki zmienione

- `/home/lukasz/.local/bin/tasks` — CLI: auto-detect PG/SQLite (env vars), zachowany SQLite fallback
- `/home/lukasz/.local/bin/tasks-pg` — wrapper CLI dla PG (workaround dla clearenv PHP)
- `/home/lukasz/.local/share/tasks/api_router.php.template` — API: auto-detect PG/SQLite
- `/home/lukasz/herd-sites/hubsys-tasks-ui/deploy/supabase/`:
  - `provision.sh` — provision LXC (Docker + Supabase + tasks-api)
  - `migrate-sqlite-to-pg.php` — skrypt migracji danych
  - `README.md` — ten plik

## Bezpieczeństwo

⚠️ **PRZED PRODUKCJĄ**:
- Zmień domyślne `POSTGRES_PASSWORD`, `JWT_SECRET`, `DASHBOARD_PASSWORD` w `/opt/supabase/.env`
- Wygeneruj klucze przez `sh utils/generate-keys.sh` (Supabase dostarcza)
- Dodaj firewall: ogranicz 5432 tylko do localhost + 192.168.100.0/24
- Włącz HTTPS (Caddy reverse proxy + Let's Encrypt)

## Rollback

Jeśli coś nie działa:
1. Zatrzymaj `tasks-api.service`: `systemctl stop tasks-api`
2. Usuń env vars `TASKS_DB_PG_*` z `/etc/systemd/system/tasks-api.service`
3. Restart: `systemctl start tasks-api`
4. CLI wraca do SQLite fallback (główna baza na tej maszynie)

Dane SQLite nigdy nie są modyfikowane przez migrację (tylko odczyt).
