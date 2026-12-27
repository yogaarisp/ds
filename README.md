# 🥟 Dimsum Sarang POS & Online Ordering (`ds.keetech.my.id`)

Sistem Point of Sale (POS) dan Pemesanan Online terintegrasi untuk ekosistem **Dimsum Sarang** — mencakup portal pemesanan mandiri customer (Dine-in QR, Takeaway, Delivery, & COD), manajemen kasir/POS, kontrol status toko real-time, inventori resep/packaging, hingga laporan penjualan.

---

## 🛠️ Tech Stack

| Layer | Teknologi |
| :--- | :--- |
| **Backend** | Laravel 11 (PHP 8.2+), Sanctum Auth, RESTful API |
| **Frontend** | Vue.js 3 (Composition API) + Vite 6 |
| **Styling** | Tailwind CSS + Dimsum Sarang Design System (`ds-*` tokens) |
| **State Management** | Pinia (`auth`, `cart`, `pos`, `settings`) |
| **Database** | MySQL 8 |
| **Mobile / PWA** | PWA + Capacitor (Android WebView) |

---

## 🎨 Design System & UI/UX

### 1. Customer Portal (`CustomerLayout.vue`)
* **Warm Brand Palette:** Menggunakan token `ds-primary` (`#A73400`), `ds-surface`, dan kartu bergaya *elevated* / *glassmorphism*.
* **iOS-Style Floating Capsule Dock:** Navigasi bawah mengambang (`Beranda`, `Menu`, `Pesanan`, `Akun`) dengan *safe-area* untuk layar smartphone.
* **iOS-Style Store Freeze Overlay:** Saat toko berstatus **Tutup** atau **Libur**, seluruh halaman customer otomatis berubah menjadi **grayscale & terkunci** (`pointer-events-none`) dengan kartu kaca buram (*frosted glass* `backdrop-blur-md`) berisi:
  * Pill status (`● OUTLET SEDANG TUTUP` atau `● SEDANG LIBUR`)
  * Pesan khusus dari owner/admin & info jam buka / tanggal buka kembali
  * Tombol **Chat Admin via WhatsApp** & **Cek Status Toko**
  * URL Preview (tanpa mengganggu toko live): `?preview_closed=1` dan `?preview_holiday=1`.

### 2. Admin & Kasir (`MainLayout.vue`, `Dashboard.vue`)
* **Sticky Frosted Header:** Menampilkan logo berbingkai, badge status toko live (`● Buka / Tutup / Libur`), dan tombol aksi cepat.
* **Warm Gradient Hero Header:** Kartu sapaan harian di Dashboard dengan tanggal hari ini dan tombol shortcut **`+ Kasir`** langsung ke POS.

---

## 🔄 Alur Kerja & Fitur Utama

### 📱 1. Alur Pemesanan Customer
1. **Akses & Auth:**
   * Customer dapat login menggunakan email & password (`POST /api/login`), atau pesan langsung via scan QR Meja (`?table=CODE`, sesi meja 45 menit).
   * Akun khusus (**Reseller** & **Keluarga**) otomatis mendapatkan penyesuaian harga sesuai tipe akun dan menampilkan badge kecil (`Harga Reseller` / `Harga Keluarga`) di Ringkasan Pembayaran (`Cart.vue`). Akun **Reguler** tidak menampilkan badge ini.
2. **Pilih Tipe Pesanan (`Cart.vue`):**
   * **Dine-in:** Pilih/scan nomor meja, tersedia tombol *Panggil Pelayan* di detail pesanan.
   * **Takeaway:** Ambil di kasir saat pesanan siap.
   * **Delivery:** Cek ongkir otomatis berbasis jarak Haversine (100% gratis tanpa API key eksternal) dari koordinat outlet (`-7.102289, 110.4124443`, *Pudaksari V Bumirejo*).
