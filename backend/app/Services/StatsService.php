<?php

namespace App\Services;

use App\Http\Resources\TaskResource;
use App\Models\Project;
use App\Models\Task;

class StatsService
{
    public function summary(): array
    {
        $total = Task::query()->count();

        $byStatus = Task::query()
            ->selectRaw('status, COUNT(*) as aggregate')
            ->groupBy('status')
            ->pluck('aggregate', 'status')
            ->map(fn ($count) => (int) $count)
            ->all();

        $byPriority = Task::query()
            ->selectRaw('priority, COUNT(*) as aggregate')
            ->groupBy('priority')
            ->pluck('aggregate', 'priority')
            ->map(fn ($count) => (int) $count)
            ->all();

        $byProject = Project::query()
            ->withCount('tasks')
            ->get()
            ->mapWithKeys(fn (Project $p) => [$p->slug => (int) $p->tasks_count])
            ->all();

        $recent = Task::query()
            ->with(['project', 'assignees', 'parent:id,key'])
            ->latest()
            ->limit(5)
            ->get();

        return [
            'total' => $total,
            'by_status' => $byStatus,
            'by_project' => $byProject,
            'by_priority' => $byPriority,
            'recent' => TaskResource::collection($recent)->resolve(),
        ];
    }
}
