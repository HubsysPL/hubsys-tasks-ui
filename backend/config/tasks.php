<?php

return [
    'version' => env('TASKS_VERSION', '2.0.0'),
    'mode' => env('APP_MODE', 'selfhosted'), // selfhosted | saas
    'open_mode' => (bool) env('TASKS_OPEN_MODE', false),
    'default_organization_slug' => env('TASKS_DEFAULT_ORG_SLUG', 'default'),
    'frontend_url' => rtrim((string) env('TASKS_FRONTEND_URL', '/'), '/') ?: '/',
    'api_key_prefix' => 'htk_',
    'auth' => [
        'first_user_superadmin' => (bool) env('TASKS_FIRST_USER_SUPERADMIN', true),
        'auto_create_personal_org' => (bool) env('TASKS_AUTO_CREATE_PERSONAL_ORG', true),
        'auto_join_default_org' => (bool) env('TASKS_AUTO_JOIN_DEFAULT_ORG', false),
        'allowed_origins' => array_values(array_filter(array_map(
            'trim',
            explode(',', (string) env('TASKS_ALLOWED_ORIGINS', ''))
        ))),
    ],
    'attachments' => [
        'disk' => env('TASKS_ATTACHMENTS_DISK', 'local'),
        'max_size_kb' => (int) env('TASKS_ATTACHMENT_MAX_KB', 10240),
    ],
    'archive' => [
        'disk' => env('TASKS_ARCHIVE_DISK', 'r2'),
        'export_after_days' => (int) env('TASKS_ARCHIVE_EXPORT_AFTER_DAYS', 7),
        'retention_days' => (int) env('TASKS_ARCHIVE_RETENTION_DAYS', 180),
    ],
    'exports' => [
        'disk' => env('TASKS_EXPORTS_DISK', 'local'),
        'queue' => env('TASKS_EXPORTS_QUEUE', 'default'),
        'ttl_hours' => (int) env('TASKS_EXPORTS_TTL_HOURS', 24),
    ],
    'notifications' => [
        'flow_enabled' => filter_var(env('TASKS_FLOW_NOTIFICATIONS', true), FILTER_VALIDATE_BOOLEAN),
        'default_flow_target' => env('TASKS_FLOW_DEFAULT_TARGET'),
    ],
    'webhooks' => [
        'enabled' => filter_var(env('TASKS_WEBHOOKS_ENABLED', true), FILTER_VALIDATE_BOOLEAN),
        'timeout' => (int) env('TASKS_WEBHOOK_TIMEOUT', 5),
        'bug_tracker_url' => env('TASKS_BUG_TRACKER_WEBHOOK_URL'),
        'bug_tracker_secret' => env('TASKS_BUG_TRACKER_WEBHOOK_SECRET'),
        'bug_tracker_organization' => env('TASKS_BUG_TRACKER_ORG_SLUG'),
    ],
];
