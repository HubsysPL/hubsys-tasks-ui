<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

class HealthController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json([
            'ok' => true,
            'mode' => config('tasks.mode'),
            'version' => (string) config('tasks.version', '2.0.0'),
        ])->header('Cache-Control', 'no-store');
    }
}
