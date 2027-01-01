<?php

use App\Http\Controllers\Api\TasksMcpController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| MCP 2.0 (Streamable HTTP) & LLM Discovery Routes — Hubsys Tasks
|--------------------------------------------------------------------------
|
| Bezstanowe (bez sesji i CSRF) endpointy Model Context Protocol na /mcp,
| metadane RFC 9728 Protected Resource oraz pliki indeksowe LLM.
|
*/

Route::get('/llms.txt', [TasksMcpController::class, 'llms'])->name('mcp.llms');
Route::get('/llms-full.txt', [TasksMcpController::class, 'llmsFull'])->name('mcp.llms-full');
Route::get('/.well-known/oauth-protected-resource', [TasksMcpController::class, 'oauthProtectedResourceMetadata'])
    ->name('mcp.oauth-protected-resource');

Route::middleware(['throttle:mcp', 'auth.api:optional'])->group(function (): void {
    Route::get('/mcp', [TasksMcpController::class, 'mcpInfo'])->name('mcp.info');
    Route::post('/mcp', [TasksMcpController::class, 'mcpHandle'])->name('mcp.handle');
    Route::delete('/mcp', [TasksMcpController::class, 'mcpDelete'])->name('mcp.delete');
});
