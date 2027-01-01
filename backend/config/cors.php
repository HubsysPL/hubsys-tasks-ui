<?php

$configuredOrigins = array_values(array_filter(array_map(
    'trim',
    explode(',', (string) env('TASKS_ALLOWED_ORIGINS', ''))
)));

return [

    'paths' => ['api/*', 'mcp', '.well-known/*'],

    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    'allowed_origins' => $configuredOrigins !== [] ? $configuredOrigins : ['*'],

    'allowed_origins_patterns' => [],

    'allowed_headers' => [
        'Content-Type',
        'Authorization',
        'X-Requested-With',
        'Accept',
        'Origin',
        'MCP-Protocol-Version',
        'MCP-Client-Name',
        'X-Agent-Name',
        'X-Organization',
    ],

    'exposed_headers' => ['MCP-Protocol-Version', 'WWW-Authenticate', 'X-Agent-Name'],

    'max_age' => 86400,

    'supports_credentials' => $configuredOrigins !== [],

];
