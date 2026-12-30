<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession;
use Symfony\Component\HttpFoundation\Response;

class StartApiSession
{
    public function __construct(private readonly StartSession $startSession) {}

    public function handle(Request $request, Closure $next): Response
    {
        if (! $this->shouldStartSession($request)) {
            return $next($request);
        }

        return $this->startSession->handle($request, $next);
    }

    private function shouldStartSession(Request $request): bool
    {
        if ($request->is('api/health', 'api/auth/providers', 'api/public/*')) {
            return false;
        }

        if ($request->is('api/auth/*')) {
            return true;
        }

        $cookieName = (string) config('session.cookie');
        if ($cookieName !== '' && $request->cookies->has($cookieName)) {
            return true;
        }

        $prefix = (string) config('tasks.api_key_prefix', 'htk_');
        $bearer = $request->bearerToken();
        if ($bearer !== null && str_starts_with($bearer, $prefix)) {
            return false;
        }

        $queryKey = $request->query('key');
        if (is_string($queryKey) && str_starts_with($queryKey, $prefix)) {
            return false;
        }

        return true;
    }
}
