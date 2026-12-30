# Hubsys Tasks Cloud (SaaS) — Wdrożenie w Coolify (`tasks.hubsys.pl`)

Produkcyjny szablon wdrożenia **Hubsys Tasks** w trybie SaaS (`APP_MODE=saas`) na platformie Coolify z wykorzystaniem wspólnego obrazu `ghcr.io/hubsyspl/hubsys-tasks`.

## Pliki w tym katalogu

- `docker-compose.coolify.yml` — definicja stosu dla Coolify (`app` + opcjonalny profil `worker`).
- `.env.coolify.example` — pełna lista zmiennych środowiskowych (bez realnych sekretów).

## Wymagania wstępne (przed pierwszym deployem)

1. **Backend / aplikacja (do weryfikacji przed przełączeniem na R2 i produkcję):**
   - `backend/bootstrap/app.php`: upewnij się, że skonfigurowano zaufane proxy (`$middleware->trustProxies(at: '*')`), aby Laravel rozpoznawał HTTPS (`X-Forwarded-Proto`) z proxy Coolify.
   - `backend/composer.json`: do obsługi `TASKS_ATTACHMENTS_DISK=s3` (Cloudflare R2) wymagana jest paczka `league/flysystem-aws-s3-v3`. Do czasu jej dodania ustaw `TASKS_ATTACHMENTS_DISK=local` i użyj trwałego wolumenu `/app/storage/app`.
2. **PostgreSQL (`tasks_prod`):**
   - Utwórz dedykowaną bazę `tasks_prod` oraz osobną rolę aplikacyjną `tasks_prod_app` (bez uprawnień `SUPERUSER`) z pełnym dostępem wyłącznie do `tasks_prod`.
   - Rozważ włączenie rozszerzeń i polityk RLS na poziomie bazy jako drugiej linii obrony obok Laravel `BelongsToOrganization` + Policies.
3. **Redis (`hubsys-redis`):**
   - Współdzielony Redis wymaga ścisłej izolacji: ustaw `REDIS_PREFIX=tasks_prod:` oraz dedykowane indeksy `REDIS_DB=2` i `REDIS_CACHE_DB=3` (bez kolizji z `hubsys_prod:` i `hns:`).
4. **Hubsys WDO (OAuth 2.0):**
   - Zarejestruj aplikację w panelu Hubsys Developers dla `https://tasks.hubsys.pl`.
   - Ustaw dozwolony Redirect URI: `https://tasks.hubsys.pl/api/auth/callback/wdo`.
   - Zakresy (`WDO_SCOPES`): `profile.read hids.read`.
5. **Cloudflare R2 (załączniki):**
   - Utwórz prywatny bucket `hubsys-tasks-attachments` (bez dostępu publicznego — pobieranie idzie wyłącznie przez autoryzowany endpoint `/api/attachments/{id}/download`).
   - Wygeneruj API token z uprawnieniami Object Read & Write wyłącznie dla tego bucketa.
   - Włącz politykę retencji/wersjonowania obiektów po stronie R2.
6. **Integracje ekosystemu (HNS v2 + Hubsys Cap):**
   - **HNS v2 (`https://hns.hubsys.pl`):** wygeneruj klucz `HNS_API_KEY` pod powiadomienia o zaproszeniach i wzmiankach.
   - **Hubsys Cap (`https://cap.hubsys.pl`):** utwórz parę `CAP_SITE_KEY` / `CAP_SECRET` dla publicznych formularzy / ochrony przed nadużyciami.

## Checklista konfiguracji w Coolify

- [ ] Utwórz nowy zasób **Docker Compose** wskazujący na `deploy/coolify/docker-compose.coolify.yml` (lub wklej jego zawartość) i podepnij zewnętrzną sieć `coolify`.
- [ ] Przypisz domenę `https://tasks.hubsys.pl` do serwisu `app` na porcie wewnętrznym **`8080`**.
- [ ] Skonfiguruj Healthcheck w Coolify: `GET /api/health` (oczekiwane `200 OK`, JSON `{"ok":true,"mode":"saas",...}`).
- [ ] Uzupełnij wszystkie zmienne środowiskowe na podstawie `.env.coolify.example`:
  - `APP_MODE=saas`
  - `TASKS_OPEN_MODE=false`
  - `TASKS_FIRST_USER_SUPERADMIN=false`
  - `APP_KEY` wygenerowany kryptograficznie (`base64:...`)
  - `SESSION_SECURE_COOKIE=true`, `SESSION_ENCRYPT=true`
  - `WDO_*`, `DB_*` (`tasks_prod`), `REDIS_*`, `AWS_*` (R2), `HNS_*`, `CAP_*`
- [ ] Przypnij konkretny tag semver obrazu w `IMAGE_TAG` (np. `v2.0.0`) zamiast `latest` dla powtarzalnych rolloutów.
- [ ] Jeśli włączasz kolejki w tle, uruchom serwis `worker` z `RUN_MIGRATIONS=false`.

## Polityka backupów i odtwarzania (DR)

- **Baza danych `tasks_prod`:**
  - Automatyczne dzienne zrzuty logiczne (`pg_dump --format=custom --no-owner --no-acl`) w Coolify lub dedykowanym cronie backupowym z szyfrowaniem i wysyłką off-site (R2 / S3 backup bucket).
  - Retencja: **14 backupów dziennych**, **4 tygodniowe**, **6 miesięcznych**.
  - Raz w miesiącu wykonuj test odtworzenia (`pg_restore`) do tymczasowej bazy testowej i weryfikuj liczbę rekordów w `organizations`, `projects`, `tasks`.
- **Załączniki (R2 / `tasks_prod_storage`):**
  - Dla R2: utrzymuj osobny bucket z replikacją lub okresową synchronizacją `rclone sync` do bucketu backupowego.
  - Dla lokalnego wolumenu `tasks_prod_storage`: dodaj wolumen do harmonogramu snapshotów Coolify/hosta.
- **Sekrety:**
  - Kopię `APP_KEY` (wymaganą do odszyfrowania danych/sesji po odtworzeniu) przechowuj wyłącznie w bezpiecznym menedżerze sekretów / Vault, nigdy w repozytorium Git.

## Weryfikacja powdrożeniowa (Smoke Checklist)

1. `curl -fsS https://tasks.hubsys.pl/api/health` → `200 OK`, `"ok": true`, `"mode": "saas"`.
2. `curl -fsS https://tasks.hubsys.pl/api/auth/providers` → `200 OK`, `"mode": "saas"`, `"open_mode": false`, na liście dostawców wyłącznie `wdo`.
3. `curl -fsSI https://tasks.hubsys.pl/` → `200 OK`, `text/html`, nagłówki `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`.
4. Zaloguj się kontem Hubsys WDO i zweryfikuj, że ciasteczko sesyjne ma flagi `Secure`, `HttpOnly`, `SameSite=Lax`.
5. Utwórz testowe zadanie z załącznikiem, pobierz załącznik i sprawdź, że obiekt zapisał się w docelowym storage (R2 / wolumen).
