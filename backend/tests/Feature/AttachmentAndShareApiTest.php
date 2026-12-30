<?php

use App\Models\Attachment;
use App\Models\ProjectShare;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

it('uploads, downloads, and deletes task attachments safely', function (): void {
    Storage::fake('local');
    $tenant = createTenantFixture('org-attach', 'tasks', 'TAS');

    $taskId = $this->withToken($tenant['token'])
        ->postJson('/api/tasks', ['project' => 'tasks', 'title' => 'With file'])
        ->assertCreated()
        ->json('data.id');

    $uploaded = $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$taskId}/attachments", [
            'file' => UploadedFile::fake()->create('spec.txt', 4, 'text/plain'),
        ])
        ->assertCreated()
        ->assertJsonPath('data.filename', 'spec.txt');

    $attId = $uploaded->json('data.id');

    $this->withToken($tenant['token'])
        ->getJson("/api/tasks/{$taskId}/attachments")
        ->assertOk()
        ->assertJsonCount(1, 'data');

    $this->withToken($tenant['token'])
        ->get("/api/attachments/{$attId}/download")
        ->assertOk();

    $this->withToken($tenant['token'])
        ->deleteJson("/api/attachments/{$attId}")
        ->assertOk();
});

it('uploads, downloads, and deletes task attachments on s3 / Cloudflare R2 disk', function (): void {
    Storage::fake('s3');
    config()->set('tasks.attachments.disk', 's3');

    $tenant = createTenantFixture('org-attach-r2', 'tasks', 'TAS');

    $taskId = $this->withToken($tenant['token'])
        ->postJson('/api/tasks', ['project' => 'tasks', 'title' => 'With R2 file'])
        ->assertCreated()
        ->json('data.id');

    $uploaded = $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$taskId}/attachments", [
            'file' => UploadedFile::fake()->create('design.pdf', 12, 'application/pdf'),
        ])
        ->assertCreated()
        ->assertJsonPath('data.filename', 'design.pdf');

    $attId = $uploaded->json('data.id');
    $attachment = Attachment::withoutGlobalScopes()->findOrFail($attId);

    expect($attachment->disk)->toBe('s3');
    expect(Storage::disk('s3')->exists($attachment->storage_path))->toBeTrue();
    expect(config('filesystems.disks.s3.request_checksum_calculation'))->toBe('when_required');
    expect(config('filesystems.disks.s3.response_checksum_validation'))->toBe('when_required');

    $this->withToken($tenant['token'])
        ->get("/api/attachments/{$attId}/download")
        ->assertOk();

    $this->withToken($tenant['token'])
        ->deleteJson("/api/attachments/{$attId}")
        ->assertOk();

    expect(Storage::disk('s3')->exists($attachment->storage_path))->toBeFalse();
});

it('serves RODO-safe public client portal view and blocks expired or revoked share links', function (): void {
    $tenant = createTenantFixture('org-portal', 'client-app', 'CLI');

    $task = $this->withToken($tenant['token'])
        ->postJson('/api/tasks', [
            'project' => 'client-app',
            'title' => 'Public milestone',
            'status' => 'DONE',
            'estimate_min' => 120,
        ])
        ->assertCreated()
        ->json('data');

    // Internal note must NEVER appear in public portal response
    $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$task['id']}/notes", ['note' => 'Top secret internal note'])
        ->assertCreated();

    $share = $this->withToken($tenant['token'])
        ->postJson('/api/projects/client-app/shares', [
            'label' => 'Podgląd klienta',
            'expires_days' => 7,
        ])
        ->assertCreated()
        ->json('data');

    $publicResp = $this->getJson("/api/public/project/{$share['token']}")
        ->assertOk()
        ->assertJsonPath('data.project.slug', 'client-app')
        ->assertJsonPath('data.summary.total', 1)
        ->assertJsonPath('data.summary.done', 1)
        ->assertJsonPath('data.summary.percent', 100)
        ->assertJsonPath('data.tasks.0.key', 'CLI-1');

    expect(json_encode($publicResp->json()))->not->toContain('Top secret internal note');

    // Expired share returns 403
    ProjectShare::withoutGlobalScopes()->where('id', $share['id'])->update(['expires_at' => now()->subDay()]);
    $this->getJson("/api/public/project/{$share['token']}")->assertForbidden();

    // Deleted share returns 404
    $this->withToken($tenant['token'])
        ->deleteJson("/api/projects/client-app/shares/{$share['id']}")
        ->assertOk();
    $this->getJson("/api/public/project/{$share['token']}")->assertNotFound();
});
