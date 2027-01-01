<?php

namespace App\Services\Mcp;

use App\Enums\TaskPriority;
use App\Enums\TaskStatus;
use App\Http\Resources\ProjectResource;
use App\Http\Resources\TaskResource;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use App\Services\ProjectService;
use App\Services\SearchService;
use App\Services\StatsService;
use App\Services\TaskKeyGenerator;
use App\Services\TaskService;
use App\Services\TenantContext;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;
use RuntimeException;

class TasksMcpService
{
    public const string SERVER_NAME = 'hubsys-tasks-mcp';

    public const string SERVER_VERSION = '2.0.0';

    public const string PROTOCOL_VERSION = '2025-06-18';

    /**
     * @var list<string>
     */
    public const array SUPPORTED_PROTOCOL_VERSIONS = [
        '2025-06-18',
        '2025-03-26',
        '2024-11-05',
    ];

    /**
     * @var list<string>
     */
    public const array SUPPORTED_SCOPES = ['read', 'write', 'admin'];

    public function __construct(
        private readonly TenantContext $tenant,
        private readonly TaskService $tasks,
        private readonly ProjectService $projects,
        private readonly SearchService $search,
        private readonly StatsService $stats,
    ) {}

    public function resolveAgentName(): string
    {
        return $this->tenant->actorName();
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function toolDefinitions(): array
    {
        return [
            [
                'name' => 'tasks_context',
                'description' => 'Snapshot bieżącego stanu zadań dla sesji agenta: zadania IN_PROGRESS, BLOCKED, dzisiaj zakończone, statystyki i podpowiedź. Wywołaj na początku sesji.',
                'inputSchema' => [
                    'type' => 'object',
                    'properties' => (object) [],
                    'additionalProperties' => false,
                ],
                'annotations' => ['readOnlyHint' => true],
            ],
            [
                'name' => 'tasks_list',
                'description' => 'Lista zadań z opcjonalnymi filtrami (project, status, priority, q).',
                'inputSchema' => [
                    'type' => 'object',
                    'properties' => [
                        'project' => ['type' => 'string', 'description' => 'Slug lub UUID projektu (np. tasks, hubsys, nexa, portal, infra).'],
                        'status' => ['type' => 'string', 'description' => 'TODO, IN_PROGRESS, BLOCKED, REVIEW, DONE.'],
                        'priority' => ['type' => 'string', 'description' => 'P1/P2/P3/P4 lub CRITICAL/HIGH/MEDIUM/LOW.'],
                        'q' => ['type' => 'string', 'description' => 'Wyszukiwanie tekstowe po kluczu, tytule lub opisie.'],
                    ],
                    'additionalProperties' => false,
                ],
                'annotations' => ['readOnlyHint' => true],
            ],
            [
                'name' => 'tasks_show',
                'description' => 'Szczegóły zadania: tytuł, opis, status, priorytet, tagi, branch, przypisania, podzadania, powiązania, historia notatek i czas.',
                'inputSchema' => [
                    'type' => 'object',
                    'properties' => [
                        'id' => ['type' => 'string', 'description' => 'Klucz zadania (np. TAS-6) lub UUID.'],
                    ],
                    'required' => ['id'],
                    'additionalProperties' => false,
                ],
                'annotations' => ['readOnlyHint' => true],
            ],
            [
                'name' => 'tasks_add',
                'description' => 'Tworzy nowe zadanie w projekcie i zwraca przypisany klucz (np. TAS-7).',
                'inputSchema' => [
                    'type' => 'object',
                    'properties' => [
                        'title' => ['type' => 'string'],
                        'project' => ['type' => 'string', 'description' => 'Slug lub UUID projektu (domyślnie pierwszy aktywny projekt).'],
                        'priority' => ['type' => 'string', 'description' => 'P1/P2/P3/P4 lub CRITICAL/HIGH/MEDIUM/LOW.'],
                        'status' => ['type' => 'string', 'description' => 'TODO, IN_PROGRESS, REVIEW, BLOCKED, DONE.'],
                        'description' => ['type' => 'string'],
                        'tags' => ['type' => 'string', 'description' => 'Rozdzielone przecinkami, np. "mcp,tasks".'],
                        'branch' => ['type' => 'string'],
                        'estimate_min' => ['type' => 'integer'],
                        'due_date' => ['type' => 'string'],
                        'parent_id' => ['type' => 'string', 'description' => 'Klucz lub UUID zadania nadrzędnego.'],
                        'assignee' => ['type' => 'string'],
                    ],
                    'required' => ['title'],
                    'additionalProperties' => false,
                ],
                'annotations' => ['readOnlyHint' => false],
            ],
            [
                'name' => 'tasks_update',
                'description' => 'Aktualizuje pola istniejącego zadania.',
                'inputSchema' => [
                    'type' => 'object',
                    'properties' => [
                        'id' => ['type' => 'string'],
                        'title' => ['type' => 'string'],
                        'description' => ['type' => 'string'],
                        'project' => ['type' => 'string'],
                        'status' => ['type' => 'string'],
                        'priority' => ['type' => 'string'],
                        'tags' => ['type' => 'string'],
                        'branch' => ['type' => 'string'],
                        'estimate_min' => ['type' => 'integer'],
                        'due_date' => ['type' => 'string'],
                        'assignee' => ['type' => 'string'],
                    ],
                    'required' => ['id'],
                    'additionalProperties' => false,
                ],
                'annotations' => ['readOnlyHint' => false],
            ],
            [
                'name' => 'tasks_note',
                'description' => 'Dodaje notatkę (append-only, z czasem i atrybucją agenta) do zadania.',
                'inputSchema' => [
                    'type' => 'object',
                    'properties' => [
                        'id' => ['type' => 'string'],
                        'note' => ['type' => 'string'],
                    ],
                    'required' => ['id', 'note'],
                    'additionalProperties' => false,
                ],
                'annotations' => ['readOnlyHint' => false],
            ],
            [
                'name' => 'tasks_start',
                'description' => 'Oznacza zadanie jako IN_PROGRESS.',
                'inputSchema' => [
                    'type' => 'object',
                    'properties' => ['id' => ['type' => 'string']],
                    'required' => ['id'],
                    'additionalProperties' => false,
                ],
                'annotations' => ['readOnlyHint' => false],
            ],
            [
                'name' => 'tasks_move',
                'description' => 'Zmienia status zadania na TODO, IN_PROGRESS, REVIEW, BLOCKED lub DONE.',
                'inputSchema' => [
                    'type' => 'object',
                    'properties' => [
                        'id' => ['type' => 'string'],
                        'status' => ['type' => 'string', 'enum' => ['TODO', 'IN_PROGRESS', 'REVIEW', 'BLOCKED', 'DONE']],
                        'note' => ['type' => 'string'],
                    ],
                    'required' => ['id', 'status'],
                    'additionalProperties' => false,
                ],
                'annotations' => ['readOnlyHint' => false],
            ],
            [
                'name' => 'tasks_done',
                'description' => 'Oznacza zadanie jako DONE z opcjonalną notatką końcową.',
                'inputSchema' => [
                    'type' => 'object',
                    'properties' => [
                        'id' => ['type' => 'string'],
                        'note' => ['type' => 'string'],
                    ],
                    'required' => ['id'],
                    'additionalProperties' => false,
                ],
                'annotations' => ['readOnlyHint' => false],
            ],
            [
                'name' => 'tasks_block',
                'description' => 'Oznacza zadanie jako BLOCKED i zapisuje powód jako notatkę.',
                'inputSchema' => [
                    'type' => 'object',
                    'properties' => [
                        'id' => ['type' => 'string'],
                        'reason' => ['type' => 'string'],
                    ],
                    'required' => ['id', 'reason'],
                    'additionalProperties' => false,
                ],
                'annotations' => ['readOnlyHint' => false],
            ],
            [
                'name' => 'tasks_assign',
                'description' => 'Przypisuje członka organizacji do zadania (po UUID, e-mailu lub nazwie).',
                'inputSchema' => [
                    'type' => 'object',
                    'properties' => [
                        'id' => ['type' => 'string'],
                        'member' => ['type' => 'string'],
                    ],
                    'required' => ['id', 'member'],
                    'additionalProperties' => false,
                ],
                'annotations' => ['readOnlyHint' => false],
            ],
            [
                'name' => 'tasks_search',
                'description' => 'Wyszukiwanie pełnotekstowe w zadaniach, projektach i członkach organizacji.',
                'inputSchema' => [
                    'type' => 'object',
                    'properties' => ['q' => ['type' => 'string']],
                    'required' => ['q'],
                    'additionalProperties' => false,
                ],
                'annotations' => ['readOnlyHint' => true],
            ],
            [
                'name' => 'tasks_stats',
                'description' => 'Statystyki organizacji: łączna liczba zadań, według statusu, projektu i priorytetu.',
                'inputSchema' => [
                    'type' => 'object',
                    'properties' => (object) [],
                    'additionalProperties' => false,
                ],
                'annotations' => ['readOnlyHint' => true],
            ],
            [
                'name' => 'tasks_projects',
                'description' => 'Lista projektów w organizacji wraz z prefiksami (np. TAS) i licznikami postępu.',
                'inputSchema' => [
                    'type' => 'object',
                    'properties' => [
                        'active' => ['type' => 'boolean'],
                    ],
                    'additionalProperties' => false,
                ],
                'annotations' => ['readOnlyHint' => true],
            ],
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function resourceDefinitions(): array
    {
        return [
            [
                'uri' => 'tasks://info',
                'name' => 'Hubsys Tasks MCP Info',
                'description' => 'Metadane serwera MCP 2.0, wersja protokołu i zasady autoryzacji.',
                'mimeType' => 'application/json',
            ],
            [
                'uri' => 'tasks://llms',
                'name' => 'llms.txt',
                'description' => 'Zwięzły opis serwera Hubsys Tasks dla agentów LLM.',
                'mimeType' => 'text/plain',
            ],
            [
                'uri' => 'tasks://projects',
                'name' => 'Projects',
                'description' => 'Lista projektów aktywnej organizacji (wymaga autoryzacji).',
                'mimeType' => 'application/json',
            ],
            [
                'uri' => 'tasks://stats',
                'name' => 'Stats',
                'description' => 'Statystyki zadań aktywnej organizacji (wymaga autoryzacji).',
                'mimeType' => 'application/json',
            ],
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function promptDefinitions(): array
    {
        return [
            [
                'name' => 'session_start',
                'description' => 'Krótka checklista rozpoczęcia sesji agenta w Hubsys Tasks.',
                'arguments' => [
                    ['name' => 'project', 'description' => 'Opcjonalny slug projektu (np. tasks, hubsys, nexa).', 'required' => false],
                ],
            ],
        ];
    }

    public function requiresAuthForResource(string $uri): bool
    {
        return in_array($uri, ['tasks://projects', 'tasks://stats'], true);
    }

    /**
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    public function callTool(string $name, array $arguments): array
    {
        $agent = $this->resolveAgentName();

        $data = match ($name) {
            'tasks_context' => $this->toolContext(),
            'tasks_list' => $this->toolList($arguments),
            'tasks_show' => $this->toolShow($arguments),
            'tasks_add' => $this->toolAdd($arguments),
            'tasks_update' => $this->toolUpdate($arguments),
            'tasks_note' => $this->toolNote($arguments),
            'tasks_start' => $this->toolMove($arguments, TaskStatus::InProgress),
            'tasks_move' => $this->toolMove($arguments),
            'tasks_done' => $this->toolMove($arguments, TaskStatus::Done),
            'tasks_block' => $this->toolBlock($arguments),
            'tasks_assign' => $this->toolAssign($arguments),
            'tasks_search' => $this->toolSearch($arguments),
            'tasks_stats' => $this->toolStats(),
            'tasks_projects' => $this->toolProjects($arguments),
            default => throw new InvalidArgumentException("Nieznane narzędzie MCP: {$name}"),
        };

        $hint = $data['_hint'] ?? null;
        unset($data['_hint']);

        $payload = [
            'agent' => $agent,
            'data' => $data,
        ];

        if (is_string($hint) && $hint !== '') {
            $payload['hint'] = $hint;
        }

        return $payload;
    }

    /**
     * @return array<string, mixed>
     */
    public function readResource(string $uri): array
    {
        return match ($uri) {
            'tasks://info' => [
                'uri' => $uri,
                'mimeType' => 'application/json',
                'text' => json_encode([
                    'name' => self::SERVER_NAME,
                    'version' => self::SERVER_VERSION,
                    'protocolVersion' => self::PROTOCOL_VERSION,
                    'endpoint' => url('/mcp'),
                    'auth' => 'Authorization: Bearer htk_... (opcjonalnie X-Organization i X-Agent-Name)',
                    'agent' => $this->resolveAgentName(),
                    'canonical_prefixes' => TaskKeyGenerator::DEFAULT_PREFIXES,
                ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE),
            ],
            'tasks://llms' => [
                'uri' => $uri,
                'mimeType' => 'text/plain',
                'text' => $this->llmsTxt(),
            ],
            'tasks://projects' => [
                'uri' => $uri,
                'mimeType' => 'application/json',
                'text' => json_encode($this->toolProjects([]), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE),
            ],
            'tasks://stats' => [
                'uri' => $uri,
                'mimeType' => 'application/json',
                'text' => json_encode($this->toolStats(), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE),
            ],
            default => throw new InvalidArgumentException("Nieznany zasób MCP: {$uri}"),
        };
    }

    /**
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    public function getPrompt(string $name, array $arguments): array
    {
        if ($name !== 'session_start') {
            throw new InvalidArgumentException("Nieznany prompt MCP: {$name}");
        }

        $project = trim((string) ($arguments['project'] ?? ''));
        $filterNote = $project !== '' ? "Następnie sprawdź `tasks_list` z `project=\"{$project}\"`." : 'Następnie sprawdź `tasks_list` dla aktywnego projektu.';

        return [
            'description' => 'Checklista rozpoczęcia sesji agenta w Hubsys Tasks.',
            'messages' => [
                [
                    'role' => 'user',
                    'content' => [
                        'type' => 'text',
                        'text' => "1. Wywołaj `tasks_context`, aby zobaczyć zadania IN_PROGRESS i BLOCKED.\n2. {$filterNote}\n3. Przed zmianami oznacz zadanie przez `tasks_start`, dokumentuj postęp przez `tasks_note`, a po weryfikacji zakończ przez `tasks_done`.",
                    ],
                ],
            ],
        ];
    }

    public function llmsTxt(): string
    {
        $url = url('/');

        return <<<TXT
# Hubsys Tasks — Serwer MCP 2.0

> System zarządzania projektami i zadaniami ekosystemu Rzeczypospolitej Treski (Laravel 13 API + React SPA).

## Endpoint MCP (Streamable HTTP)
- **URL:** {$url}/mcp (GET info, POST JSON-RPC 2.0, DELETE session; bezstanowy)
- **RFC 9728 Metadata:** {$url}/.well-known/oauth-protected-resource
- **Pełna dokumentacja:** {$url}/llms-full.txt
- **Autoryzacja:** `Authorization: Bearer htk_...` (klucz API z panelu Hubsys Tasks), opcjonalnie `X-Organization: <slug|uuid>` i `X-Agent-Name: mcp:<nazwa-agenta>`.
- **Limit zapytań:** `60 żądań / minutę` na klucz API, użytkownika lub IP.
- **Prefiksy projektów:** `tasks` / `hubsys-tasks` / `hubsys-tasks-ui` → `TAS`.

## Narzędzia MCP
- Odczyt: `tasks_context`, `tasks_list`, `tasks_show`, `tasks_search`, `tasks_stats`, `tasks_projects`.
- Zapis (wymaga uprawnienia `write`/`admin`): `tasks_add`, `tasks_update`, `tasks_note`, `tasks_start`, `tasks_move`, `tasks_done`, `tasks_block`, `tasks_assign`.
TXT;
    }

    public function llmsFullTxt(): string
    {
        $tools = collect($this->toolDefinitions())
            ->map(fn (array $t): string => "- `{$t['name']}`: {$t['description']}")
            ->implode("\n");

        return $this->llmsTxt()."\n\n## Lista narzędzi\n{$tools}\n\n## Atrybucja agenta\n"
            .'Każde wywołanie MCP zapisuje i zwraca czytelny identyfikator agenta (`agent_name`). '
            .'Dla kluczy agentowych można przekazać nagłówek `X-Agent-Name` lub `MCP-Client-Name` '
            ."(wartości `unknown` / `mcp:unknown` są odrzucane; prefiks `pat:` nie może nadpisywać klucza PAT).\n";
    }

    /**
     * @return array<string, mixed>
     */
    private function toolContext(): array
    {
        $this->authorizeOrThrow('viewAny', Task::class);

        $inProgress = $this->tasks->list(['status' => TaskStatus::InProgress->value])->take(10);
        $blocked = $this->tasks->list(['status' => TaskStatus::Blocked->value])->take(10);
        $todayDone = Task::query()
            ->with(['project', 'assignees', 'parent:id,key'])
            ->where('status', TaskStatus::Done->value)
            ->whereDate('completed_at', today())
            ->latest('completed_at')
            ->limit(10)
            ->get();

        $summary = $this->stats->summary();
        $total = (int) ($summary['total'] ?? 0);
        $done = (int) ($summary['by_status']['DONE'] ?? 0);
        $todo = (int) ($summary['by_status']['TODO'] ?? 0);
        $pctDone = $total > 0 ? round(($done / $total) * 100, 1) : 0.0;

        $hint = null;
        if ($inProgress->isNotEmpty()) {
            $hint = "Masz {$inProgress->count()} zadań w toku. Zacznij od tasks_show na pierwszym z nich.";
        } elseif ($blocked->isNotEmpty()) {
            $hint = "Masz {$blocked->count()} zablokowanych zadań. Rozważ odblokowanie lub zmianę zakresu.";
        } elseif ($todo > 0) {
            $hint = 'Brak zadań w toku. Sprawdź tasks_list i rozpocznij pracę przez tasks_start.';
        }

        return [
            'agent' => $this->resolveAgentName(),
            'organization' => $this->tenant->organization()?->slug,
            'in_progress' => $this->mapTasks($inProgress->all()),
            'blocked' => $this->mapTasks($blocked->all()),
            'today_done' => $this->mapTasks($todayDone->all()),
            'stats' => [
                'total' => $total,
                'done' => $done,
                'todo' => $todo,
                'in_progress' => (int) ($summary['by_status']['IN_PROGRESS'] ?? 0),
                'blocked' => (int) ($summary['by_status']['BLOCKED'] ?? 0),
                'review' => (int) ($summary['by_status']['REVIEW'] ?? 0),
                'pct_done' => $pctDone,
            ],
            '_hint' => $hint,
        ];
    }

    /**
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    private function toolList(array $arguments): array
    {
        $this->authorizeOrThrow('viewAny', Task::class);

        $filters = [
            'project' => $this->optionalString($arguments, 'project'),
            'status' => $this->optionalString($arguments, 'status'),
            'priority' => $this->normalizePriority($this->optionalString($arguments, 'priority')),
            'q' => $this->optionalString($arguments, 'q'),
        ];

        $rows = $this->tasks->list(array_filter($filters, fn ($v) => $v !== null));

        return [
            'count' => $rows->count(),
            'tasks' => $this->mapTasks($rows->all()),
        ];
    }

    /**
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    private function toolShow(array $arguments): array
    {
        $task = $this->findTaskOrThrow($this->requireString($arguments, 'id'));
        $this->authorizeOrThrow('view', $task);

        $task->load([
            'project',
            'parent:id,key',
            'assignees',
            'notes',
            'subtasks.project',
            'linksOut.targetTask',
            'linksIn.sourceTask',
        ])->loadCount('attachments');

        $timeStats = $task->timeEntries()
            ->reorder()
            ->selectRaw('COALESCE(SUM(minutes), 0) as logged_min, COUNT(*) as entries')
            ->first();

        $payload = $this->mapTask(TaskResource::make($task)->resolve());
        $payload['time'] = [
            'estimate_min' => $task->estimate_min,
            'logged_min' => (int) ($timeStats->logged_min ?? 0),
            'entries' => (int) ($timeStats->entries ?? 0),
        ];

        return $payload;
    }

    /**
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    private function toolAdd(array $arguments): array
    {
        $this->authorizeOrThrow('create', Task::class);

        $title = $this->requireString($arguments, 'title');
        $project = $this->resolveProject($this->optionalString($arguments, 'project'));

        $payload = [
            'title' => $title,
            'description' => $this->optionalString($arguments, 'description'),
            'status' => $this->normalizeStatus($this->optionalString($arguments, 'status'))?->value ?? TaskStatus::Todo->value,
            'priority' => $this->normalizePriority($this->optionalString($arguments, 'priority')) ?? TaskPriority::Medium->value,
            'tags' => $this->optionalString($arguments, 'tags'),
            'branch' => $this->optionalString($arguments, 'branch'),
            'estimate_min' => isset($arguments['estimate_min']) ? (int) $arguments['estimate_min'] : null,
            'due_date' => $this->optionalString($arguments, 'due_date'),
            'parent_id' => $this->optionalString($arguments, 'parent_id'),
            'assignee' => $this->optionalString($arguments, 'assignee'),
        ];

        $task = $this->tasks->create($project, $payload);
        $mapped = $this->mapTask(TaskResource::make($task)->resolve());

        return [
            'ok' => true,
            'new_id' => $task->key,
            'task' => $mapped,
            '_hint' => "Zapisz new_id={$task->key}. Użyj tasks_note żeby dokumentować postęp i tasks_done gdy skończysz.",
        ];
    }

    /**
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    private function toolUpdate(array $arguments): array
    {
        $task = $this->findTaskOrThrow($this->requireString($arguments, 'id'));
        $this->authorizeOrThrow('update', $task);

        $data = [];
        foreach (['title', 'description', 'project', 'tags', 'branch', 'due_date', 'assignee'] as $field) {
            if (array_key_exists($field, $arguments)) {
                $data[$field] = is_string($arguments[$field]) ? $arguments[$field] : $arguments[$field];
            }
        }
        if (array_key_exists('estimate_min', $arguments)) {
            $data['estimate_min'] = $arguments['estimate_min'] !== null ? (int) $arguments['estimate_min'] : null;
        }
        if (array_key_exists('status', $arguments) && $arguments['status'] !== null) {
            $data['status'] = $this->requireValidStatus((string) $arguments['status'])->value;
        }
        if (array_key_exists('priority', $arguments) && $arguments['priority'] !== null) {
            $data['priority'] = $this->requireValidPriority((string) $arguments['priority'])->value;
        }

        if ($data === []) {
            throw new InvalidArgumentException('Brak pól do aktualizacji.');
        }

        $updated = $this->tasks->update($task, $data);

        return [
            'ok' => true,
            'id' => $updated->key,
            'task' => $this->mapTask(TaskResource::make($updated)->resolve()),
        ];
    }

    /**
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    private function toolNote(array $arguments): array
    {
        $task = $this->findTaskOrThrow($this->requireString($arguments, 'id'));
        $this->authorizeOrThrow('update', $task);

        $noteText = $this->requireString($arguments, 'note');
        $note = $this->tasks->addNote($task, $noteText);

        return [
            'ok' => true,
            'id' => $task->key,
            'note_id' => $note->id,
            'author_name' => $note->author_name,
        ];
    }

    /**
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    private function toolMove(array $arguments, ?TaskStatus $forcedStatus = null): array
    {
        $task = $this->findTaskOrThrow($this->requireString($arguments, 'id'));
        $this->authorizeOrThrow('update', $task);

        $status = $forcedStatus ?? $this->requireValidStatus($this->requireString($arguments, 'status'));
        $updated = $this->tasks->update($task, ['status' => $status->value]);

        $noteText = $this->optionalString($arguments, 'note');
        if ($noteText !== null) {
            $this->tasks->addNote($updated, $noteText);
        }

        return [
            'ok' => true,
            'id' => $updated->key,
            'status' => $updated->status instanceof TaskStatus ? $updated->status->value : (string) $updated->status,
            'task' => $this->mapTask(TaskResource::make($updated)->resolve()),
        ];
    }

    /**
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    private function toolBlock(array $arguments): array
    {
        $reason = $this->requireString($arguments, 'reason');

        return $this->toolMove([
            'id' => $this->requireString($arguments, 'id'),
            'note' => "BLOCKED: {$reason}",
        ], TaskStatus::Blocked);
    }

    /**
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    private function toolAssign(array $arguments): array
    {
        $task = $this->findTaskOrThrow($this->requireString($arguments, 'id'));
        $this->authorizeOrThrow('update', $task);

        $memberIdentifier = $this->requireString($arguments, 'member');
        $organization = $this->tenant->organization();
        if ($organization === null) {
            throw new RuntimeException('Brak aktywnej organizacji.');
        }

        $user = $organization->users()
            ->when(
                Str::isUuid($memberIdentifier),
                fn ($q) => $q->where('users.id', $memberIdentifier),
                fn ($q) => $q->where(function ($sub) use ($memberIdentifier): void {
                    $sub->whereRaw('LOWER(users.email) = ?', [strtolower($memberIdentifier)])
                        ->orWhereRaw('LOWER(users.name) = ?', [strtolower($memberIdentifier)]);
                }),
            )
            ->first();

        if (! $user instanceof User) {
            throw ValidationException::withMessages([
                'member' => "Nie znaleziono członka organizacji: {$memberIdentifier}",
            ]);
        }

        $updated = $this->tasks->assign($task, $user);

        return [
            'ok' => true,
            'id' => $updated->key,
            'member' => $user->name,
            'task' => $this->mapTask(TaskResource::make($updated)->resolve()),
        ];
    }

    /**
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    private function toolSearch(array $arguments): array
    {
        $this->authorizeOrThrow('viewAny', Task::class);

        $result = $this->search->search($this->requireString($arguments, 'q'));
        $result['tasks'] = array_map(fn (array $t): array => $this->mapTask($t), $result['tasks'] ?? []);

        return $result;
    }

    /**
     * @return array<string, mixed>
     */
    private function toolStats(): array
    {
        $this->authorizeOrThrow('viewAny', Task::class);

        $summary = $this->stats->summary();
        $summary['recent'] = array_map(fn (array $t): array => $this->mapTask($t), $summary['recent'] ?? []);

        return $summary;
    }

    /**
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    private function toolProjects(array $arguments): array
    {
        $this->authorizeOrThrow('viewAny', Project::class);

        $activeOnly = (bool) ($arguments['active'] ?? false);
        $items = $this->projects->list($activeOnly);

        return [
            'count' => $items->count(),
            'projects' => ProjectResource::collection($items)->resolve(),
        ];
    }

    /**
     * @param  list<Task>  $tasks
     * @return list<array<string, mixed>>
     */
    private function mapTasks(array $tasks): array
    {
        return array_map(
            fn (array $t): array => $this->mapTask($t),
            TaskResource::collection($tasks)->resolve(),
        );
    }

    /**
     * @param  array<string, mixed>  $task
     * @return array<string, mixed>
     */
    private function mapTask(array $task): array
    {
        $task['uuid'] = $task['id'] ?? null;
        if (! empty($task['key'])) {
            $task['id'] = $task['key'];
        }

        return $task;
    }

    private function findTaskOrThrow(string $identifier): Task
    {
        $task = $this->tasks->findTaskInCurrentOrg($identifier);
        if ($task === null) {
            throw ValidationException::withMessages([
                'id' => "Nie znaleziono zadania: {$identifier}",
            ]);
        }

        return $task;
    }

    private function resolveProject(?string $identifier): Project
    {
        $project = $identifier !== null
            ? (new Project)->resolveRouteBinding($identifier)
            : Project::query()->active()->orderBy('sort_order')->first();

        if ($project === null) {
            throw ValidationException::withMessages([
                'project' => 'Nie znaleziono projektu w aktywnej organizacji.',
            ]);
        }

        return $project;
    }

    private function authorizeOrThrow(string $ability, mixed $arguments): void
    {
        try {
            Gate::forUser($this->tenant->user())->authorize($ability, $arguments);
        } catch (AuthorizationException $e) {
            throw new AuthorizationException('Brak uprawnień do wykonania tej operacji (sprawdź zakres klucza API: read/write/admin).', 403, $e);
        }
    }

    /**
     * @param  array<string, mixed>  $arguments
     */
    private function requireString(array $arguments, string $key): string
    {
        $val = $this->optionalString($arguments, $key);
        if ($val === null) {
            throw new InvalidArgumentException("Parametr '{$key}' jest wymagany.");
        }

        return $val;
    }

    /**
     * @param  array<string, mixed>  $arguments
     */
    private function optionalString(array $arguments, string $key): ?string
    {
        if (! isset($arguments[$key]) || ! is_string($arguments[$key])) {
            return null;
        }

        $trimmed = trim($arguments[$key]);

        return $trimmed !== '' ? $trimmed : null;
    }

    private function normalizePriority(?string $raw): ?string
    {
        if ($raw === null) {
            return null;
        }

        return match (strtoupper(trim($raw))) {
            'P1', 'CRITICAL' => TaskPriority::Critical->value,
            'P2', 'HIGH' => TaskPriority::High->value,
            'P3', 'MEDIUM' => TaskPriority::Medium->value,
            'P4', 'LOW' => TaskPriority::Low->value,
            default => strtoupper(trim($raw)),
        };
    }

    private function requireValidPriority(string $raw): TaskPriority
    {
        $normalized = $this->normalizePriority($raw);
        $priority = $normalized !== null ? TaskPriority::tryFrom($normalized) : null;

        if ($priority === null) {
            throw new InvalidArgumentException("Nieprawidłowy priorytet: {$raw}. Dozwolone: P1/CRITICAL, P2/HIGH, P3/MEDIUM, P4/LOW.");
        }

        return $priority;
    }

    private function normalizeStatus(?string $raw): ?TaskStatus
    {
        if ($raw === null) {
            return null;
        }

        return TaskStatus::tryFrom(strtoupper(trim($raw)));
    }

    private function requireValidStatus(string $raw): TaskStatus
    {
        $status = $this->normalizeStatus($raw);
        if ($status === null) {
            throw new InvalidArgumentException("Nieprawidłowy status: {$raw}. Dozwolone: TODO, IN_PROGRESS, REVIEW, BLOCKED, DONE.");
        }

        return $status;
    }
}
