<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Notifications\FlowNotificationService;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class NotificationSettingsController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenant,
        private readonly FlowNotificationService $flow,
    ) {}

    public function show(): JsonResponse
    {
        $user = $this->tenant->user();
        if ($user === null) {
            return response()->json(['error' => 'unauthenticated'], 401);
        }

        return response()->json([
            'data' => [
                'flow_enabled' => $user->flow_notifications_enabled ?? true,
                'flow_target' => $user->flow_target,
                'resolved_target' => $user->resolveFlowTarget(),
                'flow_events' => $user->flow_events ?? FlowNotificationService::DEFAULT_EVENTS,
                'available_events' => FlowNotificationService::DEFAULT_EVENTS,
                'hns_configured' => $this->flow->isAvailable(),
            ],
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $user = $this->tenant->user();
        if ($user === null) {
            return response()->json(['error' => 'unauthenticated'], 401);
        }

        $validated = $request->validate([
            'flow_enabled' => ['sometimes', 'boolean'],
            'flow_target' => ['sometimes', 'nullable', 'string', 'max:191'],
            'flow_events' => ['sometimes', 'array'],
            'flow_events.*' => ['string', Rule::in(FlowNotificationService::DEFAULT_EVENTS)],
        ]);

        $updates = [];

        if (array_key_exists('flow_enabled', $validated)) {
            $updates['flow_notifications_enabled'] = (bool) $validated['flow_enabled'];
        }

        if (array_key_exists('flow_target', $validated)) {
            $cleanTarget = is_string($validated['flow_target']) ? trim($validated['flow_target']) : '';
            $updates['flow_target'] = $cleanTarget !== '' ? $cleanTarget : null;
        }

        if (array_key_exists('flow_events', $validated)) {
            $updates['flow_events'] = array_values(array_unique($validated['flow_events']));
        }

        if ($updates !== []) {
            $user->update($updates);
            $user->refresh();
        }

        return response()->json([
            'data' => [
                'flow_enabled' => $user->flow_notifications_enabled ?? true,
                'flow_target' => $user->flow_target,
                'resolved_target' => $user->resolveFlowTarget(),
                'flow_events' => $user->flow_events ?? FlowNotificationService::DEFAULT_EVENTS,
                'available_events' => FlowNotificationService::DEFAULT_EVENTS,
                'hns_configured' => $this->flow->isAvailable(),
            ],
        ]);
    }

    public function testFlow(): JsonResponse
    {
        $user = $this->tenant->user();
        if ($user === null) {
            return response()->json(['error' => 'unauthenticated'], 401);
        }

        $result = $this->flow->sendTestToUser($user);

        if (! $result['ok']) {
            $status = $this->flow->isAvailable() ? 422 : 503;

            return response()->json([
                'ok' => false,
                'error' => $result['error'] ?? 'Nie udało się wysłać powiadomienia testowego.',
            ], $status);
        }

        return response()->json([
            'ok' => true,
            'target' => $result['target'] ?? null,
        ]);
    }
}
