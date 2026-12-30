<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateOrganizationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $orgId = $this->route('organization')?->id;

        return [
            'name' => ['sometimes', 'string', 'min:2', 'max:120'],
            'slug' => ['sometimes', 'string', 'min:2', 'max:64', 'regex:/^[a-z0-9-]+$/', Rule::unique('organizations', 'slug')->ignore($orgId)],
            'settings' => ['sometimes', 'nullable', 'array'],
        ];
    }
}
