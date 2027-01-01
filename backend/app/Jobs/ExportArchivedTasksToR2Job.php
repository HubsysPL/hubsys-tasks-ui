<?php

namespace App\Jobs;

use App\Services\TaskArchiveService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class ExportArchivedTasksToR2Job implements ShouldQueue
{
    use Queueable;

    public function __construct(
        public readonly ?int $olderThanDays = null,
        public readonly ?int $retentionDays = null,
        public readonly ?string $disk = null,
    ) {}

    public function handle(TaskArchiveService $archiveService): void
    {
        $archiveService->exportArchivedTasksToR2(
            $this->olderThanDays,
            $this->retentionDays,
            $this->disk,
        );
    }
}
