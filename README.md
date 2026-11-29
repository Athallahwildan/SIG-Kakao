# WebGIS Kesesuaian Lahan Kakao dan Aksesibilitas Kebun ke Pengepul di Kabupaten Pesawaran

Aplikasi **WebGIS Sistem Pendukung Keputusan (DSS)** berbasis web tanpa *build step* berat (HTML5, CSS3, Vanilla JavaScript ES Modules) untuk menganalisis kesesuaian lahan budidaya kakao, variabilitas curah hujan CHIRPS, aksesibilitas kebun menuju titik pengepul/koperasi, serta prioritas intervensi di **11 Kecamatan Kabupaten Pesawaran, Provinsi Lampung**.

- **Kelompok:** IK-02 (S1 Ilmu Komputer, Universitas Lampung)
- **Wilayah Studi:** Kabupaten Pesawaran, Provinsi Lampung
- **Unit Analisis:** 11 Kecamatan (*Gedong Tataan, Negeri Katon, Tegineneng, Way Lima, Kedondong, Way Khilau, Way Ratai, Padang Cermin, Teluk Pandan, Marga Punduh, Punduh Pidada*)
- **Pengguna Keputusan (DSS):**
  1. **Dinas Perkebunan/Pertanian Kab. Pesawaran** — pemetaan kesesuaian lahan S1–N, peremajaan kakao, dan perluasan pos pengepul/koperasi.
  2. **Dinas PUPR Kab. Pesawaran** — prioritas perbaikan jalan produksi & konektivitas sentra kakao terisolasi (*blankspot*).
  3. **Kelompok Tani & Koperasi Pekebun Kakao** — pencarian pengepul terdekat berbasis rute jalan nyata (OSRM) dan pemantauan tren curah hujan CHIRPS.

---

## Fitur Utama

1. **5 Produk Peta Analitik (P1 – P5) & Kartografi Lengkap:**
   - **P1 · Kesesuaian Lahan Kakao:** *Weighted Overlay* dinamis dengan slider bobot **Lereng (%)**, **Elevasi (mdpl)**, dan **Curah Hujan CHIRPS (mm/bln)** ke kelas *S1 (Sangat Sesuai)*, *S2 (Cukup Sesuai)*, *S3 (Sesuai Marginal)*, dan *N (Tidak Sesuai)*.
   - **P2 · Dinamika Curah Hujan CHIRPS:** Peta tematik spasio-temporal 20 periode (`2025-04` s.d. `2026-11`) dilengkapi **Time Slider** dan **Animasi Play/Pause** (`0.5x / 1x / 2x`).
   - **P3 · Aksesibilitas Kebun & Routing Nyata:** Menghitung jarak kebun ke pengepul terdekat dengan **Turf.js** (`nearestPoint`, `distance`) serta rute jalan nyata menggunakan **OSRM Public API** dengan **fallback otomatis ke garis lurus Turf.js** jika offline/rate-limited.
   - **P4 · Zona Layanan Pengepul (Buffer):** Multi-ring buffer dinamis menggunakan `turf.buffer` (radius inti & luar dapat diatur) untuk mengidentifikasi sentra kebun *blankspot*.
   - **P5 · Prioritas Intervensi DSS:** Matriks gabungan kesesuaian lahan tinggi × hambatan aksesibilitas beserta rekomendasi aksi khusus untuk Disbun, PUPR, dan Koperasi/Poktan.
   - Dilengkapi **3 Basemap** (CartoDB Positron, OpenStreetMap, Esri World Imagery Satelit), **Legenda Dinamis**, **Scale Bar Metrik**, **North Arrow**, dan **Koordinat WGS 84 Real-Time**.
2. **Visualisasi Tren Curah Hujan (Chart.js):** Perbandingan tren 20 periode rata-rata Kabupaten Pesawaran vs kecamatan terpilih dengan pita sorotan zona optimal kakao (`150–250 mm/bulan`).
3. **Input Data Interaktif & Mode Fallback Otomatis:**
   - **Form Demo Tambah Pengepul** (mendukung klik koordinat langsung di peta) yang langsung menghitung ulang cakupan buffer P4 dan prioritas DSS P5.
   - **Upload CSV Curah Hujan CHIRPS** (disertai tombol unduh template CSV) dengan *upsert* otomatis ke Supabase atau penyimpanan lokal.
   - **Zero-Config Fallback:** Berjalan 100% normal menggunakan data simulasi realistis jika `SUPABASE_URL`/`SUPABASE_ANON_KEY` kosong atau berkas GeoJSON `/data` belum tersedia, dan otomatis beralih ke data asli saat diisi.

---

## Struktur Proyek

