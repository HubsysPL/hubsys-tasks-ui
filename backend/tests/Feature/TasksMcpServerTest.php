<?php

use App\Enums\ApiKeyType;
use App\Enums\OrganizationRole;
use App\Models\ApiKey;
use App\Models\AuditLog;
use App\Models\Project;
use App\Services\ApiKeyService;
use App\Services\TaskKeyGenerator;
use App\Services\TenantContext;

function mcpCall(object $test, string $method, array $params = [], mixed $id = 1, ?string $token = null, array $headers = [])
{
    $req = $test->withHeaders($headers);
    if ($token !== null) {
        $req = $req->withToken($token);
    }

    return $req->postJson('/mcp', [
        'jsonrpc' => '2.0',
        'id' => $id,
        'method' => $method,
        'params' => $params,
    ]);
}

it('exposes public MCP 2.0 discovery, metadata, llms files, initialize, ping, lists, and delete', function (): void {
    $this->get('/llms.txt')
        ->assertOk()
        ->assertSee('Hubsys Tasks')
        ->assertSee('/mcp');

    $this->get('/llms-full.txt')
        ->assertOk()
        ->assertSee('tasks_context')
        ->assertSee('X-Agent-Name');

    $this->getJson('/.well-known/oauth-protected-resource')
        ->assertOk()
        ->assertJsonPath('bearer_methods_supported.0', 'header')
        ->assertJsonPath('scopes_supported', ['read', 'write', 'admin']);

    $this->getJson('/mcp')
        ->assertOk()
        ->assertHeader('MCP-Protocol-Version', '2025-06-18')
        ->assertJsonPath('name', 'hubsys-tasks-mcp')
        ->assertJsonPath('transport', 'streamable-http')
        ->assertJsonFragment(['tasks_context'])
        ->assertJsonFragment(['tasks_add']);

    $this->delete('/mcp')
        ->assertNoContent()
        ->assertHeader('MCP-Protocol-Version', '2025-06-18');

    mcpCall($this, 'initialize', [
        'protocolVersion' => '2025-03-26',
        'clientInfo' => ['name' => 'claude-code', 'version' => '1.0'],
    ])
        ->assertOk()
        ->assertHeader('MCP-Protocol-Version', '2025-06-18')
        ->assertHeader('X-Agent-Name', 'mcp:claude-code')
        ->assertJsonPath('result.protocolVersion', '2025-03-26')
        ->assertJsonPath('result.serverInfo.name', 'hubsys-tasks-mcp');

    mcpCall($this, 'ping')
        ->assertOk()
        ->assertJsonPath('id', 1);

    $toolsRes = mcpCall($this, 'tools/list')->assertOk();
    $toolNames = collect($toolsRes->json('result.tools'))->pluck('name')->all();
    expect($toolNames)->toContain(
        'tasks_context',
        'tasks_list',
        'tasks_show',
        'tasks_add',
        'tasks_update',
        'tasks_note',
        'tasks_start',
        'tasks_move',
        'tasks_done',
        'tasks_block',
        'tasks_assign',
        'tasks_search',
        'tasks_stats',
        'tasks_projects',
    );

    mcpCall($this, 'resources/list')
        ->assertOk()
        ->assertJsonFragment(['uri' => 'tasks://info']);

    mcpCall($this, 'resources/read', ['uri' => 'tasks://info'])
        ->assertOk()
        ->assertJsonPath('result.contents.0.mimeType', 'application/json');

    mcpCall($this, 'prompts/list')
        ->assertOk()
        ->assertJsonFragment(['name' => 'session_start']);

    mcpCall($this, 'prompts/get', ['name' => 'session_start', 'arguments' => ['project' => 'tasks']])
        ->assertOk()
        ->assertJsonPath('result.messages.0.role', 'user');

    // Notification returns 202 empty response
    $this->postJson('/mcp', [
        'jsonrpc' => '2.0',
        'method' => 'notifications/initialized',
    ])->assertStatus(202);
});

