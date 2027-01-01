<?php

namespace App\Http\Controllers\Api;

use App\Enums\AppMode;
use App\Http\Controllers\Controller;
use App\Http\Middleware\ResolveOrganization;
use App\Services\Mcp\TasksMcpService;
use App\Services\TenantContext;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;
use Throwable;

class TasksMcpController extends Controller
{
    public function __construct(
        private readonly TasksMcpService $mcp,
        private readonly TenantContext $tenant,
    ) {}

    public function llms(): Response
    {
        return response($this->mcp->llmsTxt(), 200, [
            'Content-Type' => 'text/plain; charset=utf-8',
            'Cache-Control' => 'public, max-age=300',
        ]);
    }

    public function llmsFull(): Response
    {
        return response($this->mcp->llmsFullTxt(), 200, [
            'Content-Type' => 'text/plain; charset=utf-8',
            'Cache-Control' => 'public, max-age=300',
        ]);
    }

    /**
     * RFC 9728 OAuth 2.0 Protected Resource Metadata dla klientów MCP 2.0.
     */
    public function oauthProtectedResourceMetadata(): JsonResponse
    {
        return response()->json([
            'resource' => url('/mcp'),
            'authorization_servers' => [url('/')],
            'bearer_methods_supported' => ['header'],
            'scopes_supported' => TasksMcpService::SUPPORTED_SCOPES,
            'resource_documentation' => url('/llms-full.txt'),
        ], 200, [
            'Cache-Control' => 'public, max-age=300',
        ]);
    }

    public function mcpInfo(): JsonResponse
    {
        return response()->json([
            'name' => TasksMcpService::SERVER_NAME,
            'version' => TasksMcpService::SERVER_VERSION,
            'protocolVersion' => TasksMcpService::PROTOCOL_VERSION,
            'supportedProtocolVersions' => TasksMcpService::SUPPORTED_PROTOCOL_VERSIONS,
            'transport' => 'streamable-http',
            'endpoint' => url('/mcp'),
            'llms_txt' => url('/llms.txt'),
            'llms_full_txt' => url('/llms-full.txt'),
            'auth' => [
                'type' => 'bearer_api_key',
                'header' => 'Authorization: Bearer htk_...',
                'organization_header' => 'X-Organization',
                'agent_header' => 'X-Agent-Name',
                'protected_resource_metadata' => url('/.well-known/oauth-protected-resource'),
                'supported_scopes' => TasksMcpService::SUPPORTED_SCOPES,
            ],
            'rate_limit' => '60 żądań / minutę na klucz API, użytkownika lub IP',
            'tools' => array_map(fn (array $t): string => $t['name'], $this->mcp->toolDefinitions()),
            'resources' => array_map(fn (array $r): string => $r['uri'], $this->mcp->resourceDefinitions()),
            'prompts' => array_map(fn (array $p): string => $p['name'], $this->mcp->promptDefinitions()),
        ], 200, [
            'MCP-Protocol-Version' => TasksMcpService::PROTOCOL_VERSION,
        ]);
    }

    public function mcpDelete(): Response
    {
        return response('', 204, [
            'MCP-Protocol-Version' => TasksMcpService::PROTOCOL_VERSION,
        ]);
    }

