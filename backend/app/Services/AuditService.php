<?php

namespace App\Services;

use App\Models\AuditLog;

class AuditService
{
    public function __construct(private readonly TenantContext $tenant) {}

    public function record(
        string $action,
        ?string $targetType = null,
        ?string $targetId = null,
        ?array $before = null,
        ?array $after = null,
    ): ?AuditLog {
        $organizationId = $this->tenant->organizationId();

        if ($organizationId === null) {
            return null;
        }

        $actorName = $this->tenant->actorName();
        $apiKey = $this->tenant->apiKey();

        if ($apiKey !== null && $apiKey->agent_name !== $actorName) {
            $after = array_merge($after ?? [], ['_api_key_agent' => $apiKey->agent_name]);
        }

        return AuditLog::query()->create([
            'organization_id' => $organizationId,
            'user_id' => $this->tenant->user()?->id,
            'actor_name' => $actorName,
            'action' => $action,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'before' => $before,
            'after' => $after,
            'ip_address' => request()?->ip(),
            'created_at' => now(),
        ]);
    }
}
