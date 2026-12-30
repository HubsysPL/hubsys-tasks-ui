<?php

use App\Enums\OrganizationRole;
use App\Models\User;

it('allows authenticated users to create organizations, switch context, and manage members', function (): void {
    $owner = User::factory()->create();
    $teammate = User::factory()->create();

    $orgResp = $this->actingAs($owner)
        ->postJson('/api/organizations', [
            'name' => 'Hubsys Studio',
            'slug' => 'hubsys-studio',
        ])
        ->assertCreated()
        ->assertJsonPath('data.slug', 'hubsys-studio');

    $orgId = $orgResp->json('data.id');

    $this->actingAs($owner)
        ->getJson('/api/organizations')
        ->assertOk()
        ->assertJsonCount(1, 'data');

    $this->actingAs($owner)
        ->postJson("/api/organizations/{$orgId}/members", [
            'user_id' => $teammate->id,
            'role' => OrganizationRole::Member->value,
        ])
        ->assertCreated();

    $this->actingAs($owner)
        ->getJson("/api/organizations/{$orgId}/members")
        ->assertOk()
        ->assertJsonCount(2, 'data');

    // Member cannot remove other members
    $this->actingAs($teammate)
        ->deleteJson("/api/organizations/{$orgId}/members/{$owner->id}")
        ->assertForbidden();

    // Owner can remove member
    $this->actingAs($owner)
        ->deleteJson("/api/organizations/{$orgId}/members/{$teammate->id}")
        ->assertOk();

    // Auth /me returns user + active org list
    $this->actingAs($owner)
        ->getJson('/api/auth/me')
        ->assertOk()
        ->assertJsonPath('data.id', $owner->id)
        ->assertJsonCount(1, 'data.organizations');
});