    public function mcpHandle(Request $request): JsonResponse|Response
    {
        $rawContent = $request->getContent();
        if (trim($rawContent) === '') {
            return $this->jsonRpcErrorResponse(null, -32600, 'Invalid JSON-RPC 2.0 request', 400);
        }

        $decoded = json_decode($rawContent, true);
        if (json_last_error() !== JSON_ERROR_NONE || ! is_array($decoded) || $decoded === []) {
            $code = json_last_error() !== JSON_ERROR_NONE ? -32700 : -32600;
            $message = json_last_error() !== JSON_ERROR_NONE ? 'Parse error' : 'Invalid JSON-RPC 2.0 request';

            return $this->jsonRpcErrorResponse(null, $code, $message, 400);
        }

        // JSON-RPC 2.0 Batch
        if (array_is_list($decoded)) {
            $responses = [];
            $wwwAuthenticate = null;
            $agentHeader = null;

            foreach ($decoded as $entry) {
                if (! is_array($entry)) {
                    $responses[] = $this->errorPayload(null, -32600, 'Invalid Request');

                    continue;
                }

                $outcome = $this->dispatchSingleMessage($request, $entry);
                if ($outcome['notification'] ?? false) {
                    continue;
                }

                if (! empty($outcome['www_authenticate'])) {
                    $wwwAuthenticate = $outcome['www_authenticate'];
                }

                if (! empty($outcome['agent_name'])) {
                    $agentHeader = $outcome['agent_name'];
                }

                $responses[] = $outcome['body'];
            }

            if ($responses === []) {
                return response('', 202, ['MCP-Protocol-Version' => TasksMcpService::PROTOCOL_VERSION]);
            }

            $headers = ['MCP-Protocol-Version' => TasksMcpService::PROTOCOL_VERSION];
            if ($wwwAuthenticate) {
                $headers['WWW-Authenticate'] = $wwwAuthenticate;
            }
            if ($agentHeader) {
                $headers['X-Agent-Name'] = $agentHeader;
            }

            return response()->json($responses, 200, $headers, JSON_UNESCAPED_UNICODE);
        }

        $outcome = $this->dispatchSingleMessage($request, $decoded);
        if ($outcome['notification'] ?? false) {
            return response('', 202, ['MCP-Protocol-Version' => TasksMcpService::PROTOCOL_VERSION]);
        }

        $headers = ['MCP-Protocol-Version' => TasksMcpService::PROTOCOL_VERSION];
        if (! empty($outcome['www_authenticate'])) {
            $headers['WWW-Authenticate'] = $outcome['www_authenticate'];
        }
        if (! empty($outcome['agent_name'])) {
            $headers['X-Agent-Name'] = $outcome['agent_name'];
        }

        return response()->json($outcome['body'], $outcome['status'] ?? 200, $headers, JSON_UNESCAPED_UNICODE);
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    private function dispatchSingleMessage(Request $request, array $payload): array
    {
        $id = $payload['id'] ?? null;
        $method = (string) ($payload['method'] ?? '');
        $params = is_array($payload['params'] ?? null) ? $payload['params'] : [];

        if (($payload['jsonrpc'] ?? null) !== '2.0' || $method === '') {
            return [
                'status' => 400,
                'body' => $this->errorPayload($id, -32600, 'Invalid JSON-RPC 2.0 request'),
            ];
        }

        if ($method === 'notifications/initialized' || str_starts_with($method, 'notifications/')) {
            return ['notification' => true];
        }

        return match ($method) {
            'initialize' => $this->handleInitialize($id, $params),
            'ping' => ['status' => 200, 'body' => $this->resultPayload($id, (object) [])],
            'tools/list' => ['status' => 200, 'body' => $this->resultPayload($id, ['tools' => $this->mcp->toolDefinitions()])],
            'tools/call' => $this->handleToolsCall($request, $id, $params),
            'resources/list' => ['status' => 200, 'body' => $this->resultPayload($id, ['resources' => $this->mcp->resourceDefinitions()])],
            'resources/read' => $this->handleResourcesRead($request, $id, $params),
            'prompts/list' => ['status' => 200, 'body' => $this->resultPayload($id, ['prompts' => $this->mcp->promptDefinitions()])],
            'prompts/get' => $this->handlePromptsGet($id, $params),
            default => [
                'status' => 200,
                'body' => $this->errorPayload($id, -32601, "Method not found: {$method}"),
            ],
        };
    }

    /**
     * @param  array<string, mixed>  $params
     * @return array<string, mixed>
     */
    private function handleInitialize(mixed $id, array $params): array
    {
        $requestedVersion = (string) ($params['protocolVersion'] ?? '');
        $negotiatedVersion = in_array($requestedVersion, TasksMcpService::SUPPORTED_PROTOCOL_VERSIONS, true)
            ? $requestedVersion
            : TasksMcpService::PROTOCOL_VERSION;

        $clientInfo = is_array($params['clientInfo'] ?? null) ? $params['clientInfo'] : [];
        $clientName = isset($clientInfo['name']) && is_string($clientInfo['name']) ? $clientInfo['name'] : null;
        if ($clientName !== null && $this->tenant->agentOverride() === null) {
            $this->tenant->setAgentOverride($clientName);
        }

        return [
            'status' => 200,
            'agent_name' => $this->mcp->resolveAgentName(),
            'body' => $this->resultPayload($id, [
                'protocolVersion' => $negotiatedVersion,
                'capabilities' => [
                    'tools' => (object) ['listChanged' => false],
                    'resources' => (object) ['subscribe' => false, 'listChanged' => false],
                    'prompts' => (object) ['listChanged' => false],
                ],
                'serverInfo' => [
                    'name' => TasksMcpService::SERVER_NAME,
                    'version' => TasksMcpService::SERVER_VERSION,
                ],
                'instructions' => 'Wywołaj tasks_context na początku sesji. Przekazuj nagłówek Authorization: Bearer htk_... oraz opcjonalnie X-Organization i X-Agent-Name.',
            ]),
        ];
    }

    /**
     * @param  array<string, mixed>  $params
     * @return array<string, mixed>
     */
    private function handleToolsCall(Request $request, mixed $id, array $params): array
    {
        $authError = $this->ensureAuthenticatedAndTenantResolved($request, $id);
        if ($authError !== null) {
            return $authError;
        }

        $toolName = (string) ($params['name'] ?? '');
        if ($toolName === '') {
            return [
                'status' => 200,
                'body' => $this->errorPayload($id, -32602, 'Parametr params.name jest wymagany.'),
            ];
        }

        $arguments = is_array($params['arguments'] ?? null) ? $params['arguments'] : [];
        $meta = is_array($params['_meta'] ?? null) ? $params['_meta'] : [];
        $metaAgent = $meta['agent_name'] ?? $meta['client_name'] ?? null;
        if (is_string($metaAgent) && $this->tenant->agentOverride() === null) {
            $this->tenant->setAgentOverride($metaAgent);
        }

        try {
            $payload = $this->mcp->callTool($toolName, $arguments);

            return [
                'status' => 200,
                'agent_name' => $payload['agent'] ?? $this->mcp->resolveAgentName(),
                'body' => $this->resultPayload($id, [
                    'content' => [
                        [
                            'type' => 'text',
                            'text' => json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE),
                        ],
                    ],
                    'isError' => false,
                ]),
            ];
        } catch (AuthorizationException $e) {
            return [
                'status' => 200,
                'agent_name' => $this->mcp->resolveAgentName(),
                'body' => $this->resultPayload($id, [
                    'content' => [['type' => 'text', 'text' => $e->getMessage()]],
                    'isError' => true,
                ]),
            ];
        } catch (ValidationException $e) {
            $messages = collect($e->errors())->flatten()->implode(' ');

            return [
                'status' => 200,
                'agent_name' => $this->mcp->resolveAgentName(),
                'body' => $this->resultPayload($id, [
                    'content' => [['type' => 'text', 'text' => $messages !== '' ? $messages : $e->getMessage()]],
                    'isError' => true,
                ]),
            ];
        } catch (InvalidArgumentException $e) {
            return [
                'status' => 200,
                'body' => $this->errorPayload($id, -32602, $e->getMessage()),
            ];
        } catch (Throwable $e) {
            report($e);

            return [
                'status' => 200,
                'agent_name' => $this->mcp->resolveAgentName(),
                'body' => $this->resultPayload($id, [
                    'content' => [['type' => 'text', 'text' => 'Błąd wewnętrzny podczas wykonywania narzędzia MCP.']],
                    'isError' => true,
                ]),
            ];
        }
    }

