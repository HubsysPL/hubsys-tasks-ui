<?php

namespace App\Http\Middleware;

use App\Enums\AppMode;
use App\Models\Organization;
use App\Services\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class ResolveOrganization
{
    public function __construct(private readonly TenantContext $tenant) {}

    public function handle(Request $request, Closure $next): Response
    {
        $requestedOrg = $request->header('X-Organization') ?? $request->query('organization');
        $requestedOrg = is_string($requestedOrg) && trim($requestedOrg) !== '' ? trim($requestedOrg) : null;

        if ($this->tenant->apiKey() !== null) {
            $boundOrg = $this->tenant->organization();

            if ($boundOrg === null) {
                return response()->json(['error' => 'organization_not_found'], 403);
            }

            if ($requestedOrg !== null && $requestedOrg !== $boundOrg->id && $requestedOrg !== $boundOrg->slug) {
                return response()->json([
                    'error' => 'organization_mismatch',
                    'message' => 'Klucz API jest przypisany wyłącznie do jednej organizacji.',
                ], 403);
            }

            return $next($request);
        }

        $user = $this->tenant->user();

        if ($user !== null) {
            $organization = $requestedOrg !== null
                ? $this->findOrganization($requestedOrg)
                : $user->organizations()->oldest('organization_user.created_at')->first();

            if ($organization === null) {
                return response()->json([
                    'error' => 'organization_required',
                    'message' => 'Brak aktywnej organizacji dla tego użytkownika.',
                ], 403);
            }

            if (! $user->is_superadmin && ! $user->belongsToOrganization($organization)) {
                return response()->json([
                    'error' => 'forbidden_organization',
                    'message' => 'Brak dostępu do wskazanej organizacji.',
                ], 403);
            }

            $this->tenant->setOrganization($organization);

            return $next($request);
        }

        if (AppMode::current()->isSelfHosted() && (bool) config('tasks.open_mode')) {
            $defaultSlug = (string) config('tasks.default_organization_slug', 'default');
            $organization = $this->findOrganization($requestedOrg ?? $defaultSlug)
                ?? Organization::query()->oldest()->first()
                ?? Organization::query()->firstOrCreate(
                    ['slug' => $defaultSlug],
                    ['name' => 'Default Workspace', 'is_personal' => false],
                );

            $this->tenant->setOrganization($organization);

            return $next($request);
        }

        return response()->json([
            'error' => 'organization_required',
            'message' => 'Nie udało się ustalić kontekstu organizacji.',
        ], 403);
    }

    private function findOrganization(string $identifier): ?Organization
    {
        if (Str::isUuid($identifier)) {
            return Organization::query()->where('id', $identifier)->first();
        }

        return Organization::query()->where('slug', $identifier)->first();
    }
}
