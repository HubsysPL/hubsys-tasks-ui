<?php

declare(strict_types=1);

/**
 * Hubsys Tasks v2 REST API client for `bin/tasks` CLI & `bin/tasks_mcp_server.py`.
 *
 * Activated automatically when TASKS_API_URL and TASKS_API_KEY are set
 * (via environment variables or ~/.config/tasks/config.php).
 */

function tasksV2Run(array $argv, string $version, string $apiUrl, string $apiKey, ?string $orgId = null): int
{
    $args = array_slice($argv, 1);
    $cmd = $args[0] ?? 'list';
    $subArgs = array_slice($args, 1);
    $baseUrl = rtrim($apiUrl, '/');

    if (in_array($cmd, ['version', '-v', '--version'], true)) {
        echo "\n 𝕳 Hubsys Tasks CLI v{$version}\n";
        echo " Backend: REST API v2 ({$baseUrl})\n";
        if ($orgId) {
            echo " Org:     {$orgId}\n";
        }
        echo " PHP:     " . PHP_VERSION . "\n\n";

        return 0;
    }

    if (in_array($cmd, ['help', '-h', '--help'], true)) {
        echo <<<TXT

 𝕳 Hubsys Tasks CLI v{$version} (REST API v2: {$baseUrl})

 Komendy:
   tasks list [--project=slug] [--status=TODO] [--priority=HIGH] [--q=fraza]
   tasks show <ID>
   tasks add "<tytuł>" [--project=slug] [--priority=HIGH] [--desc=...] [--tag=...] [--branch=...]
   tasks start <ID>
   tasks done <ID> [notatka]
   tasks block <ID> [powód]
   tasks review <ID>
   tasks todo <ID>
   tasks note <ID> "<treść>"
   tasks assign <ID> "<imię|email|user_id>"
   tasks projects
   tasks search "<fraza>"
   tasks stats
   tasks context
   tasks rpc <method> [json]
   tasks version

 Konfiguracja (~/.config/tasks/config.php lub env):
   TASKS_API_URL=https://tasks.hubsys.pl
   TASKS_API_KEY=htk_...
   TASKS_ORGANIZATION=<opcjonalne-uuid-organizacji>

TXT;

        return 0;
    }

    try {
        return match ($cmd) {
            'rpc' => tasksV2HandleRpc($subArgs, $version, $baseUrl, $apiKey, $orgId),
            'list', 'ls', 'board', 'b' => tasksV2CmdList($subArgs, $baseUrl, $apiKey, $orgId),
            'show', 'get', 'view' => tasksV2CmdShow($subArgs, $baseUrl, $apiKey, $orgId),
            'add', 'new', 'create' => tasksV2CmdAdd($subArgs, $baseUrl, $apiKey, $orgId),
            'start', 'wip' => tasksV2CmdMove($subArgs, 'IN_PROGRESS', $baseUrl, $apiKey, $orgId),
            'done', 'finish', 'complete' => tasksV2CmdMove($subArgs, 'DONE', $baseUrl, $apiKey, $orgId),
            'block' => tasksV2CmdMove($subArgs, 'BLOCKED', $baseUrl, $apiKey, $orgId),
            'review' => tasksV2CmdMove($subArgs, 'REVIEW', $baseUrl, $apiKey, $orgId),
            'todo', 'reopen' => tasksV2CmdMove($subArgs, 'TODO', $baseUrl, $apiKey, $orgId),
            'note', 'comment' => tasksV2CmdNote($subArgs, $baseUrl, $apiKey, $orgId),
            'assign' => tasksV2CmdAssign($subArgs, $baseUrl, $apiKey, $orgId),
            'projects' => tasksV2CmdProjects($baseUrl, $apiKey, $orgId),
            'search', 'find' => tasksV2CmdSearch($subArgs, $baseUrl, $apiKey, $orgId),
            'stats' => tasksV2CmdStats($baseUrl, $apiKey, $orgId),
            'context' => tasksV2CmdContext($baseUrl, $apiKey, $orgId),
            default => tasksV2Unknown($cmd),
        };
    } catch (Throwable $e) {
        fwrite(STDERR, 'Błąd API v2: ' . $e->getMessage() . PHP_EOL);

        return 1;
    }
}

function tasksV2Unknown(string $cmd): int
{
    fwrite(STDERR, "Nieznana komenda w trybie REST API v2: {$cmd}. Użyj `tasks help`.\n");

    return 1;
}

/**
 * @param  array<string, mixed>|null  $body
 * @return array<string, mixed>
 */
