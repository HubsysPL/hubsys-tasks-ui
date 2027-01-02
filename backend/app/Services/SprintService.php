<?php

namespace App\Services;

use App\Enums\SprintStatus;
use App\Enums\TaskStatus;
use App\Models\Project;
use App\Models\Sprint;
use App\Models\Task;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SprintService
{
    public function __construct(
        private readonly AuditService $audit,
    ) {}

    public function list(array $filters = []): Collection
    {
        $sprints = Sprint::query()
            ->with('project')
            ->when(! empty($filters['project']) && $filters['project'] !== 'null', function ($q) use ($filters): void {
                $project = (string) $filters['project'];
                $q->whereHas('project', fn ($pq) => $pq
                    ->where('slug', $project)
                    ->when(Str::isUuid($project), fn ($uuidQuery) => $uuidQuery->orWhere('id', $project)));
            })
            ->when(! empty($filters['status']), fn ($q) => $q->where('status', strtolower((string) $filters['status'])))
            ->orderByRaw("CASE status WHEN 'active' THEN 1 WHEN 'planned' THEN 2 ELSE 3 END")
            ->latest()
            ->get();

        return $this->hydrateMetrics($sprints);
    }

    public function show(Sprint $sprint): Sprint
    {
        $sprint->load('project');
        $this->hydrateMetrics(new Collection([$sprint]));

        return $sprint;
    }

    public function create(Project $project, array $data): Sprint
    {
        $sprint = Sprint::query()->create([
            'organization_id' => $project->organization_id,
            'project_id' => $project->id,
            'name' => trim((string) $data['name']),
            'goal' => isset($data['goal']) && trim((string) $data['goal']) !== '' ? trim((string) $data['goal']) : null,
            'status' => SprintStatus::Planned,
            'starts_at' => $data['starts_at'] ?? null,
            'ends_at' => $data['ends_at'] ?? null,
        ]);

        $sprint->load('project');
        $this->hydrateMetrics(new Collection([$sprint]));

        $this->audit->record('sprint.created', 'sprint', $sprint->id, null, [
            'name' => $sprint->name,
            'project_id' => $sprint->project_id,
            'status' => $sprint->status->value,
        ]);

        return $sprint;
    }

    public function update(Sprint $sprint, array $data): Sprint
    {
        $before = $sprint->only(['name', 'goal', 'status', 'starts_at', 'ends_at']);

        $startsAt = array_key_exists('starts_at', $data) ? $data['starts_at'] : $sprint->starts_at;
        $endsAt = array_key_exists('ends_at', $data) ? $data['ends_at'] : $sprint->ends_at;
        if ($startsAt !== null && $endsAt !== null && strtotime((string) $endsAt) < strtotime((string) $startsAt)) {
            throw ValidationException::withMessages([
                'ends_at' => 'Data zakończenia sprintu nie może być wcześniejsza niż data rozpoczęcia.',
            ]);
        }

        if (isset($data['name'])) {
            $data['name'] = trim((string) $data['name']);
        }

        if (array_key_exists('goal', $data)) {
            $data['goal'] = $data['goal'] !== null && trim((string) $data['goal']) !== '' ? trim((string) $data['goal']) : null;
        }

        if (isset($data['status'])) {
            $nextStatus = SprintStatus::from((string) $data['status']);
            if ($nextStatus === SprintStatus::Active && $sprint->status !== SprintStatus::Active) {
                return $this->start($sprint);
            }
            if ($nextStatus === SprintStatus::Completed && $sprint->status !== SprintStatus::Completed) {
                return $this->complete($sprint, 'backlog');
            }
            $data['status'] = $nextStatus;
        }

        $sprint->update($data);
        $sprint->load('project');
        $this->hydrateMetrics(new Collection([$sprint]));

        $this->audit->record('sprint.updated', 'sprint', $sprint->id, $before, [
            'name' => $sprint->name,
            'project_id' => $sprint->project_id,
            'status' => $sprint->status->value,
        ]);

        return $sprint;
    }

    public function start(Sprint $sprint): Sprint
    {
        if ($sprint->status === SprintStatus::Completed) {
            throw ValidationException::withMessages([
                'status' => 'Nie można uruchomić zakończonego sprintu.',
            ]);
        }

        $hasOtherActive = Sprint::query()
            ->where('project_id', $sprint->project_id)
            ->where('status', SprintStatus::Active->value)
            ->where('id', '!=', $sprint->id)
            ->exists();

        if ($hasOtherActive) {
            throw ValidationException::withMessages([
                'status' => 'Projekt ma już aktywny sprint. Zakończ go przed rozpoczęciem kolejnego.',
            ]);
        }

        $before = ['status' => $sprint->status->value];

        $sprint->update([
            'status' => SprintStatus::Active,
            'starts_at' => $sprint->starts_at ?? now(),
            'completed_at' => null,
        ]);

        $sprint->load('project');
        $this->hydrateMetrics(new Collection([$sprint]));

        $this->audit->record('sprint.started', 'sprint', $sprint->id, $before, [
            'name' => $sprint->name,
            'project_id' => $sprint->project_id,
            'status' => $sprint->status->value,
        ]);

        return $sprint;
    }

    public function complete(Sprint $sprint, ?string $moveIncompleteTo = 'backlog'): Sprint
    {
        if ($sprint->status === SprintStatus::Completed) {
            return $this->show($sprint);
        }

        return DB::transaction(function () use ($sprint, $moveIncompleteTo): Sprint {
            $targetSprintId = null;
            $moveTarget = $moveIncompleteTo !== null ? trim($moveIncompleteTo) : 'backlog';

            if ($moveTarget !== '' && $moveTarget !== 'backlog') {
                $targetSprint = Sprint::query()
                    ->where('id', $moveTarget)
                    ->where('project_id', $sprint->project_id)
                    ->where('status', '!=', SprintStatus::Completed->value)
                    ->where('id', '!=', $sprint->id)
                    ->first();

                if ($targetSprint === null) {
                    throw ValidationException::withMessages([
                        'move_incomplete_to' => 'Docelowy sprint nie istnieje lub należy do innego projektu.',
                    ]);
                }

                $targetSprintId = $targetSprint->id;
            }

            $movedCount = Task::query()
                ->notArchived()
                ->where('sprint_id', $sprint->id)
                ->where('status', '!=', TaskStatus::Done->value)
                ->update(['sprint_id' => $targetSprintId]);

            $before = ['status' => $sprint->status->value];

            $sprint->update([
                'status' => SprintStatus::Completed,
                'completed_at' => now(),
                'ends_at' => $sprint->ends_at ?? now(),
            ]);

            $sprint->load('project');
            $this->hydrateMetrics(new Collection([$sprint]));

            $this->audit->record('sprint.completed', 'sprint', $sprint->id, $before, [
                'name' => $sprint->name,
                'project_id' => $sprint->project_id,
                'status' => $sprint->status->value,
                'moved_incomplete_count' => $movedCount,
                'moved_to' => $targetSprintId ?? 'backlog',
            ]);

            return $sprint;
        });
    }

    public function delete(Sprint $sprint): void
    {
        DB::transaction(function () use ($sprint): void {
            $snapshot = [
                'name' => $sprint->name,
                'project_id' => $sprint->project_id,
                'status' => $sprint->status->value,
            ];
            $id = $sprint->id;

            Task::query()
                ->where('sprint_id', $sprint->id)
                ->update(['sprint_id' => null]);

            $sprint->delete();

            $this->audit->record('sprint.deleted', 'sprint', $id, $snapshot);
        });
    }

    /**
     * Hydrates task counts and estimate totals for a collection of sprints in a single aggregate query.
     */
    public function hydrateMetrics(Collection $sprints): Collection
    {
        if ($sprints->isEmpty()) {
            return $sprints;
        }

        $sprintIds = $sprints->pluck('id')->all();

        $rows = Task::query()
            ->notArchived()
            ->whereIn('sprint_id', $sprintIds)
            ->selectRaw('sprint_id, status, COUNT(*) as task_count, COALESCE(SUM(estimate_min), 0) as est_sum')
            ->groupBy('sprint_id', 'status')
            ->get();

        $bySprint = [];
        foreach ($rows as $row) {
            $sid = (string) $row->sprint_id;
            $statusValue = $row->status instanceof TaskStatus ? $row->status->value : (string) $row->status;
            $count = (int) $row->task_count;
            $est = (int) $row->est_sum;

            if (! isset($bySprint[$sid])) {
                $bySprint[$sid] = [
                    'counts' => [
                        'total' => 0,
                        'todo' => 0,
                        'in_progress' => 0,
                        'review' => 0,
                        'blocked' => 0,
                        'done' => 0,
                    ],
                    'estimate_min' => 0,
                    'done_estimate_min' => 0,
                ];
            }

            $bySprint[$sid]['counts']['total'] += $count;
            $bySprint[$sid]['estimate_min'] += $est;

            $key = match ($statusValue) {
                'TODO' => 'todo',
                'IN_PROGRESS' => 'in_progress',
                'REVIEW' => 'review',
                'BLOCKED' => 'blocked',
                'DONE' => 'done',
                default => null,
            };

            if ($key !== null) {
                $bySprint[$sid]['counts'][$key] += $count;
            }
            if ($statusValue === 'DONE') {
                $bySprint[$sid]['done_estimate_min'] += $est;
            }
        }

        foreach ($sprints as $sprint) {
            $sprint->setAttribute('metrics', $bySprint[$sprint->id] ?? [
                'counts' => [
                    'total' => 0,
                    'todo' => 0,
                    'in_progress' => 0,
                    'review' => 0,
                    'blocked' => 0,
                    'done' => 0,
                ],
                'estimate_min' => 0,
                'done_estimate_min' => 0,
            ]);
        }

        return $sprints;
    }
}
