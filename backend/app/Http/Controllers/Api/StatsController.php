<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\StatsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StatsController extends Controller
{
    public function __construct(private readonly StatsService $stats) {}

    public function __invoke(Request $request): JsonResponse
    {
        $project = $request->query('project');

        return response()->json([
            'data' => $this->stats->summary(is_string($project) ? $project : null),
        ]);
    }
}
