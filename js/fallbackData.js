/**
 * fallbackData.js
 * Dataset simulasi realistis Kabupaten Pesawaran, Provinsi Lampung (EPSG:4326)
 * Digunakan otomatis saat file GeoJSON asli di /data atau koneksi Supabase belum dikonfigurasi.
 *
 * Mencakup:
 * - 11 Poligon Kecamatan kontigu (topologi node bersama, bebas celah/tumpang tindih)
 * - 20 Periode Curah Hujan CHIRPS (2025-04 s.d. 2026-11) x 11 kecamatan = 220 rekaman
 * - 22 Titik Sentra Kebun Kakao (tersebar proporsional di 11 kecamatan)
 * - 15 Titik Pengepul / Koperasi Kakao
 * - Jaringan Jalan Utama Kabupaten Pesawaran (koridor arteri & kolektor)
 */

import { CHIRPS_PERIODS } from './config.js';

/**
 * Simpul batas bersama (lon, lat) untuk menjamin poligon 11 kecamatan kontigu & presisi
 */
const N = {
  // Utara (Tegineneng & Negeri Katon)
  tgNW: [105.125, -5.125],
  tgN:  [105.210, -5.105],
  tgNE: [105.295, -5.145],
  tgE:  [105.310, -5.235],
  tgSE: [105.245, -5.295],
  tgSW: [105.165, -5.285],
  tgW:  [105.120, -5.215],

  nkNW: [105.015, -5.195],
  nkN:  [105.075, -5.175],
  nkW:  [104.995, -5.295],
  nkSW: [105.035, -5.340],
  nkS:  [105.105, -5.330],
  nkSE: [105.160, -5.320],

  // Tengah (Gedong Tataan, Way Lima, Way Khilau, Kedondong, Teluk Pandan)
  gtE:  [105.240, -5.375],
  gtSE: [105.235, -5.445],
  gtS:  [105.155, -5.445],
  gtSW: [105.100, -5.425],

  wlNW: [104.960, -5.335],
  wlW:  [104.940, -5.415],
  wlSW: [105.025, -5.435],

  kdNW: [104.915, -5.455],
  kdW:  [104.910, -5.545],
  kdSW: [104.965, -5.580],
  kdS:  [105.020, -5.555],
  kdE:  [105.035, -5.515],

  wkE:  [105.145, -5.515],
  wkS:  [105.090, -5.535],

  // Pesisir Timur & Selatan (Teluk Pandan, Padang Cermin, Way Ratai)
  tpE:  [105.275, -5.495],
  tpSE: [105.265, -5.565],
  tpS:  [105.200, -5.565],
  tpSW: [105.150, -5.555],

  wrW:  [104.995, -5.625],
  wrSW: [105.035, -5.665],
  wrS:  [105.115, -5.660],
  wrE:  [105.140, -5.610],

  pcE:  [105.245, -5.615],
  pcSE: [105.220, -5.675],
  pcS:  [105.160, -5.680],

  // Semenanjung Selatan (Marga Punduh & Punduh Pidada)
  mpW:  [105.015, -5.720],
  mpSW: [105.025, -5.765],
  mpS:  [105.105, -5.760],
  mpSE: [105.175, -5.745],
  mpE:  [105.195, -5.710],

  ppW:  [104.995, -5.815],
  ppSW: [105.025, -5.875],
  ppS:  [105.095, -5.885],
  ppSE: [105.155, -5.845],
  ppE:  [105.165, -5.795],
};

/**
 * 1. GeoJSON 11 Kecamatan Kabupaten Pesawaran (Simulasi)
 */
