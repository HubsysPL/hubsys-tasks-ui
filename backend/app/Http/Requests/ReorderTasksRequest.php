<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ReorderTasksRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'sprint_id' => ['nullable', 'uuid'],
            'task_ids' => ['required', 'array', 'min:1', 'max:500'],
            'task_ids.*' => ['required', 'uuid'],
        ];
    }
}
