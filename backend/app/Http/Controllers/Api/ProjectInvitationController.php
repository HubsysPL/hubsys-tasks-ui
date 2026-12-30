<?php

namespace App\Http\Controllers\Api;

use App\Enums\OrganizationRole;
use App\Http\Controllers\Controller;
use App\Models\Project;
use App\Models\ProjectInvitation;
use App\Models\User;
use App\Services\Notifications\FlowNotificationService;
use App\Services\OrganizationService;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

class ProjectInvitationController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenant,
        private readonly OrganizationService $organizations,
        private readonly FlowNotificationService $flowNotifications,
    ) {}

    public function mine(): JsonResponse
    {
        $user = $this->tenant->user();
        if ($user === null) {
            return response()->json(['data' => []]);
        }

        $invitations = ProjectInvitation::withoutGlobalScopes()
            ->with(['project' => fn ($q) => $q->withoutGlobalScopes(), 'inviter'])
            ->where('status', 'pending')
            ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
            ->where(function ($query) use ($user): void {
                $matched = false;
                $userHid = $user->wdoHid();
                if ($userHid !== null && $userHid !== '') {
                    $query->where('invitee_hid', $userHid);
                    $matched = true;
                }
                if ($user->email !== null && $user->email !== '') {
                    $method = $matched ? 'orWhereRaw' : 'whereRaw';
                    $query->{$method}('LOWER(invitee_email) = ?', [strtolower($user->email)]);
                    $matched = true;
                }
                if (! $matched) {
                    $query->whereRaw('1 = 0');
                }
            })
            ->latest()
            ->get()
            ->map(fn (ProjectInvitation $inv) => [
                'id' => $inv->id,
                'project_slug' => $inv->project?->slug ?? '',
                'project_name' => $inv->project?->name ?? '',
                'project_prefix' => $inv->project?->prefix ?? '',
                'inviter_name' => $inv->inviter?->name,
                'role' => $inv->role->value,
                'message' => $inv->message,
                'created_at' => $inv->created_at?->toIso8601String(),
                'expires_at' => $inv->expires_at?->toIso8601String(),
            ])
            ->values();

        return response()->json(['data' => $invitations]);
    }

    public function accept(string $invitationId): JsonResponse
    {
        $user = $this->tenant->user();
        $invitation = $this->findOwnPendingInvitation($invitationId, $user);

        if ($invitation === null) {
            return response()->json(['error' => 'not_found', 'message' => 'Zaproszenie nie istnieje lub wygasło.'], 404);
        }

        $organization = $invitation->organization;
        if ($organization !== null && $user !== null) {
            $this->organizations->addMember($organization, $user, $invitation->role);
        }

        $invitation->update(['status' => 'accepted']);

        return response()->json([
            'data' => [
                'id' => $invitation->id,
                'status' => 'accepted',
                'project' => $invitation->project?->slug ?? '',
            ],
        ]);
    }

    public function decline(string $invitationId): JsonResponse
    {
        $user = $this->tenant->user();
        $invitation = $this->findOwnPendingInvitation($invitationId, $user);

        if ($invitation === null) {
            return response()->json(['error' => 'not_found', 'message' => 'Zaproszenie nie istnieje lub wygasło.'], 404);
        }

        $invitation->update(['status' => 'declined']);

        return response()->json([
            'data' => [
                'id' => $invitation->id,
                'status' => 'declined',
            ],
        ]);
    }

    public function index(Project $project): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('view', $project);

        $rows = ProjectInvitation::query()
            ->with('inviter')
            ->where('project_id', $project->id)
            ->latest()
            ->get()
            ->map(fn (ProjectInvitation $inv) => [
                'id' => $inv->id,
                'project_slug' => $project->slug,
                'invitee_hid' => $inv->invitee_hid,
                'invitee_email' => $inv->invitee_email,
                'role' => $inv->role->value,
                'status' => $inv->status,
                'message' => $inv->message,
                'created_at' => $inv->created_at?->toIso8601String(),
                'expires_at' => $inv->expires_at?->toIso8601String(),
                'inviter_name' => $inv->inviter?->name,
            ])
            ->values();

        return response()->json(['data' => $rows]);
    }

    public function store(Request $request, Project $project): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $project);

        $validated = $request->validate([
            'email' => ['required_without:hid', 'nullable', 'email', 'max:255'],
            'hid' => ['required_without:email', 'nullable', 'string', 'max:64'],
            'role' => ['nullable', 'string', 'in:owner,admin,lead,member,viewer'],
            'message' => ['nullable', 'string', 'max:500'],
        ]);

        $rawRole = $validated['role'] ?? 'member';
        $role = $rawRole === 'lead' ? OrganizationRole::Admin : OrganizationRole::from($rawRole);

        $invitation = ProjectInvitation::query()->create([
            'organization_id' => $project->organization_id,
            'project_id' => $project->id,
            'invited_by_user_id' => $this->tenant->user()?->id,
            'invitee_email' => isset($validated['email']) ? strtolower(trim($validated['email'])) : null,
            'invitee_hid' => isset($validated['hid']) ? trim($validated['hid']) : null,
            'role' => $role,
            'status' => 'pending',
            'token' => Str::random(40),
            'message' => $validated['message'] ?? null,
            'expires_at' => now()->addDays(14),
        ]);

        $this->flowNotifications->notifyProjectInvitation($invitation);

        return response()->json([
            'data' => [
                'id' => $invitation->id,
                'token' => $invitation->token,
                'project_slug' => $project->slug,
                'role' => $invitation->role->value,
                'expires_at' => $invitation->expires_at?->toIso8601String(),
            ],
        ], 201);
    }

    public function destroy(ProjectInvitation $invitation): JsonResponse
    {
        $project = $invitation->project;
        if ($project !== null) {
            Gate::forUser($this->tenant->user())->authorize('update', $project);
        }

        $id = $invitation->id;
        $invitation->delete();

        return response()->json([
            'data' => [
                'id' => $id,
                'deleted' => true,
            ],
        ]);
    }

    private function findOwnPendingInvitation(string $invitationId, ?User $user): ?ProjectInvitation
    {
        if ($user === null || ! Str::isUuid($invitationId)) {
            return null;
        }

        return ProjectInvitation::withoutGlobalScopes()
            ->with(['organization', 'project' => fn ($q) => $q->withoutGlobalScopes()])
            ->where('id', $invitationId)
            ->where('status', 'pending')
            ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
            ->where(function ($query) use ($user): void {
                $matched = false;
                $userHid = $user->wdoHid();
                if ($userHid !== null && $userHid !== '') {
                    $query->where('invitee_hid', $userHid);
                    $matched = true;
                }
                if ($user->email !== null && $user->email !== '') {
                    $method = $matched ? 'orWhereRaw' : 'whereRaw';
                    $query->{$method}('LOWER(invitee_email) = ?', [strtolower($user->email)]);
                    $matched = true;
                }
                if (! $matched) {
                    $query->whereRaw('1 = 0');
                }
            })
            ->first();
    }
}
