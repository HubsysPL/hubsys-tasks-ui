<?php

namespace App\Enums;

enum AppMode: string
{
    case SelfHosted = 'selfhosted';
    case Saas = 'saas';

    public static function current(): self
    {
        return self::tryFrom(strtolower((string) config('tasks.mode', self::SelfHosted->value)))
            ?? self::SelfHosted;
    }

    public function isSaas(): bool
    {
        return $this === self::Saas;
    }

    public function isSelfHosted(): bool
    {
        return $this === self::SelfHosted;
    }
}
