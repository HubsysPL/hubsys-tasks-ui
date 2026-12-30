<?php

namespace App\Policies;

use App\Models\Task;
use App\Models\User;
use App\Services\TenantContext;

class TaskPolicy
{
    public function __construct(private readonly TenantContext $tenant) {}

    public function viewAny(?User $user): bool
    {
        return $this->tenant->organizationId() !== null && $this->tenant->role() !== null;
    }

    public function view(?User $user, Task $task): bool
    {
        return $this->viewAny($user)
            && $task->belongsToOrganization($this->tenant->organizationId());
    }

    public function create(?User $user): bool
    {
        return $this->tenant->organizationId() !== null && $this->tenant->canWrite();
    }

    public function update(?User $user, Task $task): bool
    {
        return $task->belongsToOrganization($this->tenant->organizationId())
            && $this->tenant->canWrite();
    }

    public function delete(?User $user, Task $task): bool
    {
        return $task->belongsToOrganization($this->tenant->organizationId())
            && $this->tenant->canWrite();
    }
}
