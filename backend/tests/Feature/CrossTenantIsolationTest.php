<?php

use App\Enums\OrganizationRole;
use App\Models\Attachment;
use App\Models\ProjectShare;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

it('strictly isolates projects, tasks, notes, keys, search, stats, and audit between organizations', function (): void {
    $tenantA = createTenantFixture('org-alpha', 'tasks', 'TAS');
    $tenantB = createTenantFixture('org-beta', 'tasks', 'TAS');

    // Both organizations can independently create TAS-1 with identical project slug "tasks"
    $taskAResp = $this->withToken($tenantA['token'])
        ->postJson('/api/tasks', [
            'project' => 'tasks',
            'title' => 'Alpha Secret Task',
            'description' => 'Confidential alpha roadmap',
        ])
        ->assertCreated();

    $taskBResp = $this->withToken($tenantB['token'])
        ->postJson('/api/tasks', [
            'project' => 'tasks',
            'title' => 'Beta Secret Task',
            'description' => 'Confidential beta roadmap',
        ])
        ->assertCreated();

    $taskAId = $taskAResp->json('data.id');
    $taskBId = $taskBResp->json('data.id');

    expect($taskAResp->json('data.key'))->toBe('TAS-1')
        ->and($taskBResp->json('data.key'))->toBe('TAS-1')
        ->and($taskAId)->not->toBe($taskBId);

    // Org A lists only its own task
    $this->withToken($tenantA['token'])
        ->getJson('/api/tasks')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $taskAId);

    // Org A cannot read, update, delete, or comment on Org B's task by UUID
    $this->withToken($tenantA['token'])->getJson("/api/tasks/{$taskBId}")->assertNotFound();
    $this->withToken($tenantA['token'])->patchJson("/api/tasks/{$taskBId}", ['title' => 'Hacked'])->assertNotFound();
    $this->withToken($tenantA['token'])->deleteJson("/api/tasks/{$taskBId}")->assertNotFound();
    $this->withToken($tenantA['token'])->postJson("/api/tasks/{$taskBId}/notes", ['note' => 'Intrusion'])->assertNotFound();

    // Org A looking up human key TAS-1 resolves ONLY Org A's task
    $this->withToken($tenantA['token'])
        ->getJson('/api/tasks/TAS-1')
        ->assertOk()
        ->assertJsonPath('data.id', $taskAId)
        ->assertJsonPath('data.title', 'Alpha Secret Task');

    // Org A cannot link its task to Org B's task
    $this->withToken($tenantA['token'])
        ->postJson("/api/tasks/{$taskAId}/links", [
            'target_id' => $taskBId,
            'type' => 'blocks',
        ])
        ->assertNotFound();

    // Org A search never leaks Org B's tasks or projects
    $this->withToken($tenantA['token'])
        ->getJson('/api/search?q=Beta')
        ->assertOk()
        ->assertJsonCount(0, 'data.tasks')
        ->assertJsonCount(0, 'data.projects');

    // Org A stats count only Org A's tasks
    $this->withToken($tenantA['token'])
        ->getJson('/api/stats')
        ->assertOk()
        ->assertJsonPath('data.total', 1);

    // Org A audit log never leaks Org B's actions
    $auditTargets = collect($this->withToken($tenantA['token'])->getJson('/api/audit')->assertOk()->json('data'))
        ->pluck('target_id')
        ->all();
    expect($auditTargets)->not->toContain($taskBId);
});

it('rejects X-Organization spoofing for both API keys and session users', function (): void {
    $tenantA = createTenantFixture('org-one', 'tasks', 'TAS');
    $tenantB = createTenantFixture('org-two', 'tasks', 'TAS');

    // API key from Org A attempting to switch to Org B via header gets 403
    $this->withToken($tenantA['token'])
        ->withHeader('X-Organization', $tenantB['org']->id)
        ->getJson('/api/tasks')
        ->assertForbidden()
        ->assertJsonPath('error', 'organization_mismatch');

    // Session user from Org A attempting to access Org B via header gets 403
    $this->withoutToken()
        ->actingAs($tenantA['user'])
        ->withHeader('X-Organization', $tenantB['org']->slug)
        ->getJson('/api/projects')
        ->assertForbidden()
        ->assertJsonPath('error', 'forbidden_organization');
});

it('blocks cross-tenant attachment download and share deletion', function (): void {
    Storage::fake('local');

    $tenantA = createTenantFixture('org-files-a', 'tasks', 'TAS');
    $tenantB = createTenantFixture('org-files-b', 'tasks', 'TAS');

    $taskBId = $this->withToken($tenantB['token'])
        ->postJson('/api/tasks', ['project' => 'tasks', 'title' => 'Beta file task'])
        ->assertCreated()
        ->json('data.id');

    $attachmentId = $this->withToken($tenantB['token'])
        ->postJson("/api/tasks/{$taskBId}/attachments", [
            'file' => UploadedFile::fake()->create('secret.pdf', 10, 'application/pdf'),
        ])
        ->assertCreated()
        ->json('data.id');

    $shareId = $this->withToken($tenantB['token'])
        ->postJson('/api/projects/tasks/shares', ['label' => 'Beta client'])
        ->assertCreated()
        ->json('data.id');

    // Org A cannot download or delete Org B's attachment
    $this->withToken($tenantA['token'])->get("/api/attachments/{$attachmentId}/download")->assertNotFound();
    $this->withToken($tenantA['token'])->deleteJson("/api/attachments/{$attachmentId}")->assertNotFound();

    // Org A cannot delete Org B's share link
    $this->withToken($tenantA['token'])->deleteJson("/api/projects/tasks/shares/{$shareId}")->assertNotFound();

    expect(Attachment::withoutGlobalScopes()->where('id', $attachmentId)->exists())->toBeTrue()
        ->and(ProjectShare::withoutGlobalScopes()->where('id', $shareId)->exists())->toBeTrue();
});

it('enforces organization role policies (viewer read-only, member cannot delete project)', function (): void {
    $tenant = createTenantFixture('org-roles', 'tasks', 'TAS');
    $viewer = addUserToOrg($tenant['org'], OrganizationRole::Viewer);
    $member = addUserToOrg($tenant['org'], OrganizationRole::Member);

    $this->actingAs($viewer)
        ->withHeader('X-Organization', $tenant['org']->id)
        ->getJson('/api/projects')
        ->assertOk();

    $this->actingAs($viewer)
        ->withHeader('X-Organization', $tenant['org']->id)
        ->postJson('/api/tasks', ['project' => 'tasks', 'title' => 'Viewer attempt'])
        ->assertForbidden();

    $this->actingAs($viewer)
        ->withHeader('X-Organization', $tenant['org']->id)
        ->postJson('/api/keys', ['name' => 'viewer-key'])
        ->assertForbidden();

    // Member can create tasks, but cannot delete projects (admin/owner only)
    $this->actingAs($member)
        ->withHeader('X-Organization', $tenant['org']->id)
        ->postJson('/api/tasks', ['project' => 'tasks', 'title' => 'Member task'])
        ->assertCreated();

    $this->actingAs($member)
        ->withHeader('X-Organization', $tenant['org']->id)
        ->deleteJson('/api/projects/tasks')
        ->assertForbidden();
});
