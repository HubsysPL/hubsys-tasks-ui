<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProjectRequest;
use App\Http\Requests\UpdateProjectRequest;
use App\Http\Resources\ProjectResource;
use App\Models\Project;
use App\Services\ProjectService;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class ProjectController extends Controller
{
    public function __construct(
        private readonly ProjectService $projects,
        private readonly TenantContext $tenant,
    ) {}

    public function index(Request $request): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('viewAny', Project::class);

        $items = $this->projects->list($request->boolean('active'));

        return response()->json([
            'data' => ProjectResource::collection($items)->resolve(),
        ]);
    }

    public function store(StoreProjectRequest $request): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('create', Project::class);

        $project = $this->projects->create($request->validated());

        return response()->json([
            'data' => ProjectResource::make($project)->resolve(),
        ], 201);
    }

    public function show(Project $project): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('view', $project);

        $project->load(['parent', 'defaultAssignee'])->loadCount([
            'tasks as task_count' => fn ($q) => $q->whereNull('archived_at'),
            'tasks as done_count' => fn ($q) => $q->whereNull('archived_at')->where('status', 'DONE'),
        ]);

        return response()->json([
            'data' => ProjectResource::make($project)->resolve(),
        ]);
    }

    public function update(UpdateProjectRequest $request, Project $project): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $project);

        $updated = $this->projects->update($project, $request->validated());

        return response()->json([
            'data' => ProjectResource::make($updated)->resolve(),
        ]);
    }

    public function destroy(Project $project): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('delete', $project);

        return response()->json([
            'data' => $this->projects->deleteOrArchive($project),
        ]);
    }
}
