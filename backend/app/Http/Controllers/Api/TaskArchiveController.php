<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\TaskArchiveBatchResource;
use App\Models\Task;
use App\Models\TaskArchiveBatch;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class TaskArchiveController extends Controller
{
    public function __construct(private readonly TenantContext $tenant) {}

    public function index(): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('viewAny', Task::class);

        $batches = TaskArchiveBatch::query()
            ->latest('exported_at')
            ->limit(100)
            ->get();

        return response()->json([
            'data' => TaskArchiveBatchResource::collection($batches)->resolve(),
        ]);
    }

    public function download(TaskArchiveBatch $archiveBatch): StreamedResponse|JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('viewAny', Task::class);

        if (! $archiveBatch->belongsToOrganization($this->tenant->organizationId())) {
            abort(404);
        }

        if ($archiveBatch->isPurged() || ! Storage::disk($archiveBatch->disk)->exists($archiveBatch->storage_path)) {
            return response()->json([
                'error' => 'archive_purged',
                'message' => 'Paczka archiwalna została już usunięta po upływie okresu retencji.',
            ], 410);
        }

        return Storage::disk($archiveBatch->disk)->download(
            $archiveBatch->storage_path,
            basename($archiveBatch->storage_path),
            ['Content-Type' => 'application/json; charset=utf-8'],
        );
    }
}
