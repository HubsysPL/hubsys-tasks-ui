<?php

namespace App\Services\Auth;

use App\Data\ProviderUserData;
use App\Enums\AppMode;
use App\Enums\OrganizationRole;
use App\Exceptions\AuthFlowException;
use App\Models\Organization;
use App\Models\User;
use App\Models\UserIdentity;
use App\Services\OrganizationService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AccountLinkingService
{
    public function __construct(
        private readonly OrganizationService $organizations,
        private readonly InvitationAcceptanceService $invitations,
    ) {}

    public function resolveOrProvision(ProviderUserData $data, ?User $linkingUser = null): User
    {
        return DB::transaction(function () use ($data, $linkingUser): User {
            $user = $linkingUser !== null
                ? $this->linkToExistingUser($linkingUser, $data)
                : $this->resolveSignInUser($data);

            $this->invitations->acceptPendingFor($user, $data);
            $this->ensureOrganizationMembership($user);

            return $user->fresh(['organizations', 'identities']);
        });
    }

    public function unlinkIdentity(User $user, UserIdentity $identity): void
    {
        if ($identity->user_id !== $user->id) {
            throw new AuthFlowException(
                'identity_not_found',
                'Nie znaleziono wskazanej tożsamości użytkownika.',
                404,
            );
        }

        if ($user->identities()->count() <= 1) {
            throw new AuthFlowException(
                'cannot_unlink_last_identity',
                'Nie możesz odłączyć jedynej aktywnej metody logowania do konta.',
                422,
            );
        }

        $identity->delete();
    }

    private function linkToExistingUser(User $user, ProviderUserData $data): User
    {
        $existingIdentity = UserIdentity::query()
            ->where('provider', $data->provider->value)
            ->where('provider_user_id', $data->providerUserId)
            ->first();

        if ($existingIdentity !== null && $existingIdentity->user_id !== $user->id) {
            throw new AuthFlowException(
                'identity_already_linked',
                'To konto dostawcy jest już powiązane z innym użytkownikiem.',
                409,
            );
        }

        $hid = $data->normalizedHid();
        if ($hid !== null) {
            $hidOwner = UserIdentity::query()
                ->where('hid', $hid)
                ->where('user_id', '!=', $user->id)
                ->exists();

            if ($hidOwner) {
                throw new AuthFlowException(
                    'hid_already_linked',
                    'Ten identyfikator HID jest już przypisany do innego konta.',
                    409,
                );
            }
        }

        $this->upsertIdentity($user, $data);
        $this->refreshUserProfile($user, $data);

        return $user;
    }

    private function resolveSignInUser(ProviderUserData $data): User
    {
        $identity = UserIdentity::query()
            ->with('user')
            ->where('provider', $data->provider->value)
            ->where('provider_user_id', $data->providerUserId)
            ->first();

        if ($identity !== null && $identity->user !== null) {
            $this->upsertIdentity($identity->user, $data);
            $this->refreshUserProfile($identity->user, $data);

            return $identity->user;
        }

        $hid = $data->normalizedHid();
        if ($hid !== null) {
            $hidIdentity = UserIdentity::query()
                ->with('user')
                ->where('hid', $hid)
                ->first();

            if ($hidIdentity !== null && $hidIdentity->user !== null) {
                $this->upsertIdentity($hidIdentity->user, $data);
                $this->refreshUserProfile($hidIdentity->user, $data);

                return $hidIdentity->user;
            }
        }

        $email = $data->normalizedEmail();
        if ($email !== null) {
            $existingUser = User::query()
                ->whereRaw('LOWER(email) = ?', [$email])
                ->first();

            if ($existingUser !== null) {
                if (! $data->emailVerified || $existingUser->email_verified_at === null) {
                    throw new AuthFlowException(
                        'unverified_email_conflict',
                        'Konto z tym adresem e-mail już istnieje, ale dostawca nie potwierdził własności adresu. Zaloguj się dotychczasową metodą i połącz konto w ustawieniach.',
                        409,
                    );
                }

                $this->upsertIdentity($existingUser, $data);
                $this->refreshUserProfile($existingUser, $data);

                return $existingUser;
            }
        }

        $isFirstUser = User::query()->count() === 0;
        $promoteFirstUser = $isFirstUser
            && AppMode::current()->isSelfHosted()
            && (bool) config('tasks.auth.first_user_superadmin', true);

        $user = new User;
        $user->forceFill([
            'name' => $data->name,
            'email' => $email,
            'email_verified_at' => $data->emailVerified && $email !== null ? now() : null,
            'password' => null,
            'avatar_url' => $data->avatarUrl,
            'is_superadmin' => $promoteFirstUser,
        ])->save();

        $this->upsertIdentity($user, $data);

        return $user;
    }

    private function upsertIdentity(User $user, ProviderUserData $data): UserIdentity
    {
        return UserIdentity::query()->updateOrCreate(
            [
                'provider' => $data->provider->value,
                'provider_user_id' => $data->providerUserId,
            ],
            [
                'user_id' => $user->id,
                'hid' => $data->normalizedHid(),
                'email' => $data->normalizedEmail(),
                'meta' => $data->meta,
            ],
        );
    }

    private function refreshUserProfile(User $user, ProviderUserData $data): void
    {
        $updates = [];

        if (trim((string) $user->name) === '' && $data->name !== '') {
            $updates['name'] = $data->name;
        }

        if ($data->avatarUrl !== null && $user->avatar_url !== $data->avatarUrl) {
            $updates['avatar_url'] = $data->avatarUrl;
        }

        $email = $data->normalizedEmail();
        if ($user->email === null && $email !== null && ! User::query()->whereRaw('LOWER(email) = ?', [$email])->exists()) {
            $updates['email'] = $email;
        }

        if (
            $data->emailVerified
            && $email !== null
            && $user->email !== null
            && strtolower($user->email) === $email
            && $user->email_verified_at === null
        ) {
            $updates['email_verified_at'] = now();
        }

        if ($updates !== []) {
            $user->forceFill($updates)->save();
        }
    }

    private function ensureOrganizationMembership(User $user): void
    {
        if ($user->organizations()->exists()) {
            return;
        }

        if (AppMode::current()->isSelfHosted() && (bool) config('tasks.auth.auto_join_default_org', false)) {
            $defaultSlug = (string) config('tasks.default_organization_slug', 'default');
            $defaultOrg = Organization::query()->where('slug', $defaultSlug)->first();

            if ($defaultOrg !== null) {
                $this->organizations->addMember($defaultOrg, $user, OrganizationRole::Member);

                return;
            }

            $this->organizations->create($user, [
                'name' => 'Domyślna organizacja',
                'slug' => $defaultSlug,
                'is_personal' => false,
            ]);

            return;
        }

        if (! (bool) config('tasks.auth.auto_create_personal_org', true)) {
            return;
        }

        $this->organizations->create($user, [
            'name' => $user->name,
            'slug' => $this->uniqueOrganizationSlug($user->name),
            'is_personal' => true,
        ]);
    }

    private function uniqueOrganizationSlug(string $name): string
    {
        $base = Str::slug($name);
        if ($base === '') {
            $base = 'workspace';
        }

        $candidate = Str::limit($base, 48, '');
        if (! Organization::query()->where('slug', $candidate)->exists()) {
            return $candidate;
        }

        do {
            $candidate = Str::limit($base, 40, '').'-'.Str::lower(Str::random(6));
        } while (Organization::query()->where('slug', $candidate)->exists());

        return $candidate;
    }
}
