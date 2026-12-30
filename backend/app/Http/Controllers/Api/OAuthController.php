<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\AuthFlowException;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AuditService;
use App\Services\Auth\AccountLinkingService;
use App\Services\Auth\AuthProviderRegistry;
use App\Services\Auth\ProviderUserNormalizer;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Laravel\Socialite\Two\InvalidStateException;
use Throwable;

class OAuthController extends Controller
{
    public function __construct(
        private readonly AuthProviderRegistry $registry,
        private readonly ProviderUserNormalizer $normalizer,
        private readonly AccountLinkingService $linker,
        private readonly TenantContext $tenant,
        private readonly AuditService $audit,
    ) {}

    public function login(Request $request): RedirectResponse|JsonResponse
    {
        $provider = $this->registry->defaultProvider();

        if ($provider === null) {
            throw new AuthFlowException(
                'oauth_not_configured',
                'Nie skonfigurowano żadnego dostawcy OAuth/OIDC dla tego środowiska.',
                503,
            );
        }

        return $this->redirect($request, $provider->value);
    }

    public function redirect(Request $request, string $provider): RedirectResponse|JsonResponse
    {
        $authProvider = $this->registry->parseProvider($provider);
        $driver = $this->registry->driver($authProvider);

        $request->session()->forget('oauth_link_user_id');
        $request->session()->put('oauth_return_to', $this->sanitizeReturnTo($request->query('return_to')));

        return $driver->redirect();
    }

    public function link(Request $request, string $provider): RedirectResponse|JsonResponse
    {
        $user = $this->tenant->user();

        if ($user === null || $this->tenant->apiKey() !== null) {
            throw new AuthFlowException(
                'session_required',
                'Łączenie dodatkowych tożsamości wymaga aktywnej sesji użytkownika w przeglądarce.',
                403,
            );
        }

        $authProvider = $this->registry->parseProvider($provider);
        $driver = $this->registry->driver($authProvider);

        $request->session()->put('oauth_link_user_id', $user->id);
        $request->session()->put('oauth_return_to', $this->sanitizeReturnTo($request->query('return_to')));

        return $driver->redirect();
    }

    public function callback(Request $request, string $provider): RedirectResponse|JsonResponse
    {
        $authProvider = $this->registry->parseProvider($provider);
        $returnTo = $this->sanitizeReturnTo($request->session()->pull('oauth_return_to'));
        $linkingUserId = $request->session()->pull('oauth_link_user_id');

        try {
            $driver = $this->registry->driver($authProvider);

            if ($request->filled('error')) {
                throw new AuthFlowException(
                    'provider_access_denied',
                    'Logowanie zostało anulowane lub odrzucone przez dostawcę tożsamości.',
                    400,
                );
            }

            try {
                $socialiteUser = $driver->user();
            } catch (InvalidStateException) {
                throw new AuthFlowException(
                    'invalid_state',
                    'Sesja logowania OAuth wygasła lub stan żądania jest nieprawidłowy. Spróbuj ponownie.',
                    400,
                );
            } catch (AuthFlowException $e) {
                throw $e;
            } catch (Throwable $e) {
                Log::warning('OAuth callback failed', [
                    'provider' => $authProvider->value,
                    'exception' => $e::class,
                ]);

                throw new AuthFlowException(
                    'oauth_callback_failed',
                    'Nie udało się ukończyć autoryzacji u dostawcy tożsamości.',
                    502,
                );
            }

            $linkingUser = is_string($linkingUserId) ? User::query()->find($linkingUserId) : null;
            $profile = $this->normalizer->normalize($authProvider, $socialiteUser);
            $user = $this->linker->resolveOrProvision($profile, $linkingUser);

            Auth::guard('web')->login($user, remember: true);
            $request->session()->regenerate();

            $this->recordAuthAudit($user, $authProvider->value, $linkingUser !== null);

            if ($request->expectsJson()) {
                return response()->json([
                    'ok' => true,
                    'redirect' => $returnTo,
                    'data' => [
                        'id' => $user->id,
                        'name' => $user->name,
                        'email' => $user->email,
                        'provider' => $authProvider->value,
                    ],
                ]);
            }

            return redirect()->to($returnTo)->withHeaders([
                'Cache-Control' => 'no-store, no-cache, must-revalidate, max-age=0',
            ]);
        } catch (AuthFlowException $e) {
            if ($request->expectsJson()) {
                return response()->json([
                    'error' => $e->errorCode,
                    'message' => $e->getMessage(),
                ], $e->statusCode);
            }

            return redirect()->to($this->appendQuery($returnTo, ['auth_error' => $e->errorCode]));
        }
    }

    private function recordAuthAudit(User $user, string $provider, bool $wasLinking): void
    {
        $organization = $user->organizations()->oldest('organization_user.created_at')->first();
        if ($organization === null) {
            return;
        }

        $this->tenant->setUser($user);
        $this->tenant->setOrganization($organization);

        $this->audit->record(
            $wasLinking ? 'auth.identity_linked' : 'auth.login',
            'user',
            $user->id,
            null,
            ['provider' => $provider],
        );
    }

    private function sanitizeReturnTo(mixed $candidate): string
    {
        $default = (string) config('tasks.frontend_url', '/');

        if (! is_string($candidate) || trim($candidate) === '') {
            return $default;
        }

        $trimmed = trim($candidate);

        // Allow strictly relative app paths like "/board" or "/settings?tab=auth" (reject protocol-relative "//evil.com")
        if (str_starts_with($trimmed, '/') && ! str_starts_with($trimmed, '//') && ! str_contains($trimmed, '\\')) {
            return $trimmed;
        }

        // Allow absolute URLs only when they share exact scheme + host + port with configured frontend_url
        $defaultParts = parse_url($default);
        $candidateParts = parse_url($trimmed);

        if (
            is_array($defaultParts)
            && is_array($candidateParts)
            && ! empty($defaultParts['host'])
            && ! empty($candidateParts['host'])
            && strtolower((string) ($defaultParts['scheme'] ?? '')) === strtolower((string) ($candidateParts['scheme'] ?? ''))
            && strtolower((string) $defaultParts['host']) === strtolower((string) $candidateParts['host'])
            && ($defaultParts['port'] ?? null) === ($candidateParts['port'] ?? null)
        ) {
            return $trimmed;
        }

        return $default;
    }

    /**
     * @param  array<string, string>  $params
     */
    private function appendQuery(string $url, array $params): string
    {
        $separator = str_contains($url, '?') ? '&' : '?';

        return $url.$separator.http_build_query($params);
    }
}
