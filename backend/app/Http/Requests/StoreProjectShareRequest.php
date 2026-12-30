<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreProjectShareRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'label' => ['nullable', 'string', 'max:120'],
            'expires_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'expires_in_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
        ];
    }

    public function expiresDays(): ?int
    {
        return $this->validated('expires_days') ?? $this->validated('expires_in_days');
    }
}
