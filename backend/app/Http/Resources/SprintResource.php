<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SprintResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $metrics = $this->getAttribute('metrics');

        return [
            'id' => $this->id,
            'organization_id' => $this->organization_id,
            'project_id' => $this->project_id,
            'project' => $this->whenLoaded('project', fn () => $this->project?->slug),
            'project_name' => $this->whenLoaded('project', fn () => $this->project?->name),
            'project_prefix' => $this->whenLoaded('project', fn () => $this->project?->prefix),
            'name' => $this->name,
            'goal' => $this->goal,
            'status' => $this->status?->value ?? $this->status,
            'starts_at' => $this->starts_at?->toIso8601String(),
            'ends_at' => $this->ends_at?->toIso8601String(),
            'completed_at' => $this->completed_at?->toIso8601String(),
            'counts' => $metrics['counts'] ?? [
                'total' => 0,
                'todo' => 0,
                'in_progress' => 0,
                'review' => 0,
                'blocked' => 0,
                'done' => 0,
            ],
            'estimate_min' => $metrics['estimate_min'] ?? 0,
            'done_estimate_min' => $metrics['done_estimate_min'] ?? 0,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
