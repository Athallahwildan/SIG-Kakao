# WebGIS Kesesuaian Lahan Kakao & Aksesibilitas Kebun — Kabupaten Pesawaran

Aplikasi **WebGIS Kesesuaian Lahan Kakao dan Aksesibilitas Kebun ke Pengepul di Kabupaten Pesawaran, Provinsi Lampung** — **Kelompok IK-02 (S1 Ilmu Komputer, Universitas Lampung)**. Dibangun menggunakan **PHP Native MVC**, **Leaflet.js + Turf.js + Chart.js**, serta database **Supabase (PostgreSQL + PostGIS)**.

- **Link Hosting Publik:** https://geopsw.my.id

---

## Screenshot Aplikasi

### P1 · Peta Lokasi Studi
![P1 - Peta Lokasi Studi](docs/P1.png)

### P2 · Peta Tematik Kualitatif (Kelas Kesesuaian Lahan)
![P2 - Peta Tematik Kualitatif](docs/P2.png)

### P3 · Peta Tematik Kuantitatif (Curah Hujan Bulanan CHIRPS)
![P3 - Peta Tematik Kuantitatif](docs/P3.png)

### P4 · Peta Hasil Analisis (DSS & Zona Buffer Pengepul)
![P4 - Peta Hasil Analisis DSS](docs/P4.png)

### P5 · Peta Dinamis WebGIS (Spasio-Temporal)
![P5 - Peta Dinamis WebGIS](docs/P5.png)

---

## Fitur Utama

1. **5 Produk Peta Analitik (P1–P5):**
   - **P1 · Peta Lokasi Studi:** Batas 11 kecamatan, jaringan jalan, poligon sentra kebun kakao, dan titik pengepul.
   - **P2 · Peta Tematik Kualitatif:** Klasifikasi kesesuaian lahan kakao (`S1`, `S2`, `S3`, `N`) berbasis agroekologi curah hujan.
   - **P3 · Peta Tematik Kuantitatif:** Sebaran curah hujan bulanan CHIRPS (`mm/bulan`) dalam 5 kelas interval.
   - **P4 · Peta Hasil Analisis (DSS) & Buffer:** Prioritas intervensi (`Prioritas 1–4`) serta **Multi-Ring Buffer (`3.5 km` & `7.5 km`)** zona layanan pengepul.
   - **P5 · Peta Dinamis WebGIS:** Visualisasi spasio-temporal dengan *time slider* 60 periode (5 tahun) dan grafik tren curah hujan.
2. **CRUD Data Dinamis (`Kelola Pengepul`):**
   - **Tambah** titik pengepul baru dengan fitur **Pilih Lokasi di Peta** (otomatis mendeteksi kecamatan via *Point-in-Polygon*).
   - **Ubah** dan **Hapus** data pengepul langsung dari peta/inspector dan tersinkronisasi ke database **Supabase PostGIS** (serta sinkron 2 arah dengan QGIS).
3. **Analisis Spasial & DSS:**
   - Perhitungan jarak kebun ke pengepul terdekat (Turf.js + estimasi jarak jalan + routing OSRM), deteksi zona *blankspot*, dan rekomendasi keputusan untuk Disbun, PUPR, dan Koperasi/Poktan.

---

## Sumber Data Spasial & Temporal

| Layer / Data | Tipe & CRS | Sumber Data |
| :--- | :--- | :--- |
| Batas Administrasi 11 Kecamatan & Kab. Pesawaran | `MultiPolygon` (`EPSG:4326`) | Peta RBI Badan Informasi Geospasial (BIG) |
| Jaringan Jalan Kabupaten Pesawaran | `MultiLineString` (`EPSG:4326`) | Peta RBI BIG |
| Sebaran Sentra Kebun Kakao | `MultiPolygon` (`EPSG:4326`) | Digitasi & Pengolahan QGIS (Kelompok IK-02) |
| Titik Pengepul Kakao | `Point` (`EPSG:4326`) | Survei & Database PostGIS Supabase (`public.pengepul`) |
| Curah Hujan Bulanan (5 Tahun / 60 Periode) | Tabel Bulanan (`mm/bulan`) | CHIRPS v2.0 via HDX WFP (`adm_level = 2`, `PCODE ID1809`) |