function tasksV2Request(
    string $method,
    string $path,
    string $baseUrl,
    string $apiKey,
    ?string $orgId = null,
    ?array $body = null,
    array $query = [],
): array {
    $url = $baseUrl . '/api' . $path;
    $filteredQuery = array_filter($query, static fn ($v) => $v !== null && $v !== '');
    if ($filteredQuery !== []) {
        $url .= '?' . http_build_query($filteredQuery);
    }

    $headers = [
        'Authorization: Bearer ' . $apiKey,
        'Accept: application/json',
        'User-Agent: HubsysTasks-CLI/2.0.0',
    ];
    if ($orgId !== null && trim($orgId) !== '') {
        $headers[] = 'X-Organization: ' . trim($orgId);
    }
    $agentName = getenv('TASKS_AGENT_NAME');
    if (is_string($agentName)) {
        $trimmedAgent = trim($agentName);
        if ($trimmedAgent !== '' && ! in_array(strtolower($trimmedAgent), ['unknown', 'mcp:unknown', 'agent:unknown'], true)) {
            $headers[] = 'X-Agent-Name: ' . substr($trimmedAgent, 0, 64);
        }
    }

    $jsonBody = null;
    if ($body !== null) {
        $jsonBody = json_encode($body, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        $headers[] = 'Content-Type: application/json';
    }

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => strtoupper($method),
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 20,
        ]);
        if ($jsonBody !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $jsonBody);
        }
        $raw = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        if (PHP_VERSION_ID < 80000) {
            curl_close($ch);
        }

        if ($raw === false) {
            throw new RuntimeException("Połączenie z {$url} nie powiodło się: {$err}");
        }
    } else {
        $context = stream_context_create([
            'http' => [
                'method' => strtoupper($method),
                'header' => implode("\r\n", $headers) . "\r\n",
                'content' => $jsonBody ?? '',
                'timeout' => 20,
                'ignore_errors' => true,
            ],
        ]);
        $raw = @file_get_contents($url, false, $context);
        if ($raw === false) {
            throw new RuntimeException("Połączenie z {$url} nie powiodło się.");
        }
        $status = 200;
        $respHeaders = function_exists('http_get_last_response_headers')
            ? (http_get_last_response_headers() ?: [])
            : [];
        if (isset($respHeaders[0]) && preg_match('/HTTP\/\S+\s+(\d+)/', $respHeaders[0], $m)) {
            $status = (int) $m[1];
        }
    }

    $decoded = json_decode((string) $raw, true);
    if ($status >= 400) {
        $msg = is_array($decoded)
            ? (string) ($decoded['message'] ?? $decoded['error'] ?? "HTTP {$status}")
            : "HTTP {$status}";
        throw new RuntimeException("{$msg} (HTTP {$status})");
    }

    return is_array($decoded) ? $decoded : [];
}

/**
 * @return array{positional: list<string>, flags: array<string, string>}
 */
function tasksV2ParseArgs(array $args): array
{
    $positional = [];
    $flags = [];
    $count = count($args);

    for ($i = 0; $i < $count; $i++) {
        $arg = (string) $args[$i];
        if (str_starts_with($arg, '--')) {
            $eq = strpos($arg, '=');
            if ($eq !== false) {
                $key = substr($arg, 2, $eq - 2);
                $val = substr($arg, $eq + 1);
                $flags[$key] = $val;
            } elseif ($i + 1 < $count && ! str_starts_with((string) $args[$i + 1], '--')) {
                $flags[substr($arg, 2)] = (string) $args[++$i];
            } else {
                $flags[substr($arg, 2)] = '1';
            }
        } else {
            $positional[] = $arg;
        }
    }

    return ['positional' => $positional, 'flags' => $flags];
}

function tasksV2DetectProjectSlug(): ?string
{
    $env = getenv('TASKS_DEFAULT_PROJECT');
    if (is_string($env) && trim($env) !== '') {
        return trim($env);
    }

    $cwd = getcwd() ?: '';
    $base = strtolower(basename($cwd));

    return match ($base) {
        'hubsys' => 'hubsys',
        'nexabank' => 'nexa',
        'portal-panstwowy' => 'portal',
        'hubsys-tasks-ui' => 'tasks',
        'hubsys-hns' => 'hns',
        'hubsys-cap' => 'cap',
        'hubsys-mobile' => 'mobile',
        'flow-mobile' => 'flow',
        default => null,
    };
}

