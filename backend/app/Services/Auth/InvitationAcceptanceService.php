<?php

namespace App\Services\Auth;

use App\Data\ProviderUserData;
use App\Enums\OrganizationRole;
use App\Models\Organization;
use App\Models\ProjectInvitation;
use App\Models\User;
use App\Services\OrganizationService;

class InvitationAcceptanceService
{
    public function __construct(private readonly OrganizationService $organizations) {}

    public function acceptPendingFor(User $user, ProviderUserData $data): int
    {
        $hid = $data->normalizedHid();
        $email = $data->emailVerified ? $data->normalizedEmail() : null;

        if ($hid === null && $email === null) {
            return 0;
        }

        $invitations = ProjectInvitation::withoutGlobalScopes()
            ->where('status', 'pending')
            ->where(function ($query): void {
                $query->whereNull('expires_at')->orWhere('expires_at', '>', now());
            })
            ->where(function ($query) use ($hid, $email): void {
                if ($hid !== null) {
                    $query->orWhere('invitee_hid', $hid);
                }
                if ($email !== null) {
                    $query->orWhereRaw('LOWER(invitee_email) = ?', [$email]);
                }
            })
            ->get();

        $accepted = 0;

        foreach ($invitations as $invitation) {
            $organization = Organization::query()->find($invitation->organization_id);
            if ($organization === null) {
                continue;
            }

            if (! $user->belongsToOrganization($organization)) {
                $this->organizations->addMember(
                    $organization,
                    $user,
                    $invitation->role instanceof OrganizationRole ? $invitation->role : OrganizationRole::Member,
                );
            }

            $invitation->forceFill(['status' => 'accepted'])->save();
            $accepted++;
        }

        return $accepted;
    }
}
