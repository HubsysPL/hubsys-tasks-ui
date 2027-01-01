<?php

namespace App\Console\Commands;

use App\Services\TaskArchiveService;
use Illuminate\Console\Command;

class ExportArchivedTasksToR2Command extends Command
{
    protected $signature = 'tasks:archive-export-r2
        {--days= : Liczba dni w archiwum przed eksportem do R2 (domyślnie config tasks.archive.export_after_days)}
        {--retention-days= : Retencja paczki w R2 w dniach (domyślnie config tasks.archive.retention_days)}
        {--disk= : Nazwa dysku (domyślnie config tasks.archive.disk)}';

    protected $description = 'Eksportuje zarchiwizowane zadania starsze niż 7 dni do Cloudflare R2 (JSON) i usuwa je z bazy.';

    public function handle(TaskArchiveService $archiveService): int
    {
        $days = $this->option('days') !== null ? (int) $this->option('days') : null;
        $retention = $this->option('retention-days') !== null ? (int) $this->option('retention-days') : null;
        $disk = $this->option('disk') !== null ? (string) $this->option('disk') : null;

        $batches = $archiveService->exportArchivedTasksToR2($days, $retention, $disk);

        if ($batches->isEmpty()) {
            $this->info('Brak zarchiwizowanych zadań kwalifikujących się do eksportu do R2.');

            return self::SUCCESS;
        }

        $totalTasks = $batches->sum('task_count');
        $this->info("Wyeksportowano {$totalTasks} zadań w {$batches->count()} paczkach do R2.");

        return self::SUCCESS;
    }
}
