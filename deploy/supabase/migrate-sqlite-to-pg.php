#!/usr/bin/env php
<?php
/**
 * Hubsys Tasks — migracja SQLite → PostgreSQL (Supabase self-hosted)
 *
 * Użycie:
 *   php migrate-sqlite-to-pg.php [--sqlite=/path/to/tasks.db] [--dsn="pgsql:host=...;dbname=tasks;user=postgres;password=..."]
 *
 * Domyślne:
 *   --sqlite  = ~/.hubsys-tasks/tasks.db (lub $TASKS_DB_SQLITE)
 *   --dsn     = $TASKS_DB_PG_DSN lub $PG_DSN lub pgsql:host=127.0.0.1;port=5432;dbname=postgres
 *   --user    = $TASKS_DB_PG_USER lub $PG_USER
 *   --pass    = $TASKS_DB_PG_PASSWORD lub $PG_PASSWORD lub $PGPASS
 *
 * Wymaga: rozszerzenie pdo_sqlite + pdo_pgsql.
 *
 * Co robi:
 *   1. Tworzy schemat (CREATE TABLE IF NOT EXISTS w PG) — jeśli już istnieje, pomija.
 *   2. Czyści tabele docelowe (TRUNCATE ... CASCADE).
 *   3. Kopiuje dane w kolejności zależności (parents → children).
 *   4. Weryfikuje liczbę wierszy (sqlite vs pg) i raportuje różnice.
 */

declare(strict_types=1);

function logmsg(string $msg): void { echo $msg . PHP_EOL; }
function errmsg(string $msg): void { fwrite(STDERR, "[ERR] $msg\n"); }

// ---- Parse args ----
$opts = getopt('', ['sqlite::', 'dsn::', 'user::', 'pass::', 'yes::', 'schema-only::', 'data-only::']);
$SQLITE_PATH = $opts['sqlite'] ?? (getenv('TASKS_DB_SQLITE') ?: (getenv('HOME') . '/.hubsys-tasks/tasks.db'));
$PG_DSN      = $opts['dsn']    ?? (getenv('TASKS_DB_PG_DSN') ?: (getenv('PG_DSN') ?: 'pgsql:host=127.0.0.1;port=5432;dbname=postgres'));
$PG_USER     = $opts['user']   ?? (getenv('TASKS_DB_PG_USER') ?: (getenv('PG_USER') ?: 'postgres'));
$PG_PASS     = $opts['pass']   ?? (getenv('TASKS_DB_PG_PASSWORD') ?: (getenv('PG_PASSWORD') ?: (getenv('PGPASS') ?: '')));
$ASSUME_YES  = isset($opts['yes']);
$SCHEMA_ONLY = isset($opts['schema-only']);
$DATA_ONLY   = isset($opts['data-only']);

if (!file_exists($SQLITE_PATH)) {
    errmsg("Nie znaleziono SQLite: $SQLITE_PATH");
    exit(1);
}

logmsg("== Hubsys Tasks migrator ==");
logmsg("  SQLite : $SQLITE_PATH");
logmsg("  PG DSN  : $PG_DSN");
logmsg("  PG user : $PG_USER");