export const FALLBACK_KECAMATAN_GEOJSON = {
  type: 'FeatureCollection',
  name: 'kecamatan_pesawaran_simulasi',
  features: [
    {
      type: 'Feature',
      properties: {
        kode_kec: '180903',
        nama_kecamatan: 'Tegineneng',
        ibu_kota: 'Tegineneng',
        luas_ha: 15102,
        lereng_persen: 4.8,
        elevasi_mdpl: 68,
        luas_kakao_ha: 2180,
        produksi_ton: 1640,
        jumlah_poktan: 18,
        jenis_tanah: 'Podsolik Merah Kuning / Latosol',
        kepadatan_jalan: 1.42,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [[N.tgNW, N.tgN, N.tgNE, N.tgE, N.tgSE, N.tgSW, N.tgW, N.tgNW]],
      },
    },
    {
      type: 'Feature',
      properties: {
        kode_kec: '180902',
        nama_kecamatan: 'Negeri Katon',
        ibu_kota: 'Negeri Katon',
        luas_ha: 15268,
        lereng_persen: 5.6,
        elevasi_mdpl: 92,
        luas_kakao_ha: 2940,
        produksi_ton: 2390,
        jumlah_poktan: 24,
        jenis_tanah: 'Latosol Coklat Kemerahan',
        kepadatan_jalan: 1.35,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [[N.nkNW, N.nkN, N.tgW, N.tgSW, N.nkSE, N.nkS, N.nkSW, N.nkW, N.nkNW]],
      },
    },
    {
      type: 'Feature',
      properties: {
        kode_kec: '180901',
        nama_kecamatan: 'Gedong Tataan',
        ibu_kota: 'Gedong Tataan',
        luas_ha: 9706,
        lereng_persen: 7.4,
        elevasi_mdpl: 138,
        luas_kakao_ha: 4620,
        produksi_ton: 4180,
        jumlah_poktan: 36,
        jenis_tanah: 'Latosol / Andosol Lembah',
        kepadatan_jalan: 1.78,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [[N.nkS, N.nkSE, N.tgSW, N.tgSE, N.gtE, N.gtSE, N.gtS, N.gtSW, N.nkS]],
      },
    },
    {
      type: 'Feature',
      properties: {
        kode_kec: '180904',
        nama_kecamatan: 'Way Lima',
        ibu_kota: 'Way Lima',
        luas_ha: 11145,
        lereng_persen: 10.2,
        elevasi_mdpl: 215,
        luas_kakao_ha: 5180,
        produksi_ton: 4720,
        jumlah_poktan: 39,
        jenis_tanah: 'Andosol / Latosol Subur',
        kepadatan_jalan: 1.24,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [[N.wlNW, N.nkSW, N.nkS, N.gtSW, N.wlSW, N.wlW, N.wlNW]],
      },
    },
    {
      type: 'Feature',
      properties: {
        kode_kec: '180907',
        nama_kecamatan: 'Kedondong',
        ibu_kota: 'Kedondong',
        luas_ha: 10248,
        lereng_persen: 13.8,
        elevasi_mdpl: 295,
        luas_kakao_ha: 5890,
        produksi_ton: 5410,
        jumlah_poktan: 42,
        jenis_tanah: 'Andosol Vulkanik Lereng',
        kepadatan_jalan: 1.05,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [[N.kdNW, N.wlW, N.wlSW, N.kdE, N.kdS, N.kdSW, N.kdW, N.kdNW]],
      },
    },
    {
      type: 'Feature',
      properties: {
        kode_kec: '180909',
        nama_kecamatan: 'Way Khilau',
        ibu_kota: 'Gunung Sari',
        luas_ha: 7640,
        lereng_persen: 11.4,
        elevasi_mdpl: 235,
        luas_kakao_ha: 4120,
        produksi_ton: 3690,
        jumlah_poktan: 31,
        jenis_tanah: 'Latosol Coklat',
        kepadatan_jalan: 1.12,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [[N.wlSW, N.gtSW, N.gtS, N.wkE, N.wkS, N.kdE, N.wlSW]],
      },
    },
    {
      type: 'Feature',
      properties: {
        kode_kec: '180910',
        nama_kecamatan: 'Teluk Pandan',
        ibu_kota: 'Hanura',
        luas_ha: 7490,
        lereng_persen: 12.6,
        elevasi_mdpl: 118,
        luas_kakao_ha: 1850,
        produksi_ton: 1390,
        jumlah_poktan: 15,
        jenis_tanah: 'Kambisol / Aluvial Pantai',
        kepadatan_jalan: 1.48,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [[N.gtS, N.gtSE, N.tpE, N.tpSE, N.tpS, N.tpSW, N.wkE, N.gtS]],
      },
    },
    {
      type: 'Feature',
      properties: {
        kode_kec: '180911',
        nama_kecamatan: 'Way Ratai',
        ibu_kota: 'Wates',
        luas_ha: 11840,
        lereng_persen: 15.2,
        elevasi_mdpl: 340,
        luas_kakao_ha: 5460,
        produksi_ton: 4950,
        jumlah_poktan: 38,
        jenis_tanah: 'Andosol / Latosol Perbukitan',
        kepadatan_jalan: 0.89,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [[N.kdS, N.kdE, N.wkS, N.wkE, N.tpSW, N.wrE, N.wrS, N.wrSW, N.wrW, N.kdS]],
      },
    },
    {
      type: 'Feature',
      properties: {
        kode_kec: '180905',
        nama_kecamatan: 'Padang Cermin',
        ibu_kota: 'Padang Cermin',
        luas_ha: 12615,
        lereng_persen: 13.9,
        elevasi_mdpl: 156,
        luas_kakao_ha: 3420,
        produksi_ton: 2880,
        jumlah_poktan: 26,
        jenis_tanah: 'Kambisol / Latosol',
        kepadatan_jalan: 0.98,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [[N.tpSW, N.tpS, N.tpSE, N.pcE, N.pcSE, N.pcS, N.wrS, N.wrE, N.tpSW]],
      },
    },
    {
      type: 'Feature',
      properties: {
        kode_kec: '180908',
        nama_kecamatan: 'Marga Punduh',
        ibu_kota: 'Tajur',
        luas_ha: 11065,
        lereng_persen: 21.6,
        elevasi_mdpl: 265,
        luas_kakao_ha: 2790,
        produksi_ton: 2140,
        jumlah_poktan: 21,
        jenis_tanah: 'Podsolik / Kambisol Berbukit',
        kepadatan_jalan: 0.68,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [[N.wrSW, N.wrS, N.pcS, N.mpE, N.mpSE, N.mpS, N.mpSW, N.mpW, N.wrSW]],
      },
    },
    {
      type: 'Feature',
      properties: {
        kode_kec: '180906',
        nama_kecamatan: 'Punduh Pidada',
        ibu_kota: 'Bawang',
        luas_ha: 12055,
        lereng_persen: 26.8,
        elevasi_mdpl: 315,
        luas_kakao_ha: 2410,
        produksi_ton: 1760,
        jumlah_poktan: 19,
        jenis_tanah: 'Podsolik / Regosol Lereng Curam',
        kepadatan_jalan: 0.54,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [[N.mpSW, N.mpS, N.mpSE, N.ppE, N.ppSE, N.ppS, N.ppSW, N.ppW, N.mpSW]],
      },
    },
  ],
};

