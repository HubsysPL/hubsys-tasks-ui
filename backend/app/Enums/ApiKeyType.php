<?php

namespace App\Enums;

enum ApiKeyType: string
{
    case Agent = 'agent';
    case Pat = 'pat';
}