// ---- Connect SQLite ----
try {
    $sqlite = new PDO("sqlite:$SQLITE_PATH", null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    $sqlite->exec('PRAGMA foreign_keys = ON;');
} catch (Throwable $e) {
    errmsg("SQLite connect: " . $e->getMessage());
    exit(1);
}

// ---- Connect PostgreSQL ----
try {
    $pg = new PDO($PG_DSN, $PG_USER, $PG_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
} catch (Throwable $e) {
    errmsg("PostgreSQL connect: " . $e->getMessage());
    exit(1);
}

$schema = <<<'SQL'
-- ============================================================
-- Hubsys Tasks — schema (PostgreSQL dialect)
-- ============================================================

CREATE TABLE IF NOT EXISTS projects (
    slug            TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    prefix          TEXT NOT NULL DEFAULT 'HUB',
    description     TEXT,
    color           TEXT NOT NULL DEFAULT 'blue',
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    status          TEXT NOT NULL DEFAULT 'active',
    logo_url        TEXT,
    repository_url  TEXT,
    website         TEXT,
    contact_email   TEXT,
    matrix_room_id  TEXT,
    sort_order      INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tasks (
    id              TEXT PRIMARY KEY,
    project         TEXT,
    title           TEXT,
    description     TEXT,
    status          TEXT NOT NULL DEFAULT 'TODO',
    priority        TEXT NOT NULL DEFAULT 'MEDIUM',
    tags            TEXT,
    branch          TEXT,
    parent_id       TEXT,
    estimate_min    INTEGER,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at    TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_parent ON tasks(parent_id);

CREATE TABLE IF NOT EXISTS task_notes (
    id              BIGSERIAL PRIMARY KEY,
    task_id         TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    note            TEXT NOT NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_task_notes_task ON task_notes(task_id);

CREATE TABLE IF NOT EXISTS team_members (
    id              BIGSERIAL PRIMARY KEY,
    project_slug    TEXT NOT NULL,
    name            TEXT NOT NULL,
    role            TEXT DEFAULT 'member',
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(project_slug, name)
);

CREATE TABLE IF NOT EXISTS task_assignees (
    task_id         TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    member_id       BIGINT NOT NULL REFERENCES team_members(id) ON DELETE CASCADE,
    PRIMARY KEY (task_id, member_id)
);

CREATE TABLE IF NOT EXISTS api_keys (
    id              BIGSERIAL PRIMARY KEY,
    agent_name      TEXT UNIQUE NOT NULL,
    key_hash        TEXT NOT NULL,
    key_prefix      TEXT NOT NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_used_at    TIMESTAMP,
    revoked_at      TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_log (
    id              BIGSERIAL PRIMARY KEY,
    agent_name      TEXT NOT NULL,
    action          TEXT NOT NULL,
    target_id       TEXT,
    method          TEXT,
    path            TEXT,
    before_json     TEXT,
    after_json      TEXT,
    ip              TEXT,
    status_code     INTEGER,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_audit_agent ON audit_log(agent_name);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);

CREATE TABLE IF NOT EXISTS task_links (
    id              BIGSERIAL PRIMARY KEY,
    source_id       TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    target_id       TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    link_type       TEXT NOT NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source_id, target_id, link_type)
);
CREATE INDEX IF NOT EXISTS idx_links_source ON task_links(source_id);
CREATE INDEX IF NOT EXISTS idx_links_target ON task_links(target_id);

CREATE TABLE IF NOT EXISTS time_entries (
    id              BIGSERIAL PRIMARY KEY,
    task_id         TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    agent_name      TEXT NOT NULL,
    minutes         INTEGER NOT NULL,
    note            TEXT,
    started_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_time_task ON time_entries(task_id);

-- Supabase Realtime publication (auto-subskrypcje zmian)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        CREATE PUBLICATION supabase_realtime FOR TABLE tasks, task_notes, projects, task_links, time_entries;
    END IF;
EXCEPTION WHEN OTHERS THEN
    -- publication może już istnieć; ignoruj
    NULL;
END$$;
SQL;

if (!$DATA_ONLY) {
    logmsg(PHP_EOL . "==> [1/3] Schema");
    // Podziel schema na statements. DO ... $$ ... END$$ musi być jedną całością.
    // Najpierw wyciągnij DO block, potem dziel resztę po ;\n
    $doPattern = '/DO\s*\$\$.*?END\$\$/s';
    $doBlocks = [];
    $schemaClean = preg_replace_callback($doPattern, function ($m) use (&$doBlocks) {
        $doBlocks[] = $m[0];
        return ''; // usuń z głównego schema
    }, $schema);
    // Teraz podziel resztę po ;\n (uwaga: \s* nie może zjadać \n - używamy [^\S\n]*\n)
    $stmts = preg_split('/;[ \t]*\r?\n/s', $schemaClean);
    foreach ($stmts as $s) {
        $s = trim($s);
        if ($s === '') continue;
        // Pomiń stmt który jest komentarzem (po usunięciu wszystkich linii komentarzy)
        $lines = explode("\n", $s);
        $nonComment = array_filter($lines, fn($l) => !str_starts_with(trim($l), '--'));
        $code = trim(implode("\n", $nonComment));
        if ($code === '') continue;
        try { $pg->exec($code); } catch (Throwable $e) {
            // IF NOT EXISTS zabezpiecza; logujemy ostrzeżenie
            logmsg("  warn: " . $e->getMessage());
        }
    }
    // Wykonaj DO bloki osobno
    foreach ($doBlocks as $doBlock) {
        try { $pg->exec($doBlock); } catch (Throwable $e) { logmsg("  warn (DO): " . $e->getMessage()); }
    }
    logmsg("  ✓ schema utworzony");
}

if ($SCHEMA_ONLY) {
    logmsg(PHP_EOL . "Schema-only mode — pomijam dane.");
    exit(0);
}

if (!$ASSUME_YES && PHP_EOL !== '' && function_exists('readline')) {
    // (readline bywa wyłączone w CLI)
}
$answer = $ASSUME_YES ? 'y' : strtolower(trim(readline("Wyczyścić tabele w PG i wgrać dane? [y/N] ") ?: 'n'));
if ($answer !== 'y' && $answer !== 'yes') {
    logmsg("Anulowano.");
    exit(0);
}

// ---- Czyść tabele ----
logmsg(PHP_EOL . "==> [2/3] TRUNCATE tabel docelowych");
$pg->exec("TRUNCATE TABLE time_entries, task_links, audit_log, api_keys, task_assignees, task_notes, tasks, team_members, projects RESTART IDENTITY CASCADE");
logmsg("  ✓ wyczyszczono");

// ---- Helper: kopiuj tabelę ----
function copyTable(PDO $src, PDO $dst, string $table, array $cols, ?string $transform = null): array {
    try {
        $srcRows = $src->query("SELECT * FROM $table")->fetchAll();
    } catch (Throwable $e) {
        fwrite(STDERR, "  $table: pomijam (brak tabeli w SQLite: " . $e->getMessage() . ")\n");
        return [$table, 0, 0];
    }
    if (empty($srcRows)) return [$table, 0, 0];
    $placeholders = implode(',', array_fill(0, count($cols), '?'));
    $colList = implode(',', $cols);
    // PG wymaga transakcji (autocommit off pod begin/commit)
    $dst->beginTransaction();
    $ins = $dst->prepare("INSERT INTO $table ($colList) VALUES ($placeholders)");
    $ok = 0; $fail = 0;
    foreach ($srcRows as $r) {
        $vals = [];
        foreach ($cols as $c) {
            $v = $r[$c] ?? null;
            // SQLite integer(0/1) -> PG boolean dla is_active
            if ($c === 'is_active' && is_int($v)) $v = (bool)$v;
            $vals[] = $v;
        }
        // SAVEPOINT per row - rollback tylko jednego przy błędzie FK, nie całej transakcji
        $sp = 'sp_' . bin2hex(random_bytes(4));
        try {
            $dst->exec("SAVEPOINT $sp");
            $ins->execute($vals);
            $dst->exec("RELEASE SAVEPOINT $sp");
            $ok++;
        } catch (Throwable $e) {
            try { $dst->exec("ROLLBACK TO SAVEPOINT $sp"); } catch (Throwable $e2) {}
            $fail++;
            fwrite(STDERR, "  $table row fail (skipped): " . $e->getMessage() . "\n");
        }
    }
    $dst->commit();
    return [$table, $ok, $fail];
}

// ---- Kopiuj dane (kolejność!) ----
logmsg(PHP_EOL . "==> [3/3] Kopiowanie danych");
$report = [];

// parents
$report[] = copyTable($sqlite, $pg, 'projects', ['slug', 'name', 'prefix', 'description', 'color', 'is_active', 'status', 'logo_url', 'repository_url', 'website', 'contact_email', 'matrix_room_id', 'sort_order', 'created_at']);
$report[] = copyTable($sqlite, $pg, 'team_members', ['id', 'project_slug', 'name', 'role', 'created_at']);
// tasks - kopiujemy wszystkie kolumny naraz (łącznie z parent_id/estimate_min),
// ale parent_id może wskazywać na nieistniejące (np. osierocone) - PG to zaakceptuje (FK weryfikowany na COMMIT)
$report[] = copyTable($sqlite, $pg, 'tasks', ['id', 'project', 'title', 'description', 'status', 'priority', 'tags', 'branch', 'parent_id', 'estimate_min', 'created_at', 'updated_at', 'completed_at']);

$report[] = copyTable($sqlite, $pg, 'task_notes', ['id', 'task_id', 'note', 'created_at']);
$report[] = copyTable($sqlite, $pg, 'task_assignees', ['task_id', 'member_id']);
$report[] = copyTable($sqlite, $pg, 'api_keys', ['id', 'agent_name', 'key_hash', 'key_prefix', 'created_at', 'last_used_at', 'revoked_at']);
$report[] = copyTable($sqlite, $pg, 'audit_log', ['id', 'agent_name', 'action', 'target_id', 'method', 'path', 'before_json', 'after_json', 'ip', 'status_code', 'created_at']);
$report[] = copyTable($sqlite, $pg, 'task_links', ['id', 'source_id', 'target_id', 'link_type', 'created_at']);
$report[] = copyTable($sqlite, $pg, 'time_entries', ['id', 'task_id', 'agent_name', 'minutes', 'note', 'started_at']);

// ---- Reset sequences (BIGSERIAL/serial) ----
logmsg(PHP_EOL . "==> [4/4] Resetowanie sekwencji PG");
$seqTables = ['task_notes' => 'id', 'team_members' => 'id', 'api_keys' => 'id', 'audit_log' => 'id'];
foreach ($seqTables as $table => $col) {
    $pg->exec("SELECT setval(pg_get_serial_sequence('$table', '$col'), COALESCE((SELECT MAX($col) FROM $table), 1))");
    logmsg("  ✓ $table.$col");
}

// ---- Raport ----
logmsg(PHP_EOL . "== Raport ==");
printf("  %-18s  %6s  %6s\n", 'tabela', 'OK', 'fail');
foreach ($report as [$t, $ok, $fail]) printf("  %-18s  %6d  %6d\n", $t, $ok, $fail);

// ---- Weryfikacja ----
logmsg(PHP_EOL . "== Weryfikacja liczności ==");
$checkTables = ['tasks', 'task_notes', 'projects', 'team_members', 'task_assignees', 'api_keys', 'audit_log', 'task_links', 'time_entries'];
foreach ($checkTables as $t) {
    try { $sc = (int)$sqlite->query("SELECT COUNT(*) FROM $t")->fetchColumn(); } catch (Throwable $e) { $sc = '?'; }
    try { $pc = (int)$pg->query("SELECT COUNT(*) FROM $t")->fetchColumn(); } catch (Throwable $e) { $pc = '?'; }
    $ok = $sc === $pc ? '✓' : ($sc === '?' || $pc === '?' ? '?' : '✗');
    printf("  %s  %-18s  sqlite=%-4s  pg=%-4s\n", $ok, $t, $sc, $pc);
}

logmsg(PHP_EOL . "== GOTOWE ==");
logmsg("  Po weryfikacji: ustaw TASKS_DB_PG_DSN w środowisku CLI/API.");
logmsg("  Stara SQLite ($SQLITE_PATH) pozostaje nienaruszona jako kopia zapasowa.");
