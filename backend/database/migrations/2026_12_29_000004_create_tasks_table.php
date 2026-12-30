<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tasks', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('project_id')->constrained()->cascadeOnDelete();
            $table->uuid('parent_id')->nullable();
            $table->foreignUuid('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('key', 32);
            $table->string('title');
            $table->text('description')->nullable();
            $table->string('status', 32)->default('TODO');
            $table->string('priority', 32)->default('MEDIUM');
            $table->string('tags')->nullable();
            $table->string('branch')->nullable();
            $table->unsignedInteger('estimate_min')->nullable();
            $table->timestamp('due_date')->nullable();
            $table->string('agent_name')->nullable();
            $table->string('assignee_name')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->unique(['organization_id', 'key']);
            $table->index(['organization_id', 'project_id', 'status']);
            $table->index(['organization_id', 'priority']);
        });

        // Self-referencing FK must be added after table creation for PostgreSQL 16 compatibility.
        Schema::table('tasks', function (Blueprint $table) {
            $table->foreign('parent_id')->references('id')->on('tasks')->nullOnDelete();
        });

        Schema::create('task_assignees', function (Blueprint $table) {
            $table->foreignUuid('task_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('user_id')->constrained()->cascadeOnDelete();
            $table->timestamps();

            $table->primary(['task_id', 'user_id']);
        });

        Schema::create('task_notes', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('task_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('author_name')->nullable();
            $table->text('note');
            $table->timestamps();

            $table->index(['organization_id', 'task_id']);
        });

        Schema::create('task_links', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('source_task_id')->constrained('tasks')->cascadeOnDelete();
            $table->foreignUuid('target_task_id')->constrained('tasks')->cascadeOnDelete();
            $table->string('link_type', 32);
            $table->timestamps();

            $table->unique(['source_task_id', 'target_task_id', 'link_type']);
            $table->index(['organization_id', 'source_task_id']);
        });

        Schema::create('time_entries', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('task_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('agent_name')->default('system');
            $table->unsignedInteger('minutes');
            $table->text('note')->nullable();
            $table->timestamp('started_at')->useCurrent();
            $table->timestamps();

            $table->index(['organization_id', 'task_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('time_entries');
        Schema::dropIfExists('task_links');
        Schema::dropIfExists('task_notes');
        Schema::dropIfExists('task_assignees');
        Schema::dropIfExists('tasks');
    }
};
