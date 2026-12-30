<?php

namespace App\Providers;

use App\Services\Auth\Providers\OidcProvider;
use App\Services\Auth\Providers\WdoProvider;
use Illuminate\Support\ServiceProvider;
use Laravel\Socialite\Contracts\Factory as SocialiteFactory;

class SocialiteServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        $socialite = $this->app->make(SocialiteFactory::class);

        $socialite->extend('wdo', function () use ($socialite): WdoProvider {
            $config = config('services.wdo', []);

            return $socialite->buildProvider(WdoProvider::class, [
                'client_id' => (string) ($config['client_id'] ?? ''),
                'client_secret' => (string) ($config['client_secret'] ?? ''),
                'redirect' => (string) ($config['redirect'] ?? url('/api/auth/callback/wdo')),
            ]);
        });

        $socialite->extend('oidc', function () use ($socialite): OidcProvider {
            $config = config('services.oidc', []);

            return $socialite->buildProvider(OidcProvider::class, [
                'client_id' => (string) ($config['client_id'] ?? ''),
                'client_secret' => (string) ($config['client_secret'] ?? ''),
                'redirect' => (string) ($config['redirect'] ?? url('/api/auth/callback/oidc')),
            ]);
        });
    }
}
