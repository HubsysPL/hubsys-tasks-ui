<?php

namespace App\Services;

use App\Enums\ApiKeyType;
use App\Models\ApiKey;
use Illuminate\Database\Eloquent\Collection;

class ApiKeyService
{
    public function __construct(
        private readonly TenantContext $tenant,
        private readonly AuditService $audit,
    ) {}

    public function list(): Collection
    {
        return ApiKey::query()->latest()->get();
    }

    /**
     * @return array{api_key: ApiKey, plain_token: string}
     */
    public function create(string $name, ApiKeyType $type, ?int $expiresDays = null, ?array $scopes = null): array
    {
        $agentName = $this->formatAgentName($name, $type);
        $prefix = (string) config('tasks.api_key_prefix', 'htk_');
        $plain = $prefix.bin2hex(random_bytes(16));
        $hash = hash('sha256', $plain);
        $keyPrefix = substr($plain, 0, 10).'...';
        $expiresAt = $expiresDays && $expiresDays > 0 ? now()->addDays($expiresDays) : null;

        $apiKey = ApiKey::query()->create([
            'organization_id' => $this->tenant->organizationId(),
            'user_id' => $this->tenant->user()?->id,
            'name' => $name,
            'agent_name' => $agentName,
            'type' => $type,
            'key_prefix' => $keyPrefix,
            'key_hash' => $hash,
            'scopes' => $scopes,
            'expires_at' => $expiresAt,
        ]);

        $this->audit->record('api_key.created', 'api_key', $apiKey->id, null, [
            'agent_name' => $agentName,
            'key_prefix' => $keyPrefix,
        ]);

        return [
            'api_key' => $apiKey,
            'plain_token' => $plain,
        ];
    }

    public function revoke(ApiKey $apiKey): ApiKey
    {
        $apiKey->update(['revoked_at' => now()]);
        $this->audit->record('api_key.revoked', 'api_key', $apiKey->id);

        return $apiKey;
    }

    public function delete(ApiKey $apiKey): void
    {
        $id = $apiKey->id;
        $apiKey->delete();
        $this->audit->record('api_key.deleted', 'api_key', $id);
    }

    private function formatAgentName(string $name, ApiKeyType $type): string
    {
        $clean = trim($name);
        $lower = strtolower($clean);

        if ($clean === '' || in_array($lower, ['unknown', 'mcp:unknown', 'agent:unknown', 'anonymous'], true)) {
            return $type === ApiKeyType::Pat ? 'pat:unnamed' : 'agent:unnamed';
        }

        if ($type === ApiKeyType::Pat && ! str_starts_with($lower, 'pat:')) {
            return 'pat:'.$clean;
        }

        if ($type === ApiKeyType::Agent && ! str_starts_with($lower, 'agent:') && ! str_starts_with($lower, 'mcp:')) {
            return 'agent:'.$clean;
        }

        return $clean;
    }
}
