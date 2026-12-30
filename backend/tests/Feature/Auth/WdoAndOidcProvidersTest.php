<?php

use App\Models\User;
use App\Models\UserIdentity;
use Illuminate\Support\Facades\Http;
use Laravel\Socialite\Contracts\Factory as SocialiteFactory;
use Laravel\Socialite\Two\AbstractProvider;
use Laravel\Socialite\Two\InvalidStateException;
use Laravel\Socialite\Two\User as SocialiteUser;

function mockSocialiteProvider(string $driverName, SocialiteUser $socialiteUser): void
{
    $provider = Mockery::mock(AbstractProvider::class);
    $provider->shouldReceive('redirectUrl')->andReturnSelf();
    $provider->shouldReceive('setScopes')->andReturnSelf();
    $provider->shouldReceive('enablePKCE')->andReturnSelf();
    $provider->shouldReceive('user')->andReturn($socialiteUser);

    $factory = Mockery::mock(SocialiteFactory::class);
    $factory->shouldReceive('driver')->with($driverName)->andReturn($provider);

    app()->instance(SocialiteFactory::class, $factory);
}

it('authenticates via Hubsys WDO in SaaS mode, provisions user and personal workspace, and exposes session via /api/auth/me', function (): void {
    config([
        'tasks.mode' => 'saas',
        'services.wdo.client_id' => 'wdo-client',
        'services.wdo.client_secret' => 'wdo-secret',
        'services.wdo.base_uri' => 'https://wdo.hubsys.pl',
    ]);

    $wdoUser = (new SocialiteUser)->setRaw([
        'id' => 'wdo-user-42',
        'name' => 'Anna Kowalska',
        'email' => 'Anna@Hubsys.pl',
        'hid' => ['number' => 'HID-778899'],
        'email_verified_at' => '2026-01-01T00:00:00Z',
        'access_token' => 'secret-must-never-be-stored',
    ])->map([
        'id' => 'wdo-user-42',
        'name' => 'Anna Kowalska',
        'email' => 'Anna@Hubsys.pl',
        'avatar' => 'https://wdo.hubsys.pl/avatars/anna.png',
    ]);

    mockSocialiteProvider('wdo', $wdoUser);

    $this->get('/api/auth/callback/wdo')
        ->assertRedirect('/');

    $user = User::query()->where('email', 'anna@hubsys.pl')->first();
    expect($user)->not->toBeNull()
        ->and($user->password)->toBeNull()
        ->and($user->is_superadmin)->toBeFalse() // never auto-promote superadmin in SaaS!
        ->and($user->organizations)->toHaveCount(1)
        ->and($user->organizations->first()->is_personal)->toBeTrue();

    $identity = UserIdentity::query()->where('user_id', $user->id)->first();
    expect($identity)->not->toBeNull()
        ->and($identity->provider)->toBe('wdo')
        ->and($identity->provider_user_id)->toBe('wdo-user-42')
        ->and($identity->hid)->toBe('HID-778899')
        ->and($identity->meta)->not->toHaveKey('access_token');

    // Session cookie authorizes /api/auth/me and tenant-scoped endpoints
    $this->getJson('/api/auth/me')
        ->assertOk()
        ->assertJsonPath('data.id', $user->id)
        ->assertJsonPath('data.email', 'anna@hubsys.pl')
        ->assertJsonPath('data.source', 'session')
        ->assertJsonPath('data.mode', 'saas')
        ->assertJsonCount(1, 'data.organizations')
        ->assertJsonCount(1, 'data.identities')
        ->assertJsonPath('data.identities.0.hid', 'HID-778899');

    $this->getJson('/api/projects')->assertOk();

    // Logout terminates session cleanly
    $this->postJson('/api/auth/logout')->assertOk()->assertJsonPath('ok', true);
    $this->getJson('/api/auth/me')->assertOk()->assertJsonPath('data', null);
});

