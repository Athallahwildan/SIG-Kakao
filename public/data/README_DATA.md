# Panduan Data Spasial GeoJSON (`/data`)

Folder ini disediakan untuk menampung berkas **GeoJSON asli hasil pengolahan di QGIS** untuk wilayah **Kabupaten Pesawaran, Provinsi Lampung**.

> **Catatan Mode Fallback Otomatis:**  
> Jika berkas-berkas di bawah ini belum ditempatkan di folder `/data`, aplikasi WebGIS tetap berjalan 100% normal menggunakan data simulasi realistis 11 kecamatan pada `js/fallbackData.js`. Begitu Anda menaruh berkas GeoJSON dengan nama persis di bawah ini, aplikasi akan **otomatis mendeteksi dan memakainya** saat halaman dimuat ulang.

---

## 1. Standar Sistem Koordinat (CRS)
- **Wajib menggunakan:** `EPSG:4326 — WGS 84` (derajat desimal: `[longitude, latitude]`).
- Di QGIS: klik kanan layer → **Export** → **Save Features As...** → Format **GeoJSON** → pilih CRS **`EPSG:4326 - WGS 84`** → matikan *Include z-dimension* bila tidak diperlukan → atur *Coordinate precision* ke `5` atau `6` agar ukuran berkas ringan di web.

---

## 2. Daftar Nama Berkas & Struktur Atribut

### A. `kecamatan.geojson`
- **Tipe Geometri:** `Polygon` atau `MultiPolygon` (11 fitur kecamatan Kabupaten Pesawaran)
- **Sumber Data Umum:** RBI BIG / Batas Administrasi BPS + *Zonal Statistics* DEMNAS (lereng & elevasi) di QGIS.
- **Atribut yang Digunakan Aplikasi:**

| Nama Kolom | Tipe | Wajib | Keterangan |
| :--- | :--- | :---: | :--- |
| `kode_kec` | String | Opsional | Kode BPS kecamatan (mis. `180901` s.d. `180911`) |
| `nama_kecamatan` | String | **Wajib** | Nama kecamatan (harus cocok dengan nama pada data curah hujan CHIRPS, mis. `Gedong Tataan`, `Way Lima`, dst.; fallback membaca `NAMOBJ`) |
| `lereng_persen` | Number | **Wajib** | Rata-rata kemiringan lereng (%) hasil *Zonal Statistics* DEMNAS |
| `elevasi_mdpl` | Number | **Wajib** | Rata-rata elevasi (mdpl) hasil *Zonal Statistics* DEMNAS |
| `luas_ha` | Number | Opsional | Luas wilayah administrasi (hektare) |
| `luas_kakao_ha` | Number | Opsional | Luas tanam kakao per kecamatan (hektare, BPS/Disbun) |
| `produksi_ton` | Number | Opsional | Produksi kakao tahunan (ton) |

---

### B. `kebun_kakao.geojson`
- **Tipe Geometri:** `Point` (titik sentra/centroid kebun kakao; jika asal berupa poligon kebun di QGIS, gunakan *Vector → Geometry Tools → Centroids*)
- **Atribut yang Digunakan Aplikasi:**

| Nama Kolom | Tipe | Wajib | Keterangan |
| :--- | :--- | :---: | :--- |
| `id` | String | Opsional | ID unik sentra kebun (mis. `KB-01`) |
| `nama` | String | **Wajib** | Nama sentra / blok kebun kakao |
| `desa` | String | Opsional | Nama desa/pekon lokasi kebun |
| `kecamatan` | String | **Wajib** | Nama kecamatan (1 dari 11 kecamatan Pesawaran) |
| `poktan` | String | Opsional | Nama kelompok tani pengelola |
| `luas_ha` | Number | Opsional | Luas hamparan sentra kebun (hektare) |
| `produksi_ton` | Number | Opsional | Estimasi produksi kakao (ton/tahun) |
| `kondisi_jalan` | String | Opsional | Kondisi jalan akses desa (mis. `Aspal Baik`, `Perkerasan Makadam`, `Jalan Tanah/Batu`) |

---

### C. `jalan_pesawaran.geojson`
- **Tipe Geometri:** `LineString` atau `MultiLineString`
- **Sumber Data Umum:** Jaringan Jalan RBI BIG / OpenStreetMap (dipotong/*clip* ke batas Kabupaten Pesawaran & disederhanakan dengan *Simplify Geometries* `0.0001°` di QGIS agar ringan di browser).
- **Atribut yang Digunakan Aplikasi:**

| Nama Kolom | Tipe | Wajib | Keterangan |
| :--- | :--- | :---: | :--- |
| `nama` | String | Opsional | Nama ruas jalan / koridor |
| `kelas` | String | Opsional | Klasifikasi jalan (`Arteri Primer`, `Kolektor Primer`, `Kolektor Sekunder`, `Jalan Lokal/Produksi`) |
| `kondisi` | String | Opsional | Status kondisi jalan (`Baik`, `Sedang`, `Rusak`) |

---

### D. `pengepul.geojson` *(Opsional jika belum memakai Supabase)*
- **Tipe Geometri:** `Point`
- **Catatan Prioritas:** Jika koneksi Supabase aktif dan tabel `pengepul` berisi data, aplikasi akan memprioritaskan data dari **Supabase**. Jika Supabase belum diisi, aplikasi akan memeriksa `./data/pengepul.geojson`, baru kemudian fallback ke `js/fallbackData.js`.
- **Atribut yang Digunakan Aplikasi:**

| Nama Kolom | Tipe | Wajib | Keterangan |
| :--- | :--- | :---: | :--- |
| `id` | String | Opsional | ID unik pengepul (mis. `PG-01`) |
| `nama` | String | **Wajib** | Nama pengepul / koperasi / UD |
| `jenis` | String | Opsional | `Koperasi`, `Pengepul Besar`, atau `Pedagang Pengumpul` |
| `kecamatan` | String | **Wajib** | Nama kecamatan lokasi pengepul |
| `alamat` | String | Opsional | Alamat singkat / desa |
| `kapasitas_ton_bln` | Number | Opsional | Kapasitas serapan biji kakao (ton/bulan) |
| `harga_per_kg` | Number | Opsional | Harga beli indikatif (Rp/kg) |
| `kontak` | String | Opsional | Nomor telepon/WhatsApp pengepul |

---

## 3. Tips Optimasi Ukuran GeoJSON untuk Web (Vercel)
1. Gunakan **Simplify** (*Vector → Geometry Tools → Simplify*) dengan toleransi `0.0001` – `0.0003` derajat pada poligon kecamatan dan jaringan jalan agar ukuran tiap berkas tetap di bawah **1–2 MB**.
2. Hapus kolom atribut yang tidak diperlukan di QGIS sebelum ekspor agar pemuatan halaman tetap cepat.
