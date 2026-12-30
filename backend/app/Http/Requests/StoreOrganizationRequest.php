<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreOrganizationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:2', 'max:120'],
            'slug' => ['nullable', 'string', 'min:2', 'max:64', 'regex:/^[a-z0-9-]+$/', 'unique:organizations,slug'],
            'crf_company_id' => ['nullable', 'string', 'max:64', 'unique:organizations,crf_company_id'],
        ];
    }
}