/**
 * 2. Generator Curah Hujan Bulanan CHIRPS 20 Periode (2025-04 s.d. 2026-11)
 * Mengikuti pola monsun Provinsi Lampung:
 * - Musim hujan puncak: Nov - Mar (250 - 375 mm/bln)
 * - Transisi: Apr - Jun & Okt (155 - 245 mm/bln)
 * - Kemarau: Jul - Sep (68 - 135 mm/bln)
 * Ditambah faktor orografis per kecamatan (Way Ratai & Kedondong lebih basah).
 */
const BASE_MONTHLY_PATTERN = {
  '2025-04': 218,
  '2025-05': 176,
  '2025-06': 134,
  '2025-07': 94,
  '2025-08': 76,
  '2025-09': 108,
  '2025-10': 168,
  '2025-11': 248,
  '2025-12': 312,
  '2026-01': 338,
  '2026-02': 296,
  '2026-03': 264,
  '2026-04': 205,
  '2026-05': 162,
  '2026-06': 124,
  '2026-07': 88,
  '2026-08': 82,
  '2026-09': 116,
  '2026-10': 184,
  '2026-11': 258,
};

const OROGRAPHIC_FACTOR = {
  'Tegineneng':    0.88,
  'Negeri Katon':  0.94,
  'Gedong Tataan': 1.02,
  'Way Lima':      1.09,
  'Kedondong':     1.16,
  'Way Khilau':    1.07,
  'Teluk Pandan':  0.91,
  'Way Ratai':     1.18,
  'Padang Cermin': 0.99,
  'Marga Punduh':  1.04,
  'Punduh Pidada': 1.06,
};

