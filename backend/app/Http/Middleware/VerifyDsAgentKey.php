<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class VerifyDsAgentKey
{
    public function handle(Request $request, Closure $next): Response
    {
        $configuredKey = trim((string) env('DS_AGENT_API_KEY', ''));
        $providedKey = trim((string) ($request->bearerToken() ?: $request->header('X-API-Key', '')));

        if ($configuredKey === '' || $providedKey === '' || ! hash_equals($configuredKey, $providedKey)) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. Invalid or missing DS Agent API key.',
                'data' => null,
            ], 401);
        }

        return $next($request);
    }
}
