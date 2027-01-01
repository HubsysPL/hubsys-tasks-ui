<?php

namespace App\Services;

use App\Enums\TaskStatus;
use App\Models\AuditLog;
use App\Models\Task;
use App\Models\TaskArchiveBatch;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

class TaskArchiveService
{
    /**
     * Eksportuje zarchiwizowane zadania starsze niż $olderThanDays (domyślnie 7 dni)
     * do Cloudflare R2 (JSON z pełnymi szczegółami) z retencją $retentionDays (domyślnie 180 dni),
     * a po potwierdzeniu zapisu usuwa wyeksportowane zadania z bazy danych.
     *
     * @return Collection<int, TaskArchiveBatch>
     */
    public function exportArchivedTasksToR2(?int $olderThanDays = null, ?int $retentionDays = null, ?string $disk = null): Collection
    {
        $exportAfterDays = $olderThanDays ?? (int) config('tasks.archive.export_after_days', 7);
        $retention = $retentionDays ?? (int) config('tasks.archive.retention_days', 180);
        $targetDisk = $disk ?? (string) config('tasks.archive.disk', 'r2');
        $cutoff = now()->subDays($exportAfterDays);

        $tasks = Task::withoutGlobalScopes()
            ->whereNotNull('archived_at')
            ->where('archived_at', '<=', $cutoff)
            ->with([
                'project' => fn ($q) => $q->withoutGlobalScopes(),
                'parent' => fn ($q) => $q->withoutGlobalScopes()->select(['id', 'key', 'title']),
                'creator:id,name,email',
                'archivedBy:id,name,email',
                'assignees:id,name,email',
                'notes' => fn ($q) => $q->withoutGlobalScopes()->oldest(),
                'linksOut' => fn ($q) => $q->withoutGlobalScopes()->with(['targetTask' => fn ($tq) => $tq->withoutGlobalScopes()->select(['id', 'key', 'title', 'status'])]),
                'linksIn' => fn ($q) => $q->withoutGlobalScopes()->with(['sourceTask' => fn ($sq) => $sq->withoutGlobalScopes()->select(['id', 'key', 'title', 'status'])]),
                'timeEntries' => fn ($q) => $q->withoutGlobalScopes()->latest('started_at'),
                'attachments' => fn ($q) => $q->withoutGlobalScopes()->latest(),
            ])
            ->orderBy('archived_at')
            ->get();

        if ($tasks->isEmpty()) {
            return collect();
        }

        $batches = collect();

        foreach ($tasks->groupBy('organization_id') as $organizationId => $orgTasks) {
            $batchId = (string) Str::uuid();
            $exportedAt = now();
            $expiresAt = $exportedAt->copy()->addDays($retention);
            $storagePath = sprintf(
                'archives/%s/%s/%s/tasks-archive-%s-%s.json',
                $organizationId,
                $exportedAt->format('Y'),
                $exportedAt->format('m'),
                $exportedAt->format('Ymd-His'),
                $batchId
            );

            $serializedTasks = $orgTasks->map(fn (Task $task) => $this->serializeTaskForArchive($task))->values()->all();
            $taskKeys = $orgTasks->pluck('key')->values()->all();
            $taskIds = $orgTasks->pluck('id')->values()->all();

            $payload = [
                'schema_version' => '1.0',
                'batch_id' => $batchId,
                'organization_id' => $organizationId,
                'exported_at' => $exportedAt->toIso8601String(),
                'expires_at' => $expiresAt->toIso8601String(),
                'retention_days' => $retention,
                'task_count' => count($serializedTasks),
                'task_keys' => $taskKeys,
                'tasks' => $serializedTasks,
            ];

            $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR);
            $stored = Storage::disk($targetDisk)->put($storagePath, $json);

            if (! $stored || ! Storage::disk($targetDisk)->exists($storagePath)) {
                throw new RuntimeException("Nie udało się zapisać paczki archiwalnej [{$storagePath}] na dysku [{$targetDisk}].");
            }

            $batch = DB::transaction(function () use (
                $batchId,
                $organizationId,
                $targetDisk,
                $storagePath,
                $taskKeys,
                $taskIds,
                $json,
                $exportedAt,
                $expiresAt
            ): TaskArchiveBatch {
                $batch = TaskArchiveBatch::withoutGlobalScopes()->create([
                    'id' => $batchId,
                    'organization_id' => $organizationId,
                    'disk' => $targetDisk,
                    'storage_path' => $storagePath,
                    'task_count' => count($taskIds),
                    'task_keys' => $taskKeys,
                    'size_bytes' => strlen($json),
                    'exported_at' => $exportedAt,
                    'expires_at' => $expiresAt,
                ]);

                Task::withoutGlobalScopes()->whereIn('id', $taskIds)->delete();

                AuditLog::withoutGlobalScopes()->create([
                    'organization_id' => $organizationId,
                    'user_id' => null,
                    'actor_name' => 'system:archive-export',
                    'action' => 'tasks.archive_exported_to_r2',
                    'target_type' => 'task_archive_batch',
                    'target_id' => $batch->id,
                    'before' => null,
                    'after' => [
                        'task_count' => count($taskIds),
                        'task_keys' => $taskKeys,
                        'disk' => $targetDisk,
                        'storage_path' => $storagePath,
                        'expires_at' => $expiresAt->toIso8601String(),
                    ],
                    'ip_address' => null,
                    'created_at' => $exportedAt,
                ]);

                return $batch;
            });

            $batches->push($batch);
        }