function buildFallbackRainfallRecords() {
  const records = [];
  FALLBACK_KECAMATAN_GEOJSON.features.forEach((feat, kIdx) => {
    const nama = feat.properties.nama_kecamatan;
    const kode = feat.properties.kode_kec;
    const factor = OROGRAPHIC_FACTOR[nama] || 1.0;

    CHIRPS_PERIODS.forEach((periode, pIdx) => {
      const base = BASE_MONTHLY_PATTERN[periode] || 180;
      // Variasi deterministik ringan agar tiap kecamatan memiliki kurva organik
      const wave = Math.sin((kIdx + 1) * 1.3 + pIdx * 0.7) * 9.5;
      const val = Math.max(45, Math.round((base * factor + wave) * 10) / 10);
      records.push({
        id: `sim-${kode}-${periode}`,
        kode_kec: kode,
        nama_kecamatan: nama,
        periode,
        curah_hujan_mm: val,
        sumber: 'CHIRPS v2.0 (Simulasi Pesawaran)',
      });
    });
  });
  return records;
}

export const FALLBACK_RAINFALL_RECORDS = buildFallbackRainfallRecords();

/**
 * 3. GeoJSON 22 Sentra Kebun Kakao (2 sentra per kecamatan)
 */
const KEBUN_ITEMS = [
  // Gedong Tataan (2)
  { id: 'KB-01', nama: 'Sentra Kakao Bernung', desa: 'Bernung', kecamatan: 'Gedong Tataan', poktan: 'Poktan Sinar Kakao', luas_ha: 145, produksi_ton: 132, kondisi_jalan: 'Aspal Baik', lat: -5.378, lng: 105.178 },
  { id: 'KB-02', nama: 'Sentra Kakao Bagelen', desa: 'Bagelen', kecamatan: 'Gedong Tataan', poktan: 'Poktan Harapan Tani', luas_ha: 168, produksi_ton: 154, kondisi_jalan: 'Aspal Baik', lat: -5.398, lng: 105.134 },
  // Negeri Katon (2)
  { id: 'KB-03', nama: 'Sentra Kakao Roworejo', desa: 'Roworejo', kecamatan: 'Negeri Katon', poktan: 'Poktan Makmur Jaya', luas_ha: 112, produksi_ton: 94, kondisi_jalan: 'Aspal Sedang', lat: -5.245, lng: 105.085 },
  { id: 'KB-04', nama: 'Sentra Kakao Lumbirejo', desa: 'Lumbirejo', kecamatan: 'Negeri Katon', poktan: 'Poktan Tunas Baru', luas_ha: 126, produksi_ton: 102, kondisi_jalan: 'Onderlagh/Perkerasan', lat: -5.292, lng: 105.052 },
  // Tegineneng (2)
  { id: 'KB-05', nama: 'Sentra Kakao Kejadian', desa: 'Kejadian', kecamatan: 'Tegineneng', poktan: 'Poktan Karya Mandiri', luas_ha: 96, produksi_ton: 74, kondisi_jalan: 'Aspal Baik', lat: -5.182, lng: 105.215 },
  { id: 'KB-06', nama: 'Sentra Kakao Trimulyo', desa: 'Trimulyo', kecamatan: 'Tegineneng', poktan: 'Poktan Bumi Sejahtera', luas_ha: 88, produksi_ton: 66, kondisi_jalan: 'Aspal Sedang', lat: -5.238, lng: 105.252 },
  // Way Lima (2)
  { id: 'KB-07', nama: 'Sentra Kakao Cipadang', desa: 'Cipadang', kecamatan: 'Way Lima', poktan: 'Poktan Kakao Unggul', luas_ha: 210, produksi_ton: 196, kondisi_jalan: 'Aspal Sedang', lat: -5.372, lng: 105.035 },
  { id: 'KB-08', nama: 'Sentra Kakao Gunung Rejo', desa: 'Gunung Rejo', kecamatan: 'Way Lima', poktan: 'Poktan Subur Lestari', luas_ha: 185, produksi_ton: 171, kondisi_jalan: 'Perkerasan Makadam', lat: -5.405, lng: 104.992 },
  // Kedondong (2)
  { id: 'KB-09', nama: 'Sentra Kakao Pasar Baru', desa: 'Pasar Baru', kecamatan: 'Kedondong', poktan: 'Poktan Pesawaran Hijau', luas_ha: 235, produksi_ton: 218, kondisi_jalan: 'Aspal Sedang', lat: -5.492, lng: 104.988 },
  { id: 'KB-10', nama: 'Sentra Kakao Sinar Harapan', desa: 'Sinar Harapan', kecamatan: 'Kedondong', poktan: 'Poktan Bukit Kakao', luas_ha: 198, produksi_ton: 179, kondisi_jalan: 'Jalan Tanah/Batu', lat: -5.535, lng: 104.948 },
  // Way Khilau (2)
  { id: 'KB-11', nama: 'Sentra Kakao Gunung Sari', desa: 'Gunung Sari', kecamatan: 'Way Khilau', poktan: 'Poktan Khilau Maju', luas_ha: 174, produksi_ton: 158, kondisi_jalan: 'Aspal Sedang', lat: -5.475, lng: 105.088 },
  { id: 'KB-12', nama: 'Sentra Kakao Kota Jawa', desa: 'Kota Jawa', kecamatan: 'Way Khilau', poktan: 'Poktan Sari Tani', luas_ha: 162, produksi_ton: 145, kondisi_jalan: 'Perkerasan Makadam', lat: -5.502, lng: 105.068 },
  // Way Ratai (2)
  { id: 'KB-13', nama: 'Sentra Kakao Wates Way Ratai', desa: 'Wates', kecamatan: 'Way Ratai', poktan: 'Poktan Ratai Sejahtera', luas_ha: 224, produksi_ton: 205, kondisi_jalan: 'Perkerasan Makadam', lat: -5.588, lng: 105.085 },
  { id: 'KB-14', nama: 'Sentra Kakao Bunut Sebrang', desa: 'Bunut', kecamatan: 'Way Ratai', poktan: 'Poktan Gunung Ratai', luas_ha: 208, produksi_ton: 188, kondisi_jalan: 'Jalan Tanah/Batu', lat: -5.622, lng: 105.042 },
  // Teluk Pandan (2)
  { id: 'KB-15', nama: 'Sentra Kakao Hanura', desa: 'Hanura', kecamatan: 'Teluk Pandan', poktan: 'Poktan Pesisir Makmur', luas_ha: 84, produksi_ton: 65, kondisi_jalan: 'Aspal Baik', lat: -5.502, lng: 105.218 },
  { id: 'KB-16', nama: 'Sentra Kakao Gebang', desa: 'Gebang', kecamatan: 'Teluk Pandan', poktan: 'Poktan Teluk Hijau', luas_ha: 76, produksi_ton: 58, kondisi_jalan: 'Aspal Sedang', lat: -5.538, lng: 105.210 },
  // Padang Cermin (2)
  { id: 'KB-17', nama: 'Sentra Kakao Sanggi', desa: 'Sanggi', kecamatan: 'Padang Cermin', poktan: 'Poktan Cermin Tani', luas_ha: 154, produksi_ton: 129, kondisi_jalan: 'Aspal Sedang', lat: -5.602, lng: 105.192 },
  { id: 'KB-18', nama: 'Sentra Kakao Way Urang', desa: 'Way Urang', kecamatan: 'Padang Cermin', poktan: 'Poktan Karya Pesisir', luas_ha: 138, produksi_ton: 114, kondisi_jalan: 'Perkerasan Makadam', lat: -5.642, lng: 105.168 },
  // Marga Punduh (2)
  { id: 'KB-19', nama: 'Sentra Kakao Tajur', desa: 'Tajur', kecamatan: 'Marga Punduh', poktan: 'Poktan Punduh Jaya', luas_ha: 132, produksi_ton: 98, kondisi_jalan: 'Perkerasan Rusak', lat: -5.708, lng: 105.125 },
  { id: 'KB-20', nama: 'Sentra Kakao Pekon Ampai', desa: 'Pekon Ampai', kecamatan: 'Marga Punduh', poktan: 'Poktan Lereng Selatan', luas_ha: 118, produksi_ton: 86, kondisi_jalan: 'Jalan Tanah/Batu', lat: -5.735, lng: 105.058 },
  // Punduh Pidada (2)
  { id: 'KB-21', nama: 'Sentra Kakao Bawang', desa: 'Bawang', kecamatan: 'Punduh Pidada', poktan: 'Poktan Pidada Lestari', luas_ha: 124, produksi_ton: 89, kondisi_jalan: 'Perkerasan Rusak', lat: -5.805, lng: 105.095 },
  { id: 'KB-22', nama: 'Sentra Kakao Sukarame Pidada', desa: 'Sukarame', kecamatan: 'Punduh Pidada', poktan: 'Poktan Ujung Selatan', luas_ha: 109, produksi_ton: 74, kondisi_jalan: 'Jalan Tanah/Batu', lat: -5.845, lng: 105.052 },
];

