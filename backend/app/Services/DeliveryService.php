<?php

namespace App\Services;

use App\Models\DeliveryProvider;
use App\Models\DeliverySetting;
use App\Models\DeliveryQuote;
use App\Models\CustomerAddress;
use Exception;

class DeliveryService
{
    /**
     * Calculate delivery options for a saved customer address
     */
    public function calculateDeliveryOptions($addressId, float $subtotal = 0): array
    {
        $address = CustomerAddress::findOrFail($addressId);

        if ($address->latitude === null || $address->longitude === null) {
            throw new Exception('Alamat belum memiliki titik koordinat lokasi. Silakan edit alamat dan ambil lokasi GPS.');
        }

        return $this->calculateDeliveryOptionsByCoords(
            (float) $address->latitude,
            (float) $address->longitude,
            $address,
            $subtotal
        );
    }

    /**
     * Calculate delivery options by destination coordinates
     */
    public function calculateDeliveryOptionsByCoords(float $destLat, float $destLng, ?CustomerAddress $address = null, float $subtotal = 0): array
    {
        $settings = DeliverySetting::getSettings();

        if (!$settings->isDeliveryAvailable()) {
            throw new Exception('Layanan delivery sedang tidak tersedia saat ini');
        }

        $storeCoords = $settings->getCoordinates();
        $customerCoords = [
            'lat' => $destLat,
            'lng' => $destLng,
        ];

        $distance = $this->calculateDistance(
            $storeCoords['lat'],
            $storeCoords['lng'],
            $customerCoords['lat'],
            $customerCoords['lng']
        );

        $providers = DeliveryProvider::getActive();
        $options = [];

        foreach ($providers as $provider) {
            if (!$provider->canDeliver($distance)) {
                continue;
            }

            if ($provider->code === 'kurir_toko_cod') {
                $time = (int) $provider->calculateTime($distance);
                $options[] = [
                    'provider' => $provider->code,
                    'name' => $provider->name,
                    'type' => $provider->type,
                    'cost' => 0.0,
                    'original_cost' => 0.0,
                    'is_free_shipping' => true,
                    'free_shipping_reason' => 'Janjian titik temu via WA',
                    'free_shipping_min_order' => null,
                    'estimated_minutes' => $time,
                    'distance_km' => round($distance, 2),
                    'can_deliver' => true,
                    'cached' => false,
                ];
                continue;
            }

            if ($provider->code === 'kurir_toko') {
                $normalCost = ceil($provider->calculateCost($distance) / 500) * 500;
                $time = (int) $provider->calculateTime($distance);
                $cost = $normalCost;
                $originalCost = $normalCost;
                $isFreeShipping = false;
                $freeShippingReason = null;
                $freeShippingMinOrder = null;

                if ($distance <= 2.0) {
                    $cost = 0;
                    $originalCost = $normalCost;
                    $isFreeShipping = true;
                    $freeShippingReason = 'Gratis ongkir radius <= 2 km';
                } elseif ($distance <= 5.0) {
                    $flatCost = 7000;
                    $originalCost = $flatCost;
                    $freeShippingMinOrder = 60000;
                    if ($subtotal >= 60000) {
                        $cost = 0;
                        $isFreeShipping = true;
                        $freeShippingReason = 'Gratis ongkir min. belanja Rp 60.000';
                    } else {
                        $cost = $flatCost;
                    }
                }

                $options[] = [
                    'provider' => $provider->code,
                    'name' => $provider->name,
                    'type' => $provider->type,
                    'cost' => (float) $cost,
                    'original_cost' => (float) $originalCost,
                    'is_free_shipping' => $isFreeShipping,
                    'free_shipping_reason' => $freeShippingReason,
                    'free_shipping_min_order' => $freeShippingMinOrder,
                    'estimated_minutes' => $time,
                    'distance_km' => round($distance, 2),
                    'can_deliver' => true,
                    'cached' => false,
                ];
                continue;
            }

            $cached = DeliveryQuote::findCached(
                $provider->code,
                $storeCoords['lat'],
                $storeCoords['lng'],
                $customerCoords['lat'],
                $customerCoords['lng']
            );

            if ($cached) {
                $options[] = [
                    'provider' => $provider->code,
                    'name' => $provider->name,
                    'type' => $provider->type,
                    'cost' => (float) $cached->cost,
                    'estimated_minutes' => (int) $cached->estimated_minutes,
                    'distance_km' => round($distance, 2),
                    'can_deliver' => true,
                    'cached' => true,
                ];
                continue;
            }

            $cost = $provider->calculateCost($distance);
            $time = $provider->calculateTime($distance);
            $adjusted = $this->applyConditions($cost, $time);

            DeliveryQuote::cache(
                $provider->code,
                $storeCoords['lat'],
                $storeCoords['lng'],
                $customerCoords['lat'],
                $customerCoords['lng'],
                $adjusted['cost'],
                $adjusted['time'],
                $provider->type
            );

            $options[] = [
                'provider' => $provider->code,
                'name' => $provider->name,
                'type' => $provider->type,
                'cost' => (float) $adjusted['cost'],
                'estimated_minutes' => (int) $adjusted['time'],
                'distance_km' => round($distance, 2),
                'can_deliver' => true,
                'cached' => false,
            ];
        }

        if (empty($options)) {
            throw new Exception('Jarak terlalu jauh (' . round($distance, 1) . ' km). Tidak ada kurir yang menjangkau alamat ini.');
        }

        usort($options, fn($a, $b) => $a['cost'] <=> $b['cost']);

        return [
            'address' => $address ? [
                'id' => $address->id,
                'label' => $address->label,
                'recipient_name' => $address->recipient_name,
                'address' => $address->full_address,
                'coordinates' => $customerCoords,
            ] : [
                'coordinates' => $customerCoords,
            ],
            'store_coordinates' => $storeCoords,
            'distance_km' => round($distance, 2),
            'delivery_options' => $options,
            'minimum_order' => (float) $settings->minimum_order,
        ];
    }

