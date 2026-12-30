<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('projects', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
            $table->uuid('parent_id')->nullable();
            $table->string('slug', 64);
            $table->string('name');
            $table->string('prefix', 16);
            $table->string('color', 32)->default('blue');
            $table->string('status', 32)->default('active');
            $table->boolean('is_active')->default(true);
            $table->text('description')->nullable();
            $table->string('logo_url')->nullable();
            $table->string('repository_url')->nullable();
            $table->string('website')->nullable();
            $table->string('contact_email')->nullable();
            $table->string('matrix_room_id')->nullable();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamp('sprint_deadline')->nullable();
            $table->timestamps();

            $table->unique(['organization_id', 'slug']);
            $table->index(['organization_id', 'is_active']);
        });

        // Self-referencing FK must be added after table creation for PostgreSQL 16 compatibility.
        Schema::table('projects', function (Blueprint $table) {
            $table->foreign('parent_id')->references('id')->on('projects')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('projects');
    }
};
