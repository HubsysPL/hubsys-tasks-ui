<?php

namespace App\Policies;

use App\Models\Attachment;
use App\Models\User;
use App\Services\TenantContext;

class AttachmentPolicy
{
    public function __construct(private readonly TenantContext $tenant) {}

    public function view(?User $user, Attachment $attachment): bool
    {
        return $this->tenant->organizationId() !== null
            && $this->tenant->role() !== null
            && $attachment->belongsToOrganization($this->tenant->organizationId());
    }

    public function create(?User $user): bool
    {
        return $this->tenant->organizationId() !== null && $this->tenant->canWrite();
    }

    public function delete(?User $user, Attachment $attachment): bool
    {
        return $attachment->belongsToOrganization($this->tenant->organizationId())
            && $this->tenant->canWrite();
    }
}