```text
webgis-kakao-pesawaran/
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── config.js          # Konfigurasi Supabase, konstanta 11 kecamatan, bobot default
│   ├── fallbackData.js    # Simulasi 11 kecamatan, 20 periode CHIRPS, 22 kebun, 15 pengepul
│   ├── supabaseClient.js  # Koneksi read/insert/upsert Supabase + loader GeoJSON + fallback
│   ├── analysis.js        # Weighted Overlay, skoring biofisik, Turf.js, OSRM routing, DSS
│   ├── mapRenderer.js     # Leaflet, 3 basemap, P1-P5, legenda dinamis, scale bar, north arrow
│   ├── chartManager.js    # Grafik tren curah hujan Chart.js
│   └── main.js            # Controller UI, time slider, play/pause, form demo, upload CSV
├── data/
│   └── README_DATA.md     # Panduan struktur atribut & ekspor GeoJSON dari QGIS (EPSG:4326)
├── supabase/
│   └── schema.sql         # Script SQL PostGIS, tabel pengepul & curah_hujan, RLS policies
├── vercel.json
└── README.md
```

---

## Cara Menjalankan Secara Lokal

Karena aplikasi menggunakan **ES Modules (`type="module"`)**, jalankan melalui server HTTP lokal (bukan `file://` langsung):

### Opsi 1 — VS Code Live Server (Direkomendasikan)
1. Buka folder `webgis-kakao-pesawaran/` di VS Code.
2. Klik kanan `index.html` → pilih **Open with Live Server**.
3. Aplikasi langsung berjalan di `http://127.0.0.1:5500`.

### Opsi 2 — Python HTTP Server
```bash
cd webgis-kakao-pesawaran
python -m http.server 8080
```
Lalu buka `http://localhost:8080` di browser.

### Opsi 3 — Node.js (`npx serve`)
```bash
cd webgis-kakao-pesawaran
npx serve .
```

---

## Cara Menghubungkan Supabase (PostgreSQL + PostGIS)

1. Buat proyek baru di [Supabase](https://supabase.com/).
2. Buka menu **SQL Editor** → salin seluruh isi berkas `supabase/schema.sql` → klik **Run**.
   - Script ini mengaktifkan ekstensi **PostGIS**, membuat tabel `pengepul` (kolom `geography(Point, 4326)` + trigger otomatis) dan `curah_hujan` (constraint unik `(nama_kecamatan, periode)`), mengatur **RLS Policies** (*read/insert/update*), serta memasukkan 15 data awal pengepul.
3. Buka **Project Settings → API**, salin **Project URL** dan **anon public key**.
4. Masukkan kredensial melalui salah satu cara berikut:
   - **Permanen (untuk deploy):** Isi `SUPABASE_CONFIG.url` dan `SUPABASE_CONFIG.anonKey` pada `js/config.js`.
   - **Cepat saat presentasi/demo:** Klik tombol **Supabase & Data** di pojok kanan atas aplikasi, tempel URL & Anon Key, lalu klik **Simpan & Hubungkan Ulang**.

---

## Cara Menggunakan Data GeoJSON Asli dari QGIS

1. Siapkan layer batas 11 kecamatan, sentra kebun kakao, jaringan jalan, dan (opsional) pengepul di QGIS.
2. Pastikan seluruh layer diekspor ke format **GeoJSON** dengan sistem koordinat **`EPSG:4326` (WGS 84)**.
3. Simpan berkas ke folder `data/` dengan nama:
   - `data/kecamatan.geojson`
   - `data/kebun_kakao.geojson`
   - `data/jalan_pesawaran.geojson`
   - `data/pengepul.geojson` *(opsional)*
4. Rincian nama kolom atribut tersedia lengkap di `data/README_DATA.md`.
5. Muat ulang halaman — lencana status di header akan otomatis berubah menjadi **Spasial: GeoJSON Asli**.

---

## Cara Deploy ke Vercel

Aplikasi ini statis murni tanpa proses build, sehingga dapat langsung di-deploy dalam hitungan detik:

### Opsi A — Melalui GitHub + Dashboard Vercel
1. Push folder `webgis-kakao-pesawaran/` ke repositori GitHub.
2. Masuk ke [vercel.com](https://vercel.com) → **Add New Project** → pilih repositori tersebut.
3. Pada **Framework Preset**, biarkan **Other** (tanpa Build Command, Output Directory `.` atau `webgis-kakao-pesawaran` bila berada di subfolder).
4. Klik **Deploy**.

### Opsi B — Melalui Vercel CLI
```bash
cd webgis-kakao-pesawaran
npx vercel --prod
```

---

## Referensi Metodologi Singkat
- **Kesesuaian Lahan Kakao (*Theobroma cacao* L.):** Parameter kemiringan lereng (%), elevasi (mdpl), dan curah hujan bulanan (mm/bulan) mengikuti kriteria agroekologi kakao (FAO / Balittri) dengan metode *Weighted Overlay*.
- **Curah Hujan:** Data seri waktu bulanan CHIRPS (*Climate Hazards Group InfraRed Precipitation with Station data*) periode `2025-04` s.d. `2026-11`.
- **Aksesibilitas & Layanan:** Analisis kedekatan (*nearest facility*) dan *multi-ring buffer* sisi klien via **Turf.js** serta *network routing* jalan nyata via **OSRM Public API**.
