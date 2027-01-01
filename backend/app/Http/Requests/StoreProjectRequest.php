<?php

namespace App\Http\Requests;

use App\Enums\ProjectStatus;
use App\Services\TenantContext;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreProjectRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $orgId = app(TenantContext::class)->organizationId();

        return [
            'slug' => [
                'required',
                'string',
                'min:2',
                'max:64',
                'regex:/^[a-zA-Z0-9_-]+$/',
                Rule::unique('projects', 'slug')->where('organization_id', $orgId),
            ],
            'name' => ['required', 'string', 'min:1', 'max:120'],
            'prefix' => ['nullable', 'string', 'min:2', 'max:16', 'regex:/^[a-zA-Z0-9]+$/'],
            'color' => ['nullable', 'string', 'max:32'],
            'status' => ['nullable', 'string', Rule::enum(ProjectStatus::class)],
            'is_active' => ['nullable', 'boolean'],
            'description' => ['nullable', 'string', 'max:5000'],
            'logo_url' => ['nullable', 'url', 'max:255'],
            'repository_url' => ['nullable', 'url', 'max:255'],
            'website' => ['nullable', 'url', 'max:255'],
            'contact_email' => ['nullable', 'email', 'max:255'],
            'matrix_room_id' => ['nullable', 'string', 'max:255'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'parent_slug' => ['nullable', 'string', 'max:64'],
            'default_assignee_id' => ['nullable', 'uuid', 'exists:users,id'],
            'sprint_deadline' => ['nullable', 'date'],
        ];
    }
}
