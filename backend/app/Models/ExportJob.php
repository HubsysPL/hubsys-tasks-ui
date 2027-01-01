<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ExportJob extends Model
{
    use BelongsToOrganization, HasFactory, HasUuids;

    public const string STATUS_PENDING = 'pending';

    public const string STATUS_PROCESSING = 'processing';

    public const string STATUS_COMPLETED = 'completed';

    public const string STATUS_FAILED = 'failed';

    public const string FORMAT_ZIP = 'zip';

    public const string FORMAT_TAR_GZ = 'tar.gz';

    public const string SCOPE_ORGANIZATION = 'organization';

    public const string SCOPE_PROJECT = 'project';

    public const string SCOPE_TASKS = 'tasks';

    protected $fillable = [
        'organization_id',
        'project_id',
        'requested_by_user_id',
        'requested_by_name',
        'scope',
        'format',
        'filters',
        'status',
        'disk',
        'storage_path',
        'filename',
        'size_bytes',
        'task_count',
        'error_message',
        'completed_at',
        'expires_at',
    ];

    protected function casts(): array
    {
        return [
            'filters' => 'array',
            'size_bytes' => 'integer',
            'task_count' => 'integer',
            'completed_at' => 'datetime',
            'expires_at' => 'datetime',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by_user_id');
    }

    public function isDownloadable(): bool
    {
        if ($this->status !== self::STATUS_COMPLETED || ! $this->storage_path) {
            return false;
        }

        if ($this->expires_at !== null && $this->expires_at->isPast()) {
            return false;
        }

        return true;
    }
}
