<?php

use App\Models\ApiKey;

it('creates hashed htk_ API keys, authenticates Bearer tokens, and enforces revocation and expiry', function (): void {
    $tenant = createTenantFixture('org-keys', 'tasks', 'TAS');

    $created = $this->actingAs($tenant['user'])
        ->withHeader('X-Organization', $tenant['org']->id)
        ->postJson('/api/keys', [
            'name' => 'ci-runner',
            'type' => 'pat',
            'expires_days' => 30,
        ])
        ->assertCreated();

    $plainToken = $created->json('data.token');
    $keyId = $created->json('data.id');

    expect($plainToken)->toStartWith('htk_')
        ->and($created->json('data.agent_name'))->toBe('pat:ci-runner');

    // Database stores only SHA-256 hash, never plaintext
    $record = ApiKey::withoutGlobalScopes()->findOrFail($keyId);
    expect($record->key_hash)->toBe(hash('sha256', $plainToken))
        ->and($record->key_hash)->not->toBe($plainToken);

    // Works for API auth
    $this->withToken($plainToken)
        ->getJson('/api/projects')
        ->assertOk();

    // Revoke immediately blocks token
    $this->actingAs($tenant['user'])
        ->withHeader('X-Organization', $tenant['org']->id)
        ->postJson("/api/keys/{$keyId}/revoke")
        ->assertOk()
        ->assertJsonPath('data.is_active', false);

    $this->withToken($plainToken)
        ->getJson('/api/projects')
        ->assertUnauthorized();

    // Expired key is also rejected
    $record->update(['revoked_at' => null, 'expires_at' => now()->subMinute()]);

    $this->withToken($plainToken)
        ->getJson('/api/projects')
        ->assertUnauthorized();
});
