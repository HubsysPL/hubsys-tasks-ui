<?php

namespace App\Services;

use App\Http\Resources\ProjectResource;
use App\Http\Resources\TaskResource;
use App\Models\Project;
use App\Models\Task;

class SearchService
{
    public function __construct(private readonly TenantContext $tenant) {}

    public function search(string $query): array
    {
        $term = trim($query);

        if ($term === '') {
            return [
                'tasks' => [],
                'projects' => [],
                'members' => [],
                'tags' => [],
            ];
        }

        $like = '%'.$term.'%';

        $tasks = Task::query()
            ->with(['project', 'assignees', 'parent:id,key'])
            ->where(function ($q) use ($like): void {
                $q->where('key', 'like', $like)
                    ->orWhere('title', 'like', $like)
                    ->orWhere('description', 'like', $like)
                    ->orWhere('tags', 'like', $like)
                    ->orWhere('branch', 'like', $like);
            })
            ->latest()
            ->limit(30)
            ->get();

        $projects = Project::query()
            ->withCount([
                'tasks as task_count',
                'tasks as done_count' => fn ($q) => $q->where('status', 'DONE'),
            ])
            ->where(function ($q) use ($like): void {
                $q->where('slug', 'like', $like)
                    ->orWhere('name', 'like', $like)
                    ->orWhere('prefix', 'like', $like)
                    ->orWhere('description', 'like', $like);
            })
            ->limit(10)
            ->get();

        $organization = $this->tenant->organization();
        $members = $organization
            ? $organization->users()
                ->where(fn ($q) => $q->where('name', 'like', $like)->orWhere('email', 'like', $like))
                ->limit(15)
                ->get()
                ->map(fn ($user) => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'avatar_url' => $user->avatar_url,
                    'role' => $user->pivot->role,
                ])
                ->values()
                ->all()
            : [];

        return [
            'tasks' => TaskResource::collection($tasks)->resolve(),
            'projects' => ProjectResource::collection($projects)->resolve(),
            'members' => $members,
            'tags' => [],
        ];
    }
}
