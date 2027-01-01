<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ExportJobResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'organization_id' => $this->organization_id,
            'project_id' => $this->project_id,
            'project' => $this->whenLoaded('project', fn () => $this->project?->slug),
            'scope' => $this->scope,
            'format' => $this->format,
            'filters' => $this->filters ?? [],
            'status' => $this->status,
            'filename' => $this->filename,
            'size_bytes' => (int) $this->size_bytes,
            'task_count' => (int) $this->task_count,
            'requested_by' => $this->requested_by_name,
            'error_message' => $this->error_message,
            'download_url' => $this->isDownloadable() ? url("/api/exports/{$this->id}/download") : null,
            'completed_at' => $this->completed_at?->toIso8601String(),
            'expires_at' => $this->expires_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
