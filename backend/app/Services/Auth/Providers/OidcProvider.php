<?php

namespace App\Services\Auth\Providers;

use App\Services\Auth\OidcDiscoveryService;
use GuzzleHttp\Client;
use GuzzleHttp\RequestOptions;
use Laravel\Socialite\Two\AbstractProvider;
use Laravel\Socialite\Two\ProviderInterface;
use Laravel\Socialite\Two\User;

class OidcProvider extends AbstractProvider implements ProviderInterface
{
    protected $scopeSeparator = ' ';

    protected $scopes = ['openid', 'profile', 'email'];

    protected function getAuthUrl($state): string
    {
        $endpoints = app(OidcDiscoveryService::class)->resolveEndpoints();

        return $this->buildAuthUrlFromBase($endpoints['authorization_endpoint'], $state);
    }

    protected function getTokenUrl(): string
    {
        $endpoints = app(OidcDiscoveryService::class)->resolveEndpoints();

        return $endpoints['token_endpoint'];
    }

    /**
     * @return array<string, mixed>
     */
    protected function getUserByToken($token): array
    {
        $endpoints = app(OidcDiscoveryService::class)->resolveEndpoints();

        $response = $this->getHttpClient()->get($endpoints['userinfo_endpoint'], [
            RequestOptions::HEADERS => [
                'Authorization' => 'Bearer '.$token,
                'Accept' => 'application/json',
            ],
        ]);

        $decoded = json_decode((string) $response->getBody(), true);

        if (! is_array($decoded)) {
            return [];
        }

        if ($endpoints['issuer'] !== '' && ! isset($decoded['iss'])) {
            $decoded['iss'] = $endpoints['issuer'];
        }

        return $decoded;
    }

    protected function mapUserToObject(array $user): User
    {
        $fullName = trim((string) (
            $user['name']
            ?? trim(($user['given_name'] ?? '').' '.($user['family_name'] ?? ''))
        ));

        $nickname = (string) ($user['preferred_username'] ?? $user['nickname'] ?? $fullName);
        $email = isset($user['email']) ? (string) $user['email'] : null;

        return (new User)->setRaw($user)->map([
            'id' => isset($user['sub']) ? (string) $user['sub'] : (isset($user['id']) ? (string) $user['id'] : null),
            'nickname' => $nickname,
            'name' => $fullName !== '' ? $fullName : ($nickname !== '' ? $nickname : ($email ?? 'Użytkownik OIDC')),
            'email' => $email,
            'avatar' => $user['picture'] ?? $user['avatar_url'] ?? null,
        ]);
    }

    protected function getHttpClient(): Client
    {
        if ($this->httpClient === null) {
            $options = $this->guzzle;
            $options['verify'] = (bool) config('services.oidc.verify_ssl', true);
            $options['timeout'] = $options['timeout'] ?? 10;

            $this->httpClient = new Client($options);
        }

        return $this->httpClient;
    }
}
