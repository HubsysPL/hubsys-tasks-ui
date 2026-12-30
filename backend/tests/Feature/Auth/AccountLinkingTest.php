<?php

use App\Data\ProviderUserData;
use App\Enums\AuthProvider;
use App\Enums\OrganizationRole;
use App\Exceptions\AuthFlowException;
use App\Models\ProjectInvitation;
use App\Models\User;
use App\Models\UserIdentity;
use App\Services\Auth\AccountLinkingService;
use Illuminate\Support\Str;

it('consistently links multiple providers to one user when emails are verified', function (): void {
    config(['tasks.mode' => 'selfhosted']);

    $linker = app(AccountLinkingService::class);

    $userFromGithub = $linker->resolveOrProvision(new ProviderUserData(
        provider: AuthProvider::Github,
        providerUserId: 'gh-1001',
        name: 'Kamil Nowak',
        email: 'Kamil@Acme.test',
        emailVerified: true,
        avatarUrl: 'https://avatars.githubusercontent.com/u/1001',
    ));

    $userFromOidc = $linker->resolveOrProvision(new ProviderUserData(
        provider: AuthProvider::Oidc,
        providerUserId: 'oidc-sub-999',
        name: 'Kamil Nowak',
        email: 'kamil@acme.test',
        emailVerified: true,
    ));

    expect($userFromOidc->id)->toBe($userFromGithub->id)
        ->and(User::query()->count())->toBe(1)
        ->and($userFromOidc->identities()->count())->toBe(2)
        ->and($userFromOidc->organizations()->count())->toBe(1);
});

it('blocks account takeover when an unverified provider claims an existing email', function (): void {
    config(['tasks.mode' => 'selfhosted']);

    $linker = app(AccountLinkingService::class);

    $victim = $linker->resolveOrProvision(new ProviderUserData(
        provider: AuthProvider::Wdo,
        providerUserId: 'wdo-55',
        name: 'Ofiara',
        email: 'victim@acme.test',
        emailVerified: true,
        hid: 'HID-111222',
    ));

    expect(fn () => $linker->resolveOrProvision(new ProviderUserData(
        provider: AuthProvider::Oidc,
        providerUserId: 'attacker-sub',
        name: 'Atakujący',
        email: 'victim@acme.test',
        emailVerified: false,
    )))->toThrow(AuthFlowException::class);

    expect(UserIdentity::query()->where('provider', 'oidc')->exists())->toBeFalse()
        ->and($victim->identities()->count())->toBe(1);
});

it('supports explicit linking of another provider and prevents unlinking the last identity', function (): void {
    config(['tasks.mode' => 'selfhosted']);

    $linker = app(AccountLinkingService::class);

    $user = $linker->resolveOrProvision(new ProviderUserData(
        provider: AuthProvider::Github,
        providerUserId: 'gh-2002',
        name: 'Marek',
        email: 'marek@work.test',
        emailVerified: true,
    ));

    // Explicitly link Google with a completely different email address
    $linked = $linker->resolveOrProvision(new ProviderUserData(
        provider: AuthProvider::Google,
        providerUserId: 'google-888',
        name: 'Marek Private',
        email: 'marek.private@gmail.com',
        emailVerified: true,
    ), $user);

    expect($linked->id)->toBe($user->id)
        ->and($linked->identities()->count())->toBe(2);

    // Another user cannot steal that Google identity via explicit link
    $otherUser = User::factory()->create();
    expect(fn () => $linker->resolveOrProvision(new ProviderUserData(
        provider: AuthProvider::Google,
        providerUserId: 'google-888',
        name: 'Intruder',
        email: 'intruder@evil.test',
        emailVerified: true,
    ), $otherUser))->toThrow(AuthFlowException::class);

    // API allows listing and unlinking one identity, but refuses unlinking the final remaining one
    $identitiesResp = $this->actingAs($user)
        ->getJson('/api/auth/identities')
        ->assertOk()
        ->assertJsonCount(2, 'data');

    $firstIdentityId = $identitiesResp->json('data.0.id');
    $secondIdentityId = $identitiesResp->json('data.1.id');

    $this->actingAs($user)
        ->deleteJson("/api/auth/identities/{$firstIdentityId}")
        ->assertOk()
        ->assertJsonPath('ok', true);

    $this->actingAs($user)
        ->deleteJson("/api/auth/identities/{$secondIdentityId}")
        ->assertStatus(422)
        ->assertJsonPath('error', 'cannot_unlink_last_identity');
});

it('automatically accepts pending project invitations by HID or verified email on first login', function (): void {
    config(['tasks.mode' => 'saas']);

    $tenant = createTenantFixture('treska-ministry', 'portal', 'POR');

    $invitation = ProjectInvitation::withoutGlobalScopes()->create([
        'organization_id' => $tenant['org']->id,
        'project_id' => $tenant['project']->id,
        'invited_by_user_id' => $tenant['user']->id,
        'invitee_hid' => 'HID-555666',
        'invitee_email' => 'invited@treska.xyz',
        'role' => OrganizationRole::Admin,
        'status' => 'pending',
        'token' => Str::random(40),
        'expires_at' => now()->addDays(7),
    ]);

    $linker = app(AccountLinkingService::class);
    $joinedUser = $linker->resolveOrProvision(new ProviderUserData(
        provider: AuthProvider::Wdo,
        providerUserId: 'wdo-invited-1',
        name: 'Zaproszony Urzędnik',
        email: 'invited@treska.xyz',
        emailVerified: true,
        hid: 'HID-555666',
    ));

    expect($joinedUser->roleIn($tenant['org']))->toBe(OrganizationRole::Admin)
        ->and($joinedUser->organizations()->count())->toBe(1) // no redundant personal org created
        ->and($invitation->fresh()->status)->toBe('accepted');
});
