<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProjectShareRequest;
use App\Http\Resources\ProjectShareResource;
use App\Models\Project;
use App\Models\ProjectShare;
use App\Services\ProjectShareService;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

class ProjectShareController extends Controller
{
    public function __construct(
        private readonly ProjectShareService $shares,
        private readonly TenantContext $tenant,
    ) {}

    public function index(Project $project): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('view', $project);

        $items = $this->shares->listForProject($project)->load('project');

        return response()->json([
            'data' => ProjectShareResource::collection($items)->resolve(),
        ]);
    }

    public function store(StoreProjectShareRequest $request, Project $project): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $project);
        Gate::forUser($this->tenant->user())->authorize('create', ProjectShare::class);

        $share = $this->shares->create(
            $project,
            $request->validated('label'),
            $request->expiresDays(),
        )->load('project');

        return response()->json([
            'data' => ProjectShareResource::make($share)->resolve(),
        ], 201);
    }

    public function destroy(Project $project, ProjectShare $share): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('delete', $share);
        abort_unless($share->project_id === $project->id, 404);

        $this->shares->delete($share);

        return response()->json(['ok' => true]);
    }
}
