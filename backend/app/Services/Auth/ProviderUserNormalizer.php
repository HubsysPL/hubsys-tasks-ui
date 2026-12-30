<?php

namespace App\Services\Auth;

use App\Data\ProviderUserData;
use App\Enums\AuthProvider;
use App\Exceptions\AuthFlowException;
use Laravel\Socialite\Contracts\User as SocialiteUser;

class ProviderUserNormalizer
{
    private const array BLOCKED_META_KEYS = [
        'access_token',
        'refresh_token',
        'id_token',
        'token',
        'password',
        'secret',
        'client_secret',
    ];

    public function normalize(AuthProvider $provider, SocialiteUser $socialiteUser): ProviderUserData
    {
        $raw = method_exists($socialiteUser, 'getRaw') ? $socialiteUser->getRaw() : [];
        $raw = is_array($raw) ? $raw : [];

        $providerUserId = trim((string) ($socialiteUser->getId() ?? $raw['sub'] ?? $raw['id'] ?? ''));

        if ($providerUserId === '') {
            throw new AuthFlowException(
                'invalid_provider_profile',
                'Dostawca tożsamości nie zwrócił identyfikatora użytkownika.',
                502,
            );
        }

        $email = $socialiteUser->getEmail() ?? ($raw['email'] ?? null);
        $email = is_string($email) && trim($email) !== '' ? strtolower(trim($email)) : null;

        $name = trim((string) ($socialiteUser->getName() ?: $socialiteUser->getNickname() ?: $email ?: 'Użytkownik'));
        $avatar = $socialiteUser->getAvatar();
        $avatar = is_string($avatar) && trim($avatar) !== '' ? trim($avatar) : null;

        $hid = $provider === AuthProvider::Wdo ? $this->extractHid($raw) : null;
        $emailVerified = $this->resolveEmailVerified($provider, $email, $raw);

        return new ProviderUserData(
            provider: $provider,
            providerUserId: $providerUserId,
            name: $name,
            email: $email,
            emailVerified: $emailVerified,
            hid: $hid,
            avatarUrl: $avatar,
            meta: $this->extractSafeMeta($provider, $raw),
        );
    }

    /**
     * @param  array<string, mixed>  $raw
     */
    private function extractHid(array $raw): ?string
    {
        $hid = $raw['hid'] ?? $raw['hid_number'] ?? null;

        if (is_array($hid)) {
            $hid = $hid['number'] ?? $hid['value'] ?? null;
        }

        if (! is_scalar($hid)) {
            return null;
        }

        $normalized = trim((string) $hid);

        return $normalized !== '' ? $normalized : null;
    }

    /**
     * @param  array<string, mixed>  $raw
     */
    private function resolveEmailVerified(AuthProvider $provider, ?string $email, array $raw): bool
    {
        if ($email === null) {
            return false;
        }

        return match ($provider) {
            AuthProvider::Wdo => $this->resolveWdoEmailVerified($raw),
            AuthProvider::Oidc => (bool) ($raw['email_verified'] ?? false),
            AuthProvider::Google => (bool) ($raw['verified_email'] ?? $raw['email_verified'] ?? false),
            AuthProvider::Github => array_key_exists('email_verified', $raw)
                ? (bool) $raw['email_verified']
                : true,
            AuthProvider::Facebook => (bool) ($raw['email_verified'] ?? false),
        };
    }

    /**
     * @param  array<string, mixed>  $raw
     */
    private function resolveWdoEmailVerified(array $raw): bool
    {
        if (array_key_exists('email_verified', $raw)) {
            return (bool) $raw['email_verified'];
        }

        if (array_key_exists('email_verified_at', $raw)) {
            return ! empty($raw['email_verified_at']);
        }

        if (array_key_exists('wdo_verified_at', $raw)) {
            return ! empty($raw['wdo_verified_at']);
        }

        return true;
    }

    /**
     * @param  array<string, mixed>  $raw
     * @return array<string, mixed>
     */
    private function extractSafeMeta(AuthProvider $provider, array $raw): array
    {
        $allowedKeys = match ($provider) {
            AuthProvider::Wdo => ['roles', 'system_roles', 'wdo_status', 'crf_companies', 'first_name', 'last_name'],
            AuthProvider::Oidc => ['iss', 'preferred_username', 'groups', 'roles', 'locale'],
            AuthProvider::Google => ['hd', 'locale'],
            AuthProvider::Github => ['login', 'html_url', 'company'],
            AuthProvider::Facebook => ['locale'],
        };

        $meta = [];
        foreach ($allowedKeys as $key) {
            if (! array_key_exists($key, $raw)) {
                continue;
            }

            if (in_array(strtolower($key), self::BLOCKED_META_KEYS, true)) {
                continue;
            }

            $meta[$key] = $raw[$key];
        }

        return $meta;
    }
}
