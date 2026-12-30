<?php

namespace App\Http\Requests;

use App\Enums\TaskLinkType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreTaskLinkRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'target_id' => ['required', 'string', 'max:64'],
            'type' => ['required', 'string', Rule::enum(TaskLinkType::class)],
        ];
    }
}
