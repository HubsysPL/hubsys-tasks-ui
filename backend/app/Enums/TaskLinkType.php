<?php

namespace App\Enums;

enum TaskLinkType: string
{
    case Blocks = 'blocks';
    case BlockedBy = 'blocked_by';
    case RelatesTo = 'relates_to';
    case Duplicates = 'duplicates';
}
