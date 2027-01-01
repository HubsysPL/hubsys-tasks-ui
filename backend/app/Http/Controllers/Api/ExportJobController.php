<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreExportJobRequest;
use App\Http\Resources\ExportJobResource;
use App\Models\ExportJob;
use App\Models\Task;
use App\Services\TenantContext;
use App\Services\WorkspaceExportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ExportJobController extends Controller
{
    public function __construct(
        private readonly WorkspaceExportService $exports,
        private readonly TenantContext $tenant,
    ) {}

    public function index(): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('viewAny', Task::class);

        $items = ExportJob::query()
            ->with('project')
            ->latest()
            ->limit(50)
            ->get();

        return response()->json([
            'data' => ExportJobResource::collection($items)->resolve(),
        ]);
    }

    public function store(StoreExportJobRequest $request): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('viewAny', Task::class);

        $exportJob = $this->exports->queueExport($request->validated());

        return response()->json([
            'data' => ExportJobResource::make($exportJob)->resolve(),
        ], 202);
    }

    public function show(ExportJob $exportJob): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('viewAny', Task::class);

        if (! $exportJob->belongsToOrganization($this->tenant->organizationId())) {
            abort(404);
        }

        $exportJob->load('project');

        return response()->json([
            'data' => ExportJobResource::make($exportJob)->resolve(),
        ]);
    }

    public function download(ExportJob $exportJob): StreamedResponse|JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('viewAny', Task::class);

        if (! $exportJob->belongsToOrganization($this->tenant->organizationId())) {
            abort(404);
        }

        if (! $exportJob->isDownloadable()) {
            return response()->json([
                'error' => 'export_not_ready',
                'message' => 'Eksport nie jest jeszcze gotowy lub wygasł.',
            ], 409);
        }

        $disk = Storage::disk($exportJob->disk);
        if (! $disk->exists((string) $exportJob->storage_path)) {
            return response()->json([
                'error' => 'export_file_missing',
                'message' => 'Plik eksportu nie jest już dostępny.',
            ], 410);
        }

        $mimeType = $exportJob->format === ExportJob::FORMAT_TAR_GZ
            ? 'application/gzip'
            : 'application/zip';

        return $disk->download(
            (string) $exportJob->storage_path,
            $exportJob->filename ?: basename((string) $exportJob->storage_path),
            ['Content-Type' => $mimeType],
        );
    }
}
