<?php

namespace App\Http\Controllers\Api;

use App\Enums\AppMode;
use App\Http\Controllers\Controller;
use App\Http\Resources\OrganizationResource;
use App\Http\Resources\UserIdentityResource;
use App\Models\UserIdentity;
use App\Services\Auth\AccountLinkingService;
use App\Services\Auth\AuthProviderRegistry;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class AuthController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenant,
        private readonly AuthProviderRegistry $registry,
        private readonly AccountLinkingService $linker,
    ) {}

    public function me(): JsonResponse
    {
        $user = $this->tenant->user();
        $apiKey = $this->tenant->apiKey();
        $mode = AppMode::current();

        if ($user !== null) {
            $organizations = $user->organizations()->get();
            $identities = $user->identities()->oldest()->get();
            $activeOrganizationId = $this->tenant->organizationId() ?? $organizations->first()?->id;

            return response()->json([
                'data' => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'avatar_url' => $user->avatar_url,
                    'is_superadmin' => $user->is_superadmin,
                    'source' => $apiKey !== null ? 'api_key' : 'session',
                    'mode' => $mode->value,
                    'active_organization_id' => $activeOrganizationId,
                    'organizations' => OrganizationResource::collection($organizations)->resolve(),
                    'identities' => UserIdentityResource::collection($identities)->resolve(),
                ],
            ]);
        }

        if ($apiKey !== null) {
            return response()->json([
                'data' => [
                    'id' => $apiKey->id,
                    'name' => $apiKey->agent_name,
                    'email' => null,
                    'source' => 'api_key',
                    'mode' => $mode->value,
                    'active_organization_id' => $apiKey->organization_id,
                ],
            ]);
        }

        return response()->json(['data' => null]);
    }

    public function providers(Request $request): JsonResponse
    {
        $mode = AppMode::current();
        $payload = [
            'data' => [
                'mode' => $mode->value,
                'open_mode' => $mode->isSelfHosted() && (bool) config('tasks.open_mode'),
                'api_key_login' => true,
                'providers' => $this->registry->availableProviders(),
            ],
        ];

        $etag = '"'.sha1((string) json_encode($payload)).'"';
        $response = response()->json($payload);
        $response->setEtag($etag);
        $response->headers->set('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');
        $response->isNotModified($request);

        return $response;
    }

    public function identities(): JsonResponse
    {
        $user = $this->tenant->user();

        if ($user === null) {
            return response()->json(['data' => []]);
        }

        return response()->json([
            'data' => UserIdentityResource::collection($user->identities()->oldest()->get())->resolve(),
        ]);
    }

    public function unlinkIdentity(UserIdentity $identity): JsonResponse
    {
        $user = $this->tenant->user();

        if ($user === null || $this->tenant->apiKey() !== null) {
            return response()->json([
                'error' => 'session_required',
                'message' => 'Zarządzanie tożsamościami wymaga aktywnej sesji użytkownika.',
            ], 403);
        }

        $this->linker->unlinkIdentity($user, $identity);

        return response()->json(['ok' => true]);
    }

    public function logout(Request $request): JsonResponse
    {
        Auth::guard('web')->logout();

        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->json(['ok' => true]);
    }
}
