<?php

namespace App\Services;

use App\Http\Resources\TaskResource;
use App\Models\Project;
use App\Models\Task;

class StatsService
{
    public function summary(): array
    {
        $total = Task::query()->notArchived()->count();
        $archived = Task::query()->archived()->count();

        $byStatus = Task::query()
            ->notArchived()
            ->selectRaw('status, COUNT(*) as aggregate')
            ->groupBy('status')
            ->pluck('aggregate', 'status')
            ->map(fn ($count) => (int) $count)
            ->all();

        $byPriority = Task::query()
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

        $recent = Task::query()
            ->notArchived()
            ->with(['project', 'assignees', 'parent:id,key'])
            ->latest()
            ->limit(5)
            ->get();

        return [
            'total' => $total,
            'archived' => $archived,
            'by_status' => $byStatus,
            'by_project' => $byProject,
            'by_priority' => $byPriority,
            'recent' => TaskResource::collection($recent)->resolve(),
        ];
    }
}
