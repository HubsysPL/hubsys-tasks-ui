<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\AuditLogResource;
use App\Models\AuditLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuditLogController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $limit = min(max((int) $request->query('limit', 50), 1), 200);
        $actor = $request->query('agent');

        $logs = AuditLog::query()
            ->when(is_string($actor) && $actor !== '', fn ($q) => $q->where('actor_name', $actor))
            ->latest('created_at')
            ->limit($limit)
            ->get();

        return response()->json([
            'data' => AuditLogResource::collection($logs)->resolve(),
        ]);
    }
}
