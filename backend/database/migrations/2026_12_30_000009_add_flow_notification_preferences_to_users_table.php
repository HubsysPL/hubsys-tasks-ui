<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->boolean('flow_notifications_enabled')->default(true)->after('is_superadmin');
            $table->string('flow_target', 191)->nullable()->after('flow_notifications_enabled');
            $table->json('flow_events')->nullable()->after('flow_target');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn(['flow_notifications_enabled', 'flow_target', 'flow_events']);
        });
    }
};
