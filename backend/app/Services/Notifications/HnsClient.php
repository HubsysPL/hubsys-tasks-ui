<?php

namespace App\Services\Notifications;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

class HnsClient
{
    public const string PRIORITY_HIGH = 'high';

    public const string PRIORITY_LOW = 'low';

    public function isConfigured(): bool
    {
        return filled(config('services.hns.url')) && filled(config('services.hns.key'));
    }

    public function sendFlowDirect(
        string $target,
        string $title,
        string $text,
        string $event,
        string $priority = self::PRIORITY_LOW,
        ?string $idempotencyKey = null,
    ): bool {
        $cleanTarget = trim($target);
        if ($cleanTarget === '') {
            return false;
        }

        return $this->publishFlow([
            'to' => $cleanTarget,
            'title' => $title,
            'text' => $text,
        ], $event, $priority, $idempotencyKey);
    }

    public function sendFlowConversation(
        string $conversationId,
        string $title,
        string $text,
        string $event,
        string $priority = self::PRIORITY_LOW,
        ?string $idempotencyKey = null,
    ): bool {
        $cleanId = trim($conversationId);
        if ($cleanId === '') {
            return false;
        }

        return $this->publishFlow([
            'conversation_id' => $cleanId,
            'title' => $title,
            'text' => $text,
        ], $event, $priority, $idempotencyKey);
    }

    /**
     * @param  array<string, string>  $flowChannel
     */
    private function publishFlow(
        array $flowChannel,
        string $event,
        string $priority,
        ?string $idempotencyKey,
    ): bool {
        if (! $this->isConfigured()) {
            return false;
        }

        $baseUrl = rtrim((string) config('services.hns.url'), '/');
        $apiKey = (string) config('services.hns.key');
        $brand = (string) config('services.hns.brand', 'hubsys');
        $timeout = max(1, (int) config('services.hns.timeout', 4));

        $payload = array_filter([
            'brand' => $brand,
            'priority' => $priority === self::PRIORITY_HIGH ? self::PRIORITY_HIGH : self::PRIORITY_LOW,
            'event' => $event,
            'idempotency_key' => $idempotencyKey,
            'channels' => [
                'flow' => $flowChannel,
            ],
        ], static fn ($value) => $value !== null && $value !== '');

        try {
            $response = Http::withToken($apiKey)
                ->acceptJson()
                ->asJson()
                ->connectTimeout(min(2, $timeout))
                ->timeout($timeout)
                ->post("{$baseUrl}/v1/publish", $payload);

            if (! $response->successful() || $response->json('ok') !== true) {
                Log::warning('HNS Flow publish failed', [
                    'event' => $event,
                    'status' => $response->status(),
                    'error' => $response->json('error'),
                ]);

                return false;
            }

            return true;
        } catch (Throwable $e) {
            Log::warning('HNS Flow publish exception', [
                'event' => $event,
                'message' => $e->getMessage(),
            ]);

            return false;
        }
    }
}
