<?php

namespace App\Services;

use App\Models\Project;
use App\Models\Task;

class TaskKeyGenerator
{
    public function nextForProject(Project $project): string
    {
        $prefix = strtoupper(trim($project->prefix ?: substr($project->slug, 0, 3)));
        $pattern = $prefix.'-%';

        $keys = Task::withoutGlobalScopes()
            ->where('organization_id', $project->organization_id)
            ->where('key', 'like', $pattern)
            ->pluck('key');

        $maxNumber = 0;

        foreach ($keys as $key) {
            $suffix = substr((string) $key, strlen($prefix) + 1);
            if (ctype_digit($suffix)) {
                $maxNumber = max($maxNumber, (int) $suffix);
            }
        }

        return sprintf('%s-%d', $prefix, $maxNumber + 1);
    }
}