it('handles JSON-RPC parse errors, invalid requests, unknown methods, and batch calls', function (): void {
    $this->call('POST', '/mcp', [], [], [], ['CONTENT_TYPE' => 'application/json'], '{invalid')
        ->assertStatus(400)
        ->assertJsonPath('error.code', -32700);

    $this->call('POST', '/mcp', [], [], [], ['CONTENT_TYPE' => 'application/json'], '')
        ->assertStatus(400)
        ->assertJsonPath('error.code', -32600);

    mcpCall($this, 'nonexistent/method')
        ->assertOk()
        ->assertJsonPath('error.code', -32601);

    $batch = $this->postJson('/mcp', [
        ['jsonrpc' => '2.0', 'id' => 1, 'method' => 'ping'],
        ['jsonrpc' => '2.0', 'method' => 'notifications/initialized'],
        ['jsonrpc' => '2.0', 'id' => 2, 'method' => 'resources/list'],
    ])->assertOk();

    expect($batch->json())->toHaveCount(2)
        ->and($batch->json('0.id'))->toBe(1)
        ->and($batch->json('1.id'))->toBe(2);
});

it('requires authentication for tool calls and protected resources with RFC 9728 header', function (): void {
    mcpCall($this, 'tools/call', ['name' => 'tasks_projects', 'arguments' => []])
        ->assertUnauthorized()
        ->assertHeader('WWW-Authenticate')
        ->assertJsonPath('error.code', -32001);

    mcpCall($this, 'resources/read', ['uri' => 'tasks://projects'])
        ->assertUnauthorized()
        ->assertHeader('WWW-Authenticate')
        ->assertJsonPath('error.code', -32001);
});