    /**
     * @param  array<string, mixed>  $params
     * @return array<string, mixed>
     */
    private function handleResourcesRead(Request $request, mixed $id, array $params): array
    {
        $uri = (string) ($params['uri'] ?? '');
        if ($uri === '') {
            return [
                'status' => 200,
                'body' => $this->errorPayload($id, -32602, 'Parametr params.uri jest wymagany.'),
            ];
        }

        if ($this->mcp->requiresAuthForResource($uri)) {
            $authError = $this->ensureAuthenticatedAndTenantResolved($request, $id);
            if ($authError !== null) {
                return $authError;
            }
        }

        try {
            $resource = $this->mcp->readResource($uri);

            return [
                'status' => 200,
                'body' => $this->resultPayload($id, ['contents' => [$resource]]),
            ];
        } catch (AuthorizationException $e) {
            return [
                'status' => 200,
                'body' => $this->errorPayload($id, -32003, $e->getMessage()),
            ];
        } catch (InvalidArgumentException $e) {
            return [
                'status' => 200,
                'body' => $this->errorPayload($id, -32002, $e->getMessage()),
            ];
        }
    }

    /**
     * @param  array<string, mixed>  $params
     * @return array<string, mixed>
     */
    private function handlePromptsGet(mixed $id, array $params): array
    {
        $name = (string) ($params['name'] ?? '');
        $arguments = is_array($params['arguments'] ?? null) ? $params['arguments'] : [];

        try {
            return [
                'status' => 200,
                'body' => $this->resultPayload($id, $this->mcp->getPrompt($name, $arguments)),
            ];
        } catch (InvalidArgumentException $e) {
            return [
                'status' => 200,
                'body' => $this->errorPayload($id, -32602, $e->getMessage()),
            ];
        }
    }

