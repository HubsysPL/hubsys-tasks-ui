<?php

namespace App\Policies;

use App\Models\Organization;
use App\Models\User;

class OrganizationPolicy
{
    public function view(?User $user, Organization $organization): bool
    {
        if ($user === null) {
            return false;
        }

        return $user->is_superadmin || $user->belongsToOrganization($organization);
    }

    public function update(?User $user, Organization $organization): bool
    {
        if ($user === null) {
            return false;
        }

        return $user->is_superadmin
            || ($user->roleIn($organization)?->canManageOrganization() ?? false);
    }

    public function manageMembers(?User $user, Organization $organization): bool
    {
        return $this->update($user, $organization);
    }

    public function delete(?User $user, Organization $organization): bool
    {
        if ($user === null) {
            return false;
        }

        return $user->is_superadmin
            || $user->roleIn($organization)?->value === 'owner';
    }
}
