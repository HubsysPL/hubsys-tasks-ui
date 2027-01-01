<?php

namespace App\Http\Requests;

use App\Enums\ProjectStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateProjectRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'string', 'min:1', 'max:120'],
            'prefix' => ['sometimes', 'string', 'min:2', 'max:16', 'regex:/^[a-zA-Z0-9]+$/'],
            'color' => ['sometimes', 'string', 'max:32'],
            'status' => ['sometimes', 'string', Rule::enum(ProjectStatus::class)],
            'is_active' => ['sometimes', 'boolean'],
            'description' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'logo_url' => ['sometimes', 'nullable', 'url', 'max:255'],
            'repository_url' => ['sometimes', 'nullable', 'url', 'max:255'],
            'website' => ['sometimes', 'nullable', 'url', 'max:255'],
            'contact_email' => ['sometimes', 'nullable', 'email', 'max:255'],
            'matrix_room_id' => ['sometimes', 'nullable', 'string', 'max:255'],
            'sort_order' => ['sometimes', 'integer', 'min:0'],
            'parent_slug' => ['sometimes', 'nullable', 'string', 'max:64'],
            'default_assignee_id' => ['sometimes', 'nullable', 'uuid', 'exists:users,id'],
            'sprint_deadline' => ['sometimes', 'nullable', 'date'],
        ];
    }
}