3. **Aturan Layanan Pengiriman & Free Ongkir:**
   * **Kurir Dimsum Sarang (`kurir_toko`):**
     * **Radius `0 – 2 km`:** **Free Ongkir (`Rp 0`)** dengan tarif normal dicoret (minimal order delivery `Rp 25.000`).
     * **Radius `2 – 5 km` *(Banyumanik – Ungaran)*:** **Free Ongkir (`Rp 0`)** jika belanja `≥ Rp 60.000`, atau flat **`Rp 7.000`** jika di bawah Rp 60.000 (disertai info kekurangan minimal belanja).
     * **Radius `5 – 15 km`:** Tarif dasar `Rp 5.000` + `Rp 2.500/km`.
   * **COD / Bayar di Tempat (`kurir_toko_cod`):**
     * Ongkir **`Rp 0` (Gratis)** hingga jarak `15 km`.
     * Janjian titik temu dilakukan melalui **WhatsApp** dengan kurir setelah pesanan dibuat.
     * Otomatis memilih metode pembayaran **Cash**.
   * **Collapse Pilihan Layanan:** Setelah customer memilih salah satu layanan pengiriman, opsi lainnya otomatis tersembunyi agar ringkas (tersedia tombol **`Ubah`** untuk mengganti layanan).

### 💳 2. Alur Pembayaran & Konfirmasi
* **Cash:** Bayar tunai/debit di kasir atau langsung ke kurir saat COD.
* **Transfer Bank (BCA / Mandiri):**
  * **Customer (`OrderDetail.vue`):** Untuk pesanan `Pending` dengan metode transfer, tersedia tombol **"Kirim Bukti Transfer via WA"** yang langsung membuka WhatsApp admin berisi format pesan (*No. Invoice, Nama, Total Tagihan, Bank Tujuan*).
  * **Admin / Kasir (`Transactions.vue`):** Setelah cek mutasi bank masuk, admin cukup klik 1 tombol **"Konfirmasi Transfer Masuk (Lunas)"** pada modal detail pesanan untuk melunasi & memproses pesanan.
* **QRIS:** Sementara menampilkan badge **`Segera Hadir`** dan popup notifikasi *"QRIS Segera Hadir"* saat dipilih.

### ⚙️ 3. Kontrol Status Toko Fleksibel (Admin Settings)
Di menu **Pengaturan → Status Operasional Toko** (`Settings.vue`), owner/admin dapat mengatur:
* **🟢 Buka (`open`):** Toko selalu buka.
* **🕒 Otomatis (`auto`):** Otomatis buka/tutup mengikuti **Jam Buka & Jam Tutup (WIB)**.
* **🔴 Tutup (`closed`):** Tutup sementara dengan pesan khusus yang bisa diedit.
* **🏖️ Libur (`holiday`):** Mode libur dengan pesan khusus & info tanggal/hari buka kembali (`store_holiday_until`).

### 📦 4. POS, Inventori & Produksi (Admin/Kasir)
* **Produk Satuan & Paket Mix:** Mendukung kombinasi varian dan opsi penyajian *Hot* / *Frozen* (diskon Rp 1.000 untuk *Frozen*).
* **Automated Recipes & Packaging:** Pemotongan stok bahan baku dan perhitungan box/packaging otomatis saat transaksi selesai.
* **Cetak Struk Thermal & Kirim Invoice WA:** Mendukung printer thermal Bluetooth/USB serta pengiriman struk via WhatsApp.

---

## 🚀 Instalasi & Deployment

### Prasyarat
* PHP 8.2+ & Composer
* Node.js 18+ & npm
* MySQL 8

### Setup Lokal
```bash
# Backend
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate --seed
php artisan storage:link
php artisan serve

# Frontend
cd frontend
npm install
npm run dev
```

### Build & Deploy Production (aaPanel / VPS)
```bash
# 1. Build Frontend & salin ke public backend
cd frontend && npm run build && cp -r dist/* ../backend/public/

# 2. Clear cache Laravel
cd ../backend && php artisan optimize:clear

# 3. Pastikan ownership sesuai web server
chown -R www:www frontend backend/public backend/app
```

---

## 📝 Lisensi
Proyek ini dikembangkan secara eksklusif untuk **Dimsum Sarang**. Hak cipta dilindungi.
