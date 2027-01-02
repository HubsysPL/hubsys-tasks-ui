<?php

namespace App\Policies;

use App\Models\Sprint;
use App\Models\User;
use App\Services\TenantContext;

class SprintPolicy
{
    public function __construct(private readonly TenantContext $tenant) {}

    public function viewAny(?User $user): bool
    {
        return $this->tenant->organizationId() !== null && $this->tenant->role() !== null;
    }

    public function view(?User $user, Sprint $sprint): bool
    {
        return $this->viewAny($user)
            && $sprint->belongsToOrganization($this->tenant->organizationId());
    }

    public function create(?User $user): bool
    {
        return $this->tenant->organizationId() !== null && $this->tenant->canWrite();
    }

    public function update(?User $user, Sprint $sprint): bool
    {
        return $sprint->belongsToOrganization($this->tenant->organizationId())
            && $this->tenant->canWrite();
    }

    public function delete(?User $user, Sprint $sprint): bool
    {
        return $sprint->belongsToOrganization($this->tenant->organizationId())
            && $this->tenant->canWrite();
    }
}
