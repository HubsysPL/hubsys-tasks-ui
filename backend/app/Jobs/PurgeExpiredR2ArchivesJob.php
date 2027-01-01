<?php

namespace App\Jobs;

use App\Services\TaskArchiveService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class PurgeExpiredR2ArchivesJob implements ShouldQueue
{
    use Queueable;

    public function handle(TaskArchiveService $archiveService): void
    {
        $archiveService->purgeExpiredR2Archives();
    }
}