it('discovers generic OIDC endpoints via well-known configuration and enables PKCE in selfhosted mode', function (): void {
    config([
        'tasks.mode' => 'selfhosted',
        'services.oidc.client_id' => 'authentik-client',
        'services.oidc.client_secret' => 'authentik-secret',
        'services.oidc.issuer' => 'https://sso.homelab.test/application/o/tasks',
        'services.oidc.use_pkce' => true,
        'services.oidc.scopes' => ['openid', 'profile', 'email'],
    ]);

    Http::fake([
        'https://sso.homelab.test/application/o/tasks/.well-known/openid-configuration' => Http::response([
            'issuer' => 'https://sso.homelab.test/application/o/tasks',
            'authorization_endpoint' => 'https://sso.homelab.test/application/o/authorize/',
            'token_endpoint' => 'https://sso.homelab.test/application/o/token/',
            'userinfo_endpoint' => 'https://sso.homelab.test/application/o/userinfo/',
        ], 200),
    ]);

    $response = $this->get('/api/auth/redirect/oidc')->assertRedirect();
    $location = (string) $response->headers->get('Location');

    expect($location)
        ->toStartWith('https://sso.homelab.test/application/o/authorize/?')
        ->toContain('client_id=authentik-client')
        ->toContain('code_challenge_method=S256')
        ->toContain('code_challenge=');
});

it('promotes only the first selfhosted user to superadmin on OIDC sign-in', function (): void {
    config([
        'tasks.mode' => 'selfhosted',
        'tasks.auth.first_user_superadmin' => true,
        'services.oidc.client_id' => 'oidc-id',
        'services.oidc.client_secret' => 'oidc-secret',
        'services.oidc.authorize_url' => 'https://sso.test/authorize',
        'services.oidc.token_url' => 'https://sso.test/token',
        'services.oidc.userinfo_url' => 'https://sso.test/userinfo',
    ]);

    $firstUser = (new SocialiteUser)->setRaw([
        'sub' => 'oidc-sub-1',
        'name' => 'Admin Homelab',
        'email' => 'admin@homelab.test',
        'email_verified' => true,
    ])->map([
        'id' => 'oidc-sub-1',
        'name' => 'Admin Homelab',
        'email' => 'admin@homelab.test',
    ]);

    mockSocialiteProvider('oidc', $firstUser);
    $this->getJson('/api/auth/callback/oidc')->assertOk();

    $secondUser = (new SocialiteUser)->setRaw([
        'sub' => 'oidc-sub-2',
        'name' => 'Regular Member',
        'email' => 'member@homelab.test',
        'email_verified' => true,
    ])->map([
        'id' => 'oidc-sub-2',
        'name' => 'Regular Member',
        'email' => 'member@homelab.test',
    ]);

    mockSocialiteProvider('oidc', $secondUser);
    $this->getJson('/api/auth/callback/oidc')->assertOk();

    expect(User::query()->where('email', 'admin@homelab.test')->value('is_superadmin'))->toBeTrue()
        ->and(User::query()->where('email', 'member@homelab.test')->value('is_superadmin'))->toBeFalse();
});

it('handles invalid OAuth state gracefully', function (): void {
    config([
        'tasks.mode' => 'saas',
        'services.wdo.client_id' => 'wdo-client',
        'services.wdo.client_secret' => 'wdo-secret',
    ]);

    $provider = Mockery::mock(AbstractProvider::class);
    $provider->shouldReceive('redirectUrl')->andReturnSelf();
    $provider->shouldReceive('setScopes')->andReturnSelf();
    $provider->shouldReceive('enablePKCE')->andReturnSelf();
    $provider->shouldReceive('user')->andThrow(new InvalidStateException);

    $factory = Mockery::mock(SocialiteFactory::class);
    $factory->shouldReceive('driver')->with('wdo')->andReturn($provider);
    app()->instance(SocialiteFactory::class, $factory);

    $this->getJson('/api/auth/callback/wdo')
        ->assertStatus(400)
        ->assertJsonPath('error', 'invalid_state');

    $this->get('/api/auth/callback/wdo')
        ->assertRedirect('/?auth_error=invalid_state');
});

it('blocks cross-origin mutations authenticated by session cookie while allowing Bearer API keys', function (): void {
    $tenant = createTenantFixture('origin-org', 'tasks', 'TAS');

    // Cross-origin session POST must be blocked with 403
    $this->actingAs($tenant['user'])
        ->withHeader('Origin', 'https://evil.example')
        ->postJson('/api/tasks', ['project' => 'tasks', 'title' => 'CSRF attempt'])
        ->assertForbidden()
        ->assertJsonPath('error', 'csrf_origin_mismatch');

    // Same-origin session POST succeeds
    $this->actingAs($tenant['user'])
        ->withHeader('Origin', (string) config('app.url'))
        ->postJson('/api/tasks', ['project' => 'tasks', 'title' => 'Legit browser task'])
        ->assertCreated();

    // Bearer API key ignores Origin header
    $this->withToken($tenant['token'])
        ->withHeader('Origin', 'https://cli-client.example')
        ->postJson('/api/tasks', ['project' => 'tasks', 'title' => 'CLI task'])
        ->assertCreated();
});
