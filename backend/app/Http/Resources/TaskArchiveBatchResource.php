<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TaskArchiveBatchResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'organization_id' => $this->organization_id,
            'disk' => $this->disk,
            'storage_path' => $this->storage_path,
            'task_count' => (int) $this->task_count,
            'task_keys' => $this->task_keys ?? [],
            'size_bytes' => (int) $this->size_bytes,
            'exported_at' => $this->exported_at?->toIso8601String(),
            'expires_at' => $this->expires_at?->toIso8601String(),
            'purged_at' => $this->purged_at?->toIso8601String(),
            'is_purged' => $this->isPurged(),
            'download_url' => ! $this->isPurged() ? url("/api/archives/{$this->id}/download") : null,
        ];
    }
}
