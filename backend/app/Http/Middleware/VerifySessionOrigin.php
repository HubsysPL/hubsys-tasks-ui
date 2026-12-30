<?php

namespace App\Http\Middleware;

use App\Services\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class VerifySessionOrigin
{
    private const array SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

    public function __construct(private readonly TenantContext $tenant) {}

    public function handle(Request $request, Closure $next): Response
    {
        if (in_array($request->getMethod(), self::SAFE_METHODS, true)) {
            return $next($request);
        }

        // Only protect browser session-cookie mutations; Bearer API keys are immune to CSRF.
        if ($this->tenant->user() === null || $this->tenant->apiKey() !== null) {
            return $next($request);
        }

        $source = $request->headers->get('Origin') ?? $request->headers->get('Referer');
        if (! is_string($source) || trim($source) === '') {
            return $next($request);
        }

        $sourceHost = $this->extractHost($source);
        if ($sourceHost === null || ! in_array($sourceHost, $this->allowedHosts($request), true)) {
            return response()->json([
                'error' => 'csrf_origin_mismatch',
                'message' => 'Żądanie pochodzi z niedozwolonego źródła (Origin).',
            ], 403);
        }

        return $next($request);
    }

    /**
     * @return list<string>
     */
    private function allowedHosts(Request $request): array
    {
        $candidates = [
            $request->getHttpHost(),
            $this->extractHost((string) config('app.url', '')),
            $this->extractHost((string) config('tasks.frontend_url', '')),
        ];

        $configured = config('tasks.auth.allowed_origins', []);
        if (is_array($configured)) {
            foreach ($configured as $origin) {
                $candidates[] = $this->extractHost((string) $origin);
            }
        }

        return array_values(array_unique(array_filter($candidates)));
    }

    private function extractHost(string $url): ?string
    {
        $trimmed = trim($url);
        if ($trimmed === '' || str_starts_with($trimmed, '/')) {
            return null;
        }

        $parts = parse_url($trimmed);
        if (! is_array($parts) || empty($parts['host'])) {
            return null;
        }

        $host = strtolower((string) $parts['host']);

        return isset($parts['port']) ? $host.':'.$parts['port'] : $host;
    }
}
