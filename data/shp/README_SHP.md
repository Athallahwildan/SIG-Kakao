# Folder Slot Shapefile Mentah (`data/shp/`)

Letakkan berkas Shapefile mentah dari QGIS (`.shp`, `.dbf`, `.shx`, `.prj`, `.cpg`) di folder ini sebagai arsip proyek, lalu sambungkan ke WebGIS dengan salah satu cara berikut:

## Cara 1: Permanen (Direkomendasikan untuk Deploy)
1. Buka layer `.shp` di **QGIS**.
2. Klik kanan layer -> **Export** -> **Save Features As...**
3. Pilih Format **GeoJSON** dan CRS **EPSG:4326 - WGS 84**.
4. Simpan dengan menimpa file slot yang sesuai di folder `data/`:
   - `data/kecamatan.geojson` (Batas 11 Kecamatan)
   - `data/kebun_kakao.geojson` (Sentra Kebun Kakao)
   - `data/jalan_pesawaran.geojson` (Jaringan Jalan)
   - `data/pengepul.geojson` (Titik Pengepul / Koperasi)
   - `data/layer_tambahan.geojson` (Opsional: layer tambahan seperti sungai, batas desa, atau tutupan lahan)
5. Muat ulang halaman WebGIS. Aplikasi otomatis mendeteksi fitur yang terisi dan beralih dari data simulasi ke data QGIS Anda.

## Cara 2: Langsung dari Browser (Tanpa Ekspor Manual)
1. Kompres 1 set Shapefile (`.shp`, `.dbf`, `.shx`, `.prj`) menjadi file **`.zip`**.
2. Buka WebGIS -> panel kiri tab **Input** -> bagian **Slot Layer QGIS (SHP / GeoJSON)**.
3. Pilih file `.zip` (atau `.geojson`) pada slot yang diinginkan. Layer langsung tampil di peta dan dihitung ulang otomatis.
