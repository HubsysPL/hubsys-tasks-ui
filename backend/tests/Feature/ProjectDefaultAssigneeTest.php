<?php

use App\Enums\OrganizationRole;
use App\Models\User;

it('manages project default_assignee_id with org membership validation and auto-assigns new tasks', function (): void {
    $tenant = createTenantFixture('org-default-assignee', 'core', 'COR');
    $dev = addUserToOrg($tenant['org'], OrganizationRole::Member);
    $otherDev = addUserToOrg($tenant['org'], OrganizationRole::Member);
    $outsider = User::factory()->create();

    // 1. Tworzenie projektu z domyślnym assignee należącym do organizacji
    $created = $this->withToken($tenant['token'])
        ->postJson('/api/projects', [
            'slug' => 'backend',
            'name' => 'Backend',
            'prefix' => 'BCK',
            'default_assignee_id' => $dev->id,
        ])
        ->assertCreated()
        ->assertJsonPath('data.default_assignee_id', $dev->id)
        ->assertJsonPath('data.default_assignee.id', $dev->id)
        ->assertJsonPath('data.default_assignee.name', $dev->name);

    // 2. Odrzucenie użytkownika spoza organizacji (cross-tenant protection)
    $this->withToken($tenant['token'])
        ->patchJson('/api/projects/backend', [
            'default_assignee_id' => $outsider->id,
        ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['default_assignee_id']);

    // 3. Nowe zadanie bez jawnego assignee automatycznie otrzymuje domyślną osobę projektu
    $autoTask = $this->withToken($tenant['token'])
        ->postJson('/api/tasks', [
            'project' => 'backend',
            'title' => 'Zadanie bez jawnego assignee',
        ])
        ->assertCreated()
        ->assertJsonPath('data.assignee', $dev->name)
        ->assertJsonCount(1, 'data.assignees')
        ->assertJsonPath('data.assignees.0.id', $dev->id)
        ->json('data');

    // Podzadanie bez jawnego assignee również dziedziczy domyślnego assignee projektu
    $this->withToken($tenant['token'])
        ->postJson("/api/tasks/{$autoTask['key']}/subtasks", [
            'title' => 'Podzadanie z domyślnym assignee',
        ])
        ->assertCreated()
        ->assertJsonPath('data.assignee', $dev->name)
        ->assertJsonPath('data.assignees.0.id', $dev->id);

    // 4. Jawne podanie assignee (string) nie zostaje nadpisane domyślnym assignee
    $this->withToken($tenant['token'])
        ->postJson('/api/tasks', [
            'project' => 'backend',
            'title' => 'Zadanie z jawną nazwą assignee',
            'assignee' => 'Zewnętrzny Konsultant',
        ])
        ->assertCreated()
        ->assertJsonPath('data.assignee', 'Zewnętrzny Konsultant')
        ->assertJsonCount(0, 'data.assignees');

    // 5. Jawne podanie assignee_id przypisuje wskazaną osobę zamiast domyślnej
    $this->withToken($tenant['token'])
        ->postJson('/api/tasks', [
            'project' => 'backend',
            'title' => 'Zadanie z jawnym assignee_id',
            'assignee_id' => $otherDev->id,
        ])
        ->assertCreated()
        ->assertJsonPath('data.assignee', $otherDev->name)
        ->assertJsonCount(1, 'data.assignees')
        ->assertJsonPath('data.assignees.0.id', $otherDev->id);

    // 6. Wyczyszczenie default_assignee_id na null -> kolejne zadania nie są automatycznie przypisywane
    $this->withToken($tenant['token'])
        ->patchJson('/api/projects/backend', [
            'default_assignee_id' => null,
        ])
        ->assertOk()
        ->assertJsonPath('data.default_assignee_id', null)
        ->assertJsonPath('data.default_assignee', null);

    $this->withToken($tenant['token'])
        ->postJson('/api/tasks', [
            'project' => 'backend',
            'title' => 'Zadanie bez domyślnego assignee',
        ])
        ->assertCreated()
        ->assertJsonPath('data.assignee', null)
        ->assertJsonCount(0, 'data.assignees');
});
