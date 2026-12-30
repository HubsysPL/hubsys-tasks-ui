<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\TaskResource;
use App\Models\Task;
use App\Models\User;
use App\Services\TaskService;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class TaskAssigneeController extends Controller
{
    public function __construct(
        private readonly TaskService $tasks,
        private readonly TenantContext $tenant,
    ) {}

    public function store(Request $request, Task $task): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $task);

        $validated = $request->validate([
            'user_id' => ['required_without:member', 'nullable', 'uuid', 'exists:users,id'],
            'member' => ['required_without:user_id', 'nullable', 'string', 'max:255'],
        ]);

        $user = $this->resolveAssignee($task, $validated['user_id'] ?? null, $validated['member'] ?? null);
        $updated = $this->tasks->assign($task, $user);

        return response()->json([
            'data' => TaskResource::make($updated)->resolve(),
        ]);
    }

    public function destroy(Task $task, User $user): JsonResponse
    {
        Gate::forUser($this->tenant->user())->authorize('update', $task);

        $updated = $this->tasks->unassign($task, $user);

        return response()->json([
            'data' => TaskResource::make($updated)->resolve(),
        ]);
    }

    private function resolveAssignee(Task $task, ?string $userId, ?string $member): User
    {
        $orgUsers = $task->organization->users();

        if ($userId !== null) {
            $user = $orgUsers->where('users.id', $userId)->first();
            if ($user !== null) {
                return $user;
            }

            throw ValidationException::withMessages([
                'user_id' => ['Wskazany użytkownik nie należy do aktywnej organizacji.'],
            ]);
        }

        $needle = trim((string) $member);
        if (Str::isUuid($needle)) {
            $user = $orgUsers->where('users.id', $needle)->first();
            if ($user !== null) {
                return $user;
            }
        }

        $lower = mb_strtolower($needle);
        $user = $orgUsers
            ->where(function ($query) use ($lower): void {
                $query->whereRaw('LOWER(users.email) = ?', [$lower])
                    ->orWhereRaw('LOWER(users.name) = ?', [$lower]);
            })
            ->first();

        if ($user !== null) {
            return $user;
        }

        throw ValidationException::withMessages([
            'member' => ['Nie znaleziono członka w aktywnej organizacji.'],
        ]);
    }
}
