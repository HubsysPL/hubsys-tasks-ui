<?php

namespace App\Services\Notifications;

use App\Enums\TaskPriority;
use App\Enums\TaskStatus;
use App\Models\Project;
use App\Models\ProjectInvitation;
use App\Models\Task;
use App\Models\TaskNote;
use App\Models\User;
use App\Models\UserIdentity;
use App\Services\TenantContext;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class FlowNotificationService
{
    /** @var list<string> */
    public const array DEFAULT_EVENTS = [
        'task.assigned',
        'task.status_changed',
        'task.note_added',
        'project.invitation_created',
    ];

    /** @var array<string, string> */
    private const array STATUS_LABELS = [
        'TODO' => 'Do zrobienia',
        'IN_PROGRESS' => 'W toku',
        'REVIEW' => 'Recenzja',
        'BLOCKED' => 'Zablokowane',
        'DONE' => 'Ukończone',
    ];

    /** @var array<string, string> */
    private const array PRIORITY_LABELS = [
        'CRITICAL' => 'P1 Pilny',
        'HIGH' => 'P2 Wysoki',
        'MEDIUM' => 'P3 Średni',
        'LOW' => 'P4 Niski',
    ];

    public function __construct(
        private readonly HnsClient $hns,
        private readonly TenantContext $tenant,
    ) {}

    public function isAvailable(): bool
    {
        return (bool) config('tasks.notifications.flow_enabled', true) && $this->hns->isConfigured();
    }

    public function notifyTaskCreated(Task $task): void
    {
        if (! $this->isAvailable()) {
            return;
        }

        $task->loadMissing(['project']);
        $project = $task->project;
        $roomTarget = $this->projectTarget($project);

        if ($roomTarget === null) {
            return;
        }

        $actor = $this->tenant->actorName();
        $priorityEnum = $task->priority instanceof TaskPriority
            ? $task->priority
            : (TaskPriority::tryFrom((string) $task->priority) ?? TaskPriority::Medium);
        $priorityLabel = self::PRIORITY_LABELS[$priorityEnum->value] ?? $priorityEnum->value;

        $title = "Nowe zadanie {$task->key}";
        $lines = [
            $task->title,
            sprintf('Projekt: %s • Priorytet: %s • Autor: %s', $project?->name ?? '—', $priorityLabel, $actor),
            $this->appLink(),
        ];

        $hnsPriority = $priorityEnum === TaskPriority::Critical
            ? HnsClient::PRIORITY_HIGH
            : HnsClient::PRIORITY_LOW;

        $this->afterCommit(function () use ($roomTarget, $title, $lines, $task, $hnsPriority): void {
            $this->sendToTarget(
                $roomTarget,
                $title,
                implode("\n", $lines),
                'tasks.task_created',
                $hnsPriority,
                "tasks:created:{$task->id}",
            );
        });
    }

    public function notifyTaskAssigned(Task $task, User $assignee): void
    {
        if (! $this->isAvailable()) {
            return;
        }

        $task->loadMissing(['project']);
        $actorUser = $this->tenant->user();
        $actorName = $this->tenant->actorName();
        $projectName = $task->project?->name ?? '—';

        $title = "Przypisano Ci zadanie {$task->key}";
        $text = implode("\n", [
            $task->title,
            "Projekt: {$projectName} • Przypisał(a): {$actorName}",
            $this->appLink(),
        ]);

        $shouldDm = $actorUser?->id !== $assignee->id && $assignee->wantsFlowEvent('task.assigned');
        $dmTarget = $shouldDm ? $assignee->resolveFlowTarget() : null;
        $roomTarget = $this->projectTarget($task->project);

        if ($dmTarget === null && $roomTarget === null) {
            return;
        }

        $this->afterCommit(function () use ($dmTarget, $roomTarget, $title, $text, $task, $assignee, $actorName, $projectName): void {
            if ($dmTarget !== null) {
                $this->hns->sendFlowDirect(
                    $dmTarget,
                    $title,
                    $text,
                    'tasks.task_assigned',
                    HnsClient::PRIORITY_HIGH,
                    "tasks:assign:{$task->id}:{$assignee->id}:".now()->format('YmdHi'),
                );
            }

            if ($roomTarget !== null) {
                $this->sendToTarget(
                    $roomTarget,
                    "Przypisanie {$task->key}",
                    "{$task->title}\nOsoba: {$assignee->name} • Projekt: {$projectName} • Przez: {$actorName}\n".$this->appLink(),
                    'tasks.task_assigned',
                    HnsClient::PRIORITY_LOW,
                );
            }
        });
    }

    public function notifyTaskStatusChanged(Task $task, TaskStatus $previousStatus): void
    {
        if (! $this->isAvailable()) {
            return;
        }

        $currentStatus = $task->status instanceof TaskStatus
            ? $task->status
            : (TaskStatus::tryFrom((string) $task->status) ?? TaskStatus::Todo);

        if ($currentStatus === $previousStatus) {
            return;
        }

        $task->loadMissing(['project', 'assignees', 'creator']);
        $actorName = $this->tenant->actorName();
        $fromLabel = self::STATUS_LABELS[$previousStatus->value] ?? $previousStatus->value;
        $toLabel = self::STATUS_LABELS[$currentStatus->value] ?? $currentStatus->value;

        $title = "{$task->key} → {$toLabel}";
        $text = implode("\n", [
            $task->title,
            "Status: {$fromLabel} → {$toLabel} • Zmienił(a): {$actorName}",
            'Projekt: '.($task->project?->name ?? '—'),
            $this->appLink(),
        ]);

        $hnsPriority = in_array($currentStatus, [TaskStatus::Blocked, TaskStatus::Review], true)
            ? HnsClient::PRIORITY_HIGH
            : HnsClient::PRIORITY_LOW;

        $dmTargets = $this->resolveTaskRecipientTargets($task, 'task.status_changed');
        $roomTarget = $this->projectTarget($task->project);

        if ($dmTargets === [] && $roomTarget === null) {
            return;
        }

        $this->afterCommit(function () use ($dmTargets, $roomTarget, $title, $text, $hnsPriority): void {
            foreach ($dmTargets as $target) {
                $this->hns->sendFlowDirect($target, $title, $text, 'tasks.status_changed', $hnsPriority);
            }

            if ($roomTarget !== null) {
                $this->sendToTarget($roomTarget, $title, $text, 'tasks.status_changed', $hnsPriority);
            }
        });
    }

    public function notifyTaskNoteAdded(Task $task, TaskNote $note): void
    {
        if (! $this->isAvailable()) {
            return;
        }

        $task->loadMissing(['project', 'assignees', 'creator']);
        $preview = Str::limit(trim($note->note), 240);
        $author = $note->author_name ?: $this->tenant->actorName();

        $title = "Nowy komentarz w {$task->key}";
        $text = implode("\n", [
            $task->title,
            "{$author}: {$preview}",
            $this->appLink(),
        ]);

        $dmTargets = $this->resolveTaskRecipientTargets($task, 'task.note_added');
        $roomTarget = $this->projectTarget($task->project);

        if ($dmTargets === [] && $roomTarget === null) {
            return;
        }

        $this->afterCommit(function () use ($dmTargets, $roomTarget, $title, $text): void {
            foreach ($dmTargets as $target) {
                $this->hns->sendFlowDirect($target, $title, $text, 'tasks.note_added', HnsClient::PRIORITY_LOW);
            }

            if ($roomTarget !== null) {
                $this->sendToTarget($roomTarget, $title, $text, 'tasks.note_added', HnsClient::PRIORITY_LOW);
            }
        });
    }

    public function notifyProjectInvitation(ProjectInvitation $invitation): void
    {
        if (! $this->isAvailable()) {
            return;
        }

        $invitation->loadMissing(['project', 'inviter']);
        $target = $this->resolveInvitationTarget($invitation);
        if ($target === null) {
            return;
        }

        $projectName = $invitation->project?->name ?? 'projektu';
        $inviterName = $invitation->inviter?->name ?? $this->tenant->actorName();
        $role = $invitation->role?->value ?? 'member';

        $lines = [
            "{$inviterName} zaprasza Cię do projektu {$projectName} (rola: {$role}).",
        ];
        if (filled($invitation->message)) {
            $lines[] = 'Wiadomość: '.Str::limit(trim((string) $invitation->message), 200);
        }
        $lines[] = $this->appLink();

        $title = "Zaproszenie do projektu {$projectName}";
        $text = implode("\n", $lines);

        $this->afterCommit(function () use ($target, $title, $text, $invitation): void {
            $this->hns->sendFlowDirect(
                $target,
                $title,
                $text,
                'tasks.project_invitation',
                HnsClient::PRIORITY_HIGH,
                "tasks:invitation:{$invitation->id}",
            );
        });
    }

    /**
     * @return array{ok: bool, error?: string, target?: string}
     */
    public function sendTestToUser(User $user): array
    {
        if (! $this->isAvailable()) {
            return [
                'ok' => false,
                'error' => 'Powiadomienia Hubsys Flow nie są skonfigurowane na tym serwerze (brak HNS_BASE_URL / HNS_API_KEY).',
            ];
        }

        $target = $user->resolveFlowTarget();
        if ($target === null) {
            return [
                'ok' => false,
                'error' => 'Brak adresu odbiorcy Flow. Podaj własny identyfikator Flow (@tag, HID lub e-mail) albo połącz konto Hubsys WDO.',
            ];
        }

        $sent = $this->hns->sendFlowDirect(
            $target,
            'Hubsys Tasks — test powiadomień',
            "Połączenie Hubsys Tasks z Hubsys Flow działa poprawnie.\n".$this->appLink(),
            'tasks.flow_test',
            HnsClient::PRIORITY_LOW,
        );

        if (! $sent) {
            return [
                'ok' => false,
                'error' => 'Nie udało się dostarczyć wiadomości testowej przez usługę powiadomień HNS.',
                'target' => $target,
            ];
        }

        return [
            'ok' => true,
            'target' => $target,
        ];
    }

    /**
     * @return list<string>
     */
    private function resolveTaskRecipientTargets(Task $task, string $event): array
    {
        $actorId = $this->tenant->user()?->id;
        $users = collect($task->assignees);

        if ($task->creator !== null) {
            $users->push($task->creator);
        }

        return $users
            ->unique('id')
            ->reject(fn (User $u) => $actorId !== null && $u->id === $actorId)
            ->filter(fn (User $u) => $u->wantsFlowEvent($event))
            ->map(fn (User $u) => $u->resolveFlowTarget())
            ->filter(fn (?string $target) => $target !== null && $target !== '')
            ->unique()
            ->values()
            ->all();
    }

    private function resolveInvitationTarget(ProjectInvitation $invitation): ?string
    {
        $matchedUser = null;

        if (filled($invitation->invitee_hid)) {
            $digits = preg_replace('/\D+/', '', (string) $invitation->invitee_hid);
            if ($digits !== '') {
                $matchedUser = UserIdentity::query()
                    ->with('user')
                    ->where('provider', 'wdo')
                    ->where('hid', $invitation->invitee_hid)
                    ->first()
                    ?->user;
            }
        }

        if ($matchedUser === null && filled($invitation->invitee_email)) {
            $matchedUser = User::query()
                ->whereRaw('LOWER(email) = ?', [strtolower((string) $invitation->invitee_email)])
                ->first();
        }

        if ($matchedUser !== null) {
            if (! $matchedUser->wantsFlowEvent('project.invitation_created')) {
                return null;
            }

            return $matchedUser->resolveFlowTarget();
        }

        if (filled($invitation->invitee_hid)) {
            $digits = preg_replace('/\D+/', '', (string) $invitation->invitee_hid);
            if (strlen($digits) === 10) {
                return 'hid:'.$digits;
            }

            return trim((string) $invitation->invitee_hid);
        }

        if (filled($invitation->invitee_email)) {
            return strtolower(trim((string) $invitation->invitee_email));
        }

        return null;
    }

    private function projectTarget(?Project $project): ?string
    {
        $raw = trim((string) ($project?->matrix_room_id ?? ''));
        if ($raw !== '') {
            return $raw;
        }

        $fallback = trim((string) config('tasks.notifications.default_flow_target', ''));

        return $fallback !== '' ? $fallback : null;
    }

    private function sendToTarget(
        string $target,
        string $title,
        string $text,
        string $event,
        string $priority,
        ?string $idempotencyKey = null,
    ): bool {
        if ($this->isDirectRecipient($target)) {
            return $this->hns->sendFlowDirect($target, $title, $text, $event, $priority, $idempotencyKey);
        }

        return $this->hns->sendFlowConversation($target, $title, $text, $event, $priority, $idempotencyKey);
    }

    private function isDirectRecipient(string $target): bool
    {
        $clean = trim($target);

        return str_starts_with(strtolower($clean), 'hid:')
            || str_starts_with($clean, '@')
            || (str_contains($clean, '@') && ! str_starts_with($clean, '!'))
            || preg_match('/^\d{10}$/', $clean) === 1;
    }

    private function appLink(): string
    {
        return rtrim((string) config('app.url', 'https://tasks.hubsys.pl'), '/');
    }

    private function afterCommit(callable $callback): void
    {
        if (DB::transactionLevel() > 0) {
            DB::afterCommit($callback);

            return;
        }

        $callback();
    }
}
