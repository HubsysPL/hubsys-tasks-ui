<?php

namespace App\Services\Webhooks;

use App\Enums\TaskPriority;
use App\Enums\TaskStatus;
use App\Models\Task;
use App\Services\TenantContext;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class TaskWebhookService
{
    public const string HEADER_EVENT = 'X-Tasks-Event';

    public const string HEADER_TIMESTAMP = 'X-Tasks-Timestamp';

    public const string HEADER_SIGNATURE = 'X-Tasks-Signature';

    public const string HEADER_DELIVERY = 'X-Tasks-Delivery';

    public function __construct(
        private readonly TenantContext $tenant,
    ) {}

    public function isBugTrackerConfigured(): bool
    {
        if (! (bool) config('tasks.webhooks.enabled', true)) {
            return false;
        }

        $url = trim((string) config('tasks.webhooks.bug_tracker_url', ''));
        $secret = (string) config('tasks.webhooks.bug_tracker_secret', '');

        return $url !== '' && $secret !== '';
    }

    public function notifyTaskStatusChanged(Task $task, TaskStatus $previousStatus): void
    {
        if (! $this->isBugTrackerConfigured()) {
            return;
        }

        $currentStatus = $task->status instanceof TaskStatus
            ? $task->status
            : (TaskStatus::tryFrom((string) $task->status) ?? TaskStatus::Todo);

        if ($currentStatus === $previousStatus) {
            return;
        }

        $task->loadMissing(['project', 'organization']);

        $allowedOrg = trim((string) config('tasks.webhooks.bug_tracker_organization', ''));
        if ($allowedOrg !== '') {
            $orgSlug = (string) ($task->organization?->slug ?? '');
            if ($orgSlug !== $allowedOrg && (string) $task->organization_id !== $allowedOrg) {
                return;
            }
        }

        $priority = $task->priority instanceof TaskPriority
            ? $task->priority->value
            : (string) $task->priority;

        $timestamp = now()->timestamp;
        $payload = [
            'event' => 'task.status_changed',
            'timestamp' => $timestamp,
            'organization' => [
                'id' => $task->organization_id,
                'slug' => $task->organization?->slug,
            ],
            'task' => [
                'id' => $task->id,
                'key' => $task->key,
                'project' => $task->project?->slug,
                'title' => $task->title,
                'previous_status' => $previousStatus->value,
                'status' => $currentStatus->value,
                'priority' => $priority,
                'tags' => $task->tags,
                'completed_at' => $task->completed_at?->toIso8601String(),
            ],
            'actor' => $this->tenant->actorName(),
        ];

        $url = trim((string) config('tasks.webhooks.bug_tracker_url', ''));
        $secret = (string) config('tasks.webhooks.bug_tracker_secret', '');
        $timeout = max(1, (int) config('tasks.webhooks.timeout', 5));

        $this->afterCommit(function () use ($url, $secret, $timeout, $timestamp, $payload, $task): void {
            $this->deliver($url, $secret, $timeout, 'task.status_changed', $timestamp, $payload, $task->key);
        });
    }

    public static function sign(int $timestamp, string $rawPayload, string $secret): string
    {
        return 'sha256='.hash_hmac('sha256', "{$timestamp}.{$rawPayload}", $secret);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function deliver(
        string $url,
        string $secret,
        int $timeout,
        string $event,
        int $timestamp,
        array $payload,
        string $taskKey,
    ): void {
        $rawPayload = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (! is_string($rawPayload)) {
            return;
        }

        $signature = self::sign($timestamp, $rawPayload, $secret);
        $deliveryId = (string) Str::uuid();

        try {
            $response = Http::timeout($timeout)
                ->acceptJson()
                ->withHeaders([
                    self::HEADER_EVENT => $event,
                    self::HEADER_TIMESTAMP => (string) $timestamp,
                    self::HEADER_SIGNATURE => $signature,
                    self::HEADER_DELIVERY => $deliveryId,
                ])
                ->withBody($rawPayload, 'application/json')
                ->post($url);

            if (! $response->successful()) {
                Log::warning('TaskWebhookService: delivery returned non-2xx', [
                    'event' => $event,
                    'task_key' => $taskKey,
                    'delivery_id' => $deliveryId,
                    'status' => $response->status(),
                    'body' => mb_substr($response->body(), 0, 300),
                ]);
            }
        } catch (\Throwable $e) {
            Log::warning('TaskWebhookService: delivery exception', [
                'event' => $event,
                'task_key' => $taskKey,
                'delivery_id' => $deliveryId,
                'message' => $e->getMessage(),
            ]);
        }
    }

    private function afterCommit(callable $callback): void
    {
        if (DB::transactionLevel() > 0) {
            DB::afterCommit($callback);

            return;
        }

        $callback();
    }
}
