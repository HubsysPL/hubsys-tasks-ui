<?php

namespace App\Services;

use App\Jobs\GenerateWorkspaceExportJob;
use App\Models\ExportJob;
use App\Models\Organization;
use App\Models\Project;
use App\Models\Task;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Phar;
use PharData;
use RuntimeException;
use Throwable;
use ZipArchive;

class WorkspaceExportService
{
    public function __construct(
        private readonly TenantContext $tenant,
        private readonly AuditService $audit,
        private readonly TaskArchiveService $archiveService,
    ) {}

    /**
     * Rejestruje zlecenie eksportu i wrzuca job na kolejkę (bez synchronicznego wykonania).
     *
     * @param  array<string, mixed>  $data
     */
    public function queueExport(array $data): ExportJob
    {
        $organizationId = $this->tenant->organizationId();
        if ($organizationId === null) {
            throw ValidationException::withMessages(['organization' => 'Brak aktywnej organizacji.']);
        }

        $scope = (string) ($data['scope'] ?? ExportJob::SCOPE_ORGANIZATION);
        $format = (string) ($data['format'] ?? ExportJob::FORMAT_ZIP);
        $project = null;

        if (! empty($data['project'])) {
            $project = (new Project)->resolveRouteBinding((string) $data['project']);
            if ($project === null) {
                throw ValidationException::withMessages(['project' => 'Nie znaleziono wskazanego projektu w tej organizacji.']);
            }
        } elseif ($scope === ExportJob::SCOPE_PROJECT) {
            throw ValidationException::withMessages(['project' => 'Dla zakresu project należy wskazać slug lub UUID projektu.']);
        }

        $filters = array_filter([
            'include_archived' => (bool) ($data['include_archived'] ?? true),
            'status' => isset($data['status']) ? strtoupper((string) $data['status']) : null,
            'task_keys' => ! empty($data['task_keys']) && is_array($data['task_keys'])
                ? array_values(array_unique(array_map(fn ($k) => strtoupper(trim((string) $k)), $data['task_keys'])))
                : null,
        ], fn ($v) => $v !== null);

        $exportJob = ExportJob::query()->create([
            'organization_id' => $organizationId,
            'project_id' => $project?->id,
            'requested_by_user_id' => $this->tenant->user()?->id,
            'requested_by_name' => $this->tenant->actorName(),
            'scope' => $scope,
            'format' => $format,
            'filters' => $filters,
            'status' => ExportJob::STATUS_PENDING,
            'disk' => (string) config('tasks.exports.disk', 'local'),
        ]);

        GenerateWorkspaceExportJob::dispatch($exportJob->id)
            ->onQueue((string) config('tasks.exports.queue', 'default'));

        $this->audit->record('export.queued', 'export_job', $exportJob->id, null, [
            'scope' => $scope,
            'format' => $format,
            'project_id' => $project?->id,
        ]);

        $exportJob->load('project');

        return $exportJob;
    }

