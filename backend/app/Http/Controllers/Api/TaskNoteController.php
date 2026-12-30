<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreTaskNoteRequest;
use App\Http\Resources\TaskNoteResource;
use App\Models\Task;
use App\Models\TaskNote;
use App\Services\TaskService;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

class TaskNoteController extends Controller
{
    public function __construct(
        private readonly TaskService $tasks,
        private readonly TenantContext $tenant,
    ) {}

    public function store(StoreTaskNoteRequest $request, Task $task): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $task);

        $note = $this->tasks->addNote($task, $request->noteText());

        return response()->json([
            'data' => TaskNoteResource::make($note)->resolve(),
        ], 201);
    }

    public function update(StoreTaskNoteRequest $request, Task $task, TaskNote $note): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $task);
        abort_unless($note->task_id === $task->id, 404);

        $updated = $this->tasks->updateNote($task, $note, $request->noteText());

        return response()->json([
            'data' => TaskNoteResource::make($updated)->resolve(),
        ]);
    }

    public function destroy(Task $task, TaskNote $note): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $task);
        abort_unless($note->task_id === $task->id, 404);

        $this->tasks->deleteNote($task, $note);

        return response()->json(['ok' => true]);
    }
}
