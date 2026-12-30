<?php

use App\Enums\OrganizationRole;
use App\Models\Organization;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('auto-provisions default organization in selfhosted open mode on a fresh database', function (): void {
    config()->set('tasks.mode', 'selfhosted');
    config()->set('tasks.open_mode', true);
    config()->set('tasks.default_organization_slug', 'default');

    expect(Organization::query()->count())->toBe(0);

    $this->getJson('/api/projects')->assertOk()->assertExactJson(['data' => []]);
    $this->getJson('/api/tasks')->assertOk()->assertExactJson(['data' => []]);
    $this->getJson('/api/members')->assertOk()->assertExactJson(['data' => []]);

    expect(Organization::query()->where('slug', 'default')->exists())->toBeTrue();
});

it('assigns task by member name/email within organization and blocks cross-tenant assignment', function (): void {
    $owner = User::factory()->create(['name' => 'Anna Owner', 'email' => 'anna@org-a.test']);
    $colleague = User::factory()->create(['name' => 'Marek Dev', 'email' => 'marek@org-a.test']);
    $outsider = User::factory()->create(['name' => 'Obcy User', 'email' => 'outsider@org-b.test']);

    $orgA = Organization::query()->create(['name' => 'Org A', 'slug' => 'org-a', 'is_personal' => true]);
    $orgB = Organization::query()->create(['name' => 'Org B', 'slug' => 'org-b', 'is_personal' => true]);

    $orgA->users()->attach($owner->id, ['role' => OrganizationRole::Owner->value]);
    $orgA->users()->attach($colleague->id, ['role' => OrganizationRole::Member->value]);
    $orgB->users()->attach($outsider->id, ['role' => OrganizationRole::Owner->value]);

    $project = Project::withoutGlobalScopes()->create([
        'organization_id' => $orgA->id,
        'slug' => 'core',
        'name' => 'Core',
        'prefix' => 'COR',
    ]);
    $task = Task::withoutGlobalScopes()->create([
        'organization_id' => $orgA->id,
        'project_id' => $project->id,
        'key' => 'COR-1',
        'title' => 'Assignment check',
    ]);

    $this->actingAs($owner, 'web')
        ->withHeader('X-Organization', $orgA->id)
        ->postJson("/api/tasks/{$task->id}/assign", ['member' => 'Marek Dev'])
        ->assertOk()
        ->assertJsonPath('data.assignees.0.id', $colleague->id);

    $this->actingAs($owner, 'web')
        ->withHeader('X-Organization', $orgA->id)
        ->postJson("/api/tasks/{$task->id}/assign", ['member' => 'Obcy User'])
        ->assertStatus(422);

    $this->actingAs($owner, 'web')
        ->withHeader('X-Organization', $orgA->id)
        ->postJson("/api/tasks/{$task->id}/assign", ['user_id' => $outsider->id])
        ->assertStatus(422);
});