function tasksV2NormalizePriority(?string $raw): ?string
{
    if ($raw === null || trim($raw) === '') {
        return null;
    }

    return match (strtoupper(trim($raw))) {
        'P1', 'CRITICAL' => 'CRITICAL',
        'P2', 'HIGH' => 'HIGH',
        'P3', 'MEDIUM' => 'MEDIUM',
        'P4', 'LOW' => 'LOW',
        default => strtoupper(trim($raw)),
    };
}

/**
 * Normalize v2 task resource so CLI and MCP consumers see stable key-based `id`.
 *
 * @param  array<string, mixed>  $task
 * @return array<string, mixed>
 */
function tasksV2MapTask(array $task): array
{
    $key = (string) ($task['key'] ?? $task['id'] ?? '');
    $task['uuid'] = $task['id'] ?? null;
    if ($key !== '') {
        $task['id'] = $key;
    }

    return $task;
}

function tasksV2HandleRpc(array $subArgs, string $version, string $baseUrl, string $apiKey, ?string $orgId): int
{
    $method = (string) ($subArgs[0] ?? 'system.version');
    $paramsRaw = (string) ($subArgs[1] ?? '{}');
    $params = json_decode($paramsRaw, true);
    if (! is_array($params)) {
        $params = [];
    }

    $result = match ($method) {
        'system.version' => ['version' => $version, 'mode' => 'api_v2', 'api_url' => $baseUrl],
        'tasks.query' => (static function () use ($params, $baseUrl, $apiKey, $orgId): array {
            $resp = tasksV2Request('GET', '/tasks', $baseUrl, $apiKey, $orgId, null, [
                'project' => $params['project'] ?? null,
                'status' => $params['status'] ?? null,
                'priority' => tasksV2NormalizePriority(isset($params['priority']) ? (string) $params['priority'] : null),
                'q' => $params['q'] ?? null,
            ]);
            $rows = array_map('tasksV2MapTask', $resp['data'] ?? []);

            return ['count' => count($rows), 'tasks' => $rows];
        })(),
        'tasks.get' => (static function () use ($params, $baseUrl, $apiKey, $orgId): array {
            $id = (string) ($params['id'] ?? '');
            if ($id === '') {
                throw new RuntimeException('Parametr id jest wymagany.');
            }
            $resp = tasksV2Request('GET', '/tasks/' . rawurlencode($id), $baseUrl, $apiKey, $orgId);

            return tasksV2MapTask($resp['data'] ?? []);
        })(),
        'tasks.search' => (static function () use ($params, $baseUrl, $apiKey, $orgId): array {
            $resp = tasksV2Request('GET', '/search', $baseUrl, $apiKey, $orgId, null, [
                'q' => (string) ($params['q'] ?? ''),
            ]);
            $data = $resp['data'] ?? [];
            if (isset($data['tasks']) && is_array($data['tasks'])) {
                $data['tasks'] = array_map('tasksV2MapTask', $data['tasks']);
            }

            return $data;
        })(),
        'tasks.stats' => (static function () use ($baseUrl, $apiKey, $orgId): array {
            $resp = tasksV2Request('GET', '/stats', $baseUrl, $apiKey, $orgId);

            return $resp['data'] ?? [];
        })(),
        'tasks.projects' => (static function () use ($baseUrl, $apiKey, $orgId): array {
            $resp = tasksV2Request('GET', '/projects', $baseUrl, $apiKey, $orgId);
            $projects = $resp['data'] ?? [];

            return ['count' => count($projects), 'projects' => $projects];
        })(),
        'tasks.context' => (static function () use ($baseUrl, $apiKey, $orgId): array {
            $tasksResp = tasksV2Request('GET', '/tasks', $baseUrl, $apiKey, $orgId);
            $all = array_map('tasksV2MapTask', $tasksResp['data'] ?? []);
            $inProgress = array_values(array_filter($all, static fn (array $t) => ($t['status'] ?? '') === 'IN_PROGRESS'));
            $blocked = array_values(array_filter($all, static fn (array $t) => ($t['status'] ?? '') === 'BLOCKED'));
            $today = date('Y-m-d');
            $todayDone = array_values(array_filter($all, static fn (array $t) => ($t['status'] ?? '') === 'DONE' && str_starts_with((string) ($t['completed_at'] ?? ''), $today)));
            $counts = ['total' => count($all), 'todo' => 0, 'in_progress' => 0, 'review' => 0, 'blocked' => 0, 'done' => 0];
            foreach ($all as $t) {
                $k = strtolower((string) ($t['status'] ?? ''));
                if (array_key_exists($k, $counts)) {
                    $counts[$k]++;
                }
            }

            return [
                'in_progress' => $inProgress,
                'blocked' => $blocked,
                'today_done' => $todayDone,
                'stats' => $counts,
            ];
        })(),
        default => throw new RuntimeException("Nieznana metoda RPC: {$method}"),
    };

    echo json_encode(['result' => $result], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT) . "\n";

    return 0;
}

