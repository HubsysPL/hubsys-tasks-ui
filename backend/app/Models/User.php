<?php

namespace App\Models;

use App\Enums\OrganizationRole;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    use HasFactory, HasUuids, Notifiable;

    protected $fillable = [
        'name',
        'email',
        'password',
        'avatar_url',
        'is_superadmin',
        'flow_notifications_enabled',
        'flow_target',
        'flow_events',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_superadmin' => 'boolean',
            'flow_notifications_enabled' => 'boolean',
            'flow_events' => 'array',
        ];
    }

    public function organizations(): BelongsToMany
    {
        return $this->belongsToMany(Organization::class, 'organization_user')
            ->withPivot('role')
            ->withTimestamps();
    }

    public function identities(): HasMany
    {
        return $this->hasMany(UserIdentity::class);
    }

    public function apiKeys(): HasMany
    {
        return $this->hasMany(ApiKey::class);
    }

    public function assignedTasks(): BelongsToMany
    {
        return $this->belongsToMany(Task::class, 'task_assignees')->withTimestamps();
    }

    public function roleIn(Organization|string $organization): ?OrganizationRole
    {
        $orgId = $organization instanceof Organization ? $organization->id : $organization;

        $membership = $this->organizations()
            ->where('organizations.id', $orgId)
            ->first();

        if ($membership === null) {
            return null;
        }

        return OrganizationRole::tryFrom((string) $membership->pivot->role);
    }

    public function belongsToOrganization(Organization|string $organization): bool
    {
        return $this->roleIn($organization) !== null;
    }

    public function wdoHid(): ?string
    {
        $identity = $this->relationLoaded('identities')
            ? $this->identities->firstWhere('provider', 'wdo')
            : $this->identities()->where('provider', 'wdo')->first();

        $hid = is_string($identity?->hid) ? trim($identity->hid) : '';

        return $hid !== '' ? $hid : null;
    }

    public function wantsFlowEvent(string $event): bool
    {
        if ($this->flow_notifications_enabled === false) {
            return false;
        }

        if ($this->flow_events === null) {
            return true;
        }

        return in_array($event, $this->flow_events, true);
    }

    public function resolveFlowTarget(): ?string
    {
        $custom = is_string($this->flow_target) ? trim($this->flow_target) : '';
        if ($custom !== '') {
            return $custom;
        }

        $hid = $this->wdoHid();
        if ($hid !== null) {
            $digits = preg_replace('/\D+/', '', $hid);
            if ($digits !== null && strlen($digits) === 10) {
                return 'hid:'.$digits;
            }

            return $hid;
        }

        $email = is_string($this->email) ? trim($this->email) : '';

        return $email !== '' ? strtolower($email) : null;
    }
}