        return $batches;
    }

    /**
     * Usuwa z dysku R2 wygasłe paczki archiwalne (po upływie retencji 180 dni).
     */
    public function purgeExpiredR2Archives(): int
    {
        $expired = TaskArchiveBatch::withoutGlobalScopes()
            ->whereNull('purged_at')
            ->where('expires_at', '<=', now())
            ->get();

        $purgedCount = 0;

        foreach ($expired as $batch) {
            if (Storage::disk($batch->disk)->exists($batch->storage_path)) {
                Storage::disk($batch->disk)->delete($batch->storage_path);
            }

            $purgedAt = now();
            $batch->update(['purged_at' => $purgedAt]);

            AuditLog::withoutGlobalScopes()->create([
                'organization_id' => $batch->organization_id,
                'user_id' => null,
                'actor_name' => 'system:archive-purge',
                'action' => 'tasks.archive_purged_from_r2',
                'target_type' => 'task_archive_batch',
                'target_id' => $batch->id,
                'before' => [
                    'disk' => $batch->disk,
                    'storage_path' => $batch->storage_path,
                    'task_count' => $batch->task_count,
                ],
                'after' => [
                    'purged_at' => $purgedAt->toIso8601String(),
                ],
                'ip_address' => null,
                'created_at' => $purgedAt,
            ]);

            $purgedCount++;
        }

        return $purgedCount;
    }

    /**
     * Opcjonalnie automatycznie przenosi do archiwum ukończone zadania (DONE) starsze niż zadana liczba dni.
     */
    public function archiveCompletedTasksOlderThan(int $days = 0): int
    {
        $cutoff = now()->subDays(max(0, $days));

        return Task::withoutGlobalScopes()
            ->where('status', TaskStatus::Done->value)
            ->whereNull('archived_at')
            ->whereNotNull('completed_at')
            ->where('completed_at', '<=', $cutoff)
            ->update(['archived_at' => now()]);
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeTaskForArchive(Task $task): array
    {
        return [
            'id' => $task->id,
            'organization_id' => $task->organization_id,
            'project' => $task->project ? [
                'id' => $task->project->id,
                'slug' => $task->project->slug,
                'name' => $task->project->name,
                'prefix' => $task->project->prefix,
            ] : null,
            'parent' => $task->parent ? [
                'id' => $task->parent->id,
                'key' => $task->parent->key,
                'title' => $task->parent->title,
            ] : null,
            'key' => $task->key,
            'title' => $task->title,
            'description' => $task->description,
            'status' => $task->status instanceof TaskStatus ? $task->status->value : (string) $task->status,
            'priority' => $task->priority?->value ?? (string) $task->priority,
            'tags' => $task->tags,
            'branch' => $task->branch,
            'estimate_min' => $task->estimate_min,
            'due_date' => $task->due_date?->toIso8601String(),
            'agent_name' => $task->agent_name,
            'assignee_name' => $task->assignee_name,
            'creator' => $task->creator ? [
                'id' => $task->creator->id,
                'name' => $task->creator->name,
                'email' => $task->creator->email,
            ] : null,
            'archived_by' => $task->archivedBy ? [
                'id' => $task->archivedBy->id,
                'name' => $task->archivedBy->name,
                'email' => $task->archivedBy->email,
            ] : null,
            'assignees' => $task->assignees->map(fn ($u) => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
            ])->values()->all(),
            'notes' => $task->notes->map(fn ($n) => [
                'id' => $n->id,
                'user_id' => $n->user_id,
                'author_name' => $n->author_name,
                'note' => $n->note,
                'created_at' => $n->created_at?->toIso8601String(),
                'updated_at' => $n->updated_at?->toIso8601String(),
            ])->values()->all(),
            'links_out' => $task->linksOut->map(fn ($l) => [
                'link_type' => $l->link_type?->value ?? (string) $l->link_type,
                'target_task_id' => $l->target_task_id,
                'target_task_key' => $l->targetTask?->key,
                'target_task_title' => $l->targetTask?->title,
            ])->values()->all(),
            'links_in' => $task->linksIn->map(fn ($l) => [
                'link_type' => $l->link_type?->value ?? (string) $l->link_type,
                'source_task_id' => $l->source_task_id,
                'source_task_key' => $l->sourceTask?->key,
                'source_task_title' => $l->sourceTask?->title,
            ])->values()->all(),
            'time_entries' => $task->timeEntries->map(fn ($t) => [
                'id' => $t->id,
                'user_id' => $t->user_id,
                'agent_name' => $t->agent_name,
                'minutes' => $t->minutes,
                'note' => $t->note,
                'started_at' => $t->started_at?->toIso8601String(),
            ])->values()->all(),
            'attachments' => $task->attachments->map(fn ($a) => [
                'id' => $a->id,
                'filename' => $a->filename,
                'mime_type' => $a->mime_type,
                'size_bytes' => $a->size_bytes,
                'disk' => $a->disk,
                'storage_path' => $a->storage_path,
                'uploaded_by' => $a->uploaded_by,
                'created_at' => $a->created_at?->toIso8601String(),
            ])->values()->all(),
            'completed_at' => $task->completed_at?->toIso8601String(),
            'archived_at' => $task->archived_at?->toIso8601String(),
            'created_at' => $task->created_at?->toIso8601String(),
            'updated_at' => $task->updated_at?->toIso8601String(),
        ];
    }
}
