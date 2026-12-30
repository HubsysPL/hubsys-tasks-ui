<?php

namespace App\Services;

use App\Models\Attachment;
use App\Models\Task;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

class AttachmentService
{
    public function __construct(
        private readonly TenantContext $tenant,
        private readonly AuditService $audit,
    ) {}

    public function upload(Task $task, UploadedFile $file): Attachment
    {
        $disk = (string) config('tasks.attachments.disk', 'local');
        $directory = sprintf('attachments/%s/%s', $task->organization_id, $task->id);
        $storedName = Str::uuid().'_'.Str::slug(pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME));
        $ext = $file->getClientOriginalExtension();
        $filename = $ext !== '' ? "{$storedName}.{$ext}" : $storedName;

        $path = $file->storeAs($directory, $filename, $disk);

        if (! is_string($path) || $path === '') {
            throw new RuntimeException("Failed to store attachment on disk [{$disk}].");
        }

        $attachment = $task->attachments()->create([
            'organization_id' => $task->organization_id,
            'uploaded_by_user_id' => $this->tenant->user()?->id,
            'uploaded_by' => $this->tenant->actorName(),
            'filename' => $file->getClientOriginalName(),
            'disk' => $disk,
            'storage_path' => $path,
            'mime_type' => $file->getMimeType() ?? 'application/octet-stream',
            'size_bytes' => $file->getSize() ?? 0,
        ]);

        $this->audit->record('attachment.uploaded', 'attachment', $attachment->id, null, [
            'task_id' => $task->id,
            'filename' => $attachment->filename,
        ]);

        return $attachment;
    }

    public function delete(Attachment $attachment): void
    {
        $id = $attachment->id;
        Storage::disk($attachment->disk)->delete($attachment->storage_path);
        $attachment->delete();

        $this->audit->record('attachment.deleted', 'attachment', $id);
    }
}