export const FALLBACK_KEBUN_GEOJSON = {
  type: 'FeatureCollection',
  name: 'kebun_kakao_pesawaran_simulasi',
  features: KEBUN_ITEMS.map((item) => ({
    type: 'Feature',
    properties: { ...item },
    geometry: {
      type: 'Point',
      coordinates: [item.lng, item.lat],
    },
  })),
};

/**
 * 4. 15 Titik Pengepul / Koperasi Kakao di Kabupaten Pesawaran
 * Sebaran realistis: terkonsentrasi di koridor Gedong Tataan, Way Lima, Kedondong,
 * Tegineneng, Negeri Katon, Padang Cermin; lebih jarang di Way Ratai barat, Marga Punduh,
 * dan Punduh Pidada sehingga mencerminkan gap aksesibilitas nyata di lapangan.
 */
export const FALLBACK_PENGEPUL_RECORDS = [
  { id: 'PG-01', nama: 'Koperasi Kakao Pesawaran Mandiri', jenis: 'Koperasi', kecamatan: 'Gedong Tataan', alamat: 'Jl. A. Yani Km 24, Gedong Tataan', kapasitas_ton_bln: 65, harga_per_kg: 52500, kontak: '0812-7901-1101', lat: -5.384, lng: 105.152 },
  { id: 'PG-02', nama: 'UD Bumi Kakao Bernung', jenis: 'Pengepul Besar', kecamatan: 'Gedong Tataan', alamat: 'Desa Bernung, Gedong Tataan', kapasitas_ton_bln: 55, harga_per_kg: 51800, kontak: '0813-6902-2202', lat: -5.374, lng: 105.195 },
  { id: 'PG-03', nama: 'CV Agro Lampung Sentosa', jenis: 'Pengepul Besar', kecamatan: 'Gedong Tataan', alamat: 'Desa Sukaraja, Gedong Tataan', kapasitas_ton_bln: 70, harga_per_kg: 53000, kontak: '0812-7203-3303', lat: -5.412, lng: 105.146 },
  { id: 'PG-04', nama: 'Pengepul Kakao Tani Makmur', jenis: 'Pedagang Pengumpul', kecamatan: 'Negeri Katon', alamat: 'Pasar Negeri Katon', kapasitas_ton_bln: 30, harga_per_kg: 50500, kontak: '0821-8104-4404', lat: -5.265, lng: 105.115 },
  { id: 'PG-05', nama: 'Koperasi Tani Jaya Roworejo', jenis: 'Koperasi', kecamatan: 'Negeri Katon', alamat: 'Desa Roworejo, Negeri Katon', kapasitas_ton_bln: 38, harga_per_kg: 51200, kontak: '0813-7705-5505', lat: -5.235, lng: 105.072 },
  { id: 'PG-06', nama: 'UD Sumber Rejeki Tegineneng', jenis: 'Pengepul Besar', kecamatan: 'Tegineneng', alamat: 'Jl. Lintas Tengah, Tegineneng', kapasitas_ton_bln: 48, harga_per_kg: 51500, kontak: '0812-7406-6606', lat: -5.196, lng: 105.198 },
  { id: 'PG-07', nama: 'Pengepul Karya Tani Kejadian', jenis: 'Pedagang Pengumpul', kecamatan: 'Tegineneng', alamat: 'Desa Kejadian, Tegineneng', kapasitas_ton_bln: 24, harga_per_kg: 50200, kontak: '0852-6907-7707', lat: -5.168, lng: 105.238 },
  { id: 'PG-08', nama: 'KUD Kakao Cipadang Sejahtera', jenis: 'Koperasi', kecamatan: 'Way Lima', alamat: 'Desa Cipadang, Way Lima', kapasitas_ton_bln: 52, harga_per_kg: 52200, kontak: '0812-7908-8808', lat: -5.382, lng: 105.052 },
  { id: 'PG-09', nama: 'Pengepul Way Lima Prima', jenis: 'Pengepul Besar', kecamatan: 'Way Lima', alamat: 'Pasar Way Lima', kapasitas_ton_bln: 44, harga_per_kg: 51600, kontak: '0813-7909-9909', lat: -5.414, lng: 105.038 },
  { id: 'PG-10', nama: 'Koperasi Kakao Fermentasi Kedondong', jenis: 'Koperasi', kecamatan: 'Kedondong', alamat: 'Pasar Baru, Kedondong', kapasitas_ton_bln: 58, harga_per_kg: 53200, kontak: '0812-7110-1010', lat: -5.485, lng: 105.012 },
  { id: 'PG-11', nama: 'UD Sari Kakao Kedondong', jenis: 'Pengepul Besar', kecamatan: 'Kedondong', alamat: 'Desa Kedondong', kapasitas_ton_bln: 42, harga_per_kg: 51400, kontak: '0821-7211-1111', lat: -5.468, lng: 104.996 },
  { id: 'PG-12', nama: 'Pengepul Gunung Sari Khilau', jenis: 'Pedagang Pengumpul', kecamatan: 'Way Khilau', alamat: 'Desa Gunung Sari, Way Khilau', kapasitas_ton_bln: 34, harga_per_kg: 51000, kontak: '0853-7312-1212', lat: -5.468, lng: 105.105 },
  { id: 'PG-13', nama: 'Koperasi Agro Way Ratai', jenis: 'Koperasi', kecamatan: 'Way Ratai', alamat: 'Desa Wates, Way Ratai', kapasitas_ton_bln: 46, harga_per_kg: 52000, kontak: '0812-7413-1313', lat: -5.568, lng: 105.118 },
  { id: 'PG-14', nama: 'UD Pesisir Kakao Hanura', jenis: 'Pedagang Pengumpul', kecamatan: 'Teluk Pandan', alamat: 'Jl. Way Ratai, Hanura', kapasitas_ton_bln: 28, harga_per_kg: 50800, kontak: '0813-7514-1414', lat: -5.512, lng: 105.232 },
  { id: 'PG-15', nama: 'Pengepul Sentra Padang Cermin', jenis: 'Pengepul Besar', kecamatan: 'Padang Cermin', alamat: 'Pasar Padang Cermin', kapasitas_ton_bln: 40, harga_per_kg: 51300, kontak: '0822-7615-1515', lat: -5.595, lng: 105.205 },
];

