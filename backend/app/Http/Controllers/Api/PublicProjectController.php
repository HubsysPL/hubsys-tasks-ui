<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ProjectShare;
use App\Services\ProjectShareService;
use Illuminate\Http\JsonResponse;

class PublicProjectController extends Controller
{
    public function __construct(private readonly ProjectShareService $shares) {}

    public function show(string $token): JsonResponse
    {
        $share = ProjectShare::withoutGlobalScopes()
            ->where('token', $token)
            ->first();

        if ($share === null) {
            return response()->json([
                'error' => 'not_found',
                'message' => 'Link do podglądu projektu nie istnieje lub został usunięty.',
            ], 404);
        }

        if (! $share->isAccessible()) {
            return response()->json([
                'error' => 'expired_or_revoked',
                'message' => 'Dostęp do tego projektu wygasł lub został unieważniony.',
            ], 403);
        }

        return response()->json([
            'data' => $this->shares->publicPayload($share),
        ]);
    }
}
