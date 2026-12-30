<?php

namespace App\Http\Requests;

use App\Enums\ApiKeyType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreApiKeyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:1', 'max:120'],
            'type' => ['nullable', 'string', Rule::enum(ApiKeyType::class)],
            'expires_days' => ['nullable', 'integer', 'min:0', 'max:3650'],
            'scopes' => ['nullable', 'array'],
            'scopes.*' => ['string', 'in:read,write,admin'],
        ];
    }
}
