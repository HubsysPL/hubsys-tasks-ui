<?php

namespace App\Services;

use App\Enums\TaskLinkType;
use App\Enums\TaskPriority;
use App\Enums\TaskStatus;
use App\Models\Project;
use App\Models\Sprint;
use App\Models\Task;
use App\Models\TaskLink;
use App\Models\TaskNote;
use App\Models\TimeEntry;
use App\Models\User;
use App\Services\Notifications\FlowNotificationService;
use App\Services\Webhooks\TaskWebhookService;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class TaskService
{
    public function __construct(
        private readonly TenantContext $tenant,
        private readonly TaskKeyGenerator $keyGenerator,
        private readonly AuditService $audit,
        private readonly FlowNotificationService $flowNotifications,
        private readonly TaskWebhookService $webhooks,
    ) {}

    public function list(array $filters = []): Collection
    {
        $archivedFilter = strtolower(trim((string) ($filters['archived'] ?? '')));

        return Task::query()
            ->with(['project', 'sprint:id,name,status', 'assignees', 'parent:id,key'])
            ->withCount('attachments')
            ->when($archivedFilter === 'only' || $archivedFilter === 'true' || $archivedFilter === '1', fn ($q) => $q->archived())
            ->when($archivedFilter === '' || $archivedFilter === 'false' || $archivedFilter === '0', fn ($q) => $q->notArchived())
            ->when(! empty($filters['project']), function ($q) use ($filters): void {
                $project = (string) $filters['project'];
                $q->whereHas('project', fn ($pq) => $pq
                    ->where('slug', $project)
                    ->when(Str::isUuid($project), fn ($uuidQuery) => $uuidQuery->orWhere('id', $project)));
            })
            ->when(isset($filters['sprint']) && $filters['sprint'] !== '', function ($q) use ($filters): void {
                $sprint = strtolower(trim((string) $filters['sprint']));
                if ($sprint === 'backlog' || $sprint === 'null' || $sprint === 'none') {
                    $q->whereNull('sprint_id');
                } elseif (Str::isUuid((string) $filters['sprint'])) {
                    $q->where('sprint_id', (string) $filters['sprint']);
                }
            })
            ->when(! empty($filters['status']), fn ($q) => $q->where('status', strtoupper($filters['status'])))
            ->when(! empty($filters['priority']), fn ($q) => $q->where('priority', strtoupper($filters['priority'])))
            ->when(! empty($filters['q']), function ($q) use ($filters): void {
                $term = '%'.$filters['q'].'%';
                $q->where(function ($sub) use ($term): void {
                    $sub->where('title', 'like', $term)
                        ->orWhere('description', 'like', $term)
                        ->orWhere('key', 'like', $term);
                });
            })
            ->orderBy('sort_order')
            ->orderByRaw("CASE status WHEN 'IN_PROGRESS' THEN 1 WHEN 'BLOCKED' THEN 2 WHEN 'TODO' THEN 3 WHEN 'REVIEW' THEN 4 ELSE 5 END")
            ->latest()
            ->get();
    }

    public function create(Project $project, array $data): Task
    {
        return DB::transaction(function () use ($project, $data): Task {
            $parentId = null;

            if (! empty($data['parent_id'])) {
                $parent = $this->findTaskInCurrentOrg($data['parent_id']);
                if ($parent === null) {
                    throw ValidationException::withMessages(['parent_id' => 'Zadanie nadrzędne nie istnieje w tej organizacji.']);
                }
                $parentId = $parent->id;
            }

            $key = $this->keyGenerator->nextForProject($project);
            $status = TaskStatus::tryFrom(strtoupper((string) ($data['status'] ?? 'TODO'))) ?? TaskStatus::Todo;

            $explicitAssigneeName = isset($data['assignee']) && trim((string) $data['assignee']) !== ''
                ? trim((string) $data['assignee'])
                : null;
            $explicitAssigneeUsers = $this->resolveExplicitAssigneeUsers($project, $data);
            $hasExplicitAssignee = $explicitAssigneeName !== null || $explicitAssigneeUsers !== [];

            $assignedUsers = $explicitAssigneeUsers;
            if (! $hasExplicitAssignee && $project->default_assignee_id !== null) {
                $defaultAssignee = User::query()->find($project->default_assignee_id);
                if ($defaultAssignee !== null && $defaultAssignee->belongsToOrganization($project->organization_id)) {
                    $assignedUsers = [$defaultAssignee];
                }
            }

            $assigneeName = $explicitAssigneeName ?? ($assignedUsers[0]->name ?? null);

            $sprintId = null;
            if (! empty($data['sprint_id'])) {
                $sprint = Sprint::query()
                    ->where('id', (string) $data['sprint_id'])
                    ->where('project_id', $project->id)
                    ->first();
                if ($sprint === null) {
                    throw ValidationException::withMessages(['sprint_id' => 'Wybrany sprint nie istnieje w tym projekcie.']);
                }
                $sprintId = $sprint->id;
            }

            $sortOrder = isset($data['sort_order'])
                ? (int) $data['sort_order']
                : ((int) Task::query()->where('project_id', $project->id)->where('sprint_id', $sprintId)->max('sort_order') + 1);

            $task = Task::query()->create([
                'organization_id' => $project->organization_id,
                'project_id' => $project->id,
                'sprint_id' => $sprintId,
                'sort_order' => $sortOrder,
                'parent_id' => $parentId,
                'created_by_user_id' => $this->tenant->user()?->id,
                'key' => $key,
                'title' => $data['title'],
                'description' => $data['description'] ?? null,
                'status' => $status,
                'priority' => TaskPriority::tryFrom(strtoupper((string) ($data['priority'] ?? 'MEDIUM'))) ?? TaskPriority::Medium,
                'tags' => $data['tags'] ?? null,
                'branch' => $data['branch'] ?? null,
                'estimate_min' => $data['estimate_min'] ?? null,
                'due_date' => $data['due_date'] ?? null,
                'agent_name' => $this->tenant->actorName(),
                'assignee_name' => $assigneeName,
                'completed_at' => $status === TaskStatus::Done ? now() : null,
            ]);

            if ($assignedUsers !== []) {
                $task->assignees()->syncWithoutDetaching(array_map(fn (User $u) => $u->id, $assignedUsers));
            }

            $task->load(['project', 'sprint:id,name,status', 'assignees', 'parent:id,key'])->loadCount('attachments');

            $this->audit->record('task.created', 'task', $task->id, null, $task->only(['key', 'title', 'status', 'priority', 'assignee_name']));
            $this->flowNotifications->notifyTaskCreated($task);

            foreach ($assignedUsers as $assignedUser) {
                $this->flowNotifications->notifyTaskAssigned($task, $assignedUser);
            }

            return $task;
        });
    }

    public function update(Task $task, array $data): Task
    {
        $before = $task->only(['title', 'status', 'priority', 'project_id', 'sprint_id', 'assignee_name']);
        $previousStatus = $task->status instanceof TaskStatus
            ? $task->status
            : (TaskStatus::tryFrom((string) $task->status) ?? TaskStatus::Todo);

        $targetProjectId = $task->project_id;

        if (isset($data['project'])) {
            $projectValue = (string) $data['project'];
            $project = Project::query()
                ->where('slug', $projectValue)
                ->when(Str::isUuid($projectValue), fn ($q) => $q->orWhere('id', $projectValue))
                ->first();
            if ($project === null) {
                throw ValidationException::withMessages(['project' => 'Wskazany projekt nie istnieje w tej organizacji.']);
            }
            $data['project_id'] = $project->id;
            $targetProjectId = $project->id;
            unset($data['project']);

            if (! array_key_exists('sprint_id', $data) && $task->sprint_id !== null) {
                $data['sprint_id'] = null;
            }
        }

        if (array_key_exists('sprint_id', $data)) {
            if ($data['sprint_id'] === null || $data['sprint_id'] === '') {
                $data['sprint_id'] = null;
            } else {
                $sprint = Sprint::query()
                    ->where('id', (string) $data['sprint_id'])
                    ->where('project_id', $targetProjectId)
                    ->first();
                if ($sprint === null) {
                    throw ValidationException::withMessages(['sprint_id' => 'Wybrany sprint nie istnieje w tym projekcie.']);
                }
                $data['sprint_id'] = $sprint->id;
            }
        }

        if (array_key_exists('assignee', $data)) {
            $data['assignee_name'] = $data['assignee'];
            unset($data['assignee']);
        }

        if (isset($data['status'])) {
            $nextStatus = TaskStatus::from(strtoupper($data['status']));
            $data['status'] = $nextStatus;
            $data['completed_at'] = $nextStatus === TaskStatus::Done
                ? ($task->completed_at ?? now())
                : null;

            if ($nextStatus !== TaskStatus::Done && $task->archived_at !== null) {
                $data['archived_at'] = null;
                $data['archived_by_user_id'] = null;
            }
        }

        if (isset($data['priority'])) {
            $data['priority'] = TaskPriority::from(strtoupper($data['priority']));
        }

        $task->update($data);
        $task->load(['project', 'sprint:id,name,status', 'assignees', 'parent:id,key'])->loadCount('attachments');

        $this->audit->record('task.updated', 'task', $task->id, $before, $task->only(['title', 'status', 'priority', 'project_id', 'sprint_id', 'assignee_name']));
        $this->flowNotifications->notifyTaskStatusChanged($task, $previousStatus);
        $this->webhooks->notifyTaskStatusChanged($task, $previousStatus);

        return $task;
    }

    /**
     * Batch-updates sprint membership and sort_order for backlog/sprint Drag & Drop.
     *
     * @param  list<string>  $taskIds
     */
    public function reorder(array $taskIds, ?string $sprintId = null): Collection
    {
        return DB::transaction(function () use ($taskIds, $sprintId): Collection {
            $uniqueIds = array_values(array_unique($taskIds));
            $targetSprint = null;

            if ($sprintId !== null && $sprintId !== '') {
                $targetSprint = Sprint::query()->find($sprintId);
                if ($targetSprint === null) {
                    throw ValidationException::withMessages([
                        'sprint_id' => 'Docelowy sprint nie istnieje w aktywnej organizacji.',
                    ]);
                }
            }

            $tasksById = Task::query()
                ->notArchived()
                ->whereIn('id', $uniqueIds)
                ->get()
                ->keyBy('id');

            if ($tasksById->count() !== count($uniqueIds)) {
                throw ValidationException::withMessages([
                    'task_ids' => 'Część wskazanych zadań nie istnieje w aktywnej organizacji.',
                ]);
            }

            if ($targetSprint !== null) {
                foreach ($tasksById as $task) {
                    if ($task->project_id !== $targetSprint->project_id) {
                        throw ValidationException::withMessages([
                            'task_ids' => 'Można przenosić wyłącznie zadania należące do projektu tego sprintu.',
                        ]);
                    }
                }
            }

            foreach ($uniqueIds as $index => $taskId) {
                Task::query()
                    ->where('id', $taskId)
                    ->update([
                        'sprint_id' => $targetSprint?->id,
                        'sort_order' => $index,
                    ]);
            }

            $this->audit->record('tasks.reordered', $targetSprint ? 'sprint' : 'backlog', $targetSprint?->id, null, [
                'sprint_id' => $targetSprint?->id,
                'project_id' => $targetSprint?->project_id ?? $tasksById->first()?->project_id,
                'task_count' => count($uniqueIds),
            ]);

            return Task::query()
                ->with(['project', 'sprint:id,name,status', 'assignees', 'parent:id,key'])
                ->withCount('attachments')
                ->whereIn('id', $uniqueIds)
                ->orderBy('sort_order')
                ->get();
        });
    }

    /**
     * Archiwizuje ukończone zadanie bez usuwania go z bazy danych.
     */
    public function archive(Task $task): Task
    {
        $status = $task->status instanceof TaskStatus
            ? $task->status
            : TaskStatus::tryFrom((string) $task->status);

        if ($status !== TaskStatus::Done) {
            throw ValidationException::withMessages([
                'status' => 'Do archiwum mogą trafić wyłącznie ukończone zadania (status DONE).',
            ]);
        }

        if ($task->archived_at === null) {
            $task->update([
                'completed_at' => $task->completed_at ?? now(),
                'archived_at' => now(),
                'archived_by_user_id' => $this->tenant->user()?->id,
            ]);

            $this->audit->record('task.archived', 'task', $task->id, null, [
                'key' => $task->key,
                'archived_at' => $task->archived_at?->toIso8601String(),
            ]);
        }

        $task->load(['project', 'assignees', 'parent:id,key'])->loadCount('attachments');

        return $task;
    }

    /**
     * Przywraca zarchiwizowane zadanie z powrotem na tablicę projektu.
     */
    public function unarchive(Task $task): Task
    {
        if ($task->archived_at !== null) {
            $previousArchivedAt = $task->archived_at->toIso8601String();
            $task->update([
                'archived_at' => null,
                'archived_by_user_id' => null,
            ]);

            $this->audit->record('task.unarchived', 'task', $task->id, ['archived_at' => $previousArchivedAt], [
                'key' => $task->key,
                'archived_at' => null,
            ]);
        }

        $task->load(['project', 'assignees', 'parent:id,key'])->loadCount('attachments');

        return $task;
    }

    /**
     * Zgodnie z polityką retencji TAS-9: ukończone zadania trafiają do archiwum zamiast natychmiastowego
     * usunięcia z bazy (zostają usunięte dopiero po eksporcie do R2 po 7 dniach).
     *
     * @return array{archived: bool, deleted: bool}
     */
    public function delete(Task $task): array
    {
        $status = $task->status instanceof TaskStatus
            ? $task->status
            : TaskStatus::tryFrom((string) $task->status);

        if ($status === TaskStatus::Done) {
            $this->archive($task);

            return ['archived' => true, 'deleted' => false];
        }

        $snapshot = $task->only(['key', 'title', 'status']);
        $id = $task->id;
        $task->delete();

        $this->audit->record('task.deleted', 'task', $id, $snapshot);

        return ['archived' => false, 'deleted' => true];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return list<User>
     */
    private function resolveExplicitAssigneeUsers(Project $project, array $data): array
    {
        $ids = [];

        if (! empty($data['assignee_id'])) {
            $ids[] = (string) $data['assignee_id'];
        }

        if (! empty($data['assignee_ids']) && is_array($data['assignee_ids'])) {
            foreach ($data['assignee_ids'] as $id) {
                if (is_string($id) && $id !== '') {
                    $ids[] = $id;
                }
            }
        }

        $ids = array_values(array_unique($ids));
        if ($ids === []) {
            return [];
        }

        $users = User::query()->whereIn('id', $ids)->get()->keyBy('id');
        $resolved = [];

        foreach ($ids as $id) {
            $user = $users->get($id);
            if ($user === null || ! $user->belongsToOrganization($project->organization_id)) {
                throw ValidationException::withMessages([
                    'assignee_id' => 'Wybrany użytkownik nie należy do tej organizacji.',
                ]);
            }
            $resolved[] = $user;
        }

        return $resolved;
    }

    public function addNote(Task $task, string $content): TaskNote
    {
        $note = $task->notes()->create([
            'organization_id' => $task->organization_id,
            'user_id' => $this->tenant->user()?->id,
            'author_name' => $this->tenant->actorName(),
            'note' => $content,
        ]);

        $this->audit->record('task.note_added', 'task', $task->id, null, ['note_id' => $note->id]);
        $this->flowNotifications->notifyTaskNoteAdded($task, $note);

        return $note;
    }

    public function updateNote(Task $task, TaskNote $note, string $content): TaskNote
    {
        $note->update(['note' => $content]);
        $this->audit->record('task.note_updated', 'task', $task->id, null, ['note_id' => $note->id]);

        return $note;
    }

    public function deleteNote(Task $task, TaskNote $note): void
    {
        $noteId = $note->id;
        $note->delete();
        $this->audit->record('task.note_deleted', 'task', $task->id, ['note_id' => $noteId]);
    }

    public function link(Task $source, Task $target, TaskLinkType $type): TaskLink
    {
        if ($source->id === $target->id) {
            throw ValidationException::withMessages(['target_id' => 'Zadanie nie może być powiązane z samym sobą.']);
        }

        if ($source->organization_id !== $target->organization_id) {
            throw ValidationException::withMessages(['target_id' => 'Nie można łączyć zadań pomiędzy organizacjami.']);
        }

        $link = TaskLink::query()->firstOrCreate([
            'organization_id' => $source->organization_id,
            'source_task_id' => $source->id,
            'target_task_id' => $target->id,
            'link_type' => $type->value,
        ]);

        $this->audit->record('task.linked', 'task', $source->id, null, [
            'target_id' => $target->id,
            'type' => $type->value,
        ]);

        return $link;
    }

    public function unlink(Task $source, Task $target, ?TaskLinkType $type = null): void
    {
        TaskLink::query()
            ->where(function ($q) use ($source, $target, $type): void {
                if ($type !== null) {
                    $q->where('source_task_id', $source->id)
                        ->where('target_task_id', $target->id)
                        ->where('link_type', $type->value);
                } else {
                    $q->where(fn ($a) => $a->where('source_task_id', $source->id)->where('target_task_id', $target->id))
                        ->orWhere(fn ($b) => $b->where('source_task_id', $target->id)->where('target_task_id', $source->id));
                }
            })
            ->delete();

        $this->audit->record('task.unlinked', 'task', $source->id, ['target_id' => $target->id]);
    }

    public function logTime(Task $task, int $minutes, ?string $note = null): TimeEntry
    {
        $entry = $task->timeEntries()->create([
            'organization_id' => $task->organization_id,
            'user_id' => $this->tenant->user()?->id,
            'agent_name' => $this->tenant->actorName(),
            'minutes' => $minutes,
            'note' => $note,
            'started_at' => now(),
        ]);

        $this->audit->record('task.time_logged', 'task', $task->id, null, ['minutes' => $minutes]);

        return $entry;
    }

    public function assign(Task $task, User $user): Task
    {
        if (! $user->belongsToOrganization($task->organization_id)) {
            throw ValidationException::withMessages(['user_id' => 'Użytkownik nie należy do tej organizacji.']);
        }

        $task->assignees()->syncWithoutDetaching([$user->id]);
        $task->update(['assignee_name' => $user->name]);
        $task->load(['project', 'assignees', 'parent:id,key']);

        $this->audit->record('task.assigned', 'task', $task->id, null, ['user_id' => $user->id]);
        $this->flowNotifications->notifyTaskAssigned($task, $user);

        return $task;
    }

    public function unassign(Task $task, User $user): Task
    {
        $task->assignees()->detach($user->id);
        $task->load(['project', 'assignees', 'parent:id,key']);

        $this->audit->record('task.unassigned', 'task', $task->id, ['user_id' => $user->id]);

        return $task;
    }

    public function findTaskInCurrentOrg(string $identifier): ?Task
    {
        return (new Task)->resolveRouteBinding($identifier);
    }
}