---

## Struktur Folder

```text
SIG-Kakao/
├── api/
│   └── index.php                    # Entry point serverless PHP (Vercel)
├── app/
│   ├── Config/Config.php            # Konstanta 11 kecamatan, periode CHIRPS, & kredensial Supabase
│   ├── Core/
│   │   ├── Router.php               # Router GET/POST/PUT/DELETE Native PHP (?route= & clean URL)
│   │   ├── Controller.php           # Base Controller (render View + respons JSON)
│   │   └── SupabaseClient.php       # Klien PostgREST & RPC Supabase via PHP cURL
│   ├── Models/
│   │   ├── FallbackDataModel.php    # Data fallback simulasi 11 kecamatan
│   │   ├── WilayahModel.php         # Loader GeoJSON statis + RPC `kebun_kakao` Supabase + konversi UTM->WGS84
│   │   ├── PengepulModel.php        # CRUD tabel `pengepul` (Supabase PostGIS / storage lokal)
│   │   └── CurahHujanModel.php      # Read/Parse CSV & Upsert tabel `curah_hujan`
│   ├── Controllers/
│   │   ├── MapController.php        # GET / -> render halaman WebGIS
│   │   └── ApiController.php        # REST JSON API (?route=/api/bootstrap, /api/pengepul, dll.)
│   └── Views/
│       └── map/
│           └── index.html           # View HTML utama
├── public/
│   ├── index.php                    # Front Controller (Document Root)
│   ├── .htaccess                    # URL rewriting Apache (Laragon / XAMPP)
│   ├── assets/css/style.css         # Desain kartografis
│   ├── assets/js/                   # apiClient.js, analysis.js, mapRenderer.js, chartManager.js, main.js
│   └── data/                        # Berkas GeoJSON hasil ekspor QGIS (EPSG:4326)
├── storage/                         # Penyimpanan fallback JSON lokal (gitignored)
├── supabase/
│   ├── schema.sql                   # Skema tabel PostGIS, trigger 2 arah, fungsi RPC, RLS & GRANT
│   └── seed.sql                     # Data awal SQL tabel `pengepul`
└── vercel.json                      # Konfigurasi routing & runtime PHP Vercel
```

---

## Cara Menjalankan di Lokal & Setup Database

1. **Setup Database Supabase:**
   - Buat proyek baru di [Supabase](https://supabase.com).
   - Buka **SQL Editor** → jalankan seluruh isi [supabase/schema.sql](supabase/schema.sql).
   - Jalankan [supabase/seed.sql](supabase/seed.sql) untuk mengisi data awal titik pengepul.
   - Isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` pada [app/Config/Config.php](app/Config/Config.php) (atau melalui environment variable hosting).

2. **Jalankan Server PHP Lokal:**
   ```bash
   php -S localhost:8000 -t public
   ```
   Lalu buka `http://localhost:8000` di browser *(atau gunakan Laragon/XAMPP dengan Document Root diarahkan ke folder `public/`)*.

---

## Daftar Endpoint API

- `GET /` — Halaman utama WebGIS
- `GET /?route=/api/bootstrap` — Memuat data spasial, pengepul, curah hujan, & status sumber data
- `POST /?route=/api/pengepul` — Menambahkan titik pengepul baru ke Supabase
- `POST /?route=/api/pengepul/update` — Memperbarui data titik pengepul di Supabase
- `POST /?route=/api/pengepul/delete` — Menghapus titik pengepul dari Supabase
- `POST /?route=/api/curah-hujan/csv` — Mengunggah & mem-parsing CSV curah hujan CHIRPS
- `GET /?route=/api/curah-hujan/template` — Mengunduh template CSV curah hujan
