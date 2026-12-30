<?php

namespace App\Services;

use App\Enums\ProjectStatus;
use App\Models\Project;
use Illuminate\Database\Eloquent\Collection;

class ProjectService
{
    public function __construct(private readonly AuditService $audit) {}

    public function list(bool $activeOnly = false): Collection
    {
        return Project::query()
            ->with('parent')
            ->withCount([
                'tasks as task_count',
                'tasks as done_count' => fn ($q) => $q->where('status', 'DONE'),
            ])
            ->when($activeOnly, fn ($q) => $q->active())
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();
    }

    public function create(array $data): Project
    {
        $parentId = null;

        if (! empty($data['parent_slug'])) {
            $parentId = Project::query()->where('slug', $data['parent_slug'])->value('id');
        }

        $prefix = strtoupper($data['prefix'] ?? substr($data['slug'], 0, 3));

        $project = Project::query()->create([
            'slug' => strtolower($data['slug']),
            'name' => $data['name'],
            'prefix' => $prefix,
            'color' => $data['color'] ?? 'blue',
            'status' => $data['status'] ?? ProjectStatus::Active->value,
            'is_active' => $data['is_active'] ?? true,
            'description' => $data['description'] ?? null,
            'logo_url' => $data['logo_url'] ?? null,
            'repository_url' => $data['repository_url'] ?? null,
            'website' => $data['website'] ?? null,
            'contact_email' => $data['contact_email'] ?? null,
            'matrix_room_id' => $data['matrix_room_id'] ?? null,
            'sort_order' => $data['sort_order'] ?? 0,
            'parent_id' => $parentId,
            'sprint_deadline' => $data['sprint_deadline'] ?? null,
        ]);

        $project->load('parent')->loadCount([
            'tasks as task_count',
            'tasks as done_count' => fn ($q) => $q->where('status', 'DONE'),
        ]);

        $this->audit->record('project.created', 'project', $project->id, null, $project->only(['slug', 'name', 'prefix']));

        return $project;
    }

    public function update(Project $project, array $data): Project
    {
        $before = $project->only(['name', 'prefix', 'status', 'is_active']);

        if (array_key_exists('parent_slug', $data)) {
            $data['parent_id'] = $data['parent_slug']
                ? Project::query()->where('slug', $data['parent_slug'])->value('id')
                : null;
            unset($data['parent_slug']);
        }

        if (isset($data['prefix'])) {
            $data['prefix'] = strtoupper($data['prefix']);
        }

        $project->update($data);
        $project->load('parent')->loadCount([
            'tasks as task_count',
            'tasks as done_count' => fn ($q) => $q->where('status', 'DONE'),
        ]);

        $this->audit->record('project.updated', 'project', $project->id, $before, $project->only(['name', 'prefix', 'status', 'is_active']));

        return $project;
    }

    public function deleteOrArchive(Project $project): array
    {
        if ($project->tasks()->exists()) {
            $project->update([
                'is_active' => false,
                'status' => ProjectStatus::Archived,
            ]);

            $this->audit->record('project.archived', 'project', $project->id);

            return [
                'id' => $project->id,
                'slug' => $project->slug,
                'deactivated' => true,
                'reason' => 'Projekt zawiera zadania i został zarchiwizowany.',
            ];
        }

        $slug = $project->slug;
        $id = $project->id;
        $project->delete();

        $this->audit->record('project.deleted', 'project', $id, ['slug' => $slug]);

        return [
            'id' => $id,
            'slug' => $slug,
            'deleted' => true,
        ];
    }
}