    /**
     * Buduje archiwum .zip lub .tar.gz w workerze kolejki i zapisuje je na dysku eksportów.
     */
    public function process(ExportJob $exportJob): ExportJob
    {
        $exportJob->update([
            'status' => ExportJob::STATUS_PROCESSING,
            'error_message' => null,
        ]);

        $tempDir = sys_get_temp_dir().'/hubsys-export-'.Str::uuid();

        try {
            $organization = Organization::query()->findOrFail($exportJob->organization_id);
            $filters = is_array($exportJob->filters) ? $exportJob->filters : [];
            $includeArchived = (bool) ($filters['include_archived'] ?? true);

            $projectsQuery = Project::withoutGlobalScopes()
                ->where('organization_id', $organization->id)
                ->with('defaultAssignee:id,name,email')
                ->orderBy('sort_order')
                ->orderBy('name');

            if ($exportJob->project_id !== null) {
                $projectsQuery->where('id', $exportJob->project_id);
            }

            $projects = $projectsQuery->get();

            $tasksQuery = Task::withoutGlobalScopes()
                ->where('organization_id', $organization->id)
                ->with([
                    'project' => fn ($q) => $q->withoutGlobalScopes(),
                    'parent' => fn ($q) => $q->withoutGlobalScopes()->select(['id', 'key', 'title']),
                    'creator:id,name,email',
                    'archivedBy:id,name,email',
                    'assignees:id,name,email',
                    'notes' => fn ($q) => $q->withoutGlobalScopes()->oldest(),
                    'linksOut' => fn ($q) => $q->withoutGlobalScopes()->with(['targetTask' => fn ($tq) => $tq->withoutGlobalScopes()->select(['id', 'key', 'title', 'status'])]),
                    'linksIn' => fn ($q) => $q->withoutGlobalScopes()->with(['sourceTask' => fn ($sq) => $sq->withoutGlobalScopes()->select(['id', 'key', 'title', 'status'])]),
                    'timeEntries' => fn ($q) => $q->withoutGlobalScopes()->latest('started_at'),
                    'attachments' => fn ($q) => $q->withoutGlobalScopes()->latest(),
                ])
                ->orderBy('created_at');

            if ($exportJob->project_id !== null) {
                $tasksQuery->where('project_id', $exportJob->project_id);
            }

            if (! $includeArchived) {
                $tasksQuery->whereNull('archived_at');
            }

            if (! empty($filters['status'])) {
                $tasksQuery->where('status', strtoupper((string) $filters['status']));
            }

            if (! empty($filters['task_keys']) && is_array($filters['task_keys'])) {
                $tasksQuery->whereIn('key', $filters['task_keys']);
            }

            $tasks = $tasksQuery->get();
            $serializedTasks = $tasks->map(fn (Task $t) => $this->archiveService->serializeTaskForArchive($t))->values()->all();

            $serializedProjects = $projects->map(fn (Project $p) => [
                'id' => $p->id,
                'slug' => $p->slug,
                'name' => $p->name,
                'prefix' => $p->prefix,
                'color' => $p->color,
                'status' => $p->status?->value ?? (string) $p->status,
                'is_active' => (bool) $p->is_active,
                'description' => $p->description,
                'default_assignee' => $p->defaultAssignee ? [
                    'id' => $p->defaultAssignee->id,
                    'name' => $p->defaultAssignee->name,
                    'email' => $p->defaultAssignee->email,
                ] : null,
                'repository_url' => $p->repository_url,
                'sprint_deadline' => $p->sprint_deadline?->toIso8601String(),
                'created_at' => $p->created_at?->toIso8601String(),
            ])->values()->all();

            $generatedAt = now();
            $files = [
                'manifest.json' => $this->encodeJson([
                    'schema_version' => '1.0',
                    'export_job_id' => $exportJob->id,
                    'organization_id' => $organization->id,
                    'organization_slug' => $organization->slug,
                    'scope' => $exportJob->scope,
                    'format' => $exportJob->format,
                    'filters' => $filters,
                    'project_count' => count($serializedProjects),
                    'task_count' => count($serializedTasks),
                    'generated_at' => $generatedAt->toIso8601String(),
                ]),
                'organization.json' => $this->encodeJson([
                    'id' => $organization->id,
                    'slug' => $organization->slug,
                    'name' => $organization->name,
                ]),
                'projects.json' => $this->encodeJson($serializedProjects),
                'tasks.json' => $this->encodeJson($serializedTasks),
            ];

            // Osobna struktura tablic Kanban per projekt (boards/{slug}.json)
            $tasksByProject = $tasks->groupBy('project_id');
            foreach ($projects as $project) {
                $projectTasks = $tasksByProject->get($project->id, collect());
                $columns = [
                    'TODO' => [],
                    'IN_PROGRESS' => [],
                    'REVIEW' => [],
                    'BLOCKED' => [],
                    'DONE' => [],
                    'ARCHIVED' => [],
                ];

                foreach ($projectTasks as $task) {
                    $serialized = $this->archiveService->serializeTaskForArchive($task);
                    if ($task->isArchived()) {
                        $columns['ARCHIVED'][] = $serialized;
                    } else {
                        $statusKey = (string) ($serialized['status'] ?? 'TODO');
                        $columns[$statusKey][] = $serialized;
                    }
                }

                $files["boards/{$project->slug}.json"] = $this->encodeJson([
                    'project' => $project->only(['id', 'slug', 'name', 'prefix']),
                    'columns' => $columns,
                ]);
            }

            if (! is_dir($tempDir) && ! mkdir($tempDir, 0755, true)) {
                throw new RuntimeException("Nie udało się utworzyć katalogu tymczasowego [{$tempDir}].");
            }

            $archiveFile = $exportJob->format === ExportJob::FORMAT_TAR_GZ
                ? $this->buildTarGzArchive($tempDir, $files)
                : $this->buildZipArchive($tempDir, $files);

            $extension = $exportJob->format === ExportJob::FORMAT_TAR_GZ ? 'tar.gz' : 'zip';
            $slugPart = $projects->count() === 1 && $exportJob->project_id !== null
                ? $projects->first()->slug
                : $organization->slug;
            $filename = sprintf('hubsys-tasks-%s-%s.%s', Str::slug($slugPart), $generatedAt->format('Ymd-His'), $extension);
            $storagePath = sprintf('exports/%s/%s.%s', $organization->id, $exportJob->id, $extension);
            $disk = $exportJob->disk ?: (string) config('tasks.exports.disk', 'local');

            $contents = file_get_contents($archiveFile);
            if ($contents === false) {
                throw new RuntimeException('Nie udało się odczytać wygenerowanego archiwum eksportu.');
            }

            $stored = Storage::disk($disk)->put($storagePath, $contents);
            if (! $stored) {
                throw new RuntimeException("Nie udało się zapisać archiwum eksportu na dysku [{$disk}].");
            }

            $ttlHours = max(1, (int) config('tasks.exports.ttl_hours', 24));

            $exportJob->update([
                'status' => ExportJob::STATUS_COMPLETED,
                'disk' => $disk,
                'storage_path' => $storagePath,
                'filename' => $filename,
                'size_bytes' => strlen($contents),
                'task_count' => count($serializedTasks),
                'completed_at' => $generatedAt,
                'expires_at' => $generatedAt->copy()->addHours($ttlHours),
            ]);

            return $exportJob->fresh(['project']);
        } catch (Throwable $e) {
            $exportJob->update([
                'status' => ExportJob::STATUS_FAILED,
                'error_message' => $e->getMessage(),
            ]);

            throw $e;
        } finally {
            $this->cleanupDirectory($tempDir);
        }
    }

