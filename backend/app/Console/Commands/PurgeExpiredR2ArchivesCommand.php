<?php

namespace App\Console\Commands;

use App\Services\TaskArchiveService;
use Illuminate\Console\Command;

class PurgeExpiredR2ArchivesCommand extends Command
{
    protected $signature = 'tasks:archive-purge-r2';

    protected $description = 'Usuwa z Cloudflare R2 wygasłe paczki archiwalne zadań (po 180 dniach retencji).';

    public function handle(TaskArchiveService $archiveService): int
    {
        $purged = $archiveService->purgeExpiredR2Archives();
        $this->info("Wyczyszczono {$purged} wygasłych paczek archiwalnych z R2.");

        return self::SUCCESS;
    }
}
