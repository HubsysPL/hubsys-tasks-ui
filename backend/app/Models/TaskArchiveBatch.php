<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class TaskArchiveBatch extends Model
{
    use BelongsToOrganization, HasFactory, HasUuids;

    protected $fillable = [
        'organization_id',
        'disk',
        'storage_path',
        'task_count',
        'task_keys',
        'size_bytes',
        'exported_at',
        'expires_at',
        'purged_at',
    ];

    protected function casts(): array
    {
        return [
            'task_count' => 'integer',
            'task_keys' => 'array',
            'size_bytes' => 'integer',
            'exported_at' => 'datetime',
            'expires_at' => 'datetime',
            'purged_at' => 'datetime',
        ];
    }

    public function isPurged(): bool
    {
        return $this->purged_at !== null;
    }

    public function isExpired(): bool
    {
        return $this->expires_at !== null && $this->expires_at->isPast();
    }
}
