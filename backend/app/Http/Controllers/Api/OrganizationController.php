<?php

namespace App\Http\Controllers\Api;

use App\Enums\OrganizationRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\AddOrganizationMemberRequest;
use App\Http\Requests\StoreOrganizationRequest;
use App\Http\Requests\UpdateOrganizationRequest;
use App\Http\Resources\OrganizationResource;
use App\Models\Organization;
use App\Models\User;
use App\Services\OrganizationService;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

class OrganizationController extends Controller
{
    public function __construct(
        private readonly OrganizationService $organizations,
        private readonly TenantContext $tenant,
    ) {}

    public function index(): JsonResponse
    {
        $user = $this->tenant->user();

        if ($user === null) {
            $org = $this->tenant->organization();

            return response()->json([
                'data' => $org ? [OrganizationResource::make($org)->resolve()] : [],
            ]);
        }

        return response()->json([
            'data' => OrganizationResource::collection($user->organizations()->get())->resolve(),
        ]);
    }

    public function store(StoreOrganizationRequest $request): JsonResponse
    {
        $organization = $this->organizations->create($request->user(), $request->validated());

        return response()->json([
            'data' => OrganizationResource::make($organization)->resolve(),
        ], 201);
    }

    public function show(Organization $organization): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('view', $organization);

        return response()->json([
            'data' => OrganizationResource::make($organization)->resolve(),
        ]);
    }

    public function update(UpdateOrganizationRequest $request, Organization $organization): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $organization);

        $organization->update($request->validated());

        return response()->json([
            'data' => OrganizationResource::make($organization)->resolve(),
        ]);
    }

    public function members(Organization $organization): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('view', $organization);

        $members = $organization->users()
            ->get()
            ->map(fn (User $u) => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'avatar_url' => $u->avatar_url,
                'role' => $u->pivot->role,
            ])
            ->values();

        return response()->json(['data' => $members]);
    }

    public function tenantMembers(): JsonResponse
    {
        $organization = $this->tenant->organization();

        if ($organization === null) {
            return response()->json(['data' => []]);
        }

        $members = $organization->users()
            ->get()
            ->map(fn (User $u) => [
                'id' => $u->id,
                'project_slug' => '',
                'name' => $u->name,
                'email' => $u->email,
                'avatar_url' => $u->avatar_url,
                'role' => in_array($u->pivot->role, ['owner', 'admin'], true) ? 'lead' : 'member',
                'org_role' => $u->pivot->role,
                'task_count' => 0,
            ])
            ->values();

        return response()->json(['data' => $members]);
    }

    public function addMember(AddOrganizationMemberRequest $request, Organization $organization): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('manageMembers', $organization);

        $userId = $request->validated('user_id');
        $email = $request->validated('email');

        $member = $userId !== null
            ? User::query()->findOrFail($userId)
            : User::query()->whereRaw('LOWER(email) = ?', [strtolower((string) $email)])->firstOrFail();

        $role = OrganizationRole::from($request->validated('role'));

        $this->organizations->addMember($organization, $member, $role);

        return response()->json([
            'data' => [
                'id' => $member->id,
                'name' => $member->name,
                'email' => $member->email,
                'role' => $role->value,
            ],
        ], 201);
    }

    public function removeMember(Organization $organization, User $user): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('manageMembers', $organization);

        $this->organizations->removeMember($organization, $user);

        return response()->json(['ok' => true]);
    }
}
