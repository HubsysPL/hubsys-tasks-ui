<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreTimeEntryRequest;
use App\Models\Task;
use App\Services\TaskService;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

class TimeEntryController extends Controller
{
    public function __construct(
        private readonly TaskService $tasks,
        private readonly TenantContext $tenant,
    ) {}

    public function index(Task $task): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('view', $task);

        $entries = $task->timeEntries()->get();

        return response()->json([
            'data' => [
                'entries' => $entries->map(fn ($e) => [
                    'id' => $e->id,
                    'minutes' => $e->minutes,
                    'note' => $e->note,
                    'agent_name' => $e->agent_name,
                    'started_at' => $e->started_at?->toIso8601String(),
                ])->values()->all(),
                'summary' => [
                    'total' => (int) $entries->sum('minutes'),
                    'n' => $entries->count(),
                ],
            ],
        ]);
    }

    public function store(StoreTimeEntryRequest $request, Task $task): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $task);

        $entry = $this->tasks->logTime(
            $task,
            (int) $request->validated('minutes'),
            $request->validated('note'),
        );

        return response()->json([
            'data' => [
                'id' => $entry->id,
                'task_id' => $task->id,
                'minutes' => $entry->minutes,
                'note' => $entry->note,
                'agent_name' => $entry->agent_name,
                'started_at' => $entry->started_at?->toIso8601String(),
            ],
        ], 201);
    }
}
