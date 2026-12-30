<?php

use App\Models\Organization;

it('restricts providers strictly to WDO and disables open_mode in saas mode', function (): void {
    config([
        'tasks.mode' => 'saas',
        'tasks.open_mode' => true, // must be ignored in SaaS!
        'services.wdo.client_id' => 'wdo-client',
        'services.wdo.client_secret' => 'wdo-secret',
        'services.wdo.base_uri' => 'https://wdo.hubsys.pl',
        'services.oidc.client_id' => 'oidc-client',
        'services.oidc.client_secret' => 'oidc-secret',
        'services.oidc.issuer' => 'https://sso.example.test',
        'services.google.client_id' => 'google-client',
        'services.google.client_secret' => 'google-secret',
        'services.github.client_id' => 'github-client',
        'services.github.client_secret' => 'github-secret',
    ]);

    $this->getJson('/api/auth/providers')
        ->assertOk()
        ->assertJsonPath('data.mode', 'saas')
        ->assertJsonPath('data.open_mode', false)
        ->assertJsonCount(1, 'data.providers')
        ->assertJsonPath('data.providers.0.id', 'wdo')
        ->assertJsonPath('data.providers.0.label', 'Hubsys WDO')
        ->assertJsonPath('data.providers.0.redirect_url', '/api/auth/redirect/wdo');

    // Non-WDO providers must be rejected with 403 in SaaS mode
    $this->getJson('/api/auth/redirect/oidc')->assertForbidden()->assertJsonPath('error', 'provider_not_allowed');
    $this->getJson('/api/auth/redirect/google')->assertForbidden()->assertJsonPath('error', 'provider_not_allowed');
    $this->getJson('/api/auth/redirect/github')->assertForbidden()->assertJsonPath('error', 'provider_not_allowed');
    $this->getJson('/api/auth/redirect/facebook')->assertForbidden()->assertJsonPath('error', 'provider_not_allowed');
    $this->getJson('/api/auth/callback/oidc')->assertForbidden()->assertJsonPath('error', 'provider_not_allowed');

    // Open mode is never honored in SaaS
    Organization::query()->create(['name' => 'Default', 'slug' => 'default']);
    $this->getJson('/api/projects')->assertUnauthorized();

    // Legacy /api/auth/login redirects directly to WDO authorize endpoint
    $redirect = $this->get('/api/auth/login')->assertRedirect();
    expect($redirect->headers->get('Location'))
        ->toStartWith('https://wdo.hubsys.pl/oauth/authorize?')
        ->toContain('client_id=wdo-client');
});

it('exposes all configured OIDC and social providers in selfhosted mode', function (): void {
    config([
        'tasks.mode' => 'selfhosted',
        'tasks.open_mode' => true,
        'services.wdo.client_id' => 'wdo-self',
        'services.wdo.client_secret' => 'wdo-secret',
        'services.oidc.label' => 'Authentik SSO',
        'services.oidc.client_id' => 'oidc-id',
        'services.oidc.client_secret' => 'oidc-secret',
        'services.oidc.issuer' => 'https://auth.homelab.test/application/o/tasks',
        'services.google.client_id' => 'g-id',
        'services.google.client_secret' => 'g-secret',
        'services.github.client_id' => '',
        'services.github.client_secret' => '',
        'services.facebook.client_id' => '',
        'services.facebook.client_secret' => '',
    ]);

    $response = $this->getJson('/api/auth/providers')
        ->assertOk()
        ->assertJsonPath('data.mode', 'selfhosted')
        ->assertJsonPath('data.open_mode', true);

    $ids = collect($response->json('data.providers'))->pluck('id')->all();
    expect($ids)->toBe(['wdo', 'oidc', 'google'])
        ->and($response->json('data.providers.1.label'))->toBe('Authentik SSO');

    // Unconfigured provider returns 503; unknown provider returns 404
    $this->getJson('/api/auth/redirect/github')->assertStatus(503)->assertJsonPath('error', 'provider_not_configured');
    $this->getJson('/api/auth/redirect/unknown-idp')->assertNotFound()->assertJsonPath('error', 'unsupported_provider');

    // Open mode works in selfhosted
    Organization::query()->create(['name' => 'Homelab', 'slug' => 'default']);
    $this->getJson('/api/projects')->assertOk();
});

it('prevents open redirect on return_to parameter during OAuth redirect', function (): void {
    config([
        'tasks.mode' => 'saas',
        'tasks.frontend_url' => 'https://tasks.hubsys.pl',
        'services.wdo.client_id' => 'wdo-client',
        'services.wdo.client_secret' => 'wdo-secret',
        'services.wdo.base_uri' => 'https://wdo.hubsys.pl',
    ]);

    $this->get('/api/auth/redirect/wdo?return_to=https://evil.example/steal')
        ->assertRedirect();
    expect(session('oauth_return_to'))->toBe('https://tasks.hubsys.pl');

    $this->get('/api/auth/redirect/wdo?return_to=//evil.example/steal')
        ->assertRedirect();
    expect(session('oauth_return_to'))->toBe('https://tasks.hubsys.pl');

    $this->get('/api/auth/redirect/wdo?return_to=/board?project=tasks')
        ->assertRedirect();
    expect(session('oauth_return_to'))->toBe('/board?project=tasks');
});
