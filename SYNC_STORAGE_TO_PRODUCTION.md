# Sync Storage Files to Production Server

## Masalah Logo/Favicon 404

Error yang Anda alami disebabkan karena:
1. Database ada di production server (aaPanel)
2. File logo/favicon ada di local storage
3. URL mengarah ke production tapi file tidak ada di server

## Solusi 1: Upload Ulang Logo/Favicon via Admin Panel

**Langkah termudah:**
1. Login ke admin panel: `https://ds.keetech.my.id/admin`
2. Masuk ke menu **Pengaturan**
3. Upload ulang logo dan favicon
4. File akan otomatis tersimpan di server production

## Solusi 2: Sync Manual File Storage

**Jika ingin mempertahankan file yang ada:**

### A. Via FTP/SFTP (Recommended)
```bash
# Upload folder storage ke server
scp -r /Applications/MAMP/htdocs/ds/backend/storage/app/public/* user@server:/path/to/production/storage/app/public/

# Atau via rsync
rsync -avz /Applications/MAMP/htdocs/ds/backend/storage/app/public/ user@server:/path/to/production/storage/app/public/
```

### B. Via aaPanel File Manager
1. Login ke aaPanel
2. Buka File Manager
3. Navigate ke folder project: `/www/wwwroot/ds.keetech.my.id/storage/app/public/`
4. Upload folder `logos` dan `favicons` dari local:
   - Local path: `/Applications/MAMP/htdocs/ds/backend/storage/app/public/logos/`
   - Local path: `/Applications/MAMP/htdocs/ds/backend/storage/app/public/favicons/`

## Solusi 3: Reset dan Upload Baru

**Jika file corrupt atau path salah:**

### Clear Settings di Database
```sql
-- Login ke phpMyAdmin di aaPanel
-- Jalankan query ini:
UPDATE settings SET value = NULL WHERE key IN ('store_logo', 'store_favicon');
```

### Upload Baru via Admin
1. Login admin panel
2. Pengaturan → Upload logo/favicon baru
3. File akan tersimpan dengan path yang benar

## Verifikasi Setelah Fix

1. **Check URL Response:**
   ```bash
   curl -I https://ds.keetech.my.id/storage/logos/filename.png
   # Should return 200 OK, not 404
   ```

2. **Check di Browser:**
   - Buka: `https://ds.keetech.my.id/storage/logos/`
   - Pastikan file terlihat

3. **Test di Frontend:**
   - Refresh halaman customer
   - Logo dan favicon harus muncul

## File Paths yang Benar

**Storage Structure di Production:**
```
/www/wwwroot/ds.keetech.my.id/
├── storage/
│   └── app/
│       └── public/
│           ├── logos/
│           │   └── filename.png
│           ├── favicons/
│           │   └── filename.ico
│           ├── products/
│           ├── packages/
│           └── carousel/
└── public/
    └── storage/ -> ../storage/app/public (symlink)
```

**URL Access:**
- Logo: `https://ds.keetech.my.id/storage/logos/filename.png`
- Favicon: `https://ds.keetech.my.id/storage/favicons/filename.ico`

## Troubleshooting

**Jika masih 404 setelah upload:**

1. **Check Symlink:**
   ```bash
   # Di server production
   cd /www/wwwroot/ds.keetech.my.id
   php artisan storage:link
   ```

2. **Check Permissions:**
   ```bash
   chmod -R 755 storage/
   chmod -R 755 public/storage/
   ```

3. **Check .htaccess:**
   Pastikan file `.htaccess` di public folder tidak memblokir akses storage

## Rekomendasi

**Untuk development yang konsisten:**
1. Gunakan database production untuk development
2. Atau setup database lokal yang sync dengan production
3. Atau gunakan environment switching yang proper

**Untuk file management:**
1. Selalu upload via admin panel (otomatis sync)
2. Atau setup automated deployment yang include file sync
3. Backup storage folder secara berkala