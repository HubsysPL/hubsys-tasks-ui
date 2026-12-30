<?php

namespace App\Models\Concerns;

use App\Models\Organization;
use App\Services\TenantContext;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

trait BelongsToOrganization
{
    public static function bootBelongsToOrganization(): void
    {
        static::addGlobalScope('organization', function (Builder $builder): void {
            $organizationId = app(TenantContext::class)->organizationId();

            if ($organizationId !== null) {
                $builder->where($builder->qualifyColumn('organization_id'), $organizationId);
            }
        });

        static::creating(function (Model $model): void {
            if (empty($model->getAttribute('organization_id'))) {
                $organizationId = app(TenantContext::class)->organizationId();

                if ($organizationId !== null) {
                    $model->setAttribute('organization_id', $organizationId);
                }
            }
        });
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function belongsToOrganization(Organization|string $organization): bool
    {
        $id = $organization instanceof Organization ? $organization->id : $organization;

        return $this->organization_id === $id;
    }
}
