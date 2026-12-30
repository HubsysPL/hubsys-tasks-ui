<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreTaskNoteRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'note' => ['required_without:content', 'nullable', 'string', 'min:1', 'max:10000'],
            'content' => ['required_without:note', 'nullable', 'string', 'min:1', 'max:10000'],
        ];
    }

    public function noteText(): string
    {
        return (string) ($this->validated('note') ?? $this->validated('content'));
    }
}