it('runs full authenticated MCP task lifecycle and resolves TAS prefix cleanly', function (): void {
    $tenant = createTenantFixture('org-mcp', 'tasks', 'TASKS');
    $member = addUserToOrg($tenant['org'], OrganizationRole::Member);

    // Canonical prefix resolver normalizes TASKS -> TAS for tasks slug
    expect(TaskKeyGenerator::resolvePrefix('tasks', 'TASKS'))->toBe('TAS')
        ->and(TaskKeyGenerator::resolvePrefix('tasks', null))->toBe('TAS')
        ->and(TaskKeyGenerator::resolvePrefix('hubsys-tasks', 'HUB'))->toBe('TAS')
        ->and(TaskKeyGenerator::resolvePrefix('hubsys-tasks-ui', null))->toBe('TAS');

    $addRes = mcpCall($this, 'tools/call', [
        'name' => 'tasks_add',
        'arguments' => [
            'project' => 'tasks',
            'title' => 'HTTP MCP endpoint',
            'priority' => 'P2',
            'tags' => 'mcp,tasks',
            'branch' => 'main',
        ],
    ], 10, $tenant['token'], ['X-Agent-Name' => 'mcp:pixel'])
        ->assertOk()
        ->assertHeader('X-Agent-Name', 'mcp:pixel');

    $addPayload = json_decode((string) $addRes->json('result.content.0.text'), true);
    expect($addPayload['agent'])->toBe('mcp:pixel')
        ->and($addPayload['data']['ok'])->toBeTrue()
        ->and($addPayload['data']['new_id'])->toBe('TAS-1')
        ->and($addPayload['data']['task']['agent_name'])->toBe('mcp:pixel')
        ->and($addPayload['data']['task']['priority'])->toBe('HIGH');

    // Audit log preserves underlying API key agent when overridden by X-Agent-Name
    $audit = AuditLog::withoutGlobalScopes()->where('action', 'task.created')->latest('created_at')->first();
    expect($audit)->not->toBeNull()
        ->and($audit->actor_name)->toBe('mcp:pixel')
        ->and($audit->after['_api_key_agent'] ?? null)->toBe('agent:test-agent');

    // Start
    $startRes = mcpCall($this, 'tools/call', [
        'name' => 'tasks_start',
        'arguments' => ['id' => 'TAS-1'],
    ], 11, $tenant['token'], ['X-Agent-Name' => 'mcp:pixel'])->assertOk();
    expect(json_decode((string) $startRes->json('result.content.0.text'), true)['data']['status'])->toBe('IN_PROGRESS');

    // Note
    $noteRes = mcpCall($this, 'tools/call', [
        'name' => 'tasks_note',
        'arguments' => ['id' => 'TAS-1', 'note' => 'Implementing Streamable HTTP'],
    ], 12, $tenant['token'], ['X-Agent-Name' => 'mcp:pixel'])->assertOk();
    expect(json_decode((string) $noteRes->json('result.content.0.text'), true)['data']['author_name'])->toBe('mcp:pixel');

    // Assign
    $assignRes = mcpCall($this, 'tools/call', [
        'name' => 'tasks_assign',
        'arguments' => ['id' => 'TAS-1', 'member' => $member->email],
    ], 13, $tenant['token'])->assertOk();
    expect(json_decode((string) $assignRes->json('result.content.0.text'), true)['data']['member'])->toBe($member->name);

    // Block and move
    $blockRes = mcpCall($this, 'tools/call', [
        'name' => 'tasks_block',
        'arguments' => ['id' => 'TAS-1', 'reason' => 'Waiting for review'],
    ], 14, $tenant['token'])->assertOk();
    expect(json_decode((string) $blockRes->json('result.content.0.text'), true)['data']['status'])->toBe('BLOCKED');

    // Update
    $updateRes = mcpCall($this, 'tools/call', [
        'name' => 'tasks_update',
        'arguments' => ['id' => 'TAS-1', 'priority' => 'P1', 'title' => 'HTTP MCP 2.0 endpoint'],
    ], 15, $tenant['token'])->assertOk();
    expect(json_decode((string) $updateRes->json('result.content.0.text'), true)['data']['task']['priority'])->toBe('CRITICAL');

    // Context & stats & search & projects & show
    $ctxRes = mcpCall($this, 'tools/call', ['name' => 'tasks_context', 'arguments' => []], 16, $tenant['token'])->assertOk();
    expect(json_decode((string) $ctxRes->json('result.content.0.text'), true)['data']['blocked'])->toHaveCount(1);

    // Done
    $doneRes = mcpCall($this, 'tools/call', [
        'name' => 'tasks_done',
        'arguments' => ['id' => 'TAS-1', 'note' => 'Verified'],
    ], 17, $tenant['token'])->assertOk();
    expect(json_decode((string) $doneRes->json('result.content.0.text'), true)['data']['status'])->toBe('DONE');

    $showRes = mcpCall($this, 'tools/call', ['name' => 'tasks_show', 'arguments' => ['id' => 'TAS-1']], 18, $tenant['token'])->assertOk();
    $showData = json_decode((string) $showRes->json('result.content.0.text'), true)['data'];
    expect($showData['title'])->toBe('HTTP MCP 2.0 endpoint')
        ->and($showData['notes'])->toHaveCount(3);

    $searchRes = mcpCall($this, 'tools/call', ['name' => 'tasks_search', 'arguments' => ['q' => 'MCP 2.0']], 19, $tenant['token'])->assertOk();
    expect(json_decode((string) $searchRes->json('result.content.0.text'), true)['data']['tasks'])->toHaveCount(1);

    $statsRes = mcpCall($this, 'tools/call', ['name' => 'tasks_stats', 'arguments' => []], 20, $tenant['token'])->assertOk();
    expect(json_decode((string) $statsRes->json('result.content.0.text'), true)['data']['total'])->toBe(1);

    $projRes = mcpCall($this, 'tools/call', ['name' => 'tasks_projects', 'arguments' => []], 21, $tenant['token'])->assertOk();
    expect(json_decode((string) $projRes->json('result.content.0.text'), true)['data']['count'])->toBe(1);

    mcpCall($this, 'resources/read', ['uri' => 'tasks://projects'], 22, $tenant['token'])
        ->assertOk()
        ->assertJsonPath('result.contents.0.uri', 'tasks://projects');

    mcpCall($this, 'resources/read', ['uri' => 'tasks://stats'], 23, $tenant['token'])
        ->assertOk()
        ->assertJsonPath('result.contents.0.uri', 'tasks://stats');
});

