<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Setting;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class SettingController extends Controller
{
    public function index()
    {
        $settings = Setting::getAll();
        
        // Add full URLs for assets
        if (!empty($settings['store_logo'])) {
            $settings['store_logo_url'] = asset('storage/' . $settings['store_logo']);
        }
        
        if (!empty($settings['store_favicon'])) {
            $settings['store_favicon_url'] = asset('storage/' . $settings['store_favicon']);
        }
        
        // Cast coordinates to float to prevent frontend .toFixed() errors
        if (isset($settings['store_latitude'])) {
            $settings['store_latitude'] = (float) $settings['store_latitude'];
        }
        if (isset($settings['store_longitude'])) {
            $settings['store_longitude'] = (float) $settings['store_longitude'];
        }

        // Store Open/Closed/Holiday Status
        $statusMode = $settings['store_status_mode'] ?? 'open';
        $openTime = $settings['store_open_time'] ?? '10:00';
        $closeTime = $settings['store_close_time'] ?? '21:00';
        $closedMessage = $settings['store_closed_message'] ?? 'Maaf, outlet sedang tutup sementara. Kami siap melayani kembali saat jam operasional.';
        $holidayMessage = $settings['store_holiday_message'] ?? 'Outlet sedang libur sementara. Terima kasih atas pengertiannya, sampai jumpa kembali!';
        $holidayUntil = $settings['store_holiday_until'] ?? '';

        $isOpen = true;
        if (in_array($statusMode, ['closed', 'holiday'], true)) {
            $isOpen = false;
        } elseif ($statusMode === 'auto') {
            $nowTime = now('Asia/Jakarta')->format('H:i');
            if ($openTime <= $closeTime) {
                $isOpen = ($nowTime >= $openTime && $nowTime < $closeTime);
            } else {
                $isOpen = ($nowTime >= $openTime || $nowTime < $closeTime);
            }
        }

        $settings['store_status_mode'] = $statusMode;
        $settings['store_open_time'] = $openTime;
        $settings['store_close_time'] = $closeTime;
        $settings['store_closed_message'] = $closedMessage;
        $settings['store_holiday_message'] = $holidayMessage;
        $settings['store_holiday_until'] = $holidayUntil;
        $settings['store_is_open'] = $isOpen;
        $settings['store_is_holiday'] = ($statusMode === 'holiday');
        $settings['store_operating_hours_label'] = "{$openTime} – {$closeTime} WIB";
        
        return response()->json($settings);
    }

    public function update(Request $request)
    {
        $validated = $request->validate([
            'store_name' => 'nullable|string|max:255',
            'store_address' => 'nullable|string|max:500',
            'store_phone' => 'nullable|string|max:20',
            'store_instagram' => 'nullable|string|max:255',
            'store_latitude' => 'nullable|numeric|between:-90,90',
            'store_longitude' => 'nullable|numeric|between:-180,180',
            'store_status_mode' => 'nullable|in:auto,open,closed,holiday',
            'store_open_time' => 'nullable|date_format:H:i',
            'store_close_time' => 'nullable|date_format:H:i',
            'store_closed_message' => 'nullable|string|max:500',
            'store_holiday_message' => 'nullable|string|max:500',
            'store_holiday_until' => 'nullable|string|max:120',
            'mail_host' => 'nullable|string|max:255',
            'mail_port' => 'nullable|string|max:10',
            'mail_username' => 'nullable|string|max:255',
            'mail_password' => 'nullable|string|max:255',
            'mail_encryption' => 'nullable|string|max:20',
            'mail_from_address' => 'nullable|string|max:255',
            'mail_from_name' => 'nullable|string|max:255',
            // Midtrans Settings
            'midtrans_enabled' => 'nullable|boolean',
            'midtrans_client_key' => 'nullable|string|max:255',
            'midtrans_server_key' => 'nullable|string|max:255',
            'midtrans_mode' => 'nullable|in:sandbox,production',
            // Xendit Settings
            'xendit_enabled' => 'nullable|boolean',
            'xendit_secret_key' => 'nullable|string|max:255',
            'xendit_callback_token' => 'nullable|string|max:255',
            // n8n Notification Settings
            'n8n_notification_enabled' => 'nullable|boolean',
            'n8n_webhook_url' => 'nullable|string|max:500',
        ]);

        foreach ($validated as $key => $value) {
            if ($value !== null) {
                Setting::set($key, $value);
            }
        }

        return response()->json([
            'message' => 'Settings updated successfully',
            'data' => Setting::getAll()
        ]);
    }

    public function uploadLogo(Request $request)
    {
        $request->validate([
            'logo' => 'required|mimes:jpeg,png,jpg,gif,svg|max:2048',
        ]);

        // Delete old logo if exists
        $oldLogo = Setting::get('store_logo');
        if ($oldLogo && Storage::disk('public')->exists($oldLogo)) {
            Storage::disk('public')->delete($oldLogo);
            // Also delete from public path if exists
            if (file_exists(public_path($oldLogo))) {
                @unlink(public_path($oldLogo));
            }
        }

        // Store new logo
        $path = $request->file('logo')->store('logos', 'public');
        Setting::set('store_logo', $path);

        // Copy directly to public path for aaPanel compatibility
        $storagePath = storage_path('app/public/' . $path);
        $publicPath = public_path($path);
        if (!file_exists(dirname($publicPath))) {
            mkdir(dirname($publicPath), 0755, true);
        }
        @copy($storagePath, $publicPath);

        return response()->json([
            'message' => 'Logo uploaded successfully',
            'path' => $path,
            'url' => Storage::url($path)
        ]);
    }

    public function deleteLogo()
    {
        $logo = Setting::get('store_logo');
        if ($logo && Storage::disk('public')->exists($logo)) {
            Storage::disk('public')->delete($logo);
        }
        Setting::set('store_logo', null);

        return response()->json(['message' => 'Logo deleted successfully']);
    }

    public function uploadFavicon(Request $request)
    {
        $request->validate([
            'favicon' => 'required|mimes:jpeg,png,gif,ico,svg|max:1024',
        ]);

        // Delete old favicon if exists
        $oldFavicon = Setting::get('store_favicon');
        if ($oldFavicon && Storage::disk('public')->exists($oldFavicon)) {
            Storage::disk('public')->delete($oldFavicon);
            // Also delete from public path if exists
            if (file_exists(public_path($oldFavicon))) {
                @unlink(public_path($oldFavicon));
            }
        }

        // Store new favicon
        $path = $request->file('favicon')->store('favicons', 'public');
        Setting::set('store_favicon', $path);

        // Copy directly to public path for aaPanel compatibility
        $storagePath = storage_path('app/public/' . $path);
        $publicPath = public_path($path);
        if (!file_exists(dirname($publicPath))) {
            mkdir(dirname($publicPath), 0755, true);
        }
        @copy($storagePath, $publicPath);

        return response()->json([
            'message' => 'Favicon uploaded successfully',
            'path' => $path,
            'url' => Storage::url($path)
        ]);
    }

    public function testNotification(Request $request)
    {
        $result = \App\Services\TelegramNotificationService::sendTestNotification($request->n8n_webhook_url);
        
        if ($result['success']) {
            return response()->json(['message' => $result['message']]);
        }
        
        return response()->json(['message' => $result['message']], 422);
    }

}
