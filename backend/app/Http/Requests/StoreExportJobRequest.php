<?php

namespace App\Http\Requests;

use App\Enums\TaskStatus;
use App\Models\ExportJob;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreExportJobRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'scope' => ['nullable', 'string', Rule::in([
                ExportJob::SCOPE_ORGANIZATION,
                ExportJob::SCOPE_PROJECT,
                ExportJob::SCOPE_TASKS,
            ])],
            'project' => ['nullable', 'string', 'max:64'],
            'format' => ['nullable', 'string', Rule::in([
                ExportJob::FORMAT_ZIP,
                ExportJob::FORMAT_TAR_GZ,
            ])],
            'include_archived' => ['nullable', 'boolean'],
            'status' => ['nullable', 'string', Rule::enum(TaskStatus::class)],
            'task_keys' => ['nullable', 'array', 'max:500'],
            'task_keys.*' => ['string', 'max:32'],
        ];
    }
}