it('supports adding organization member by email and full invitation lifecycle', function (): void {
    $owner = User::factory()->create(['name' => 'Owner', 'email' => 'owner@invite.test']);
    $invitee = User::factory()->create(['name' => 'Invitee', 'email' => 'invitee@invite.test']);
    $emailMember = User::factory()->create(['name' => 'Email User', 'email' => 'direct@invite.test']);

    $org = Organization::query()->create(['name' => 'Invite Org', 'slug' => 'invite-org', 'is_personal' => true]);
    $org->users()->attach($owner->id, ['role' => OrganizationRole::Owner->value]);

    $project = Project::withoutGlobalScopes()->create([
        'organization_id' => $org->id,
        'slug' => 'inv-proj',
        'name' => 'Invite Project',
        'prefix' => 'INV',
    ]);

    // Add org member by email
    $this->actingAs($owner, 'web')
        ->postJson("/api/organizations/{$org->id}/members", [
            'email' => 'direct@invite.test',
            'role' => 'member',
        ])
        ->assertCreated()
        ->assertJsonPath('data.id', $emailMember->id);

    // Tenant-scoped /api/members
    $this->actingAs($owner, 'web')
        ->withHeader('X-Organization', $org->id)
        ->getJson('/api/members')
        ->assertOk()
        ->assertJsonCount(2, 'data');

    // Create project invitation
    $createRes = $this->actingAs($owner, 'web')
        ->withHeader('X-Organization', $org->id)
        ->postJson("/api/projects/{$project->slug}/invitations", [
            'email' => 'invitee@invite.test',
            'role' => 'lead',
            'message' => 'Zapraszamy do projektu',
        ])
        ->assertCreated();

    $invitationId = $createRes->json('data.id');

    // Invitee sees pending invitation via /api/invitations/mine
    $this->actingAs($invitee, 'web')
        ->getJson('/api/invitations/mine')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $invitationId)
        ->assertJsonPath('data.0.role', 'admin');

    // Invitee accepts invitation and joins organization
    $this->actingAs($invitee, 'web')
        ->postJson("/api/invitations/{$invitationId}/accept")
        ->assertOk()
        ->assertJsonPath('data.status', 'accepted');

    expect($invitee->fresh()->belongsToOrganization($org))->toBeTrue();
    expect($invitee->fresh()->roleIn($org))->toBe(OrganizationRole::Admin);
});

it('reports release version 2.0.0 on /api/health and accepts trusted proxy origin headers', function (): void {
    $this->getJson('/api/health')
        ->assertOk()
        ->assertJsonPath('ok', true)
        ->assertJsonPath('version', '2.0.0');

    $owner = User::factory()->create(['name' => 'Proxy Owner', 'email' => 'owner@proxy.test']);
    $org = Organization::query()->create(['name' => 'Proxy Org', 'slug' => 'proxy-org', 'is_personal' => true]);
    $org->users()->attach($owner->id, ['role' => OrganizationRole::Owner->value]);

    // Behind Cloudflare Proxy + Traefik/Caddy: Origin matching X-Forwarded-Host is accepted
    $this->actingAs($owner, 'web')
        ->withHeaders([
            'X-Organization' => $org->id,
            'X-Forwarded-Proto' => 'https',
            'X-Forwarded-Host' => 'tasks.hubsys.pl',
            'Origin' => 'https://tasks.hubsys.pl',
        ])
        ->postJson('/api/projects', ['slug' => 'proxy-ok', 'name' => 'Proxy OK', 'prefix' => 'PRX'])
        ->assertCreated();

    // Cross-origin mutation with session cookie is still blocked
    $this->actingAs($owner, 'web')
        ->withHeaders([
            'X-Organization' => $org->id,
            'X-Forwarded-Proto' => 'https',
            'X-Forwarded-Host' => 'tasks.hubsys.pl',
            'Origin' => 'https://evil.example',
        ])
        ->postJson('/api/projects', ['slug' => 'proxy-bad', 'name' => 'Proxy Bad', 'prefix' => 'BAD'])
        ->assertForbidden()
        ->assertJsonPath('error', 'csrf_origin_mismatch');
});

it('caches /api/auth/providers publicly without session cookies and keeps /api/health uncached', function (): void {
    $providers = $this->getJson('/api/auth/providers')->assertOk();

    $cacheControl = (string) $providers->headers->get('Cache-Control');
    expect($cacheControl)->toContain('public');
    expect($cacheControl)->toContain('max-age=300');
    expect($providers->headers->getCookies())->toBeEmpty();

    $etag = $providers->headers->get('ETag');
    expect($etag)->not->toBeNull();

    $this->withHeaders(['If-None-Match' => (string) $etag])
        ->getJson('/api/auth/providers')
        ->assertStatus(304);

    $health = $this->getJson('/api/health')->assertOk();
    expect((string) $health->headers->get('Cache-Control'))->toContain('no-store');
    expect($health->headers->getCookies())->toBeEmpty();
});