/**
 * 5. GeoJSON Jaringan Jalan Utama Kabupaten Pesawaran (Simulasi)
 */
export const FALLBACK_JALAN_GEOJSON = {
  type: 'FeatureCollection',
  name: 'jalan_pesawaran_simulasi',
  features: [
    {
      type: 'Feature',
      properties: { nama: 'Jl. Lintas Barat Sumatera (Gedong Tataan - Way Lima)', kelas: 'Arteri Primer', kondisi: 'Baik' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [105.240, -5.376], [105.195, -5.378], [105.152, -5.384],
          [105.102, -5.392], [105.052, -5.382], [104.992, -5.398], [104.948, -5.405],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { nama: 'Koridor Tegineneng - Negeri Katon - Gedong Tataan', kelas: 'Kolektor Primer', kondisi: 'Baik' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [105.252, -5.155], [105.198, -5.196], [105.158, -5.242],
          [105.115, -5.265], [105.134, -5.335], [105.152, -5.384],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { nama: 'Koridor Gedong Tataan - Way Khilau - Kedondong', kelas: 'Kolektor Sekunder', kondisi: 'Sedang' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [105.152, -5.384], [105.128, -5.432], [105.105, -5.468],
          [105.062, -5.482], [105.012, -5.485], [104.962, -5.520],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { nama: 'Koridor Kedondong - Way Ratai - Padang Cermin', kelas: 'Kolektor Sekunder', kondisi: 'Sedang-Rusak' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [105.012, -5.485], [105.048, -5.535], [105.085, -5.588],
          [105.118, -5.568], [105.168, -5.588], [105.205, -5.595],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { nama: 'Jl. Pesisir Teluk Pandan - Padang Cermin - Marga Punduh - Punduh Pidada', kelas: 'Kolektor Pesisir', kondisi: 'Sedang-Rusak' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [105.248, -5.472], [105.232, -5.512], [105.222, -5.558],
          [105.205, -5.595], [105.182, -5.652], [105.145, -5.702],
          [105.125, -5.708], [105.115, -5.762], [105.095, -5.805], [105.062, -5.845],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { nama: 'Jalan Produksi Way Ratai Barat - Marga Punduh', kelas: 'Jalan Lokal/Produksi', kondisi: 'Rusak' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [105.085, -5.588], [105.042, -5.622], [105.048, -5.685], [105.058, -5.735],
        ],
      },
    },
  ],
};
