<?php

namespace App\Http\Controllers\Api;

use App\Enums\TaskLinkType;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreTaskLinkRequest;
use App\Models\Task;
use App\Services\TaskService;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class TaskLinkController extends Controller
{
    public function __construct(
        private readonly TaskService $tasks,
        private readonly TenantContext $tenant,
    ) {}

    public function store(StoreTaskLinkRequest $request, Task $task): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $task);

        $target = $this->tasks->findTaskInCurrentOrg($request->validated('target_id'));
        abort_if($target === null, 404, 'Docelowe zadanie nie istnieje w tej organizacji.');

        $link = $this->tasks->link($task, $target, TaskLinkType::from($request->validated('type')));

        return response()->json([
            'data' => [
                'id' => $link->id,
                'source_id' => $task->id,
                'target_id' => $target->id,
                'type' => $link->link_type->value,
            ],
        ], 201);
    }

    public function destroy(Request $request, Task $task, Task $target): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $task);

        $type = $request->query('type') ? TaskLinkType::tryFrom((string) $request->query('type')) : null;
        $this->tasks->unlink($task, $target, $type);

        return response()->json(['data' => ['deleted' => true]]);
    }
}
