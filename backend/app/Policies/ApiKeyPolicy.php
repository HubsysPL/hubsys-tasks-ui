<?php

namespace App\Policies;

use App\Models\ApiKey;
use App\Models\User;
use App\Services\TenantContext;

class ApiKeyPolicy
{
    public function __construct(private readonly TenantContext $tenant) {}

    public function viewAny(?User $user): bool
    {
        return $this->tenant->organizationId() !== null && $this->tenant->canWrite();
    }

    public function create(?User $user): bool
    {
        return $this->tenant->organizationId() !== null && $this->tenant->canWrite();
    }

    public function revoke(?User $user, ApiKey $apiKey): bool
    {
        if (! $apiKey->belongsToOrganization($this->tenant->organizationId())) {
            return false;
        }

        if ($this->tenant->canManage()) {
            return true;
        }

        return $user !== null && $apiKey->user_id === $user->id;
    }

    public function delete(?User $user, ApiKey $apiKey): bool
    {
        return $this->revoke($user, $apiKey);
    }
}
