<?php

namespace Tests\Feature;

use App\Enums\ApiKeyType;
use App\Enums\TaskStatus;
use App\Models\ApiKey;
use App\Models\Organization;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use App\Services\Webhooks\TaskWebhookService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class TaskWebhookTest extends TestCase
{
    use RefreshDatabase;

    private function createAuthenticatedContext(string $orgSlug = 'hubsys'): array
    {
        $user = User::query()->create([
            'name' => 'Łukasz',
            'email' => "lukasz-{$orgSlug}@hubsys.test",
            'is_superadmin' => false,
        ]);

        $org = Organization::query()->create([
            'name' => strtoupper($orgSlug),
            'slug' => $orgSlug,
            'is_personal' => false,
        ]);
        $org->users()->attach($user->id, ['role' => 'owner']);

        $project = Project::query()->create([
            'organization_id' => $org->id,
            'slug' => 'portal',
            'name' => 'Portal Państwowy',
            'prefix' => 'POR',
            'color' => 'violet',
        ]);

        $task = Task::query()->create([
            'organization_id' => $org->id,
            'project_id' => $project->id,
            'created_by_user_id' => $user->id,
            'key' => 'POR-201',
            'title' => '[PORTAL] Testowy błąd',
            'status' => TaskStatus::Todo,
            'priority' => 'HIGH',
            'tags' => 'bug-tracker,bug',
        ]);

        $plainToken = 'htk_'.bin2hex(random_bytes(16));
        ApiKey::query()->create([
            'organization_id' => $org->id,
            'user_id' => $user->id,
            'name' => 'Bug Tracker Sync',
            'agent_name' => 'agent:bug-tracker',
            'type' => ApiKeyType::Agent,
            'key_prefix' => substr($plainToken, 0, 10).'...',
            'key_hash' => hash('sha256', $plainToken),
        ]);

        return [$user, $org, $project, $task, $plainToken];
    }

    public function test_moving_task_status_dispatches_signed_hmac_webhook(): void
    {
        Http::fake(['https://treska.xyz/api/webhooks/tasks' => Http::response(['status' => 'ok'], 200)]);

        config([
            'tasks.notifications.flow_enabled' => false,
            'tasks.webhooks.enabled' => true,
            'tasks.webhooks.bug_tracker_url' => 'https://treska.xyz/api/webhooks/tasks',
            'tasks.webhooks.bug_tracker_secret' => 'super-secret-webhook-key',
            'tasks.webhooks.bug_tracker_organization' => 'hubsys',
        ]);

        [, , , $task, $token] = $this->createAuthenticatedContext('hubsys');

        $this->withToken($token)
            ->postJson("/api/tasks/{$task->key}/move", ['status' => 'DONE'])
            ->assertOk();

        Http::assertSent(function (Request $request): bool {
            if ($request->url() !== 'https://treska.xyz/api/webhooks/tasks') {
                return false;
            }

            $event = $request->header(TaskWebhookService::HEADER_EVENT)[0] ?? '';
            $timestamp = (int) ($request->header(TaskWebhookService::HEADER_TIMESTAMP)[0] ?? 0);
            $signature = $request->header(TaskWebhookService::HEADER_SIGNATURE)[0] ?? '';
            $expected = TaskWebhookService::sign($timestamp, $request->body(), 'super-secret-webhook-key');
            $json = json_decode($request->body(), true);

            return $event === 'task.status_changed'
                && $timestamp > 0
                && hash_equals($expected, $signature)
                && ($json['event'] ?? null) === 'task.status_changed'
                && ($json['task']['key'] ?? null) === 'POR-201'
                && ($json['task']['previous_status'] ?? null) === 'TODO'
                && ($json['task']['status'] ?? null) === 'DONE'
                && ($json['organization']['slug'] ?? null) === 'hubsys';
        });
    }

    public function test_updating_title_without_status_change_does_not_dispatch_webhook(): void
    {
        Http::fake();

        config([
            'tasks.notifications.flow_enabled' => false,
            'tasks.webhooks.enabled' => true,
            'tasks.webhooks.bug_tracker_url' => 'https://treska.xyz/api/webhooks/tasks',
            'tasks.webhooks.bug_tracker_secret' => 'super-secret-webhook-key',
            'tasks.webhooks.bug_tracker_organization' => null,
        ]);

        [, , , $task, $token] = $this->createAuthenticatedContext('hubsys');

        $this->withToken($token)
            ->patchJson("/api/tasks/{$task->key}", ['title' => 'Zmieniony tytuł'])
            ->assertOk();

        Http::assertNothingSent();
    }

    public function test_organization_filter_prevents_other_tenants_from_triggering_webhook(): void
    {
        Http::fake();

        config([
            'tasks.notifications.flow_enabled' => false,
            'tasks.webhooks.enabled' => true,
            'tasks.webhooks.bug_tracker_url' => 'https://treska.xyz/api/webhooks/tasks',
            'tasks.webhooks.bug_tracker_secret' => 'super-secret-webhook-key',
            'tasks.webhooks.bug_tracker_organization' => 'hubsys',
        ]);

        [, , , $task, $token] = $this->createAuthenticatedContext('other-tenant');

        $this->withToken($token)
            ->postJson("/api/tasks/{$task->key}/move", ['status' => 'DONE'])
            ->assertOk();

        Http::assertNothingSent();
    }

    public function test_webhook_failure_does_not_break_task_status_update(): void
    {
        Http::fake(['https://treska.xyz/api/webhooks/tasks' => Http::response(['error' => 'down'], 500)]);

        config([
            'tasks.notifications.flow_enabled' => false,
            'tasks.webhooks.enabled' => true,
            'tasks.webhooks.bug_tracker_url' => 'https://treska.xyz/api/webhooks/tasks',
            'tasks.webhooks.bug_tracker_secret' => 'super-secret-webhook-key',
            'tasks.webhooks.bug_tracker_organization' => 'hubsys',
        ]);

        [, , , $task, $token] = $this->createAuthenticatedContext('hubsys');

        $this->withToken($token)
            ->postJson("/api/tasks/{$task->key}/move", ['status' => 'DONE'])
            ->assertOk()
            ->assertJsonPath('data.status', 'DONE');

        $this->assertSame(TaskStatus::Done, $task->fresh()->status);
    }
}
