<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\ReorderTasksRequest;
use App\Http\Requests\StoreTaskRequest;
use App\Http\Requests\UpdateTaskRequest;
use App\Http\Resources\TaskResource;
use App\Models\Project;
use App\Models\Task;
use App\Services\TaskService;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class TaskController extends Controller
{
    public function __construct(
        private readonly TaskService $tasks,
        private readonly TenantContext $tenant,
    ) {}

    public function index(Request $request): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('viewAny', Task::class);

        $items = $this->tasks->list($request->only(['project', 'sprint', 'status', 'priority', 'q', 'archived']));

        return response()->json([
            'data' => TaskResource::collection($items)->resolve(),
        ]);
    }

    public function store(StoreTaskRequest $request): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('create', Task::class);

        $validated = $request->validated();
        $project = $this->resolveProject($validated['project_id'] ?? $validated['project'] ?? null);

        $task = $this->tasks->create($project, $validated);

        return response()->json([
            'data' => TaskResource::make($task)->resolve(),
        ], 201);
    }

    public function show(Task $task): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('view', $task);

        $task->load([
            'project',
            'sprint:id,name,status',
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

        $payload = TaskResource::make($task)->resolve();
        $payload['time'] = [
            'estimate_min' => $task->estimate_min,
            'logged_min' => (int) ($timeStats->logged_min ?? 0),
            'entries' => (int) ($timeStats->entries ?? 0),
        ];

        return response()->json(['data' => $payload]);
    }

    public function update(UpdateTaskRequest $request, Task $task): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $task);

        $updated = $this->tasks->update($task, $request->validated());

        return response()->json([
            'data' => TaskResource::make($updated)->resolve(),
        ]);
    }

    public function reorder(ReorderTasksRequest $request): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('create', Task::class);

        $validated = $request->validated();
        $reordered = $this->tasks->reorder($validated['task_ids'], $validated['sprint_id'] ?? null);

        return response()->json([
            'ok' => true,
            'data' => TaskResource::collection($reordered)->resolve(),
        ]);
    }

    public function move(Request $request, Task $task): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $task);

        $validated = $request->validate([
            'status' => ['required', 'string', 'in:TODO,IN_PROGRESS,REVIEW,BLOCKED,DONE'],
        ]);

        $updated = $this->tasks->update($task, ['status' => $validated['status']]);

        return response()->json([
            'ok' => true,
            'data' => TaskResource::make($updated)->resolve(),
        ]);
    }

    public function storeSubtask(StoreTaskRequest $request, Task $task): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('create', Task::class);

        $data = $request->validated();
        $data['parent_id'] = $task->id;
        $data['priority'] = $data['priority'] ?? $task->priority->value;

        $subtask = $this->tasks->create($task->project, $data);

        return response()->json([
            'data' => TaskResource::make($subtask)->resolve(),
        ], 201);
    }

    public function archive(Task $task): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $task);

        $archived = $this->tasks->archive($task);

        return response()->json([
            'ok' => true,
            'data' => TaskResource::make($archived)->resolve(),
        ]);
    }

    public function unarchive(Task $task): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $task);

        $restored = $this->tasks->unarchive($task);

        return response()->json([
            'ok' => true,
            'data' => TaskResource::make($restored)->resolve(),
        ]);
    }

    public function destroy(Task $task): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('delete', $task);

        $id = $task->id;
        $outcome = $this->tasks->delete($task);

        if ($outcome['archived']) {
            return response()->json([
                'ok' => true,
                'archived' => true,
                'deleted' => $id,
                'data' => TaskResource::make($task->fresh(['project', 'assignees', 'parent:id,key']))->resolve(),
            ]);
        }

        return response()->json(['ok' => true, 'archived' => false, 'deleted' => $id]);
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
}
