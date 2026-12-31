<?php

namespace App\Services;

use App\Enums\TaskLinkType;
use App\Enums\TaskPriority;
use App\Enums\TaskStatus;
use App\Models\Project;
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
        return Task::query()
            ->with(['project', 'assignees', 'parent:id,key'])
            ->withCount('attachments')
            ->when(! empty($filters['project']), function ($q) use ($filters): void {
                $project = (string) $filters['project'];
                $q->whereHas('project', fn ($pq) => $pq
                    ->where('slug', $project)
                    ->when(Str::isUuid($project), fn ($uuidQuery) => $uuidQuery->orWhere('id', $project)));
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

            $task = Task::query()->create([
                'organization_id' => $project->organization_id,
                'project_id' => $project->id,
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
                'assignee_name' => $data['assignee'] ?? null,
                'completed_at' => $status === TaskStatus::Done ? now() : null,
            ]);

            $task->load(['project', 'assignees', 'parent:id,key'])->loadCount('attachments');

            $this->audit->record('task.created', 'task', $task->id, null, $task->only(['key', 'title', 'status', 'priority']));
            $this->flowNotifications->notifyTaskCreated($task);

            return $task;
        });
    }

    public function update(Task $task, array $data): Task
    {
        $before = $task->only(['title', 'status', 'priority', 'project_id', 'assignee_name']);
        $previousStatus = $task->status instanceof TaskStatus
            ? $task->status
            : (TaskStatus::tryFrom((string) $task->status) ?? TaskStatus::Todo);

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
            unset($data['project']);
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
        }

        if (isset($data['priority'])) {
            $data['priority'] = TaskPriority::from(strtoupper($data['priority']));
        }

        $task->update($data);
        $task->load(['project', 'assignees', 'parent:id,key'])->loadCount('attachments');

        $this->audit->record('task.updated', 'task', $task->id, $before, $task->only(['title', 'status', 'priority', 'project_id', 'assignee_name']));
        $this->flowNotifications->notifyTaskStatusChanged($task, $previousStatus);
        $this->webhooks->notifyTaskStatusChanged($task, $previousStatus);

        return $task;
    }

    public function delete(Task $task): void
    {
        $snapshot = $task->only(['key', 'title', 'status']);
        $id = $task->id;
        $task->delete();

        $this->audit->record('task.deleted', 'task', $id, $snapshot);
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
