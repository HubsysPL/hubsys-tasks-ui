<?php

use App\Enums\ApiKeyType;
use App\Enums\OrganizationRole;
use App\Models\Project;
use App\Services\ApiKeyService;
use App\Services\TenantContext;

it('manages sprint lifecycle, task reordering between backlog and sprint, and completing sprint', function (): void {
    $tenant = createTenantFixture('org-sprints', 'tasks', 'TAS');

    // Create two planned sprints
    $sprint1 = $this->withToken($tenant['token'])
        ->postJson('/api/sprints', [
            'project' => 'tasks',
            'name' => 'Sprint 1',
            'goal' => 'Dostarczyć moduł sprintów',
            'starts_at' => now()->toIso8601String(),
            'ends_at' => now()->addDays(14)->toIso8601String(),
        ])
        ->assertCreated()
        ->assertJsonPath('data.status', 'planned')
        ->assertJsonPath('data.project', 'tasks')
        ->json('data');

    $sprint2 = $this->withToken($tenant['token'])
        ->postJson('/api/sprints', [
            'project' => 'tasks',
            'name' => 'Sprint 2',
        ])
        ->assertCreated()
        ->json('data');

    // Start Sprint 1 -> active
    $this->withToken($tenant['token'])
        ->postJson("/api/sprints/{$sprint1['id']}/start")
        ->assertOk()
        ->assertJsonPath('data.status', 'active');

    // Starting a second sprint in the same project while Sprint 1 is active fails with 422
    $this->withToken($tenant['token'])
        ->postJson("/api/sprints/{$sprint2['id']}/start")
        ->assertUnprocessable()
        ->assertJsonValidationErrors('status');

    // Create 3 tasks in backlog
    $t1 = $this->withToken($tenant['token'])
        ->postJson('/api/tasks', ['project' => 'tasks', 'title' => 'Zadanie A', 'estimate_min' => 60])
        ->assertCreated()
        ->json('data');

    $t2 = $this->withToken($tenant['token'])
        ->postJson('/api/tasks', ['project' => 'tasks', 'title' => 'Zadanie B', 'estimate_min' => 90])
        ->assertCreated()
        ->json('data');

    $t3 = $this->withToken($tenant['token'])
        ->postJson('/api/tasks', ['project' => 'tasks', 'title' => 'Zadanie C', 'estimate_min' => 30])
        ->assertCreated()
        ->json('data');

    // Drag & drop t2 then t1 into Sprint 1 with explicit sort order
    $this->withToken($tenant['token'])
        ->postJson('/api/tasks/reorder', [
            'sprint_id' => $sprint1['id'],
            'task_ids' => [$t2['id'], $t1['id']],
        ])
        ->assertOk()
        ->assertJsonPath('data.0.id', $t2['id'])
        ->assertJsonPath('data.0.sort_order', 0)
        ->assertJsonPath('data.0.sprint_id', $sprint1['id'])
        ->assertJsonPath('data.1.id', $t1['id'])
        ->assertJsonPath('data.1.sort_order', 1);

    // Filter tasks by sprint vs backlog
    $this->withToken($tenant['token'])
        ->getJson("/api/tasks?project=tasks&sprint={$sprint1['id']}")
        ->assertOk()
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.id', $t2['id']);

    $this->withToken($tenant['token'])
        ->getJson('/api/tasks?project=tasks&sprint=backlog')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $t3['id']);

    // Mark t2 DONE; leave t1 TODO
    $this->withToken($tenant['token'])
        ->patchJson("/api/tasks/{$t2['id']}", ['status' => 'DONE'])
        ->assertOk();

    // Sprint metrics reflect counts and estimates
    $this->withToken($tenant['token'])
        ->getJson("/api/sprints/{$sprint1['id']}")
        ->assertOk()
        ->assertJsonPath('data.counts.total', 2)
        ->assertJsonPath('data.counts.done', 1)
        ->assertJsonPath('data.counts.todo', 1)
        ->assertJsonPath('data.estimate_min', 150)
        ->assertJsonPath('data.done_estimate_min', 90);

    // Complete Sprint 1 and move incomplete tasks to Sprint 2
    $this->withToken($tenant['token'])
        ->postJson("/api/sprints/{$sprint1['id']}/complete", [
            'move_incomplete_to' => $sprint2['id'],
        ])
        ->assertOk()
        ->assertJsonPath('data.status', 'completed');

    // Done task stayed in Sprint 1; incomplete task moved to Sprint 2
    $this->withToken($tenant['token'])
        ->getJson("/api/tasks/{$t2['id']}")
        ->assertOk()
        ->assertJsonPath('data.sprint_id', $sprint1['id']);

    $this->withToken($tenant['token'])
        ->getJson("/api/tasks/{$t1['id']}")
        ->assertOk()
        ->assertJsonPath('data.sprint_id', $sprint2['id']);

    // Deleting Sprint 2 returns its tasks back to backlog
    $this->withToken($tenant['token'])
        ->deleteJson("/api/sprints/{$sprint2['id']}")
        ->assertOk()
        ->assertJsonPath('ok', true);

    $this->withToken($tenant['token'])
        ->getJson("/api/tasks/{$t1['id']}")
        ->assertOk()
        ->assertJsonPath('data.sprint_id', null);
});

