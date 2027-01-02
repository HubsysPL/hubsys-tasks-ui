<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\CompleteSprintRequest;
use App\Http\Requests\StoreSprintRequest;
use App\Http\Requests\UpdateSprintRequest;
use App\Http\Resources\SprintResource;
use App\Models\Project;
use App\Models\Sprint;
use App\Services\SprintService;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class SprintController extends Controller
{
    public function __construct(
        private readonly SprintService $sprints,
        private readonly TenantContext $tenant,
    ) {}

    public function index(Request $request): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('viewAny', Sprint::class);

        $items = $this->sprints->list($request->only(['project', 'status']));

        return response()->json([
            'data' => SprintResource::collection($items)->resolve(),
        ]);
    }

    public function store(StoreSprintRequest $request): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('create', Sprint::class);

        $validated = $request->validated();
        $project = $this->resolveProject($validated['project_id'] ?? $validated['project'] ?? null);
        $sprint = $this->sprints->create($project, $validated);

        return response()->json([
            'data' => SprintResource::make($sprint)->resolve(),
        ], 201);
    }

    public function show(Sprint $sprint): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('view', $sprint);

        $loaded = $this->sprints->show($sprint);

        return response()->json([
            'data' => SprintResource::make($loaded)->resolve(),
        ]);
    }

    public function update(UpdateSprintRequest $request, Sprint $sprint): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $sprint);

        $updated = $this->sprints->update($sprint, $request->validated());

        return response()->json([
            'data' => SprintResource::make($updated)->resolve(),
        ]);
    }

    public function start(Sprint $sprint): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $sprint);

        $started = $this->sprints->start($sprint);

        return response()->json([
            'data' => SprintResource::make($started)->resolve(),
        ]);
    }

    public function complete(CompleteSprintRequest $request, Sprint $sprint): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $sprint);

        $validated = $request->validated();
        $completed = $this->sprints->complete($sprint, $validated['move_incomplete_to'] ?? 'backlog');

        return response()->json([
            'data' => SprintResource::make($completed)->resolve(),
        ]);
    }

    public function destroy(Sprint $sprint): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('delete', $sprint);

        $id = $sprint->id;
        $this->sprints->delete($sprint);

        return response()->json(['ok' => true, 'deleted' => $id]);
    }

    private function resolveProject(?string $identifier): Project
    {
        $project = $identifier !== null && $identifier !== ''
            ? (new Project)->resolveRouteBinding($identifier)
            : Project::query()->active()->orderBy('sort_order')->first();

        if ($project === null) {
            throw ValidationException::withMessages([
                'project' => 'Nie znaleziono projektu w aktywnej organizacji.',
            ]);
        }

        return $project;
    }
}
