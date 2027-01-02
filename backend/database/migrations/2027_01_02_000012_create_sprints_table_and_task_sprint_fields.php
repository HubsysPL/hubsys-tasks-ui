<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sprints', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('project_id')->constrained()->cascadeOnDelete();
            $table->string('name', 120);
            $table->text('goal')->nullable();
            $table->string('status', 32)->default('planned');
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('ends_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->index(['organization_id', 'project_id', 'status']);
            $table->index(['organization_id', 'status']);
        });

        Schema::table('tasks', function (Blueprint $table) {
            $table->foreignUuid('sprint_id')->nullable()->after('project_id')->constrained('sprints')->nullOnDelete();
            $table->unsignedInteger('sort_order')->default(0)->after('sprint_id');

            $table->index(['organization_id', 'sprint_id', 'sort_order']);
        });
    }

    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->dropIndex(['organization_id', 'sprint_id', 'sort_order']);
            $table->dropConstrainedForeignId('sprint_id');
            $table->dropColumn('sort_order');
        });

        Schema::dropIfExists('sprints');
    }
};