it('rejects cross-project sprint assignment and enforces viewer and tenant isolation', function (): void {
    $tenantA = createTenantFixture('org-a', 'alpha', 'ALP');
    $tenantB = createTenantFixture('org-b', 'beta', 'BET');

    $otherProject = Project::query()->create([
        'organization_id' => $tenantA['org']->id,
        'slug' => 'gamma',
        'name' => 'Gamma',
        'prefix' => 'GAM',
        'color' => 'emerald',
        'is_active' => true,
    ]);

    $sprintAlpha = $this->withToken($tenantA['token'])
        ->postJson('/api/sprints', ['project' => 'alpha', 'name' => 'Alpha Sprint'])
        ->assertCreated()
        ->json('data');

    $gammaTask = $this->withToken($tenantA['token'])
        ->postJson('/api/tasks', ['project' => $otherProject->slug, 'title' => 'Gamma task'])
        ->assertCreated()
        ->json('data');

    // Cannot move a gamma task into an alpha sprint
    $this->withToken($tenantA['token'])
        ->postJson('/api/tasks/reorder', [
            'sprint_id' => $sprintAlpha['id'],
            'task_ids' => [$gammaTask['id']],
        ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('task_ids');

    // Cross-tenant isolation: tenant B cannot view or start tenant A's sprint
    $this->withToken($tenantB['token'])
        ->getJson("/api/sprints/{$sprintAlpha['id']}")
        ->assertNotFound();

    // Viewer RBAC: can read sprints & stats, cannot create/start/reorder
    $viewer = addUserToOrg($tenantA['org'], OrganizationRole::Viewer);
    $tenantCtx = app(TenantContext::class);
    $tenantCtx->reset();
    $tenantCtx->setUser($viewer);
    $tenantCtx->setOrganization($tenantA['org']);
    $viewerKey = app(ApiKeyService::class)->create('viewer-key', ApiKeyType::Pat)['plain_token'];
    $tenantCtx->reset();

    $this->withToken($viewerKey)
        ->getJson('/api/sprints?project=alpha')
        ->assertOk()
        ->assertJsonCount(1, 'data');

    $this->withToken($viewerKey)
        ->postJson('/api/sprints', ['project' => 'alpha', 'name' => 'Blocked Sprint'])
        ->assertForbidden();

    $this->withToken($viewerKey)
        ->postJson("/api/sprints/{$sprintAlpha['id']}/start")
        ->assertForbidden();

    $this->withToken($viewerKey)
        ->postJson('/api/tasks/reorder', [
            'sprint_id' => null,
            'task_ids' => [$gammaTask['id']],
        ])
        ->assertForbidden();
});

it('filters project summary stats with due_summary, workload, active_sprint, and recent_activity', function (): void {
    $tenant = createTenantFixture('org-summary', 'core', 'COR');
    $dev = addUserToOrg($tenant['org'], OrganizationRole::Member);

    Project::query()->create([
        'organization_id' => $tenant['org']->id,
        'slug' => 'other',
        'name' => 'Other Project',
        'prefix' => 'OTH',
        'color' => 'amber',
        'is_active' => true,
    ]);

    $sprint = $this->withToken($tenant['token'])
        ->postJson('/api/sprints', ['project' => 'core', 'name' => 'Core Sprint 1'])
        ->assertCreated()
        ->json('data');

    $this->withToken($tenant['token'])
        ->postJson("/api/sprints/{$sprint['id']}/start")
        ->assertOk();

    // Overdue task in core assigned to dev
    $overdueTask = $this->withToken($tenant['token'])
        ->postJson('/api/tasks', [
            'project' => 'core',
            'sprint_id' => $sprint['id'],
            'title' => 'Pilne zaległe zadanie',
            'priority' => 'CRITICAL',
            'status' => 'IN_PROGRESS',
            'estimate_min' => 120,
            'due_date' => now()->subDays(2)->toIso8601String(),
            'assignee_id' => $dev->id,
        ])
        ->assertCreated()
        ->json('data');

    // Completed task in core (unassigned)
    $this->withToken($tenant['token'])
        ->postJson('/api/tasks', [
            'project' => 'core',
            'sprint_id' => $sprint['id'],
            'title' => 'Ukończone zadanie',
            'priority' => 'HIGH',
            'status' => 'DONE',
            'estimate_min' => 60,
        ])
        ->assertCreated();

    // Task in other project (must not leak into ?project=core summary)
    $this->withToken($tenant['token'])
        ->postJson('/api/tasks', [
            'project' => 'other',
            'title' => 'Zadanie z innego projektu',
            'priority' => 'LOW',
            'estimate_min' => 240,
            'due_date' => now()->subDays(5)->toIso8601String(),
        ])
        ->assertCreated();

    $summary = $this->withToken($tenant['token'])
        ->getJson('/api/stats?project=core')
        ->assertOk()
        ->assertJsonPath('data.project.slug', 'core')
        ->assertJsonPath('data.total', 2)
        ->assertJsonPath('data.completion_rate', 50)
        ->assertJsonPath('data.estimate.total_min', 180)
        ->assertJsonPath('data.estimate.done_min', 60)
        ->assertJsonPath('data.estimate.remaining_min', 120)
        ->assertJsonPath('data.due_summary.overdue', 1)
        ->assertJsonPath('data.due_summary.overdue_tasks.0.id', $overdueTask['id'])
        ->assertJsonPath('data.unassigned_count', 1)
        ->assertJsonPath('data.workload.0.id', $dev->id)
        ->assertJsonPath('data.workload.0.total', 1)
        ->assertJsonPath('data.workload.0.estimate_min', 120)
        ->assertJsonPath('data.active_sprint.id', $sprint['id'])
        ->assertJsonPath('data.active_sprint.counts.total', 2)
        ->json('data');

    expect($summary['recent_activity'])->not->toBeEmpty();
});