    private function calculateDistance($lat1, $lon1, $lat2, $lon2): float
    {
        $earthRadius = 6371;
        $dLat = deg2rad($lat2 - $lat1);
        $dLon = deg2rad($lon2 - $lon1);

        $a = sin($dLat / 2) * sin($dLat / 2) +
            cos(deg2rad($lat1)) * cos(deg2rad($lat2)) *
            sin($dLon / 2) * sin($dLon / 2);

        $c = 2 * atan2(sqrt($a), sqrt(1 - $a));

        return $earthRadius * $c;
    }

    private function applyConditions($baseCost, $baseTime): array
    {
        $adjustment = 1.0;

        $currentHour = (int) now()->format('H');
        if (($currentHour >= 11 && $currentHour <= 14) || ($currentHour >= 18 && $currentHour <= 21)) {
            $adjustment += 0.15;
        }

        if (now()->isWeekend()) {
            $adjustment += 0.1;
        }

        return [
            'cost' => ceil(($baseCost * $adjustment) / 500) * 500,
            'time' => (int) ($baseTime * $adjustment),
        ];
    }

    public function validateMinimumOrder($cartTotal): bool
    {
        $settings = DeliverySetting::getSettings();

        if ($cartTotal < $settings->minimum_order) {
            throw new Exception("Minimum order untuk delivery adalah Rp " . number_format($settings->minimum_order, 0, ',', '.'));
        }

        return true;
    }

    public function createDeliveryOrder($provider, $transactionId, $addressId, $deliveryOption): array
    {
        return [
            'success' => true,
            'tracking_id' => 'DS' . time() . rand(1000, 9999),
            'provider' => $provider,
            'estimated_delivery' => now()->addMinutes($deliveryOption['estimated_minutes'] ?? 30),
            'status' => 'confirmed',
        ];
    }
}
