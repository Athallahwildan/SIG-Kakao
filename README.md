# WebGIS Kesesuaian Lahan Kakao & Aksesibilitas Kebun — Kabupaten Pesawaran (PHP Native MVC + Supabase)

Versi **PHP Native MVC** (tanpa framework/Composer) dari proyek **WebGIS Kesesuaian Lahan Kakao dan Aksesibilitas Kebun ke Pengepul di Kabupaten Pesawaran — Kelompok IK-02 (S1 Ilmu Komputer, Universitas Lampung)** dengan tampilan dan seluruh fungsionalitas P1–P5 yang 100% identik, serta tetap terhubung ke **Supabase (PostgreSQL + PostGIS)**.

## Arsitektur PHP Native MVC + Supabase

```text
webgis-kakao-pesawaran/
├── app/
│   ├── Config/Config.php            # Konstanta 11 kecamatan, 20 periode CHIRPS, & kredensial Supabase
│   ├── Core/
│   │   ├── Router.php               # Router GET/POST Native PHP (clean URL & ?route= fallback)
│   │   ├── Controller.php           # Base Controller (render View + respons JSON)
│   │   └── SupabaseClient.php       # Klien PostgREST Supabase via PHP cURL (aman di server)
│   ├── Models/
│   │   ├── FallbackDataModel.php    # Data simulasi 11 kecamatan, 220 CHIRPS, 22 kebun, 15 pengepul
│   │   ├── WilayahModel.php         # Memuat GeoJSON asli dari public/data/ + fallback otomatis
│   │   ├── PengepulModel.php        # Read/Insert tabel `pengepul` (Supabase PostGIS / storage lokal)
│   │   └── CurahHujanModel.php      # Read/Parse CSV di PHP/Upsert tabel `curah_hujan`
│   ├── Controllers/
│   │   ├── MapController.php        # GET / -> render halaman WebGIS
│   │   └── ApiController.php        # REST JSON API (/api/bootstrap, /api/pengepul, /api/curah-hujan/csv, dll.)
│   └── Views/
│       └── map/
│           └── index.html           # View HTML murni (terpisah total dari kode PHP)
├── public/
│   ├── index.php                    # Front Controller (Document Root)
│   ├── .htaccess                    # URL rewriting Apache (Laragon / XAMPP)
│   ├── assets/css/style.css         # Desain kartografis (identik)
│   ├── assets/js/                   # apiClient.js, analysis.js, mapRenderer.js, chartManager.js, main.js
│   └── data/                        # Tempat menaruh file GeoJSON hasil ekspor QGIS (EPSG:4326)
├── storage/                         # Penyimpanan fallback JSON & runtime config Supabase (gitignored)
└── supabase/
    └── schema.sql                   # SQL PostGIS untuk tabel pengepul & curah_hujan + RLS Policies
```

## Cara Menjalankan di Lokal

### Opsi 1 — PHP Built-in Server (Paling Cepat)
Jalankan dari dalam folder `webgis-kakao-pesawaran`:
```bash
php -S localhost:8000 -t public
```
Lalu buka `http://localhost:8000` di browser.

### Opsi 2 — Laragon / XAMPP
1. Pindahkan/salin folder `webgis-kakao-pesawaran` ke `C:\laragon\www\` (atau `C:\xampp\htdocs\`).
2. Di Laragon, buka `http://webgis-kakao-pesawaran.test/public/` (atau atur Document Root virtual host langsung ke subfolder `public/`).

## Cara Menghubungkan ke Supabase (Tetap 100% Didukung)
1. Jalankan seluruh isi `supabase/schema.sql` pada **SQL Editor** proyek Supabase Anda.
2. Kredensial Supabase disimpan **di sisi server PHP** (tidak terekspos di kode JS browser) melalui salah satu cara:
   - **Lewat UI Aplikasi:** Klik tombol **Supabase & Data** di pojok kanan atas → masukkan `SUPABASE_URL` & `SUPABASE_ANON_KEY` → klik **Simpan & Hubungkan Ulang** (tersimpan di `storage/supabase_runtime.json`).
   - **Permanen di kode/server:** Isi konstanta `SUPABASE_URL` dan `SUPABASE_ANON_KEY` pada `app/Config/Config.php` atau set environment variable `SUPABASE_URL` & `SUPABASE_ANON_KEY`.
3. Jika kredensial belum diisi, server PHP otomatis menjalankan **Mode Fallback Lokal** secara penuh (tambah pengepul dan upload CSV tetap tersimpan di folder `storage/`).

## Daftar Endpoint API PHP MVC
- `GET /` — Halaman utama WebGIS (View MVC)
- `GET /api/bootstrap` — Memuat layer GeoJSON, pengepul, CHIRPS 20 periode, & status sumber data
- `POST /api/pengepul` — Menyimpan titik pengepul baru ke Supabase PostGIS / storage lokal
- `POST /api/curah-hujan/csv` — Mengunggah & mem-parsing CSV CHIRPS di server PHP lalu upsert
- `GET /api/curah-hujan/template` — Mengunduh template CSV curah hujan CHIRPS
- `POST /api/settings/supabase` — Menyimpan/menghapus kredensial Supabase di server PHP
- `POST /api/demo/reset` — Mereset data demo lokal di folder `storage/`
