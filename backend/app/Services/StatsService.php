<?php

namespace App\Services;

use App\Enums\TaskStatus;
use App\Http\Resources\SprintResource;
use App\Http\Resources\TaskResource;
use App\Models\AuditLog;
use App\Models\Project;
use App\Models\Sprint;
use App\Models\Task;
use Illuminate\Support\Str;

class StatsService
{
    public function __construct(
        private readonly SprintService $sprints,
    ) {}

    public function summary(?string $projectIdentifier = null): array
    {
        $project = null;
        if ($projectIdentifier !== null && $projectIdentifier !== '' && $projectIdentifier !== 'null') {
            $project = Project::query()
                ->where('slug', $projectIdentifier)
                ->when(Str::isUuid($projectIdentifier), fn ($q) => $q->orWhere('id', $projectIdentifier))
                ->first();
        }

        $baseQuery = Task::query()
            ->when($project !== null, fn ($q) => $q->where('project_id', $project->id));

        $total = (clone $baseQuery)->notArchived()->count();
        $archived = (clone $baseQuery)->archived()->count();

        $byStatus = (clone $baseQuery)
            ->notArchived()
            ->selectRaw('status, COUNT(*) as aggregate')
            ->groupBy('status')
            ->pluck('aggregate', 'status')
            ->map(fn ($count) => (int) $count)
            ->all();

        $byPriority = (clone $baseQuery)
            ->notArchived()
            ->selectRaw('priority, COUNT(*) as aggregate')
            ->groupBy('priority')
            ->pluck('aggregate', 'priority')
            ->map(fn ($count) => (int) $count)
            ->all();

        $byProject = Project::query()
            ->withCount(['tasks' => fn ($q) => $q->whereNull('archived_at')])
            ->get()
            ->mapWithKeys(fn (Project $p) => [$p->slug => (int) $p->tasks_count])
            ->all();

        $recent = (clone $baseQuery)
            ->notArchived()
            ->with(['project', 'sprint:id,name,status', 'assignees', 'parent:id,key'])
            ->latest()
            ->limit(5)
            ->get();

        $doneCount = (int) ($byStatus['DONE'] ?? 0);
        $completionRate = $total > 0 ? (int) round(($doneCount / $total) * 100) : 0;

        $activeTasks = (clone $baseQuery)
            ->notArchived()
            ->with(['project', 'sprint:id,name,status', 'assignees:id,name,avatar_url', 'parent:id,key'])
            ->get();

        $totalEstimate = 0;
        $doneEstimate = 0;
        $now = now();
        $soonThreshold = now()->addHours(48);

        $overdueCount = 0;
        $dueSoonCount = 0;
        $onTrackCount = 0;
        $noDueDateCount = 0;
        $overdueTasks = [];

        $workloadMap = [];
        $unassignedCount = 0;

        foreach ($activeTasks as $task) {
            $statusValue = $task->status instanceof TaskStatus ? $task->status->value : (string) $task->status;
            $est = (int) ($task->estimate_min ?? 0);
            $totalEstimate += $est;

            if ($statusValue === 'DONE') {
                $doneEstimate += $est;
            } else {
                if ($task->due_date === null) {
                    $noDueDateCount++;
                } elseif ($task->due_date->lt($now)) {
                    $overdueCount++;
                    $overdueTasks[] = $task;
                } elseif ($task->due_date->lte($soonThreshold)) {
                    $dueSoonCount++;
                } else {
                    $onTrackCount++;
                }
            }

            if ($task->assignees->isEmpty()) {
                $unassignedCount++;
            } else {
                foreach ($task->assignees as $assignee) {
                    if (! isset($workloadMap[$assignee->id])) {
                        $workloadMap[$assignee->id] = [
                            'id' => $assignee->id,
                            'name' => $assignee->name,
                            'avatar_url' => $assignee->avatar_url,
                            'total' => 0,
                            'todo' => 0,
                            'in_progress' => 0,
                            'review' => 0,
                            'blocked' => 0,
                            'done' => 0,
                            'estimate_min' => 0,
                        ];
                    }

                    $workloadMap[$assignee->id]['total']++;
                    $workloadMap[$assignee->id]['estimate_min'] += $est;

                    $bucket = match ($statusValue) {
                        'TODO' => 'todo',
                        'IN_PROGRESS' => 'in_progress',
                        'REVIEW' => 'review',
                        'BLOCKED' => 'blocked',
                        'DONE' => 'done',
                        default => null,
                    };

                    if ($bucket !== null) {
                        $workloadMap[$assignee->id][$bucket]++;
                    }
                }
            }
        }

        usort($overdueTasks, fn (Task $a, Task $b) => ($a->due_date?->getTimestamp() ?? 0) <=> ($b->due_date?->getTimestamp() ?? 0));
        $overdueTasksSlice = array_slice($overdueTasks, 0, 10);

        $workload = array_values($workloadMap);
        usort($workload, fn (array $a, array $b) => $b['total'] <=> $a['total']);

        $activeSprintPayload = null;
        if ($project !== null) {
            $activeSprint = Sprint::query()
                ->where('project_id', $project->id)
                ->active()
                ->with('project')
                ->first();

            if ($activeSprint !== null) {
                $this->sprints->show($activeSprint);
                $activeSprintPayload = SprintResource::make($activeSprint)->resolve();
            }
        }

        $recentActivity = $this->resolveRecentActivity($project);

        return [
            'project' => $project ? [
                'id' => $project->id,
                'slug' => $project->slug,
                'name' => $project->name,
                'prefix' => $project->prefix,
                'color' => $project->color,
            ] : null,
            'total' => $total,
            'archived' => $archived,
            'completion_rate' => $completionRate,
            'by_status' => $byStatus,
            'by_project' => $byProject,
            'by_priority' => $byPriority,
            'estimate' => [
                'total_min' => $totalEstimate,
                'done_min' => $doneEstimate,
                'remaining_min' => max(0, $totalEstimate - $doneEstimate),
            ],
            'due_summary' => [
                'overdue' => $overdueCount,
                'due_soon' => $dueSoonCount,
                'on_track' => $onTrackCount,
                'no_due_date' => $noDueDateCount,
                'overdue_tasks' => TaskResource::collection(collect($overdueTasksSlice))->resolve(),
            ],
            'workload' => $workload,
            'unassigned_count' => $unassignedCount,
            'active_sprint' => $activeSprintPayload,
            'recent_activity' => $recentActivity,
            'recent' => TaskResource::collection($recent)->resolve(),
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function resolveRecentActivity(?Project $project): array
    {
        $query = AuditLog::query()->latest('created_at')->limit(15);

        if ($project !== null) {
            $taskIds = Task::query()->where('project_id', $project->id)->pluck('id')->all();
            $sprintIds = Sprint::query()->where('project_id', $project->id)->pluck('id')->all();
            $targetIds = array_values(array_unique(array_merge([$project->id], $taskIds, $sprintIds)));

            $query->whereIn('target_id', $targetIds);
        }

        return $query->get()->map(fn (AuditLog $log) => [
            'id' => $log->id,
            'actor_name' => $log->actor_name,
            'action' => $log->action,
            'target_type' => $log->target_type,
            'target_id' => $log->target_id,
            'before' => $log->before,
            'after' => $log->after,
            'created_at' => $log->created_at?->toIso8601String(),
        ])->all();
    }
}
