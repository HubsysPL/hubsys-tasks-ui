<?php

namespace App\Http\Middleware;

use App\Enums\AppMode;
use App\Models\ApiKey;
use App\Services\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateApiActor
{
    public function __construct(private readonly TenantContext $tenant) {}

    public function handle(Request $request, Closure $next, string $mode = 'required'): Response
    {
        $this->tenant->reset();

        $token = $this->extractToken($request);

        if ($token !== null) {
            $apiKey = ApiKey::withoutGlobalScopes()
                ->active()
                ->with(['organization', 'user'])
                ->where('key_hash', hash('sha256', $token))
                ->first();

            if ($apiKey === null || $apiKey->organization === null) {
                if ($mode === 'optional') {
                    return $next($request);
                }

                return response()->json([
                    'error' => 'unauthorized',
                    'message' => 'Nieprawidłowy, wygasły lub unieważniony klucz API.',
                ], 401);
            }

            $apiKey->forceFill(['last_used_at' => now()])->saveQuietly();
            $this->tenant->setApiKey($apiKey);
            $this->tenant->setOrganization($apiKey->organization);

            $agentHeader = $request->header('X-Agent-Name') ?? $request->header('MCP-Client-Name');
            if (is_string($agentHeader) && trim($agentHeader) !== '') {
                $this->tenant->setAgentOverride($agentHeader);
            }

            if ($apiKey->user !== null) {
                $this->tenant->setUser($apiKey->user);
                Auth::setUser($apiKey->user);
            }

            return $next($request);
        }

        $user = $request->user() ?? Auth::guard('web')->user();

        if ($user !== null) {
            $this->tenant->setUser($user);

            return $next($request);
        }

        if ($mode === 'optional' || $this->isOpenModeEnabled()) {
            return $next($request);
        }

        return response()->json([
            'error' => 'unauthorized',
            'message' => 'Wymagana aktywna sesja lub nagłówek Authorization: Bearer htk_...',
        ], 401);
    }

    private function extractToken(Request $request): ?string
    {
        $bearer = $request->bearerToken();
        $prefix = (string) config('tasks.api_key_prefix', 'htk_');

        if ($bearer !== null && str_starts_with($bearer, $prefix)) {
            return $bearer;
        }

        $queryKey = $request->query('key');
        if (is_string($queryKey) && str_starts_with($queryKey, $prefix)) {
            return $queryKey;
        }

        return null;
    }

    private function isOpenModeEnabled(): bool
    {
        return AppMode::current()->isSelfHosted() && (bool) config('tasks.open_mode');
    }
}
