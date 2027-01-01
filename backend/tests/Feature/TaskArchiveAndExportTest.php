<?php

use App\Enums\OrganizationRole;
use App\Jobs\ExportArchivedTasksToR2Job;
use App\Jobs\GenerateWorkspaceExportJob;
use App\Jobs\PurgeExpiredR2ArchivesJob;
use App\Models\ExportJob;
use App\Models\Task;
use App\Models\TaskArchiveBatch;
use App\Services\TaskArchiveService;
use App\Services\WorkspaceExportService;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;

it('archives completed tasks without deleting them and supports unarchiving and filtering', function (): void {
    $tenant = createTenantFixture('org-arch', 'tasks', 'TAS');

    $task = $this->withToken($tenant['token'])
        ->postJson('/api/tasks', ['project' => 'tasks', 'title' => 'Do zarchiwizowania'])
        ->assertCreated()
        ->json('data');

    // Zadania nieukończonego (TODO) nie można zarchiwizować
    $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$task['key']}/archive")
        ->assertUnprocessable();

    // Oznacz jako DONE i przenieś do archiwum
    $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$task['key']}/move", ['status' => 'DONE'])
        ->assertOk();

    // DELETE na ukończonym zadaniu przenosi je do archiwum zamiast usuwać z bazy
    $this->withToken($tenant['token'])
        ->deleteJson("/api/tasks/{$task['key']}")
        ->assertOk()
        ->assertJsonPath('archived', true);

    expect(Task::withoutGlobalScopes()->whereKey($task['id'])->exists())->toBeTrue();
    expect(Task::withoutGlobalScopes()->find($task['id'])->archived_at)->not->toBeNull();

    // Domyślna lista zadań ukrywa zarchiwizowane; ?archived=only zwraca archiwum
    $this->withToken($tenant['token'])
        ->getJson('/api/tasks?project=tasks')
        ->assertOk()
        ->assertJsonCount(0, 'data');

    $this->withToken($tenant['token'])
        ->getJson('/api/tasks?project=tasks&archived=only')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.key', $task['key'])
        ->assertJsonPath('data.0.is_archived', true);

    $this->withToken($tenant['token'])
        ->getJson('/api/stats')
        ->assertOk()
        ->assertJsonPath('data.total', 0)
        ->assertJsonPath('data.archived', 1);

    // Przywrócenie z archiwum
    $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$task['key']}/unarchive")
        ->assertOk()
        ->assertJsonPath('data.is_archived', false);

    $this->withToken($tenant['token'])
        ->getJson('/api/tasks?project=tasks')
        ->assertOk()
        ->assertJsonCount(1, 'data');
});

