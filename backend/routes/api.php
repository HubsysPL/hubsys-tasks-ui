<?php

use App\Http\Controllers\Api\ApiKeyController;
use App\Http\Controllers\Api\AttachmentController;
use App\Http\Controllers\Api\AuditLogController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ExportJobController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\NotificationSettingsController;
use App\Http\Controllers\Api\OAuthController;
use App\Http\Controllers\Api\OrganizationController;
use App\Http\Controllers\Api\ProjectController;
use App\Http\Controllers\Api\ProjectInvitationController;
use App\Http\Controllers\Api\ProjectShareController;
use App\Http\Controllers\Api\PublicProjectController;
use App\Http\Controllers\Api\SearchController;
use App\Http\Controllers\Api\SprintController;
use App\Http\Controllers\Api\StatsController;
use App\Http\Controllers\Api\TaskArchiveController;
use App\Http\Controllers\Api\TaskAssigneeController;
use App\Http\Controllers\Api\TaskController;
use App\Http\Controllers\Api\TaskLinkController;
use App\Http\Controllers\Api\TaskNoteController;
use App\Http\Controllers\Api\TimeEntryController;
use Illuminate\Support\Facades\Route;

// Public endpoints (no auth required)
Route::get('/health', HealthController::class);
Route::get('/auth/providers', [AuthController::class, 'providers']);
Route::get('/auth/login', [OAuthController::class, 'login']);
Route::get('/auth/redirect/{provider}', [OAuthController::class, 'redirect']);
Route::get('/auth/callback/{provider}', [OAuthController::class, 'callback']);
Route::get('/public/project/{token}', [PublicProjectController::class, 'show']);

// Optional-auth session inspection (always returns {data: AuthUser|null})
Route::middleware(['auth.api:optional', 'session.origin'])->group(function (): void {
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);
});

// Authenticated user endpoints (identity & organization management across user's orgs)
Route::middleware(['auth.api:required', 'session.origin'])->group(function (): void {
    Route::get('/auth/identities', [AuthController::class, 'identities']);
    Route::get('/auth/link/{provider}', [OAuthController::class, 'link']);
    Route::delete('/auth/identities/{identity}', [AuthController::class, 'unlinkIdentity']);

    Route::get('/organizations', [OrganizationController::class, 'index']);
    Route::post('/organizations', [OrganizationController::class, 'store']);
    Route::get('/organizations/{organization}', [OrganizationController::class, 'show']);
    Route::patch('/organizations/{organization}', [OrganizationController::class, 'update']);
    Route::get('/organizations/{organization}/members', [OrganizationController::class, 'members']);
    Route::post('/organizations/{organization}/members', [OrganizationController::class, 'addMember']);
    Route::delete('/organizations/{organization}/members/{user}', [OrganizationController::class, 'removeMember']);

    Route::get('/invitations/mine', [ProjectInvitationController::class, 'mine']);
    Route::post('/invitations/{invitation}/accept', [ProjectInvitationController::class, 'accept']);
    Route::post('/invitations/{invitation}/decline', [ProjectInvitationController::class, 'decline']);

    Route::get('/notifications/preferences', [NotificationSettingsController::class, 'show']);
    Route::patch('/notifications/preferences', [NotificationSettingsController::class, 'update']);
    Route::post('/notifications/flow/test', [NotificationSettingsController::class, 'testFlow']);
});

