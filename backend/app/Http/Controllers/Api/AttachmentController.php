<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreAttachmentRequest;
use App\Http\Resources\AttachmentResource;
use App\Models\Attachment;
use App\Models\Task;
use App\Services\AttachmentService;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AttachmentController extends Controller
{
    public function __construct(
        private readonly AttachmentService $attachments,
        private readonly TenantContext $tenant,
    ) {}

    public function index(Task $task): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('view', $task);

        return response()->json([
            'data' => AttachmentResource::collection($task->attachments()->get())->resolve(),
        ]);
    }

    public function store(StoreAttachmentRequest $request, Task $task): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $task);
        Gate::forUser($this->tenant->user())->authorize('create', Attachment::class);

        $attachment = $this->attachments->upload($task, $request->file('file'));

        return response()->json([
            'data' => AttachmentResource::make($attachment)->resolve(),
        ], 201);
    }

    public function download(Attachment $attachment): StreamedResponse
    {
        Gate::forUser($this->tenant->user())->authorize('view', $attachment);

        abort_unless(Storage::disk($attachment->disk)->exists($attachment->storage_path), 404);

        return Storage::disk($attachment->disk)->download(
            $attachment->storage_path,
            $attachment->filename,
        );
    }

    public function destroy(Attachment $attachment): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('delete', $attachment);

        $this->attachments->delete($attachment);

        return response()->json(['ok' => true]);
    }
}