function tasksV2CmdList(array $subArgs, string $baseUrl, string $apiKey, ?string $orgId): int
{
    $parsed = tasksV2ParseArgs($subArgs);
    $flags = $parsed['flags'];

    $resp = tasksV2Request('GET', '/tasks', $baseUrl, $apiKey, $orgId, null, [
        'project' => $flags['project'] ?? $flags['p'] ?? null,
        'status' => $flags['status'] ?? null,
        'priority' => tasksV2NormalizePriority($flags['priority'] ?? null),
        'q' => $flags['q'] ?? null,
    ]);

    $tasks = array_map('tasksV2MapTask', $resp['data'] ?? []);
    if ($tasks === []) {
        echo "Brak zadań dla podanych filtrów.\n";

        return 0;
    }

    foreach ($tasks as $t) {
        $id = (string) ($t['id'] ?? '—');
        $status = str_pad((string) ($t['status'] ?? 'TODO'), 11);
        $prio = str_pad((string) ($t['priority'] ?? 'MEDIUM'), 8);
        $title = (string) ($t['title'] ?? '');
        echo sprintf("  %-10s [%s] [%s] %s\n", $id, $status, $prio, $title);
    }

    return 0;
}

function tasksV2CmdShow(array $subArgs, string $baseUrl, string $apiKey, ?string $orgId): int
{
    $id = (string) ($subArgs[0] ?? '');
    if ($id === '') {
        fwrite(STDERR, "Użycie: tasks show <ID>\n");

        return 1;
    }

    $resp = tasksV2Request('GET', '/tasks/' . rawurlencode($id), $baseUrl, $apiKey, $orgId);
    $t = tasksV2MapTask($resp['data'] ?? []);

    echo sprintf("\n %s • %s\n", $t['id'] ?? $id, $t['title'] ?? '');
    echo sprintf(" Status: %s | Priorytet: %s | Projekt: %s\n", $t['status'] ?? '—', $t['priority'] ?? '—', $t['project'] ?? '—');
    if (! empty($t['description'])) {
        echo "\n" . $t['description'] . "\n";
    }
    if (! empty($t['notes']) && is_array($t['notes'])) {
        echo "\n Notatki (" . count($t['notes']) . "):\n";
        foreach ($t['notes'] as $n) {
            echo sprintf("  - [%s] %s\n", $n['created_at'] ?? '', $n['note'] ?? '');
        }
    }
    echo "\n";

    return 0;
}

function tasksV2CmdAdd(array $subArgs, string $baseUrl, string $apiKey, ?string $orgId): int
{
    $parsed = tasksV2ParseArgs($subArgs);
    $title = trim(implode(' ', $parsed['positional']));
    $flags = $parsed['flags'];

    if ($title === '') {
        fwrite(STDERR, "Użycie: tasks add \"<tytuł>\" [--project=slug] [--priority=HIGH] [--desc=...]\n");

        return 1;
    }

    $project = $flags['project'] ?? $flags['p'] ?? tasksV2DetectProjectSlug();
    if ($project === null || $project === '') {
        $projectsResp = tasksV2Request('GET', '/projects', $baseUrl, $apiKey, $orgId);
        $project = (string) ($projectsResp['data'][0]['slug'] ?? '');
    }
    if ($project === '') {
        throw new RuntimeException('Nie określono projektu (--project=<slug>) i organizacja nie ma żadnego projektu.');
    }

    $payload = array_filter([
        'project' => $project,
        'title' => $title,
        'description' => $flags['desc'] ?? $flags['description'] ?? null,
        'priority' => tasksV2NormalizePriority($flags['priority'] ?? null) ?? 'MEDIUM',
        'tags' => $flags['tag'] ?? $flags['tags'] ?? null,
        'branch' => $flags['branch'] ?? null,
    ], static fn ($v) => $v !== null && $v !== '');

    $resp = tasksV2Request('POST', '/tasks', $baseUrl, $apiKey, $orgId, $payload);
    $task = tasksV2MapTask($resp['data'] ?? []);
    $id = (string) ($task['id'] ?? 'OK');

    echo " ✓ Utworzono zadanie: {$id} • {$title}\n";
    echo "   Projekt: " . strtoupper((string) $project) . " | Priorytet: " . ($task['priority'] ?? 'MEDIUM') . "\n";

    return 0;
}

