<?php

namespace App\Http\Requests;

use App\Enums\TaskPriority;
use App\Enums\TaskStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateTaskRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'project' => ['sometimes', 'string', 'max:64'],
            'sprint_id' => ['sometimes', 'nullable', 'uuid'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:1000000'],
            'title' => ['sometimes', 'string', 'min:1', 'max:255'],
            'description' => ['sometimes', 'nullable', 'string', 'max:20000'],
            'status' => ['sometimes', 'string', Rule::enum(TaskStatus::class)],
            'priority' => ['sometimes', 'string', Rule::enum(TaskPriority::class)],
            'tags' => ['sometimes', 'nullable', 'string', 'max:255'],
            'branch' => ['sometimes', 'nullable', 'string', 'max:128'],
            'estimate_min' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:100000'],
            'due_date' => ['sometimes', 'nullable', 'date'],
            'assignee' => ['sometimes', 'nullable', 'string', 'max:120'],
        ];
    }
}
