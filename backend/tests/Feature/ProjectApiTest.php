<?php

it('supports project CRUD and archives projects that still have tasks', function (): void {
    $tenant = createTenantFixture('org-proj', 'core', 'COR');

    $created = $this->withToken($tenant['token'])
        ->postJson('/api/projects', [
            'slug' => 'mobile',
            'name' => 'Mobile App',
            'prefix' => 'MOB',
            'color' => 'emerald',
        ])
        ->assertCreated()
        ->assertJsonPath('data.slug', 'mobile')
        ->assertJsonPath('data.prefix', 'MOB');

    // Duplicate slug inside same org fails validation
    $this->withToken($tenant['token'])
        ->postJson('/api/projects', [
            'slug' => 'mobile',
            'name' => 'Duplicate',
        ])
        ->assertUnprocessable();

    // Update project
    $this->withToken($tenant['token'])
        ->patchJson('/api/projects/mobile', ['name' => 'Mobile v2'])
        ->assertOk()
        ->assertJsonPath('data.name', 'Mobile v2');

    // Delete empty project physically removes it
    $this->withToken($tenant['token'])
        ->deleteJson('/api/projects/mobile')
        ->assertOk()
        ->assertJsonPath('data.deleted', true);

    // Project with tasks is archived instead of deleted
    $this->withToken($tenant['token'])
        ->postJson('/api/tasks', ['project' => 'core', 'title' => 'Keep me'])
        ->assertCreated();

    $this->withToken($tenant['token'])
        ->deleteJson('/api/projects/core')
        ->assertOk()
        ->assertJsonPath('data.deactivated', true);
});
