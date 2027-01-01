<?php

namespace App\Services;

use App\Models\Project;
use App\Models\Task;

class TaskKeyGenerator
{
    /**
     * Canonical ecosystem project prefixes (matches bin/tasks CLI mapping).
     *
     * @var array<string, string>
     */
    public const array DEFAULT_PREFIXES = [
        'tasks' => 'TAS',
        'hubsys-tasks' => 'TAS',
        'hubsys-tasks-ui' => 'TAS',
        'hubsys' => 'HUB',
        'hubsys-mobile' => 'HMB',
        'hubpay' => 'HUB',
        'portal' => 'POR',
        'portal-panstwowy' => 'POR',
        'nexa' => 'NEX',
        'nexabank' => 'NEX',
        'offerino' => 'OFF',
        'stream' => 'STR',
        'hubsys-stream' => 'STR',
        'self-checkout' => 'SEL',
        'infra' => 'INF',
        'flow' => 'FLW',
        'flow-mobile' => 'FLO',
        'general' => 'GEN',
        'custom' => 'CST',
    ];

    /**
     * @var list<string>
     */
    private const array TASKS_SLUGS = ['tasks', 'hubsys-tasks', 'hubsys-tasks-ui'];

    public static function defaultPrefixForSlug(string $slug): string
    {
        $normalized = strtolower(trim($slug));

        if ($normalized !== '' && isset(self::DEFAULT_PREFIXES[$normalized])) {
            return self::DEFAULT_PREFIXES[$normalized];
        }

        $alnum = (string) preg_replace('/[^a-zA-Z0-9]/', '', $normalized);

        return strtoupper(substr($alnum !== '' ? $alnum : 'TSK', 0, 3));
    }

    public static function resolvePrefix(string $slug, ?string $configuredPrefix = null): string
    {
        $normalizedSlug = strtolower(trim($slug));
        $prefix = strtoupper(trim((string) $configuredPrefix));

        if ($prefix === '') {
            return self::defaultPrefixForSlug($normalizedSlug);
        }

        if (in_array($normalizedSlug, self::TASKS_SLUGS, true)) {
            if ($prefix === 'TASKS') {
                return 'TAS';
            }

            if ($normalizedSlug !== 'tasks' && $prefix === 'HUB') {
                return 'TAS';
            }
        }

        return $prefix;
    }

    public function nextForProject(Project $project): string
    {
        $prefix = self::resolvePrefix($project->slug, $project->prefix);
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
