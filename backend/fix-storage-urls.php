<?php
/**
 * Script untuk memperbaiki masalah logo/favicon 404
 * Jalankan: php fix-storage-urls.php
 */

require_once 'vendor/autoload.php';

// Load Laravel app
$app = require_once 'bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Models\Setting;
use Illuminate\Support\Facades\Storage;

echo "🔧 Memperbaiki masalah Storage URLs...\n\n";

// 1. Check current settings
echo "📋 Current Settings:\n";
$logo = Setting::get('store_logo');
$favicon = Setting::get('store_favicon');

echo "Logo: " . ($logo ?: 'Not set') . "\n";
echo "Favicon: " . ($favicon ?: 'Not set') . "\n\n";

// 2. Check if files exist in storage
echo "📁 Checking Storage Files:\n";

if ($logo) {
    $logoExists = Storage::disk('public')->exists($logo);
    echo "Logo file exists: " . ($logoExists ? '✅ Yes' : '❌ No') . " - {$logo}\n";
    
    if ($logoExists) {
        $logoUrl = asset('storage/' . $logo);
        echo "Logo URL: {$logoUrl}\n";
    }
}

if ($favicon) {
    $faviconExists = Storage::disk('public')->exists($favicon);
    echo "Favicon file exists: " . ($faviconExists ? '✅ Yes' : '❌ No') . " - {$favicon}\n";
    
    if ($faviconExists) {
        $faviconUrl = asset('storage/' . $favicon);
        echo "Favicon URL: {$faviconUrl}\n";
    }
}

echo "\n";

// 3. List actual files in storage
echo "📂 Files in Storage:\n";

$logoFiles = Storage::disk('public')->files('logos');
$faviconFiles = Storage::disk('public')->files('favicons');

echo "Logo files found:\n";
foreach ($logoFiles as $file) {
    echo "  - {$file}\n";
}

echo "Favicon files found:\n";
foreach ($faviconFiles as $file) {
    echo "  - {$file}\n";
}

echo "\n";

// 4. Auto-fix if possible
echo "🔨 Auto-fixing...\n";

// If setting points to non-existent file but we have files in storage
if ($logo && !Storage::disk('public')->exists($logo) && !empty($logoFiles)) {
    $newLogo = $logoFiles[0]; // Use first available logo
    Setting::set('store_logo', $newLogo);
    echo "✅ Updated logo setting to: {$newLogo}\n";
}

if ($favicon && !Storage::disk('public')->exists($favicon) && !empty($faviconFiles)) {
    $newFavicon = $faviconFiles[0]; // Use first available favicon
    Setting::set('store_favicon', $newFavicon);
    echo "✅ Updated favicon setting to: {$newFavicon}\n";
}

// 5. Generate URLs for testing
echo "\n🌐 Test URLs:\n";
$updatedLogo = Setting::get('store_logo');
$updatedFavicon = Setting::get('store_favicon');

if ($updatedLogo) {
    echo "Logo: " . asset('storage/' . $updatedLogo) . "\n";
}
if ($updatedFavicon) {
    echo "Favicon: " . asset('storage/' . $updatedFavicon) . "\n";
}

echo "\n✅ Done! Test the URLs above in your browser.\n";
echo "💡 If still 404, you need to upload the files to production server.\n";
echo "📖 See SYNC_STORAGE_TO_PRODUCTION.md for detailed instructions.\n";