<?php

namespace App\Policies;

use App\Models\Project;
use App\Models\User;
use App\Services\TenantContext;

class ProjectPolicy
{
    public function __construct(private readonly TenantContext $tenant) {}

    public function viewAny(?User $user): bool
    {
        return $this->tenant->organizationId() !== null && $this->tenant->role() !== null;
    }

    public function view(?User $user, Project $project): bool
    {
        return $this->viewAny($user)
            && $project->belongsToOrganization($this->tenant->organizationId());
    }

    public function create(?User $user): bool
    {
        return $this->tenant->organizationId() !== null && $this->tenant->canWrite();
    }

    public function update(?User $user, Project $project): bool
    {
        return $project->belongsToOrganization($this->tenant->organizationId())
            && $this->tenant->canWrite();
    }

    public function delete(?User $user, Project $project): bool
    {
        return $project->belongsToOrganization($this->tenant->organizationId())
            && $this->tenant->canManage();
    }
}