    /**
     * @return array<string, mixed>|null
     */
    private function ensureAuthenticatedAndTenantResolved(Request $request, mixed $id): ?array
    {
        $isOpenMode = AppMode::current()->isSelfHosted() && (bool) config('tasks.open_mode');
        if ($this->tenant->apiKey() === null && $this->tenant->user() === null && ! $isOpenMode) {
            $metadataUrl = url('/.well-known/oauth-protected-resource');

            return [
                'status' => 401,
                'www_authenticate' => "Bearer realm=\"Hubsys Tasks MCP\", resource_metadata=\"{$metadataUrl}\"",
                'body' => $this->errorPayload($id, -32001, 'Wymagany nagłówek Authorization: Bearer htk_...'),
            ];
        }

        $response = app(ResolveOrganization::class)->handle($request, fn () => response()->noContent());
        if ($response->getStatusCode() >= 400) {
            $decoded = json_decode((string) $response->getContent(), true);
            $message = is_array($decoded)
                ? (string) ($decoded['message'] ?? $decoded['error'] ?? 'Brak dostępu do organizacji.')
                : 'Brak dostępu do organizacji.';

            return [
                'status' => $response->getStatusCode(),
                'body' => $this->errorPayload($id, -32003, $message),
            ];
        }

        return null;
    }

    private function jsonRpcErrorResponse(mixed $id, int $code, string $message, int $httpStatus): JsonResponse
    {
        return response()->json(
            $this->errorPayload($id, $code, $message),
            $httpStatus,
            ['MCP-Protocol-Version' => TasksMcpService::PROTOCOL_VERSION],
            JSON_UNESCAPED_UNICODE,
        );
    }

    /**
     * @return array<string, mixed>
     */
    private function resultPayload(mixed $id, mixed $result): array
    {
        return [
            'jsonrpc' => '2.0',
            'id' => $id,
            'result' => $result,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function errorPayload(mixed $id, int $code, string $message): array
    {
        return [
            'jsonrpc' => '2.0',
            'id' => $id,
            'error' => [
                'code' => $code,
                'message' => $message,
            ],
        ];
    }
}
