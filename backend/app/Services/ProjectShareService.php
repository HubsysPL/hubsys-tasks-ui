<?php

namespace App\Services;

use App\Enums\TaskStatus;
use App\Models\Project;
use App\Models\ProjectShare;
use Illuminate\Database\Eloquent\Collection;

class ProjectShareService
{
    public function __construct(
        private readonly TenantContext $tenant,
        private readonly AuditService $audit,
    ) {}

    public function listForProject(Project $project): Collection
    {
        return $project->shares()->latest()->get();
    }

    public function create(Project $project, ?string $label = null, ?int $expiresDays = null): ProjectShare
    {
        $share = $project->shares()->create([
            'organization_id' => $project->organization_id,
            'created_by_user_id' => $this->tenant->user()?->id,
            'token' => bin2hex(random_bytes(24)),
            'label' => trim((string) $label) ?: 'Podgląd dla klienta',
            'created_by' => $this->tenant->actorName(),
            'is_active' => true,
            'expires_at' => $expiresDays && $expiresDays > 0 ? now()->addDays($expiresDays) : null,
        ]);

        $this->audit->record('project_share.created', 'project_share', $share->id, null, [
            'project_id' => $project->id,
            'label' => $share->label,
        ]);

        return $share;
    }

    public function delete(ProjectShare $share): void
    {
        $id = $share->id;
        $share->delete();

        $this->audit->record('project_share.deleted', 'project_share', $id);
    }

    /**
     * Public, RODO-safe Client Portal projection (strictly single-project, no internal notes or user emails).
     */
    public function publicPayload(ProjectShare $share): array
    {
        $project = $share->project()->withoutGlobalScopes()->firstOrFail();

        $tasks = $project->tasks()
            ->withoutGlobalScopes()
            ->where('organization_id', $share->organization_id)
            ->orderByRaw("CASE status WHEN 'IN_PROGRESS' THEN 1 WHEN 'REVIEW' THEN 2 WHEN 'TODO' THEN 3 WHEN 'BLOCKED' THEN 4 WHEN 'DONE' THEN 5 ELSE 6 END")
            ->latest()
            ->get([
                'id',
                'key',
                'title',
                'description',
                'status',
                'priority',
                'estimate_min',
                'created_at',
                'updated_at',
                'completed_at',
            ]);

        $total = $tasks->count();
        $done = $tasks->where('status', TaskStatus::Done)->count();
        $inProgress = $tasks->where('status', TaskStatus::InProgress)->count();
        $review = $tasks->where('status', TaskStatus::Review)->count();
        $todo = $tasks->where('status', TaskStatus::Todo)->count();
        $blocked = $tasks->where('status', TaskStatus::Blocked)->count();
        $totalMinutes = (int) $tasks->sum('estimate_min');

        return [
            'share' => [
                'label' => $share->label,
                'created_at' => $share->created_at?->toIso8601String(),
                'expires_at' => $share->expires_at?->toIso8601String(),
            ],
            'project' => [
                'id' => $project->id,
                'slug' => $project->slug,
                'name' => $project->name,
                'prefix' => $project->prefix,
                'description' => $project->description,
                'color' => $project->color,
                'status' => $project->status->value,
                'logo_url' => $project->logo_url,
                'website' => $project->website,
            ],
            'summary' => [
                'total' => $total,
                'done' => $done,
                'in_progress' => $inProgress,
                'review' => $review,
                'todo' => $todo,
                'blocked' => $blocked,
                'percent' => $total > 0 ? round(($done / $total) * 100, 1) : 0.0,
                'total_estimate_hours' => round($totalMinutes / 60, 1),
            ],
            'tasks' => $tasks->map(fn ($task) => [
                'id' => $task->id,
                'key' => $task->key,
                'title' => $task->title,
                'description' => $task->description,
                'status' => $task->status->value,
                'priority' => $task->priority->value,
                'estimate_min' => $task->estimate_min,
                'created_at' => $task->created_at?->toIso8601String(),
                'updated_at' => $task->updated_at?->toIso8601String(),
                'completed_at' => $task->completed_at?->toIso8601String(),
            ])->values()->all(),
        ];
    }
}