it('exports archived tasks older than 7 days to R2 JSON, deletes them from DB, and purges R2 after 180 days', function (): void {
    Storage::fake('r2');

    $tenant = createTenantFixture('org-r2', 'tasks', 'TAS');
    $otherTenant = createTenantFixture('org-other', 'other', 'OTH');
    $dev = addUserToOrg($tenant['org'], OrganizationRole::Member);

    // Zadanie 1: zarchiwizowane 8 dni temu -> kwalifikuje się do eksportu do R2
    $oldTask = $this->withToken($tenant['token'])
        ->postJson('/api/tasks', [
            'project' => 'tasks',
            'title' => 'Stare ukończone zadanie',
            'description' => 'Szczegółowy opis do zachowania w JSON na R2',
            'assignee_id' => $dev->id,
        ])
        ->assertCreated()
        ->json('data');

    $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$oldTask['key']}/notes", ['note' => 'Ważna notatka audytowa'])
        ->assertCreated();

    $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$oldTask['key']}/time", ['minutes' => 90, 'note' => 'Implementacja'])
        ->assertCreated();

    $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$oldTask['key']}/move", ['status' => 'DONE'])
        ->assertOk();

    $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$oldTask['key']}/archive")
        ->assertOk();

    Task::withoutGlobalScopes()
        ->whereKey($oldTask['id'])
        ->update(['archived_at' => now()->subDays(8)]);

    // Zadanie 2: zarchiwizowane 3 dni temu -> musi jeszcze zostać w bazie
    $recentTask = $this->withToken($tenant['token'])
        ->postJson('/api/tasks', [
            'project' => 'tasks',
            'title' => 'Świeżo zarchiwizowane zadanie',
            'status' => 'DONE',
        ])
        ->assertCreated()
        ->json('data');

    $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$recentTask['key']}/archive")
        ->assertOk();

    Task::withoutGlobalScopes()
        ->whereKey($recentTask['id'])
        ->update(['archived_at' => now()->subDays(3)]);

    // Uruchomienie joba eksportu do R2
    (new ExportArchivedTasksToR2Job)->handle(app(TaskArchiveService::class));

    // Stare zadanie wyeksportowane do R2 i usunięte z bazy; świeże pozostaje w bazie
    expect(Task::withoutGlobalScopes()->whereKey($oldTask['id'])->exists())->toBeFalse();
    expect(Task::withoutGlobalScopes()->whereKey($recentTask['id'])->exists())->toBeTrue();

    $batch = TaskArchiveBatch::withoutGlobalScopes()->firstOrFail();
    expect($batch->organization_id)->toBe($tenant['org']->id);
    expect($batch->disk)->toBe('r2');
    expect($batch->task_count)->toBe(1);
    expect($batch->task_keys)->toBe([$oldTask['key']]);
    expect((int) round($batch->exported_at->diffInDays($batch->expires_at)))->toBe(180);

    Storage::disk('r2')->assertExists($batch->storage_path);
    $archivedJson = json_decode(Storage::disk('r2')->get($batch->storage_path), true);
    expect($archivedJson['task_count'])->toBe(1);
    expect($archivedJson['tasks'][0]['key'])->toBe($oldTask['key']);
    expect($archivedJson['tasks'][0]['notes'][0]['note'])->toBe('Ważna notatka audytowa');
    expect($archivedJson['tasks'][0]['time_entries'][0]['minutes'])->toBe(90);
    expect($archivedJson['tasks'][0]['assignees'][0]['id'])->toBe($dev->id);

    // Endpointy archiwum R2 + izolacja cross-tenant
    $this->withToken($tenant['token'])
        ->getJson('/api/archives')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $batch->id);

    $this->withToken($tenant['token'])
        ->get("/api/archives/{$batch->id}/download")
        ->assertOk();

    $this->withToken($otherTenant['token'])
        ->get("/api/archives/{$batch->id}/download")
        ->assertNotFound();

    // Przed upływem 180 dni retencji paczka NIE jest usuwana z R2
    (new PurgeExpiredR2ArchivesJob)->handle(app(TaskArchiveService::class));
    Storage::disk('r2')->assertExists($batch->storage_path);

    // Po 180 dniach paczka jest czyszczona i usuwana z R2
    $batch->update(['expires_at' => now()->subMinute()]);
    (new PurgeExpiredR2ArchivesJob)->handle(app(TaskArchiveService::class));

    Storage::disk('r2')->assertMissing($batch->storage_path);
    expect($batch->fresh()->purged_at)->not->toBeNull();

    $this->withToken($tenant['token'])
        ->get("/api/archives/{$batch->id}/download")
        ->assertStatus(410);
});

