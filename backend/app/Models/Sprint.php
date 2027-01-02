<?php

namespace App\Models;

use App\Enums\SprintStatus;
use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Sprint extends Model
{
    use BelongsToOrganization, HasFactory, HasUuids;

    protected $fillable = [
        'organization_id',
        'project_id',
        'name',
        'goal',
        'status',
        'starts_at',
        'ends_at',
        'completed_at',
    ];

    protected function casts(): array
    {
        return [
            'status' => SprintStatus::class,
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function tasks(): HasMany
    {
        return $this->hasMany(Task::class);
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', SprintStatus::Active->value);
    }

    public function scopePlanned(Builder $query): Builder
    {
        return $query->where('status', SprintStatus::Planned->value);
    }

    public function scopeCompleted(Builder $query): Builder
    {
        return $query->where('status', SprintStatus::Completed->value);
    }
}
