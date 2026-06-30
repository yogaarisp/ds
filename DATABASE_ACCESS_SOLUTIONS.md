# 🔧 Solusi Akses Database Production dari Local

## Masalah
Database di aaPanel tidak bisa diakses dari luar (external access disabled) untuk keamanan.

## ✅ Solusi yang Tersedia

### 1. **SSH Tunnel (Recommended)**
```bash
# Buat SSH tunnel ke server
ssh -L 3307:localhost:3306 user@ds.keetech.my.id

# Update .env untuk menggunakan tunnel
DB_HOST=127.0.0.1
DB_PORT=3307
```

### 2. **Enable Remote Access di aaPanel**
1. Login aaPanel
2. Database → MySQL → Remote Access
3. Add IP address komputer local Anda
4. Restart MySQL service

### 3. **Gunakan phpMyAdmin untuk Query**
```sql
-- Login ke: https://db.keetech.my.id/phpmyadmin_49774dac6200d7ac/
-- Jalankan query untuk cek logo/favicon:
SELECT * FROM settings WHERE `key` IN ('store_logo', 'store_favicon');
```

### 4. **Deploy ke Production untuk Testing**
```bash
# Upload project ke server dan test di sana
rsync -avz /Applications/MAMP/htdocs/ds/ user@server:/www/wwwroot/ds.keetech.my.id/
```

## 🎯 **Solusi Praktis untuk Logo/Favicon**

**Tanpa perlu akses database, langsung fix via admin panel:**

### A. Login Admin Production
```
URL: https://ds.keetech.my.id/admin
Username: [your admin username]
Password: [your admin password]
```

### B. Upload Logo/Favicon Baru
1. Menu **Pengaturan**
2. Upload logo dan favicon
3. File otomatis tersimpan di server production

### C. Atau Copy Files Manual
**Via aaPanel File Manager:**
1. Login aaPanel
2. File Manager → `/www/wwwroot/ds.keetech.my.id/storage/app/public/`
3. Upload files:
   - `logos/tmNAETpu3MqFPBwzcedety7CPTePSx2MbiWHp52W.png`
   - `favicons/jQqFQJybENnQh3rs68GscwwnEmL0gJXrOvhz268p.png`

## 🔍 **Debug Current Settings**

**Via Browser Console:**
```javascript
// Buka https://ds.keetech.my.id
// Console browser, jalankan:
fetch('/api/settings')
  .then(r => r.json())
  .then(data => {
    console.log('Logo:', data.store_logo);
    console.log('Favicon:', data.store_favicon);
    console.log('Logo URL:', data.store_logo_url);
    console.log('Favicon URL:', data.store_favicon_url);
  });
```

**Via cURL:**
```bash
curl -s https://ds.keetech.my.id/api/settings | jq '.store_logo, .store_favicon'
```

## 📋 **Development Setup Recommendations**

### Option 1: Local Database
```bash
# Setup local MySQL dengan data production
mysqldump -h ds.keetech.my.id -u root -p dimsum_pos > backup.sql
mysql -u root -p dimsum_pos_local < backup.sql

# Update .env untuk local
DB_HOST=127.0.0.1
DB_PORT=8889  # MAMP port
DB_DATABASE=dimsum_pos_local
```

### Option 2: Hybrid Development
```bash
# Gunakan production database via SSH tunnel
# Tapi file storage tetap local untuk development
```

### Option 3: Full Production Development
```bash
# Develop langsung di server production
# Atau setup staging server yang identik
```

## 🚀 **Quick Fix Commands**

**Jika sudah bisa akses database:**
```php
// Reset logo/favicon settings
php artisan tinker
Setting::set('store_logo', null);
Setting::set('store_favicon', null);
```

**Test file access:**
```bash
curl -I https://ds.keetech.my.id/storage/logos/filename.png
# Should return 200, not 404
```

---

**💡 Rekomendasi:** Untuk sekarang, gunakan admin panel untuk upload ulang logo/favicon. Ini cara tercepat dan paling aman!