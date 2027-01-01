<?php

use App\Jobs\ExportArchivedTasksToR2Job;
use App\Jobs\PurgeExpiredR2ArchivesJob;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::job(new ExportArchivedTasksToR2Job)->dailyAt('02:00');
Schedule::job(new PurgeExpiredR2ArchivesJob)->dailyAt('03:00');
