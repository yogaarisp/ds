<?php

use App\Http\Controllers\Api\V1\DsMcpController;
use App\Http\Middleware\VerifyDsAgentKey;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->middleware([VerifyDsAgentKey::class])->group(function () {
    Route::get('/mcp/tools', [DsMcpController::class, 'tools']);
    Route::post('/mcp', [DsMcpController::class, 'handle']);
    Route::post('/mcp/tools/{tool}', [DsMcpController::class, 'callToolDirect']);
});
