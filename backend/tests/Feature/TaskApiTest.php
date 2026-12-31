<?php

use App\Enums\OrganizationRole;
use App\Models\Project;

it('handles full task lifecycle: keys, subtasks, notes, links, time tracking, assignees, and audit', function (): void {
    $tenant = createTenantFixture('org-tasks', 'tasks', 'TAS');
    $dev = addUserToOrg($tenant['org'], OrganizationRole::Member);

    $t1 = $this->withToken($tenant['token'])
        ->postJson('/api/tasks', [
            'project' => 'tasks',
            'title' => 'Build modular API',
            'priority' => 'HIGH',
            'estimate_min' => 120,
        ])
        ->assertCreated()
        ->assertJsonPath('data.key', 'TAS-1')
        ->json('data');

    $sub = $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$t1['key']}/subtasks", [
            'title' => 'Write Pest tests',
        ])
        ->assertCreated()
        ->assertJsonPath('data.key', 'TAS-2')
        ->assertJsonPath('data.parent_id', $t1['id'])
        ->assertJsonPath('data.parent_key', 'TAS-1')
        ->json('data');

    // Add, edit, and delete note
    $noteId = $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$t1['id']}/notes", ['note' => 'Initial note'])
        ->assertCreated()
        ->json('data.id');

    $this->withToken($tenant['token'])
        ->patchJson("/api/tasks/{$t1['id']}/notes/{$noteId}", ['note' => 'Updated note'])
        ->assertOk()
        ->assertJsonPath('data.note', 'Updated note');

    // Link tasks
    $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$t1['id']}/links", [
            'target_id' => $sub['key'],
            'type' => 'blocks',
        ])
        ->assertCreated();

    // Assign & log time
    $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$t1['id']}/assign", ['user_id' => $dev->id])
        ->assertOk()
        ->assertJsonCount(1, 'data.assignees');

    $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$t1['id']}/time", ['minutes' => 45, 'note' => 'Coding'])
        ->assertCreated();

    // Move to DONE sets completed_at
    $moved = $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$t1['key']}/move", ['status' => 'DONE'])
        ->assertOk()
        ->assertJsonPath('data.status', 'DONE');

    expect($moved->json('data.completed_at'))->not->toBeNull();

    // Detailed show includes notes, subtasks, links, assignees, and time summary
    $this->withToken($tenant['token'])
        ->getJson("/api/tasks/{$t1['key']}")
        ->assertOk()
        ->assertJsonPath('data.time.logged_min', 45)
        ->assertJsonCount(1, 'data.notes')
        ->assertJsonCount(1, 'data.subtasks')
        ->assertJsonCount(1, 'data.links_out')
        ->assertJsonPath('data.links_out.0.key', 'TAS-2');

    // Index exposes human-readable task keys and parent_key on subtasks
    $this->withToken($tenant['token'])
        ->getJson('/api/tasks?project=tasks')
        ->assertOk()
        ->assertJsonFragment(['key' => 'TAS-1', 'parent_key' => null])
        ->assertJsonFragment(['key' => 'TAS-2', 'parent_key' => 'TAS-1']);

    // Delete note and unlink
    $this->withToken($tenant['token'])->deleteJson("/api/tasks/{$t1['id']}/notes/{$noteId}")->assertOk();
    $this->withToken($tenant['token'])->deleteJson("/api/tasks/{$t1['id']}/links/{$sub['id']}")->assertOk();
});

it('filters tasks by non-UUID project slug and aggregates time without order by', function (): void {
    $tenant = createTenantFixture('org-p1', 'p1', 'P1');

    Project::query()->create([
        'organization_id' => $tenant['org']->id,
        'slug' => 'infra',
        'name' => 'Infra',
        'prefix' => 'INF',
        'color' => 'blue',
        'is_active' => true,
    ]);

    $taskId = $this->withToken($tenant['token'])
        ->postJson('/api/tasks', ['project' => 'p1', 'title' => 'Task in p1'])
        ->assertCreated()
        ->json('data.id');

    $this->withToken($tenant['token'])
        ->postJson('/api/tasks', ['project' => 'infra', 'title' => 'Task in infra'])
        ->assertCreated();

    $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$taskId}/time", ['minutes' => 30, 'note' => 'First'])
        ->assertCreated();
    $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$taskId}/time", ['minutes' => 15, 'note' => 'Second'])
        ->assertCreated();

    $this->withToken($tenant['token'])
        ->getJson('/api/tasks?project=p1')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $taskId);

    $this->withToken($tenant['token'])
        ->getJson('/api/tasks?project='.$tenant['project']->id)
        ->assertOk()
        ->assertJsonCount(1, 'data');

    $this->withToken($tenant['token'])
        ->patchJson("/api/tasks/{$taskId}", ['project' => 'infra'])
        ->assertOk();

    $this->withToken($tenant['token'])
        ->getJson('/api/tasks?project=p1')
        ->assertOk()
        ->assertJsonCount(0, 'data');

    $this->withToken($tenant['token'])
        ->getJson("/api/tasks/{$taskId}")
        ->assertOk()
        ->assertJsonPath('data.time.logged_min', 45)
        ->assertJsonPath('data.time.entries', 2);
});
