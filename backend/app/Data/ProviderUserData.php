<?php

namespace App\Data;

use App\Enums\AuthProvider;

final readonly class ProviderUserData
{
    /**
     * @param  array<string, mixed>  $meta
     */
    public function __construct(
        public AuthProvider $provider,
        public string $providerUserId,
        public string $name,
        public ?string $email = null,
        public bool $emailVerified = false,
        public ?string $hid = null,
        public ?string $avatarUrl = null,
        public array $meta = [],
    ) {}

    public function normalizedEmail(): ?string
    {
        if ($this->email === null) {
            return null;
        }

        $normalized = strtolower(trim($this->email));

        return $normalized !== '' ? $normalized : null;
    }

    public function normalizedHid(): ?string
    {
        if ($this->hid === null) {
            return null;
        }

        $normalized = trim($this->hid);

        return $normalized !== '' ? $normalized : null;
    }
}