// Tenant-scoped API endpoints (strictly isolated by active organization)
Route::middleware(['auth.api:required', 'session.origin', 'tenant'])->group(function (): void {
    // Projects
    Route::get('/projects', [ProjectController::class, 'index']);
    Route::post('/projects', [ProjectController::class, 'store']);
    Route::get('/projects/{project}', [ProjectController::class, 'show']);
    Route::patch('/projects/{project}', [ProjectController::class, 'update']);
    Route::delete('/projects/{project}', [ProjectController::class, 'destroy']);

    // Project client portal shares
    Route::get('/projects/{project}/shares', [ProjectShareController::class, 'index']);
    Route::post('/projects/{project}/shares', [ProjectShareController::class, 'store']);
    Route::delete('/projects/{project}/shares/{share}', [ProjectShareController::class, 'destroy']);

    // Project invitations & tenant members
    Route::get('/projects/{project}/invitations', [ProjectInvitationController::class, 'index']);
    Route::post('/projects/{project}/invitations', [ProjectInvitationController::class, 'store']);
    Route::delete('/invitations/{invitation}', [ProjectInvitationController::class, 'destroy']);
    Route::get('/members', [OrganizationController::class, 'tenantMembers']);

    // Sprints
    Route::get('/sprints', [SprintController::class, 'index']);
    Route::post('/sprints', [SprintController::class, 'store']);
    Route::get('/sprints/{sprint}', [SprintController::class, 'show']);
    Route::patch('/sprints/{sprint}', [SprintController::class, 'update']);
    Route::post('/sprints/{sprint}/start', [SprintController::class, 'start']);
    Route::post('/sprints/{sprint}/complete', [SprintController::class, 'complete']);
    Route::delete('/sprints/{sprint}', [SprintController::class, 'destroy']);

    // Tasks
    Route::get('/tasks', [TaskController::class, 'index']);
    Route::post('/tasks', [TaskController::class, 'store']);
    Route::post('/tasks/reorder', [TaskController::class, 'reorder']);
    Route::get('/tasks/{task}', [TaskController::class, 'show']);
    Route::patch('/tasks/{task}', [TaskController::class, 'update']);
    Route::delete('/tasks/{task}', [TaskController::class, 'destroy']);
    Route::post('/tasks/{task}/move', [TaskController::class, 'move']);
    Route::post('/tasks/{task}/archive', [TaskController::class, 'archive']);
    Route::post('/tasks/{task}/unarchive', [TaskController::class, 'unarchive']);
    Route::post('/tasks/{task}/subtasks', [TaskController::class, 'storeSubtask']);

    // Task notes
    Route::post('/tasks/{task}/notes', [TaskNoteController::class, 'store']);
    Route::patch('/tasks/{task}/notes/{note}', [TaskNoteController::class, 'update']);
    Route::delete('/tasks/{task}/notes/{note}', [TaskNoteController::class, 'destroy']);

    // Task links
    Route::post('/tasks/{task}/links', [TaskLinkController::class, 'store']);
    Route::delete('/tasks/{task}/links/{target}', [TaskLinkController::class, 'destroy']);

    // Task assignees
    Route::post('/tasks/{task}/assign', [TaskAssigneeController::class, 'store']);
    Route::delete('/tasks/{task}/assign/{user}', [TaskAssigneeController::class, 'destroy']);

    // Time tracking
    Route::get('/tasks/{task}/time', [TimeEntryController::class, 'index']);
    Route::post('/tasks/{task}/time', [TimeEntryController::class, 'store']);

    // Attachments
    Route::get('/tasks/{task}/attachments', [AttachmentController::class, 'index']);
    Route::post('/tasks/{task}/attachments', [AttachmentController::class, 'store']);
    Route::get('/attachments/{attachment}/download', [AttachmentController::class, 'download']);
    Route::delete('/attachments/{attachment}', [AttachmentController::class, 'destroy']);

    // API keys (scoped to active organization)
    Route::get('/keys', [ApiKeyController::class, 'index']);
    Route::post('/keys', [ApiKeyController::class, 'store']);
    Route::post('/keys/{apiKey}/revoke', [ApiKeyController::class, 'revoke']);
    Route::delete('/keys/{apiKey}', [ApiKeyController::class, 'destroy']);

    // Search, Stats, Audit
    Route::get('/search', SearchController::class);
    Route::get('/stats', StatsController::class);
    Route::get('/audit', AuditLogController::class);

    // R2 task archive batches & queued workspace exports (.zip / .tar.gz)
    Route::get('/archives', [TaskArchiveController::class, 'index']);
    Route::get('/archives/{archiveBatch}/download', [TaskArchiveController::class, 'download']);

    Route::get('/exports', [ExportJobController::class, 'index']);
    Route::post('/exports', [ExportJobController::class, 'store']);
    Route::get('/exports/{exportJob}', [ExportJobController::class, 'show']);
    Route::get('/exports/{exportJob}/download', [ExportJobController::class, 'download']);
});