    /**
     * @param  array<string, string>  $files
     */
    private function buildZipArchive(string $tempDir, array $files): string
    {
        $zipPath = $tempDir.'/export.zip';
        $zip = new ZipArchive;

        if ($zip->open($zipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            throw new RuntimeException('Nie udało się utworzyć archiwum ZIP.');
        }

        foreach ($files as $relativePath => $content) {
            $zip->addFromString($relativePath, $content);
        }

        $zip->close();

        return $zipPath;
    }

    /**
     * @param  array<string, string>  $files
     */
    private function buildTarGzArchive(string $tempDir, array $files): string
    {
        $tarPath = $tempDir.'/export.tar';
        $phar = new PharData($tarPath);

        foreach ($files as $relativePath => $content) {
            $phar->addFromString($relativePath, $content);
        }

        $phar->compress(Phar::GZ);
        unset($phar);

        $gzPath = $tarPath.'.gz';
        if (! is_file($gzPath)) {
            throw new RuntimeException('Nie udało się skompresować archiwum tar.gz.');
        }

        return $gzPath;
    }

    private function encodeJson(mixed $data): string
    {
        return json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR);
    }

    private function cleanupDirectory(string $dir): void
    {
        if (! is_dir($dir)) {
            return;
        }

        $items = scandir($dir) ?: [];
        foreach ($items as $item) {
            if ($item === '.' || $item === '..') {
                continue;
            }
            $path = $dir.'/'.$item;
            if (is_dir($path)) {
                $this->cleanupDirectory($path);
            } else {
                @unlink($path);
            }
        }

        @rmdir($dir);
    }
}
