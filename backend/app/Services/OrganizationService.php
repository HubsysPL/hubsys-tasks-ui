<?php

namespace App\Services;

use App\Enums\OrganizationRole;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class OrganizationService
{
    public function create(User $owner, array $data): Organization
    {
        return DB::transaction(function () use ($owner, $data): Organization {
            $slug = Str::slug($data['slug'] ?? $data['name']);

            $organization = Organization::query()->create([
                'name' => $data['name'],
                'slug' => $slug,
                'plan' => $data['plan'] ?? 'free',
                'crf_company_id' => $data['crf_company_id'] ?? null,
                'is_personal' => (bool) ($data['is_personal'] ?? false),
                'settings' => $data['settings'] ?? null,
            ]);

            $organization->users()->attach($owner->id, [
                'role' => OrganizationRole::Owner->value,
            ]);

            return $organization;
        });
    }

    public function addMember(Organization $organization, User $user, OrganizationRole $role): void
    {
        $organization->users()->syncWithoutDetaching([
            $user->id => ['role' => $role->value],
        ]);
    }

    public function updateMemberRole(Organization $organization, User $user, OrganizationRole $role): void
    {
        $organization->users()->updateExistingPivot($user->id, [
            'role' => $role->value,
        ]);
    }

    public function removeMember(Organization $organization, User $user): void
    {
        $organization->users()->detach($user->id);
    }
}
