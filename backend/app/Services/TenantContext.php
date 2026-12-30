<?php

namespace App\Services;

use App\Enums\AppMode;
use App\Enums\OrganizationRole;
use App\Models\ApiKey;
use App\Models\Organization;
use App\Models\User;

class TenantContext
{
    private ?Organization $organization = null;

    private ?User $user = null;

    private ?ApiKey $apiKey = null;

    public function setOrganization(?Organization $organization): void
    {
        $this->organization = $organization;
    }

    public function organization(): ?Organization
    {
        return $this->organization;
    }

    public function organizationId(): ?string
    {
        return $this->organization?->id;
    }

    public function setUser(?User $user): void
    {
        $this->user = $user;
    }

    public function user(): ?User
    {
        return $this->user;
    }

    public function setApiKey(?ApiKey $apiKey): void
    {
        $this->apiKey = $apiKey;
    }

    public function apiKey(): ?ApiKey
    {
        return $this->apiKey;
    }

    public function actorName(): string
    {
        if ($this->apiKey !== null) {
            return $this->apiKey->agent_name;
        }

        if ($this->user !== null) {
            return $this->user->name;
        }

        return 'anonymous';
    }

    public function role(): ?OrganizationRole
    {
        if ($this->organization === null) {
            return null;
        }

        if ($this->user !== null) {
            if ($this->user->is_superadmin) {
                return OrganizationRole::Owner;
            }

            return $this->user->roleIn($this->organization);
        }

        if ($this->apiKey !== null && $this->apiKey->organization_id === $this->organization->id) {
            $scopes = $this->apiKey->scopes ?? [];

            if (in_array('admin', $scopes, true)) {
                return OrganizationRole::Admin;
            }

            if (in_array('read', $scopes, true) && ! in_array('write', $scopes, true)) {
                return OrganizationRole::Viewer;
            }

            return OrganizationRole::Member;
        }

        if (AppMode::current()->isSelfHosted() && (bool) config('tasks.open_mode')) {
            return OrganizationRole::Owner;
        }

        return null;
    }

    public function canWrite(): bool
    {
        return $this->role()?->canWrite() ?? false;
    }

    public function canManage(): bool
    {
        return $this->role()?->canManageOrganization() ?? false;
    }

    public function reset(): void
    {
        $this->organization = null;
        $this->user = null;
        $this->apiKey = null;
    }
}
