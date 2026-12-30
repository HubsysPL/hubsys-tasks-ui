<?php

namespace App\Services\Auth;

use App\Enums\AppMode;
use App\Enums\AuthProvider;
use App\Exceptions\AuthFlowException;
use Laravel\Socialite\Contracts\Factory as SocialiteFactory;
use Laravel\Socialite\Two\AbstractProvider;

class AuthProviderRegistry
{
    public function parseProvider(string $name): AuthProvider
    {
        $provider = AuthProvider::tryFrom(strtolower(trim($name)));

        if ($provider === null) {
            throw new AuthFlowException(
                'unsupported_provider',
                'Nieobsługiwany dostawca tożsamości.',
                404,
            );
        }

        return $provider;
    }

    /**
     * @return list<array{id: string, label: string, redirect_url: string}>
     */
    public function availableProviders(): array
    {
        $mode = AppMode::current();
        $providers = [];

        foreach (AuthProvider::cases() as $provider) {
            if (! $provider->allowedIn($mode)) {
                continue;
            }

            if (! $this->isConfigured($provider)) {
                continue;
            }

            $providers[] = [
                'id' => $provider->value,
                'label' => $provider->label(),
                'redirect_url' => '/api/auth/redirect/'.$provider->value,
            ];
        }

        return $providers;
    }

    public function defaultProvider(): ?AuthProvider
    {
        $mode = AppMode::current();

        if ($mode->isSaas()) {
            return $this->isConfigured(AuthProvider::Wdo) ? AuthProvider::Wdo : null;
        }

        foreach (AuthProvider::cases() as $provider) {
            if ($this->isConfigured($provider)) {
                return $provider;
            }
        }

        return null;
    }

    public function isConfigured(AuthProvider $provider): bool
    {
        $config = config('services.'.$provider->value, []);
        if (! is_array($config)) {
            return false;
        }

        $hasCredentials = trim((string) ($config['client_id'] ?? '')) !== ''
            && trim((string) ($config['client_secret'] ?? '')) !== '';

        if (! $hasCredentials) {
            return false;
        }

        if ($provider === AuthProvider::Oidc) {
            $hasIssuer = trim((string) ($config['issuer'] ?? '')) !== '';
            $hasExplicit = trim((string) ($config['authorize_url'] ?? '')) !== ''
                && trim((string) ($config['token_url'] ?? '')) !== ''
                && trim((string) ($config['userinfo_url'] ?? '')) !== '';

            return $hasIssuer || $hasExplicit;
        }

        return true;
    }

    public function assertUsable(AuthProvider $provider): void
    {
        $mode = AppMode::current();

        if (! $provider->allowedIn($mode)) {
            throw new AuthFlowException(
                'provider_not_allowed',
                'W trybie SaaS dozwolone jest wyłącznie logowanie kontem Hubsys WDO.',
                403,
            );
        }

        if (! $this->isConfigured($provider)) {
            throw new AuthFlowException(
                'provider_not_configured',
                'Dostawca logowania '.$provider->label().' nie został skonfigurowany.',
                503,
            );
        }
    }

    public function driver(AuthProvider $provider): AbstractProvider
    {
        $this->assertUsable($provider);

        /** @var AbstractProvider $driver */
        $driver = app(SocialiteFactory::class)->driver($provider->value);

        $redirectUri = trim((string) config("services.{$provider->value}.redirect", ''));
        if ($redirectUri === '') {
            $driver->redirectUrl(url('/api/auth/callback/'.$provider->value));
        }

        if ($provider === AuthProvider::Wdo) {
            $scopes = config('services.wdo.scopes', ['read', 'profile']);
            if (is_array($scopes) && $scopes !== []) {
                $driver->setScopes($scopes);
            }

            if ((bool) config('services.wdo.use_pkce', false)) {
                $driver->enablePKCE();
            }
        }

        if ($provider === AuthProvider::Oidc) {
            $scopes = config('services.oidc.scopes', ['openid', 'profile', 'email']);
            if (is_array($scopes) && $scopes !== []) {
                $driver->setScopes($scopes);
            }

            if ((bool) config('services.oidc.use_pkce', true)) {
                $driver->enablePKCE();
            }
        }

        return $driver;
    }
}
