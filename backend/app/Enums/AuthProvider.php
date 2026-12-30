<?php

namespace App\Enums;

enum AuthProvider: string
{
    case Wdo = 'wdo';
    case Oidc = 'oidc';
    case Google = 'google';
    case Github = 'github';
    case Facebook = 'facebook';

    public function label(): string
    {
        return match ($this) {
            self::Wdo => 'Hubsys WDO',
            self::Oidc => (string) config('services.oidc.label', 'SSO (OIDC)'),
            self::Google => 'Google',
            self::Github => 'GitHub',
            self::Facebook => 'Facebook',
        };
    }

    public function allowedIn(AppMode $mode): bool
    {
        return match ($mode) {
            AppMode::Saas => $this === self::Wdo,
            AppMode::SelfHosted => true,
        };
    }
}
