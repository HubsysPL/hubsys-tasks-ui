<?php

namespace App\Services;

use App\Enums\ApiKeyType;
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

    private ?string $agentOverride = null;

    /**
     * @var list<string>
     */
    private const array GENERIC_AGENT_NAMES = [
        '',
        'unknown',
        'mcp:unknown',
        'agent:unknown',
        'anonymous',
    ];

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

    public function setAgentOverride(?string $agent): void
    {
        $this->agentOverride = self::normalizeMcpAgentName($agent);
    }

    public function agentOverride(): ?string
    {
        return $this->agentOverride;
    }

    public static function sanitizeAgentName(?string $raw): ?string
    {
        if ($raw === null) {
            return null;
        }

        $clean = trim((string) preg_replace('/[^a-zA-Z0-9._:@\/-]+/', '-', trim($raw)));
        $clean = trim($clean, '-');

        if ($clean === '' || in_array(strtolower($clean), self::GENERIC_AGENT_NAMES, true)) {
            return null;
        }

        return substr($clean, 0, 64);
    }

    public static function normalizeMcpAgentName(?string $raw): ?string
    {
        $clean = self::sanitizeAgentName($raw);
        if ($clean === null) {
            return null;
        }

        $lower = strtolower($clean);
        if (str_starts_with($lower, 'pat:')) {
            $suffix = substr($clean, 4);
            $clean = self::sanitizeAgentName($suffix);

            return $clean !== null ? substr('mcp:'.$clean, 0, 64) : null;
        }

        if (str_starts_with($lower, 'mcp:') || str_starts_with($lower, 'agent:') || str_starts_with($lower, 'cli:')) {
            return $clean;
        }

        return substr('mcp:'.$clean, 0, 64);
    }

    public function actorName(): string
    {
        if ($this->apiKey !== null) {
            $keyAgent = self::sanitizeAgentName($this->apiKey->agent_name);

            if ($this->agentOverride !== null && ($keyAgent === null || $this->apiKey->type === ApiKeyType::Agent)) {
                return $this->agentOverride;
            }

            if ($keyAgent !== null) {
                return $keyAgent;
            }

            $keyPrefix = trim((string) preg_replace('/[^a-zA-Z0-9_-]+/', '', (string) $this->apiKey->key_prefix));

            return $keyPrefix !== '' ? 'mcp:'.$keyPrefix : 'mcp:api-key';
        }

        if ($this->user !== null) {
            return $this->user->name;
        }

        return $this->agentOverride ?? 'anonymous';
    }

    public function role(): ?OrganizationRole
    {
        if ($this->organization === null) {
            return null;
        }

        if ($this->apiKey !== null && $this->apiKey->organization_id === $this->organization->id) {
            $scopes = $this->apiKey->scopes ?? [];

            if ($scopes !== []) {
                if (in_array('read', $scopes, true) && ! in_array('write', $scopes, true) && ! in_array('admin', $scopes, true)) {
                    return OrganizationRole::Viewer;
                }

                if (in_array('admin', $scopes, true)) {
                    return ($this->user !== null && ($this->user->is_superadmin || $this->user->roleIn($this->organization) === OrganizationRole::Owner))
                        ? OrganizationRole::Owner
                        : OrganizationRole::Admin;
                }

                return OrganizationRole::Member;
            }
        }

        if ($this->user !== null) {
            if ($this->user->is_superadmin) {
                return OrganizationRole::Owner;
            }

            return $this->user->roleIn($this->organization);
        }

        if ($this->apiKey !== null && $this->apiKey->organization_id === $this->organization->id) {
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
        $this->agentOverride = null;
    }
}
