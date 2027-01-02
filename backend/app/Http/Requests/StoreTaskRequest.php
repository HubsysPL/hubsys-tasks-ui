<?php

namespace App\Http\Requests;

use App\Enums\TaskPriority;
use App\Enums\TaskStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreTaskRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'project' => ['nullable', 'string', 'max:64'],
            'project_id' => ['nullable', 'uuid'],
            'sprint_id' => ['nullable', 'uuid'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'title' => ['required', 'string', 'min:1', 'max:255'],
            'description' => ['nullable', 'string', 'max:20000'],
            'status' => ['nullable', 'string', Rule::enum(TaskStatus::class)],
            'priority' => ['nullable', 'string', Rule::enum(TaskPriority::class)],
            'tags' => ['nullable', 'string', 'max:255'],
            'branch' => ['nullable', 'string', 'max:128'],
            'parent_id' => ['nullable', 'string', 'max:64'],
            'estimate_min' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'due_date' => ['nullable', 'date'],
            'assignee' => ['nullable', 'string', 'max:120'],
            'assignee_id' => ['nullable', 'uuid', 'exists:users,id'],
            'assignee_ids' => ['nullable', 'array'],
            'assignee_ids.*' => ['uuid', 'exists:users,id'],
        ];
    }
}
