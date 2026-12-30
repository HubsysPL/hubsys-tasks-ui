<?php

declare(strict_types=1);

/**
 * Exports legacy v1 Hubsys Tasks database (PostgreSQL/SQLite) into a clean
 * JSON snapshot consumable by `php artisan tasks:import-v1`.
 *
 * Never exports API keys or credentials.
 */

function tasksExportV1(PDO $db, string $dialect, array $subArgs): int
{
    $outputPath = isset($subArgs[0]) && trim((string) $subArgs[0]) !== ''
        ? trim((string) $subArgs[0])
        : sprintf('tasks-v1-export-%s.json', date('Ymd-His'));

    $tables = [
        'projects' => 'SELECT * FROM projects ORDER BY sort_order ASC, slug ASC',
        'tasks' => 'SELECT * FROM tasks ORDER BY created_at ASC, id ASC',
        'task_notes' => 'SELECT * FROM task_notes ORDER BY created_at ASC, id ASC',
        'task_links' => 'SELECT * FROM task_links ORDER BY created_at ASC, id ASC',
        'time_entries' => 'SELECT * FROM time_entries ORDER BY started_at ASC, id ASC',
        'team_members' => 'SELECT id, project_slug, name, role, email, avatar_url, created_at FROM team_members ORDER BY id ASC',
        'task_assignees' => 'SELECT task_id, member_id FROM task_assignees',
    ];

    $data = [];
    $counts = [];

    foreach ($tables as $name => $sql) {
        try {
            $rows = $db->query($sql)->fetchAll(PDO::FETCH_ASSOC) ?: [];
        } catch (Throwable) {
            $rows = [];
        }
        $data[$name] = $rows;
        $counts[$name] = count($rows);
    }

    $payload = [
        'schema_version' => '1.x',
        'exported_at' => gmdate('c'),
        'source_dialect' => $dialect,
        'counts' => $counts,
        'data' => $data,
    ];

    $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR);
    if (file_put_contents($outputPath, $json . "\n") === false) {
        fwrite(STDERR, "Nie udało się zapisać pliku eksportu: {$outputPath}\n");

        return 1;
    }

    echo " ✓ Wyeksportowano bazę v1 do: {$outputPath}\n";
    foreach ($counts as $table => $cnt) {
        echo sprintf("   - %-16s %d\n", $table, $cnt);
    }

    return 0;
}
