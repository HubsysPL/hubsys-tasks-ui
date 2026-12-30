<?php

namespace App\Services\Auth\Providers;

use GuzzleHttp\Client;
use GuzzleHttp\RequestOptions;
use Laravel\Socialite\Two\AbstractProvider;
use Laravel\Socialite\Two\ProviderInterface;
use Laravel\Socialite\Two\User;

class WdoProvider extends AbstractProvider implements ProviderInterface
{
    protected $scopeSeparator = ' ';

    protected function getAuthUrl($state): string
    {
        return $this->buildAuthUrlFromBase($this->publicBaseUrl().'/oauth/authorize', $state);
    }

    protected function getTokenUrl(): string
    {
        return $this->internalBaseUrl().'/oauth/token';
    }

    /**
     * @return array<string, mixed>
     */
    protected function getUserByToken($token): array
    {
        $endpoint = '/'.ltrim((string) config('services.wdo.user_endpoint', '/api/v1/user'), '/');

        $response = $this->getHttpClient()->get($this->internalBaseUrl().$endpoint, [
            RequestOptions::HEADERS => [
                'Authorization' => 'Bearer '.$token,
                'Accept' => 'application/json',
            ],
        ]);

        $decoded = json_decode((string) $response->getBody(), true);

        if (is_array($decoded) && isset($decoded['data']) && is_array($decoded['data'])) {
            return $decoded['data'];
        }

        return is_array($decoded) ? $decoded : [];
    }

    protected function mapUserToObject(array $user): User
    {
        $data = isset($user['data']) && is_array($user['data']) ? $user['data'] : $user;

        $fullName = trim((string) (
            $data['name']
            ?? $data['display_name']
            ?? trim(($data['first_name'] ?? '').' '.($data['last_name'] ?? ''))
        ));

        $avatar = $data['avatar']
            ?? $data['avatar_url']
            ?? $data['profile_photo_url']
            ?? (isset($data['profile_photo_path'])
                ? $this->publicBaseUrl().'/storage/'.ltrim((string) $data['profile_photo_path'], '/')
                : null);

        return (new User)->setRaw($data)->map([
            'id' => isset($data['id']) ? (string) $data['id'] : null,
            'nickname' => $data['nickname'] ?? $data['first_name'] ?? $fullName,
            'name' => $fullName !== '' ? $fullName : ($data['email'] ?? 'Użytkownik WDO'),
            'email' => $data['email'] ?? null,
            'avatar' => $avatar,
        ]);
    }

    protected function getHttpClient(): Client
    {
        if ($this->httpClient === null) {
            $options = $this->guzzle;
            $options['verify'] = (bool) config('services.wdo.verify_ssl', true);
            $options['timeout'] = $options['timeout'] ?? 10;

            $this->httpClient = new Client($options);
        }

        return $this->httpClient;
    }

    private function publicBaseUrl(): string
    {
        return rtrim((string) config('services.wdo.base_uri', 'https://wdo.hubsys.pl'), '/');
    }

    private function internalBaseUrl(): string
    {
        return rtrim((string) config('services.wdo.internal_url', $this->publicBaseUrl()), '/');
    }
}
