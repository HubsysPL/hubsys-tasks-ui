<?php

use App\Enums\ApiKeyType;
use App\Enums\OrganizationRole;
use App\Models\Organization;
use App\Models\Project;
use App\Models\User;
use App\Services\ApiKeyService;
use App\Services\OrganizationService;
use App\Services\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

pest()->extend(TestCase::class)
    ->use(RefreshDatabase::class)
    ->in('Feature');

/**
 * Helper to create a user + organization + optional default project & API key.
 *
 * @return array{user: User, org: Organization, project: Project, token: string}
 */
function createTenantFixture(string $orgSlug = 'acme', string $projectSlug = 'tasks', string $prefix = 'TAS'): array
{
    $user = User::factory()->create();
    $org = app(OrganizationService::class)->create($user, [
        'name' => strtoupper($orgSlug).' Corp',
        'slug' => $orgSlug,
    ]);

    $tenant = app(TenantContext::class);
    $tenant->reset();
    $tenant->setUser($user);
    $tenant->setOrganization($org);

    $project = Project::query()->create([
        'organization_id' => $org->id,
        'slug' => $projectSlug,
        'name' => strtoupper($projectSlug),
        'prefix' => $prefix,
        'color' => 'blue',
        'is_active' => true,
    ]);

    $createdKey = app(ApiKeyService::class)->create('test-agent', ApiKeyType::Agent);
    $tenant->reset();

    return [
        'user' => $user,
        'org' => $org,
        'project' => $project,
        'token' => $createdKey['plain_token'],
    ];
}

function addUserToOrg(Organization $org, OrganizationRole $role): User
{
    $user = User::factory()->create();
    app(OrganizationService::class)->addMember($org, $user, $role);

    return $user;
}
