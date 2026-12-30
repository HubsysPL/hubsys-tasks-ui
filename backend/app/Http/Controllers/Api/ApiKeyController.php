<?php

namespace App\Http\Controllers\Api;

use App\Enums\ApiKeyType;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreApiKeyRequest;
use App\Http\Resources\ApiKeyResource;
use App\Models\ApiKey;
use App\Services\ApiKeyService;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

class ApiKeyController extends Controller
{
    public function __construct(
        private readonly ApiKeyService $apiKeys,
        private readonly TenantContext $tenant,
    ) {}

    public function index(): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('viewAny', ApiKey::class);

        return response()->json([
            'data' => ApiKeyResource::collection($this->apiKeys->list())->resolve(),
        ]);
    }

    public function store(StoreApiKeyRequest $request): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('create', ApiKey::class);

        $validated = $request->validated();
        $type = ApiKeyType::tryFrom((string) ($validated['type'] ?? 'agent')) ?? ApiKeyType::Agent;

        $created = $this->apiKeys->create(
            $validated['name'],
            $type,
            $validated['expires_days'] ?? null,
            $validated['scopes'] ?? null,
        );

        $payload = ApiKeyResource::make($created['api_key'])->resolve();
        $payload['token'] = $created['plain_token'];

        return response()->json(['data' => $payload], 201);
    }

    public function revoke(ApiKey $apiKey): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('revoke', $apiKey);

        $revoked = $this->apiKeys->revoke($apiKey);

        return response()->json([
            'data' => ApiKeyResource::make($revoked)->resolve(),
        ]);
    }

    public function destroy(ApiKey $apiKey): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('delete', $apiKey);

        $id = $apiKey->id;
        $this->apiKeys->delete($apiKey);

        return response()->json(['ok' => true, 'id' => $id]);
    }
}
