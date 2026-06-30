# 🚀 Quick Fix: Logo & Favicon 404 Error

## Masalah
Error 404 pada logo dan favicon karena file ada di local tapi database mengarah ke production server.

## ✅ Solusi Tercepat (5 menit)

### 1. Login ke Admin Panel Production
```
URL: https://ds.keetech.my.id/admin
```

### 2. Upload Ulang Logo & Favicon
1. **Masuk ke menu "Pengaturan"**
2. **Tab "Umum" atau "Store Settings"**
3. **Upload Logo:**
   - Klik "Choose File" di bagian Logo
   - Pilih file logo dari local: `/Applications/MAMP/htdocs/ds/backend/storage/app/public/logos/tmNAETpu3MqFPBwzcedety7CPTePSx2MbiWHp52W.png`
   - Klik "Upload" atau "Save"

4. **Upload Favicon:**
   - Klik "Choose File" di bagian Favicon  
   - Pilih file favicon dari local: `/Applications/MAMP/htdocs/ds/backend/storage/app/public/favicons/jQqFQJybENnQh3rs68GscwwnEmL0gJXrOvhz268p.png`
   - Klik "Upload" atau "Save"

### 3. Verifikasi
1. **Refresh halaman customer:** `https://ds.keetech.my.id`
2. **Check logo muncul** di header/navbar
3. **Check favicon** di browser tab

## 🔧 Alternatif: Via aaPanel File Manager

### 1. Login aaPanel
```
URL: https://your-server-ip:7800
```

### 2. Upload Files Manual
1. **Buka File Manager**
2. **Navigate ke:** `/www/wwwroot/ds.keetech.my.id/storage/app/public/`
3. **Buat folder jika belum ada:**
   - `logos/`
   - `favicons/`
4. **Upload files:**
   - Upload `tmNAETpu3MqFPBwzcedety7CPTePSx2MbiWHp52W.png` ke folder `logos/`
   - Upload `jQqFQJybENnQh3rs68GscwwnEmL0gJXrOvhz268p.png` ke folder `favicons/`

### 3. Set Permissions
```bash
chmod -R 755 /www/wwwroot/ds.keetech.my.id/storage/
```

### 4. Check Symlink
```bash
cd /www/wwwroot/ds.keetech.my.id
php artisan storage:link
```

## 🧪 Test URLs

Setelah upload, test URL ini di browser:
```
https://ds.keetech.my.id/storage/logos/tmNAETpu3MqFPBwzcedety7CPTePSx2MbiWHp52W.png
https://ds.keetech.my.id/storage/favicons/jQqFQJybENnQh3rs68GscwwnEmL0gJXrOvhz268p.png
```

**Harus return 200 OK, bukan 404!**

## 🎯 Rekomendasi

**Untuk kedepannya:**
1. **Selalu upload via admin panel** (otomatis sync ke server)
2. **Atau setup proper deployment** yang include file sync
3. **Backup storage folder** secara berkala

**Development Setup:**
1. **Gunakan database production** untuk development consistency
2. **Atau setup local database** yang sync dengan production
3. **Update .env** dengan kredensial database yang benar

## 📞 Jika Masih Bermasalah

1. **Check web server config** (Nginx/Apache)
2. **Check .htaccess** tidak memblokir /storage/
3. **Check file permissions** 755 untuk folders, 644 untuk files
4. **Restart web server** setelah perubahan

---

**💡 Tips:** Upload via admin panel adalah cara termudah dan paling aman!