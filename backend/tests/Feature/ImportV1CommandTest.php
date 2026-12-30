<?php

use App\Enums\OrganizationRole;
use App\Models\Organization;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskLink;
use App\Models\TaskNote;
use App\Models\TimeEntry;
use App\Models\User;
use App\Services\TaskKeyGenerator;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('imports legacy v1 JSON export idempotently and preserves task keys, hierarchy, notes, links, and time', function (): void {
    $owner = User::factory()->create(['name' => 'Łukasz', 'email' => 'lukasz@hubsys.test']);
    $org = Organization::query()->create(['name' => 'Hubsys', 'slug' => 'hubsys', 'is_personal' => false]);
    $org->users()->attach($owner->id, ['role' => OrganizationRole::Owner->value]);

    $exportFile = tempnam(sys_get_temp_dir(), 'tasks-v1-');
    file_put_contents($exportFile, json_encode([
        'schema_version' => '1.x',
        'exported_at' => '2026-12-30T07:00:00Z',
        'source_dialect' => 'pg',
        'data' => [
            'projects' => [
                ['slug' => 'hubsys', 'name' => 'Hubsys Core', 'prefix' => 'HUB', 'color' => 'blue', 'is_active' => true, 'status' => 'active'],
                ['slug' => 'tasks', 'name' => 'Hubsys Tasks', 'prefix' => 'TAS', 'color' => 'amber', 'is_active' => true, 'status' => 'active', 'parent_slug' => 'hubsys'],
            ],
            'tasks' => [
                [
                    'id' => 'HUB-41',
                    'project' => 'hubsys',
                    'title' => 'Zadanie nadrzędne',
                    'status' => 'IN_PROGRESS',
                    'priority' => 'HIGH',
                    'created_at' => '2026-12-01 10:00:00',
                    'updated_at' => '2026-12-02 10:00:00',
                ],
                [
                    'id' => 'HUB-42',
                    'project' => 'hubsys',
                    'title' => 'Podzadanie z migracji',
                    'status' => 'DONE',
                    'priority' => 'MEDIUM',
                    'parent_id' => 'HUB-41',
                    'estimate_min' => 90,
                    'created_at' => '2026-12-01 11:00:00',
                    'updated_at' => '2026-12-02 12:00:00',
                    'completed_at' => '2026-12-02 12:00:00',
                ],
            ],
            'task_notes' => [
                ['task_id' => 'HUB-42', 'note' => 'Historyczna notatka v1', 'created_at' => '2026-12-01 12:00:00'],
            ],
            'task_links' => [
                ['source_id' => 'HUB-41', 'target_id' => 'HUB-42', 'link_type' => 'blocks'],
            ],
            'time_entries' => [
                ['task_id' => 'HUB-42', 'agent_name' => 'Pixel', 'minutes' => 45, 'note' => 'Implementacja', 'started_at' => '2026-12-02 11:00:00'],
            ],
            'team_members' => [
                ['id' => 7, 'project_slug' => 'hubsys', 'name' => 'Łukasz', 'role' => 'lead', 'email' => 'lukasz@hubsys.test'],
            ],
            'task_assignees' => [
                ['task_id' => 'HUB-41', 'member_id' => 7],
            ],
        ],
    ], JSON_THROW_ON_ERROR));

    try {
        // Dry-run does not persist anything
        $this->artisan('tasks:import-v1', ['file' => $exportFile, '--org' => 'hubsys', '--dry-run' => true])
            ->assertExitCode(0);
        expect(Task::withoutGlobalScopes()->count())->toBe(0);

        // Real import
        $this->artisan('tasks:import-v1', ['file' => $exportFile, '--org' => 'hubsys'])
            ->assertExitCode(0);

        $hubProject = Project::withoutGlobalScopes()->where('slug', 'hubsys')->firstOrFail();
        $tasksProject = Project::withoutGlobalScopes()->where('slug', 'tasks')->firstOrFail();
        expect($tasksProject->parent_id)->toBe($hubProject->id);

        $parentTask = Task::withoutGlobalScopes()->where('key', 'HUB-41')->firstOrFail();
        $childTask = Task::withoutGlobalScopes()->where('key', 'HUB-42')->firstOrFail();
        expect($childTask->parent_id)->toBe($parentTask->id);
        expect($parentTask->assignees()->where('users.id', $owner->id)->exists())->toBeTrue();
        expect(TaskNote::withoutGlobalScopes()->where('task_id', $childTask->id)->count())->toBe(1);
        expect(TaskLink::withoutGlobalScopes()->count())->toBe(1);
        expect(TimeEntry::withoutGlobalScopes()->where('task_id', $childTask->id)->sum('minutes'))->toBe(45);

        // Next generated key continues seamlessly from HUB-42 -> HUB-43
        expect(app(TaskKeyGenerator::class)->nextForProject($hubProject))->toBe('HUB-43');

        // Re-running import is strictly idempotent
        $this->artisan('tasks:import-v1', ['file' => $exportFile, '--org' => 'hubsys'])
            ->assertExitCode(0);

        expect(Project::withoutGlobalScopes()->count())->toBe(2);
        expect(Task::withoutGlobalScopes()->count())->toBe(2);
        expect(TaskNote::withoutGlobalScopes()->count())->toBe(1);
        expect(TaskLink::withoutGlobalScopes()->count())->toBe(1);
        expect(TimeEntry::withoutGlobalScopes()->count())->toBe(1);
    } finally {
        @unlink($exportFile);
    }
});
