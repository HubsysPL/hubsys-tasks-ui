<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreAttachmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $maxKb = (int) config('tasks.attachments.max_size_kb', 10240);

        return [
            'file' => ['required', 'file', "max:{$maxKb}"],
        ];
    }
}