function tasksV2CmdMove(array $subArgs, string $status, string $baseUrl, string $apiKey, ?string $orgId): int
{
    $id = (string) ($subArgs[0] ?? '');
    if ($id === '') {
        fwrite(STDERR, "Użycie: tasks <start|done|block|review|todo> <ID> [notatka]\n");

        return 1;
    }

    $note = trim(implode(' ', array_slice($subArgs, 1)));
    tasksV2Request('POST', '/tasks/' . rawurlencode($id) . '/move', $baseUrl, $apiKey, $orgId, [
        'status' => $status,
    ]);

    if ($note !== '') {
        tasksV2Request('POST', '/tasks/' . rawurlencode($id) . '/notes', $baseUrl, $apiKey, $orgId, [
            'note' => $note,
        ]);
    }

    echo " ✓ Zadanie {$id} zmieniło status na: {$status}\n";

    return 0;
}

function tasksV2CmdNote(array $subArgs, string $baseUrl, string $apiKey, ?string $orgId): int
{
    $id = (string) ($subArgs[0] ?? '');
    $note = trim(implode(' ', array_slice($subArgs, 1)));
    if ($id === '' || $note === '') {
        fwrite(STDERR, "Użycie: tasks note <ID> \"<treść>\"\n");

        return 1;
    }

    tasksV2Request('POST', '/tasks/' . rawurlencode($id) . '/notes', $baseUrl, $apiKey, $orgId, [
        'note' => $note,
    ]);

    echo " ✓ Dodano notatkę do {$id}\n";

    return 0;
}

function tasksV2CmdAssign(array $subArgs, string $baseUrl, string $apiKey, ?string $orgId): int
{
    $id = (string) ($subArgs[0] ?? '');
    $member = trim(implode(' ', array_slice($subArgs, 1)));
    if ($id === '' || $member === '') {
        fwrite(STDERR, "Użycie: tasks assign <ID> \"<imię|email|user_id>\"\n");

        return 1;
    }

    tasksV2Request('POST', '/tasks/' . rawurlencode($id) . '/assign', $baseUrl, $apiKey, $orgId, [
        'member' => $member,
    ]);

    echo " ✓ Przypisano {$member} do zadania {$id}\n";

    return 0;
}

function tasksV2CmdProjects(string $baseUrl, string $apiKey, ?string $orgId): int
{
    $resp = tasksV2Request('GET', '/projects', $baseUrl, $apiKey, $orgId);
    foreach ($resp['data'] ?? [] as $p) {
        echo sprintf("  %-16s [%-5s] %s (%d/%d)\n", $p['slug'] ?? '', $p['prefix'] ?? '', $p['name'] ?? '', $p['done_count'] ?? 0, $p['task_count'] ?? 0);
    }

    return 0;
}

function tasksV2CmdSearch(array $subArgs, string $baseUrl, string $apiKey, ?string $orgId): int
{
    $q = trim(implode(' ', $subArgs));
    if ($q === '') {
        fwrite(STDERR, "Użycie: tasks search \"<fraza>\"\n");

        return 1;
    }

    $resp = tasksV2Request('GET', '/search', $baseUrl, $apiKey, $orgId, null, ['q' => $q]);
    $tasks = array_map('tasksV2MapTask', $resp['data']['tasks'] ?? []);
    foreach ($tasks as $t) {
        echo sprintf("  %-10s [%-11s] %s\n", $t['id'] ?? '', $t['status'] ?? '', $t['title'] ?? '');
    }

    return 0;
}

function tasksV2CmdStats(string $baseUrl, string $apiKey, ?string $orgId): int
{
    $resp = tasksV2Request('GET', '/stats', $baseUrl, $apiKey, $orgId);
    $data = $resp['data'] ?? [];
    echo "\n Łącznie zadań: " . ($data['total'] ?? 0) . "\n";
    foreach ($data['by_status'] ?? [] as $status => $count) {
        echo sprintf("  %-12s %d\n", $status, $count);
    }
    echo "\n";

    return 0;
}

function tasksV2CmdContext(string $baseUrl, string $apiKey, ?string $orgId): int
{
    return tasksV2HandleRpc(['tasks.context', '{}'], '2.0.0', $baseUrl, $apiKey, $orgId);
}
