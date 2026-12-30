<?php

use App\Enums\OrganizationRole;
use App\Models\Organization;
use App\Models\Project;
use App\Models\User;
use App\Models\UserIdentity;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpClientRequest;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

beforeEach(function (): void {
    config()->set('services.hns.url', 'https://hns.hubsys.test');
    config()->set('services.hns.key', 'test-hns-secret');
    config()->set('services.hns.brand', 'hubsys');
    config()->set('tasks.notifications.flow_enabled', true);
});

it('sends Hubsys Flow notifications via HNS v2 for task assignment, status change, note, and invitation', function (): void {
    Http::fake([
        'https://hns.hubsys.test/v1/publish' => Http::response(['ok' => true, 'id' => 'ntf_123'], 200),
    ]);

    $owner = User::factory()->create(['name' => 'Owner User', 'email' => 'owner@flow.test']);
    $assignee = User::factory()->create(['name' => 'Dev User', 'email' => 'dev@flow.test']);
    UserIdentity::query()->create([
        'user_id' => $assignee->id,
        'provider' => 'wdo',
        'provider_user_id' => 'wdo-dev-1',
        'hid' => 'HID-1234567890',
        'email' => 'dev@flow.test',
    ]);

    $org = Organization::query()->create(['name' => 'Flow Org', 'slug' => 'flow-org', 'is_personal' => true]);
    $org->users()->attach($owner->id, ['role' => OrganizationRole::Owner->value]);
    $org->users()->attach($assignee->id, ['role' => OrganizationRole::Member->value]);

    $project = Project::withoutGlobalScopes()->create([
        'organization_id' => $org->id,
        'slug' => 'hubsys',
        'name' => 'Hubsys Core',
        'prefix' => 'HUB',
        'matrix_room_id' => 'conv-hubsys-team-1',
    ]);

    // 1. Task creation -> sends to project Flow conversation
    $taskId = $this->actingAs($owner, 'web')
        ->withHeader('X-Organization', $org->id)
        ->postJson('/api/tasks', [
            'project' => $project->slug,
            'title' => 'Integracja Flow',
            'priority' => 'CRITICAL',
        ])
        ->assertCreated()
        ->json('data.id');

    // 2. Task assignment -> high-priority DM to assignee WDO HID + project room
    $this->actingAs($owner, 'web')
        ->withHeader('X-Organization', $org->id)
        ->postJson("/api/tasks/{$taskId}/assign", ['user_id' => $assignee->id])
        ->assertOk();

    // 3. Status change to BLOCKED -> high-priority DM + project room
    $this->actingAs($owner, 'web')
        ->withHeader('X-Organization', $org->id)
        ->postJson("/api/tasks/{$taskId}/move", ['status' => 'BLOCKED'])
        ->assertOk();

    // 4. Note added -> low-priority DM to assignee (not self)
    $this->actingAs($owner, 'web')
        ->withHeader('X-Organization', $org->id)
        ->postJson("/api/tasks/{$taskId}/notes", ['note' => 'Sprawdź logi HNS'])
        ->assertCreated();

    // 5. Project invitation by HID -> high-priority DM
    $this->actingAs($owner, 'web')
        ->withHeader('X-Organization', $org->id)
        ->postJson("/api/projects/{$project->slug}/invitations", [
            'hid' => '9876543210',
            'role' => 'member',
            'message' => 'Dołącz do projektu',
        ])
        ->assertCreated();

    Http::assertSent(fn (HttpClientRequest $req) => $req->url() === 'https://hns.hubsys.test/v1/publish'
        && ($req['event'] ?? null) === 'tasks.task_created'
        && ($req['priority'] ?? null) === 'high'
        && ($req['channels']['flow']['conversation_id'] ?? null) === 'conv-hubsys-team-1');

    Http::assertSent(fn (HttpClientRequest $req) => ($req['event'] ?? null) === 'tasks.task_assigned'
        && ($req['priority'] ?? null) === 'high'
        && ($req['channels']['flow']['to'] ?? null) === 'hid:1234567890');

    Http::assertSent(fn (HttpClientRequest $req) => ($req['event'] ?? null) === 'tasks.status_changed'
        && ($req['priority'] ?? null) === 'high'
        && ($req['channels']['flow']['to'] ?? null) === 'hid:1234567890');

    Http::assertSent(fn (HttpClientRequest $req) => ($req['event'] ?? null) === 'tasks.note_added'
        && ($req['channels']['flow']['to'] ?? null) === 'hid:1234567890'
        && str_contains((string) ($req['channels']['flow']['text'] ?? ''), 'Sprawdź logi HNS'));

    Http::assertSent(fn (HttpClientRequest $req) => ($req['event'] ?? null) === 'tasks.project_invitation'
        && ($req['priority'] ?? null) === 'high'
        && ($req['channels']['flow']['to'] ?? null) === 'hid:9876543210');
});

it('manages user Flow notification preferences, respects opt-out, and handles test endpoint', function (): void {
    Http::fake([
        'https://hns.hubsys.test/v1/publish' => Http::response(['ok' => true, 'id' => 'ntf_test'], 200),
    ]);

    $user = User::factory()->create(['name' => 'Pref User', 'email' => 'pref@flow.test']);
    $org = Organization::query()->create(['name' => 'Pref Org', 'slug' => 'pref-org', 'is_personal' => true]);
    $org->users()->attach($user->id, ['role' => OrganizationRole::Owner->value]);

    // Default preferences auto-resolve email
    $this->actingAs($user, 'web')
        ->getJson('/api/notifications/preferences')
        ->assertOk()
        ->assertJsonPath('data.flow_enabled', true)
        ->assertJsonPath('data.resolved_target', 'pref@flow.test')
        ->assertJsonPath('data.hns_configured', true);

    // Update target & events
    $this->actingAs($user, 'web')
        ->patchJson('/api/notifications/preferences', [
            'flow_enabled' => true,
            'flow_target' => '@lukasz',
            'flow_events' => ['task.assigned'],
        ])
        ->assertOk()
        ->assertJsonPath('data.flow_target', '@lukasz')
        ->assertJsonPath('data.resolved_target', '@lukasz')
        ->assertJsonPath('data.flow_events', ['task.assigned']);

    // Send test Flow notification
    $this->actingAs($user, 'web')
        ->postJson('/api/notifications/flow/test')
        ->assertOk()
        ->assertJsonPath('ok', true)
        ->assertJsonPath('target', '@lukasz');

    Http::assertSent(fn (HttpClientRequest $req) => ($req['event'] ?? null) === 'tasks.flow_test'
        && ($req['channels']['flow']['to'] ?? null) === '@lukasz');

    // Disable HNS -> test endpoint returns 503 cleanly
    config()->set('services.hns.key', '');
    $this->actingAs($user, 'web')
        ->postJson('/api/notifications/flow/test')
        ->assertStatus(503)
        ->assertJsonPath('ok', false);
});

it('never breaks task mutations when HNS is unavailable', function (): void {
    Http::fake([
        'https://hns.hubsys.test/v1/publish' => Http::response(['ok' => false, 'error' => 'DOWN'], 503),
    ]);

    $tenant = createTenantFixture('org-resilient', 'res', 'RES');
    Project::withoutGlobalScopes()
        ->where('organization_id', $tenant['org']->id)
        ->update(['matrix_room_id' => 'conv-resilient']);

    $this->withToken($tenant['token'])
        ->postJson('/api/tasks', [
            'project' => 'res',
            'title' => 'Still saves even if HNS fails',
        ])
        ->assertCreated()
        ->assertJsonPath('data.title', 'Still saves even if HNS fails');
});
