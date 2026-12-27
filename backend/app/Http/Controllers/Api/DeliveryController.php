<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DeliveryProvider;
use App\Models\DeliveryQuote;
use App\Models\DeliverySetting;
use App\Services\DeliveryService;
use Exception;
use Illuminate\Http\Request;

class DeliveryController extends Controller
{
    public function __construct(private DeliveryService $deliveryService) {}

    /**
     * Public: Get store delivery settings & availability
     */
    public function settings()
    {
        $settings = DeliverySetting::getSettings();

        return response()->json([
            'store_name' => $settings->store_name,
            'store_address' => $settings->store_address,
            'store_latitude' => (float) $settings->store_latitude,
            'store_longitude' => (float) $settings->store_longitude,
            'minimum_order' => (float) $settings->minimum_order,
            'is_delivery_active' => (bool) $settings->is_delivery_active,
            'is_available_now' => $settings->isDeliveryAvailable(),
            'operating_hours' => $settings->operating_hours,
        ]);
    }

    /**
     * Public: Check shipping cost (ongkir) by saved address_id or direct lat/lng
     */
    public function checkOngkir(Request $request)
    {
        $validated = $request->validate([
            'address_id' => 'nullable|exists:customer_addresses,id',
            'latitude' => 'required_without:address_id|nullable|numeric|between:-90,90',
            'longitude' => 'required_without:address_id|nullable|numeric|between:-180,180',
            'subtotal' => 'nullable|numeric|min:0',
        ]);

        $subtotal = (float) ($validated['subtotal'] ?? 0);

        try {
            if (!empty($validated['address_id'])) {
                $result = $this->deliveryService->calculateDeliveryOptions($validated['address_id'], $subtotal);
            } else {
                $result = $this->deliveryService->calculateDeliveryOptionsByCoords(
                    (float) $validated['latitude'],
                    (float) $validated['longitude'],
                    null,
                    $subtotal
                );
            }

            return response()->json($result);
        } catch (Exception $e) {
            return response()->json([
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Admin: Update delivery settings
     */
    public function updateSettings(Request $request)
    {
        $validated = $request->validate([
            'store_name' => 'required|string|max:255',
            'store_address' => 'required|string|max:500',
            'store_latitude' => 'required|numeric|between:-90,90',
            'store_longitude' => 'required|numeric|between:-180,180',
            'minimum_order' => 'required|numeric|min:0',
            'is_delivery_active' => 'required|boolean',
            'operating_hours' => 'nullable|array',
        ]);

        $settings = DeliverySetting::getSettings();
        $settings->update($validated);

        // Clear cached quotes when store coordinates change
        DeliveryQuote::truncate();

        return response()->json($settings->fresh());
    }

    /**
     * Admin: List all delivery providers
     */
    public function providers()
    {
        return response()->json(DeliveryProvider::orderBy('priority')->orderBy('id')->get());
    }

    /**
     * Admin: Create a delivery provider
     */
    public function storeProvider(Request $request)
    {
        $validated = $request->validate([
            'code' => 'required|string|max:50|unique:delivery_providers,code',
            'name' => 'required|string|max:100',
            'type' => 'required|in:instant,same_day,next_day',
            'is_active' => 'boolean',
            'priority' => 'integer|min:0',
            'base_cost' => 'required|numeric|min:0',
            'cost_per_km' => 'required|numeric|min:0',
            'max_distance' => 'required|numeric|min:0.5',
            'base_time_minutes' => 'required|integer|min:1',
            'time_per_km_minutes' => 'required|integer|min:0',
        ]);

        $provider = DeliveryProvider::create($validated);
        DeliveryQuote::truncate();

        return response()->json($provider, 201);
    }

    /**
     * Admin: Update a delivery provider
     */
    public function updateProvider(Request $request, DeliveryProvider $provider)
    {
        $validated = $request->validate([
            'name' => 'sometimes|string|max:100',
            'type' => 'sometimes|in:instant,same_day,next_day',
            'is_active' => 'sometimes|boolean',
            'priority' => 'sometimes|integer|min:0',
            'base_cost' => 'sometimes|numeric|min:0',
            'cost_per_km' => 'sometimes|numeric|min:0',
            'max_distance' => 'sometimes|numeric|min:0.5',
            'base_time_minutes' => 'sometimes|integer|min:1',
            'time_per_km_minutes' => 'sometimes|integer|min:0',
        ]);

        $provider->update($validated);
        DeliveryQuote::truncate();

        return response()->json($provider->fresh());
    }

    /**
     * Admin: Delete a delivery provider
     */
    public function destroyProvider(DeliveryProvider $provider)
    {
        $provider->delete();
        DeliveryQuote::truncate();

        return response()->json(['message' => 'Kurir dihapus']);
    }
}
