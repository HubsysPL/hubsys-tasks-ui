<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\StatsService;
use Illuminate\Http\JsonResponse;

class StatsController extends Controller
{
    public function __construct(private readonly StatsService $stats) {}

    public function __invoke(): JsonResponse
    {
        return response()->json([
            'data' => $this->stats->summary(),
        ]);
    }
}
