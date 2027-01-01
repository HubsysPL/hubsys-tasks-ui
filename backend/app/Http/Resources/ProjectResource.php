<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProjectResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'organization_id' => $this->organization_id,
            'slug' => $this->slug,
            'name' => $this->name,
            'prefix' => $this->prefix,
            'color' => $this->color,
            'status' => $this->status?->value ?? $this->status,
            'is_active' => (bool) $this->is_active,
            'description' => $this->description,
            'logo_url' => $this->logo_url,
            'repository_url' => $this->repository_url,
            'website' => $this->website,
            'contact_email' => $this->contact_email,
            'matrix_room_id' => $this->matrix_room_id,
            'sort_order' => $this->sort_order,
            'parent_id' => $this->parent_id,
            'parent_slug' => $this->whenLoaded('parent', fn () => $this->parent?->slug),
            'default_assignee_id' => $this->default_assignee_id,
            'default_assignee' => $this->whenLoaded('defaultAssignee', fn () => $this->defaultAssignee ? [
                'id' => $this->defaultAssignee->id,
                'name' => $this->defaultAssignee->name,
                'avatar_url' => $this->defaultAssignee->avatar_url,
            ] : null),
            'sprint_deadline' => $this->sprint_deadline?->toIso8601String(),
            'task_count' => (int) ($this->task_count ?? 0),
            'done_count' => (int) ($this->done_count ?? 0),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
