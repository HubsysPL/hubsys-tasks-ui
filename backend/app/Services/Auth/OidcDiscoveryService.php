<?php

namespace App\Services\Auth;

use App\Exceptions\AuthFlowException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

class OidcDiscoveryService
{
    /**
     * Resolve OIDC endpoints via explicit overrides or cached .well-known discovery.
     *
     * @return array{authorization_endpoint: string, token_endpoint: string, userinfo_endpoint: string, issuer: string}
     */
    public function resolveEndpoints(): array
    {
        $explicitAuthorize = trim((string) config('services.oidc.authorize_url', ''));
        $explicitToken = trim((string) config('services.oidc.token_url', ''));
        $explicitUserinfo = trim((string) config('services.oidc.userinfo_url', ''));
        $issuer = rtrim(trim((string) config('services.oidc.issuer', '')), '/');

        if ($explicitAuthorize !== '' && $explicitToken !== '' && $explicitUserinfo !== '') {
            return [
                'authorization_endpoint' => $explicitAuthorize,
                'token_endpoint' => $explicitToken,
                'userinfo_endpoint' => $explicitUserinfo,
                'issuer' => $issuer,
            ];
        }

        if ($issuer === '') {
            throw new AuthFlowException(
                'oidc_not_configured',
                'Skonfiguruj OIDC_ISSUER lub jawne adresy OIDC_AUTHORIZE_URL, OIDC_TOKEN_URL i OIDC_USERINFO_URL.',
                503,
            );
        }

        $discovered = $this->discover($issuer);

        $endpoints = [
            'authorization_endpoint' => $explicitAuthorize !== '' ? $explicitAuthorize : (string) ($discovered['authorization_endpoint'] ?? ''),
            'token_endpoint' => $explicitToken !== '' ? $explicitToken : (string) ($discovered['token_endpoint'] ?? ''),
            'userinfo_endpoint' => $explicitUserinfo !== '' ? $explicitUserinfo : (string) ($discovered['userinfo_endpoint'] ?? ''),
            'issuer' => (string) ($discovered['issuer'] ?? $issuer),
        ];

        if (
            $endpoints['authorization_endpoint'] === ''
            || $endpoints['token_endpoint'] === ''
            || $endpoints['userinfo_endpoint'] === ''
        ) {
            throw new AuthFlowException(
                'oidc_discovery_incomplete',
                'Dokument OpenID Connect Discovery nie zawiera wymaganych adresów endpointów.',
                502,
            );
        }

        return $endpoints;
    }

    /**
     * @return array<string, mixed>
     */
    private function discover(string $issuer): array
    {
        $ttl = max(60, (int) config('services.oidc.discovery_cache_ttl', 3600));
        $cacheKey = 'tasks:oidc:discovery:'.sha1($issuer);

        return Cache::remember($cacheKey, $ttl, function () use ($issuer): array {
            $url = $issuer.'/.well-known/openid-configuration';
            $verifySsl = (bool) config('services.oidc.verify_ssl', true);

            $response = Http::withOptions(['verify' => $verifySsl])
                ->acceptJson()
                ->timeout(10)
                ->get($url);

            if (! $response->successful()) {
                throw new AuthFlowException(
                    'oidc_discovery_failed',
                    'Nie udało się pobrać konfiguracji OpenID Connect z dostawcy tożsamości.',
                    502,
                );
            }

            $payload = $response->json();

            return is_array($payload) ? $payload : [];
        });
    }
}
