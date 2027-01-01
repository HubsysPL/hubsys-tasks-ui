<?php

use App\Exceptions\AuthFlowException;
use App\Http\Middleware\AuthenticateApiActor;
use App\Http\Middleware\ResolveOrganization;
use App\Http\Middleware\StartApiSession;
use App\Http\Middleware\VerifySessionOrigin;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Support\Facades\Route;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        then: function (): void {
            Route::group([], base_path('routes/mcp.php'));
        },
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->trustProxies(at: env('TRUSTED_PROXIES', '*'));

        $middleware->alias([
            'auth.api' => AuthenticateApiActor::class,
            'tenant' => ResolveOrganization::class,
            'session.origin' => VerifySessionOrigin::class,
        ]);

        $middleware->api(prepend: [
            EncryptCookies::class,
            AddQueuedCookiesToResponse::class,
            StartApiSession::class,
        ]);

        $middleware->prependToPriorityList(
            SubstituteBindings::class,
            ResolveOrganization::class,
        );

        $middleware->prependToPriorityList(
            ResolveOrganization::class,
            VerifySessionOrigin::class,
        );

        $middleware->prependToPriorityList(
            VerifySessionOrigin::class,
            AuthenticateApiActor::class,
        );

        $middleware->prependToPriorityList(
            AuthenticateApiActor::class,
            StartApiSession::class,
        );

        $middleware->prependToPriorityList(
            StartApiSession::class,
            AddQueuedCookiesToResponse::class,
        );

        $middleware->prependToPriorityList(
            AddQueuedCookiesToResponse::class,
            EncryptCookies::class,
        );
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->is('mcp') || $request->is('.well-known/*') || $request->expectsJson(),
        );

        $exceptions->render(function (AuthFlowException $e, Request $request) {
            return response()->json([
                'error' => $e->errorCode,
                'message' => $e->getMessage(),
            ], $e->statusCode);
        });
    })->create();
