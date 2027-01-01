<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->timestamp('archived_at')->nullable()->after('completed_at');
            $table->foreignUuid('archived_by_user_id')
                ->nullable()
                ->after('archived_at')
                ->constrained('users')
                ->nullOnDelete();

            $table->index(['organization_id', 'archived_at']);
        });

        Schema::create('task_archive_batches', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
            $table->string('disk', 32)->default('r2');
            $table->string('storage_path', 512);
            $table->unsignedInteger('task_count');
            $table->json('task_keys');
            $table->unsignedBigInteger('size_bytes')->default(0);
            $table->timestamp('exported_at');
            $table->timestamp('expires_at');
            $table->timestamp('purged_at')->nullable();
            $table->timestamps();

            $table->index(['organization_id', 'exported_at']);
            $table->index(['purged_at', 'expires_at']);
        });

        Schema::create('export_jobs', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('project_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignUuid('requested_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('requested_by_name')->nullable();
            $table->string('scope', 32)->default('organization'); // organization | project | tasks
            $table->string('format', 16)->default('zip'); // zip | tar.gz
            $table->json('filters')->nullable();
            $table->string('status', 32)->default('pending'); // pending | processing | completed | failed
            $table->string('disk', 32)->default('local');
            $table->string('storage_path', 512)->nullable();
            $table->string('filename', 255)->nullable();
            $table->unsignedBigInteger('size_bytes')->default(0);
            $table->unsignedInteger('task_count')->default(0);
            $table->text('error_message')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamps();

            $table->index(['organization_id', 'status']);
            $table->index(['organization_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('export_jobs');
        Schema::dropIfExists('task_archive_batches');

        Schema::table('tasks', function (Blueprint $table) {
            $table->dropIndex(['organization_id', 'archived_at']);
            $table->dropConstrainedForeignId('archived_by_user_id');
            $table->dropColumn('archived_at');
        });
    }
};