it('prevents mcp:unknown attribution and protects PAT keys from header spoofing', function (): void {
    $tenant = createTenantFixture('org-attr', 'tasks', 'TAS');

    // Create a legacy API key with agent_name = 'mcp:unknown'
    $legacyKey = ApiKey::withoutGlobalScopes()->create([
        'organization_id' => $tenant['org']->id,
        'user_id' => $tenant['user']->id,
        'name' => 'legacy',
        'agent_name' => 'mcp:unknown',
        'type' => ApiKeyType::Agent,
        'key_prefix' => 'htk_legacy',
        'key_hash' => hash('sha256', 'htk_legacy_secret_token_123456'),
    ]);

    // Without X-Agent-Name, falls back to key prefix instead of mcp:unknown
    $res1 = mcpCall($this, 'tools/call', [
        'name' => 'tasks_projects',
        'arguments' => [],
    ], 1, 'htk_legacy_secret_token_123456')->assertOk();
    $agent1 = json_decode((string) $res1->json('result.content.0.text'), true)['agent'];
    expect($agent1)->not->toBe('mcp:unknown')
        ->and($agent1)->toBe('mcp:htk_legacy');

    // With X-Agent-Name: mcp:unknown (rejected), still avoids mcp:unknown
    $res2 = mcpCall($this, 'tools/call', [
        'name' => 'tasks_projects',
        'arguments' => [],
    ], 2, 'htk_legacy_secret_token_123456', ['X-Agent-Name' => 'mcp:unknown'])->assertOk();
    expect(json_decode((string) $res2->json('result.content.0.text'), true)['agent'])->toBe('mcp:htk_legacy');

    // PAT key cannot be spoofed by X-Agent-Name
    $ctx = app(TenantContext::class);
    $ctx->reset();
    $ctx->setUser($tenant['user']);
    $ctx->setOrganization($tenant['org']);
    $pat = app(ApiKeyService::class)->create('lukasz-cli', ApiKeyType::Pat);
    $ctx->reset();

    $patRes = mcpCall($this, 'tools/call', [
        'name' => 'tasks_projects',
        'arguments' => [],
    ], 3, $pat['plain_token'], ['X-Agent-Name' => 'pat:other-user'])->assertOk();
    expect(json_decode((string) $patRes->json('result.content.0.text'), true)['agent'])->toBe('pat:lukasz-cli');
});

it('enforces read-only scopes and cross-tenant isolation on MCP tools', function (): void {
    $orgA = createTenantFixture('org-mcp-a', 'tasks', 'TAS');
    $orgB = createTenantFixture('org-mcp-b', 'tasks', 'TAS');

    // Create task in org B
    $bAdd = mcpCall($this, 'tools/call', [
        'name' => 'tasks_add',
        'arguments' => ['project' => 'tasks', 'title' => 'Secret Org B task'],
    ], 1, $orgB['token'])->assertOk();
    $bKey = json_decode((string) $bAdd->json('result.content.0.text'), true)['data']['new_id'];

    // Org A cannot read Org B task
    $cross = mcpCall($this, 'tools/call', [
        'name' => 'tasks_show',
        'arguments' => ['id' => $bKey],
    ], 2, $orgA['token'])->assertOk();
    expect($cross->json('result.isError'))->toBeTrue();

    // Read-only key cannot call write tools
    $ctx = app(TenantContext::class);
    $ctx->reset();
    $ctx->setUser($orgA['user']);
    $ctx->setOrganization($orgA['org']);
    $readOnly = app(ApiKeyService::class)->create('reader', ApiKeyType::Agent, null, ['read']);
    $ctx->reset();

    $denied = mcpCall($this, 'tools/call', [
        'name' => 'tasks_add',
        'arguments' => ['project' => 'tasks', 'title' => 'Should fail'],
    ], 3, $readOnly['plain_token'])->assertOk();
    expect($denied->json('result.isError'))->toBeTrue();

    // ProjectService creates canonical TAS prefix for tasks/hubsys-tasks
    $proj = Project::withoutGlobalScopes()->where('organization_id', $orgA['org']->id)->first();
    expect($proj->prefix)->toBe('TAS');
    $createdProj = $this->withToken($orgA['token'])
        ->postJson('/api/projects', [
            'slug' => 'hubsys-tasks',
            'name' => 'Hubsys Tasks Mirror',
        ])
        ->assertCreated();
    expect($createdProj->json('data.prefix'))->toBe('TAS');
});
