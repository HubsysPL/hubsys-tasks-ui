<?php

namespace App\Providers;

use App\Models\ApiKey;
use App\Models\Attachment;
use App\Models\Organization;
use App\Models\Project;
use App\Models\ProjectShare;
use App\Models\Sprint;
use App\Models\Task;
use App\Policies\ApiKeyPolicy;
use App\Policies\AttachmentPolicy;
use App\Policies\OrganizationPolicy;
use App\Policies\ProjectPolicy;
use App\Policies\ProjectSharePolicy;
use App\Policies\SprintPolicy;
use App\Policies\TaskPolicy;
use App\Services\TenantContext;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->scoped(TenantContext::class);
    }

    public function boot(): void
    {
        Gate::policy(Organization::class, OrganizationPolicy::class);
        Gate::policy(Project::class, ProjectPolicy::class);
        Gate::policy(Sprint::class, SprintPolicy::class);
        Gate::policy(Task::class, TaskPolicy::class);
        Gate::policy(ApiKey::class, ApiKeyPolicy::class);
        Gate::policy(ProjectShare::class, ProjectSharePolicy::class);
        Gate::policy(Attachment::class, AttachmentPolicy::class);

        RateLimiter::for('mcp', function (Request $request): Limit {
            $token = $request->bearerToken();
            $key = $token
                ? 'mcp:tok:'.hash('sha256', $token)
                : ($request->user()?->id ? 'mcp:usr:'.$request->user()->id : 'mcp:ip:'.($request->ip() ?? 'unknown'));

            return Limit::perMinute(60)->by($key);
        });
    }
}
