<?php

namespace App\Policies;

use App\Models\ProjectShare;
use App\Models\User;
use App\Services\TenantContext;

class ProjectSharePolicy
{
    public function __construct(private readonly TenantContext $tenant) {}

    public function viewAny(?User $user): bool
    {
        return $this->tenant->organizationId() !== null && $this->tenant->role() !== null;
    }

    public function create(?User $user): bool
    {
        return $this->tenant->organizationId() !== null && $this->tenant->canWrite();
    }

    public function delete(?User $user, ProjectShare $share): bool
    {
        return $share->belongsToOrganization($this->tenant->organizationId())
            && $this->tenant->canWrite();
    }
}