it('queues team workspace exports without synchronous execution and generates downloadable zip and tar.gz archives', function (): void {
    Storage::fake('local');
    Queue::fake();

    $tenant = createTenantFixture('org-exp', 'portal', 'POR');
    $otherTenant = createTenantFixture('org-exp-other', 'other', 'OTH');

    $task = $this->withToken($tenant['token'])
        ->postJson('/api/tasks', [
            'project' => 'portal',
            'title' => 'Zadanie eksportowane w paczce',
            'description' => 'Pełna treść zadania',
        ])
        ->assertCreated()
        ->json('data');

    $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$task['key']}/notes", ['note' => 'Notatka w eksporcie'])
        ->assertCreated();

    // 1. Zlecenie eksportu ZIP trafia do kolejki (202 Accepted, status pending, NIE synchroniczny dispatch)
    $zipExport = $this->withToken($tenant['token'])
        ->postJson('/api/exports', [
            'scope' => 'organization',
            'format' => 'zip',
            'include_archived' => true,
        ])
        ->assertStatus(202)
        ->assertJsonPath('data.status', ExportJob::STATUS_PENDING)
        ->assertJsonPath('data.format', 'zip')
        ->json('data');

    Queue::assertPushed(GenerateWorkspaceExportJob::class, fn (GenerateWorkspaceExportJob $job) => $job->exportJobId === $zipExport['id']);

    // Przed przetworzeniem kolejki pobranie zwraca 409
    $this->withToken($tenant['token'])
        ->get("/api/exports/{$zipExport['id']}/download")
        ->assertStatus(409);

    // Symulacja workera kolejki dla ZIP
    (new GenerateWorkspaceExportJob($zipExport['id']))->handle(app(WorkspaceExportService::class));

    $zipStatus = $this->withToken($tenant['token'])
        ->getJson("/api/exports/{$zipExport['id']}")
        ->assertOk()
        ->assertJsonPath('data.status', ExportJob::STATUS_COMPLETED)
        ->assertJsonPath('data.task_count', 1)
        ->json('data');

    expect($zipStatus['download_url'])->not->toBeNull();

    $zipModel = ExportJob::withoutGlobalScopes()->findOrFail($zipExport['id']);
    Storage::disk('local')->assertExists($zipModel->storage_path);

    // Weryfikacja zawartości ZIP
    $zipBinary = Storage::disk('local')->get($zipModel->storage_path);
    $tmpZip = tempnam(sys_get_temp_dir(), 'test-zip-');
    file_put_contents($tmpZip, $zipBinary);
    $zip = new ZipArchive;
    expect($zip->open($tmpZip))->toBeTrue();
    expect($zip->getFromName('manifest.json'))->toContain($zipExport['id']);
    expect($zip->getFromName('projects.json'))->toContain('portal');
    expect($zip->getFromName('boards/portal.json'))->toContain($task['key']);
    expect($zip->getFromName('tasks.json'))->toContain('Notatka w eksporcie');
    $zip->close();
    @unlink($tmpZip);

    // Pobieranie ZIP przez uprawnionego członka + izolacja cross-tenant
    $this->withToken($tenant['token'])
        ->get("/api/exports/{$zipExport['id']}/download")
        ->assertOk();

    $this->withToken($otherTenant['token'])
        ->get("/api/exports/{$zipExport['id']}/download")
        ->assertNotFound();

    // 2. Eksport projektu do .tar.gz
    $tarExport = $this->withToken($tenant['token'])
        ->postJson('/api/exports', [
            'scope' => 'project',
            'project' => 'portal',
            'format' => 'tar.gz',
        ])
        ->assertStatus(202)
        ->assertJsonPath('data.format', 'tar.gz')
        ->json('data');

    Queue::assertPushed(GenerateWorkspaceExportJob::class, fn (GenerateWorkspaceExportJob $job) => $job->exportJobId === $tarExport['id']);

    (new GenerateWorkspaceExportJob($tarExport['id']))->handle(app(WorkspaceExportService::class));

    $tarModel = ExportJob::withoutGlobalScopes()->findOrFail($tarExport['id']);
    expect($tarModel->status)->toBe(ExportJob::STATUS_COMPLETED);
    expect($tarModel->filename)->toEndWith('.tar.gz');
    Storage::disk('local')->assertExists($tarModel->storage_path);

    // Sprawdź nagłówek GZIP (0x1f 0x8b)
    $tarBytes = Storage::disk('local')->get($tarModel->storage_path);
    expect(substr($tarBytes, 0, 2))->toBe("\x1f\x8b");

    $this->withToken($tenant['token'])
        ->get("/api/exports/{$tarExport['id']}/download")
        ->assertOk();

    $this->withToken($tenant['token'])
        ->getJson('/api/exports')
        ->assertOk()
        ->assertJsonCount(2, 'data');
});

it('registers daily scheduled jobs for R2 archive export and 180-day retention purge', function (): void {
    $events = collect(app(Schedule::class)->events())->map(fn ($e) => $e->description ?: $e->command)->all();

    expect($events)->toContain(ExportArchivedTasksToR2Job::class);
    expect($events)->toContain(PurgeExpiredR2ArchivesJob::class);
});
