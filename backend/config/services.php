<?php

return [

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'wdo' => [
        'client_id' => env('WDO_CLIENT_ID'),
        'client_secret' => env('WDO_CLIENT_SECRET'),
        'redirect' => env('WDO_REDIRECT_URI'),
        'base_uri' => rtrim((string) env('WDO_BASE_URI', 'https://wdo.hubsys.pl'), '/'),
        'internal_url' => rtrim((string) env('WDO_INTERNAL_URL', env('WDO_BASE_URI', 'https://wdo.hubsys.pl')), '/'),
        'user_endpoint' => env('WDO_USER_ENDPOINT', '/api/v1/user'),
        'scopes' => array_values(array_filter(preg_split('/[\s,]+/', (string) env('WDO_SCOPES', 'profile.read hids.read')) ?: [])),
        'use_pkce' => (bool) env('WDO_USE_PKCE', false),
        'verify_ssl' => filter_var(env('WDO_VERIFY_SSL', true), FILTER_VALIDATE_BOOLEAN),
    ],

    'hns' => [
        'url' => rtrim((string) env('HNS_BASE_URL', env('HNS_URL', '')), '/'),
        'key' => (string) env('HNS_API_KEY', ''),
        'brand' => (string) env('HNS_BRAND', 'hubsys'),
        'timeout' => (int) env('HNS_TIMEOUT', 4),
    ],

    'oidc' => [
        'label' => env('OIDC_LABEL', 'SSO (OIDC)'),
        'client_id' => env('OIDC_CLIENT_ID'),
        'client_secret' => env('OIDC_CLIENT_SECRET'),
        'redirect' => env('OIDC_REDIRECT_URI'),
        'issuer' => rtrim((string) env('OIDC_ISSUER', ''), '/'),
        'authorize_url' => env('OIDC_AUTHORIZE_URL'),
        'token_url' => env('OIDC_TOKEN_URL'),
        'userinfo_url' => env('OIDC_USERINFO_URL'),
        'scopes' => array_values(array_filter(preg_split('/[\s,]+/', (string) env('OIDC_SCOPES', 'openid profile email')) ?: [])),
        'use_pkce' => filter_var(env('OIDC_USE_PKCE', true), FILTER_VALIDATE_BOOLEAN),
        'verify_ssl' => filter_var(env('OIDC_VERIFY_SSL', true), FILTER_VALIDATE_BOOLEAN),
        'discovery_cache_ttl' => (int) env('OIDC_DISCOVERY_CACHE_TTL', 3600),
    ],

    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
        'client_secret' => env('GOOGLE_CLIENT_SECRET'),
        'redirect' => env('GOOGLE_REDIRECT_URI'),
    ],

    'github' => [
        'client_id' => env('GITHUB_CLIENT_ID'),
        'client_secret' => env('GITHUB_CLIENT_SECRET'),
        'redirect' => env('GITHUB_REDIRECT_URI'),
    ],

    'facebook' => [
        'client_id' => env('FACEBOOK_CLIENT_ID'),
        'client_secret' => env('FACEBOOK_CLIENT_SECRET'),
        'redirect' => env('FACEBOOK_REDIRECT_URI'),
    ],

];
