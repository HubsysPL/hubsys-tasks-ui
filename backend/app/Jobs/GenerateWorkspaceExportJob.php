<?php

namespace App\Jobs;

use App\Models\ExportJob;
use App\Services\WorkspaceExportService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

class GenerateWorkspaceExportJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(public readonly string $exportJobId) {}

    public function handle(WorkspaceExportService $exportService): void
    {
        $exportJob = ExportJob::withoutGlobalScopes()->find($this->exportJobId);

        if ($exportJob === null) {
            return;
        }

        $exportService->process($exportJob);
    }

    public function failed(?Throwable $exception): void
    {
        $exportJob = ExportJob::withoutGlobalScopes()->find($this->exportJobId);

        if ($exportJob !== null && $exportJob->status !== ExportJob::STATUS_COMPLETED) {
            $exportJob->update([
                'status' => ExportJob::STATUS_FAILED,
                'error_message' => $exception?->getMessage() ?? 'Nieznany błąd podczas generowania eksportu.',
            ]);
        }
    }
}
