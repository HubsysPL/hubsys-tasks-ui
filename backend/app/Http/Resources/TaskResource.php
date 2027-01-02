<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TaskResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'key' => $this->key,
            'organization_id' => $this->organization_id,
            'project_id' => $this->project_id,
            'project' => $this->whenLoaded('project', fn () => $this->project?->slug),
            'sprint_id' => $this->sprint_id,
            'sprint_name' => $this->whenLoaded('sprint', fn () => $this->sprint?->name),
            'sort_order' => (int) ($this->sort_order ?? 0),
            'parent_id' => $this->parent_id,
            'parent_key' => $this->whenLoaded('parent', fn () => $this->parent?->key),
            'title' => $this->title,
            'description' => $this->description,
            'status' => $this->status?->value ?? $this->status,
            'priority' => $this->priority?->value ?? $this->priority,
            'tags' => $this->tags,
            'branch' => $this->branch,
            'estimate_min' => $this->estimate_min,
            'due_date' => $this->due_date?->toIso8601String(),
            'agent_name' => $this->agent_name,
            'assignee' => $this->assignee_name,
            'assignees' => $this->whenLoaded('assignees', fn () => $this->assignees->map(fn ($u) => [
                'id' => $u->id,
                'name' => $u->name,
                'avatar_url' => $u->avatar_url,
            ])->values()->all()),
            'notes' => TaskNoteResource::collection($this->whenLoaded('notes')),
            'subtasks' => self::collection($this->whenLoaded('subtasks')),
            'links_out' => $this->whenLoaded('linksOut', fn () => $this->linksOut->map(fn ($l) => [
                'link_type' => $l->link_type->value,
                'id' => $l->targetTask?->id,
                'key' => $l->targetTask?->key,
                'title' => $l->targetTask?->title,
                'status' => $l->targetTask?->status?->value,
            ])->values()->all()),
            'links_in' => $this->whenLoaded('linksIn', fn () => $this->linksIn->map(fn ($l) => [
                'link_type' => $l->link_type->value,
                'id' => $l->sourceTask?->id,
                'key' => $l->sourceTask?->key,
                'title' => $l->sourceTask?->title,
                'status' => $l->sourceTask?->status?->value,
            ])->values()->all()),
            'attachments_count' => $this->whenCounted('attachments'),
            'completed_at' => $this->completed_at?->toIso8601String(),
            'archived_at' => $this->archived_at?->toIso8601String(),
            'is_archived' => $this->archived_at !== null,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
