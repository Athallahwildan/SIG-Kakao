/**
 * config.js
 * Konfigurasi global WebGIS Kesesuaian Lahan Kakao & Aksesibilitas Kebun ke Pengepul
 * Kabupaten Pesawaran, Provinsi Lampung — Kelompok IK-02 (S1 Ilmu Komputer, Universitas Lampung)
 */

export const APP_INFO = {
  title: 'WebGIS Kesesuaian Lahan Kakao & Aksesibilitas Kebun ke Pengepul',
  shortTitle: 'WebGIS Kakao Pesawaran',
  region: 'Kabupaten Pesawaran, Provinsi Lampung',
  group: 'Kelompok IK-02, S1 Ilmu Komputer, Universitas Lampung',
  center: [-5.485, 105.125],
  defaultZoom: 10,
  minZoom: 9,
  maxZoom: 18,
};

/**
 * Konfigurasi Supabase (PostgreSQL + PostGIS)
 * Isi SUPABASE_URL dan SUPABASE_ANON_KEY dengan kredensial proyek Supabase Anda.
 * Jika dibiarkan kosong (''), aplikasi otomatis berjalan pada Mode Simulasi Lokal (Fallback)
 * dan tetap mendukung tambah pengepul & upload CSV melalui state + localStorage.
 *
 * Tips: Anda juga dapat mengisi kredensial langsung melalui tombol "Pengaturan Koneksi"
 * di antarmuka web (disimpan di localStorage browser) tanpa mengubah kode sumber.
 */
export const SUPABASE_CONFIG = {
  url: '',      // Contoh: 'https://xxxxxxxxxxxx.supabase.co'
  anonKey: '',  // Contoh: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'
  tables: {
    pengepul: 'pengepul',
    curahHujan: 'curah_hujan',
  },
};

/**
 * Lokasi file GeoJSON asli hasil ekspor QGIS (EPSG:4326).
 * Aplikasi otomatis mencoba memuat file di bawah ini terlebih dahulu;
 * jika belum tersedia (404/gagal), otomatis fallback ke data simulasi di fallbackData.js.
 */
export const DATA_PATHS = {
  kecamatan: './data/kecamatan.geojson',
  kebunKakao: './data/kebun_kakao.geojson',
  jalan: './data/jalan_pesawaran.geojson',
  pengepul: './data/pengepul.geojson',
  layerTambahan: './data/layer_tambahan.geojson',
};

/**
 * Definisi 5 slot layer QGIS (SHP .zip / GeoJSON EPSG:4326)
 * Memudahkan tim menautkan hasil ekspor QGIS secara bertahap.
 */
export const QGIS_SLOT_DEFS = [
  {
    key: 'kecamatan',
    label: 'Batas Kecamatan',
    geometryLabel: 'Polygon',
    filePath: 'data/kecamatan.geojson',
    expectedTypes: ['Polygon', 'MultiPolygon'],
    requiredHint: 'nama_kecamatan / NAMOBJ, lereng_persen, elevasi_mdpl',
  },
  {
    key: 'kebun',
    label: 'Sentra Kebun Kakao',
    geometryLabel: 'Point',
    filePath: 'data/kebun_kakao.geojson',
    expectedTypes: ['Point', 'MultiPoint', 'Polygon', 'MultiPolygon'],
    requiredHint: 'nama, kecamatan (poligon otomatis diambil centroid)',
  },
  {
    key: 'jalan',
    label: 'Jaringan Jalan',
    geometryLabel: 'LineString',
    filePath: 'data/jalan_pesawaran.geojson',
    expectedTypes: ['LineString', 'MultiLineString'],
    requiredHint: 'nama, kelas / REMARK, kondisi (opsional)',
  },
  {
    key: 'pengepul',
    label: 'Titik Pengepul',
    geometryLabel: 'Point',
    filePath: 'data/pengepul.geojson',
    expectedTypes: ['Point', 'MultiPoint'],
    requiredHint: 'nama, kecamatan, kapasitas_ton_bln, harga_per_kg',
  },
  {
    key: 'layerTambahan',
    label: 'Layer Tambahan QGIS',
    geometryLabel: 'Bebas',
    filePath: 'data/layer_tambahan.geojson',
    expectedTypes: [],
    requiredHint: 'Opsional: batas desa, sungai, tutupan lahan, kontur',
  },
];

/**
 * Endpoint OSRM Public API untuk routing jalan nyata (driving profile).
 * Jika offline atau terkena rate-limit, analysis.js otomatis fallback ke garis lurus Turf.js.
 */
export const OSRM_CONFIG = {
  baseUrl: 'https://router.project-osrm.org/route/v1/driving',
  timeoutMs: 6500,
  fallbackSpeedKmh: 28, // Estimasi kecepatan rata-rata angkutan desa/kebun saat fallback
  detourFactor: 1.28,   // Faktor koreksi jarak jalan terhadap jarak garis lurus saat fallback
};

/**
 * Daftar resmi 11 Kecamatan di Kabupaten Pesawaran (BPS / Kemendagri)
 */
export const KECAMATAN_LIST = [
  { kode: '180901', nama: 'Gedong Tataan', ibuKota: 'Gedong Tataan', zona: 'Tengah-Timur' },
  { kode: '180902', nama: 'Negeri Katon', ibuKota: 'Negeri Katon', zona: 'Utara' },
  { kode: '180903', nama: 'Tegineneng', ibuKota: 'Tegineneng', zona: 'Timur Laut' },
  { kode: '180904', nama: 'Way Lima', ibuKota: 'Way Lima', zona: 'Tengah-Barat' },
  { kode: '180905', nama: 'Padang Cermin', ibuKota: 'Padang Cermin', zona: 'Selatan Pesisir' },
  { kode: '180906', nama: 'Punduh Pidada', ibuKota: 'Bawang', zona: 'Selatan Semenanjung' },
  { kode: '180907', nama: 'Kedondong', ibuKota: 'Kedondong', zona: 'Barat Perbukitan' },
  { kode: '180908', nama: 'Marga Punduh', ibuKota: 'Tajur', zona: 'Barat Daya Pesisir' },
  { kode: '180909', nama: 'Way Khilau', ibuKota: 'Gunung Sari', zona: 'Tengah' },
  { kode: '180910', nama: 'Teluk Pandan', ibuKota: 'Hanura', zona: 'Tenggara Pesisir' },
  { kode: '180911', nama: 'Way Ratai', ibuKota: 'Wates', zona: 'Tengah-Selatan' },
];

/**
 * 20 Periode Curah Hujan Bulanan CHIRPS (2025-04 s.d. 2026-11)
 */
export const CHIRPS_PERIODS = [
  '2025-04', '2025-05', '2025-06', '2025-07', '2025-08', '2025-09',
  '2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03',
  '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09',
  '2026-10', '2026-11',
];

/**
 * Bobot default Weighted Overlay Kesesuaian Lahan Kakao (total = 100%)
 * Mengacu pada parameter biofisik utama budidaya kakao (Theobroma cacao L.):
 * - Lereng (kemiringan lahan, %)
 * - Elevasi (ketinggian tempat, mdpl)
 * - Curah Hujan (CHIRPS bulanan/rata-rata, mm/bulan)
 */
export const DEFAULT_WEIGHTS = {
  lereng: 35,
  elevasi: 30,
  hujan: 35,
};

/**
 * Parameter default analisis spasial
 */
export const DEFAULT_ANALYSIS_PARAMS = {
  bufferInnerKm: 3.5,
  bufferOuterKm: 7.5,
  rainfallMode: 'selected', // 'selected' | 'annual_avg'
  activeProduct: 'P1',      // 'P1' | 'P2' | 'P3' | 'P4' | 'P5'
  activeStakeholder: 'all', // 'all' | 'disbun' | 'pupr' | 'koperasi'
};

/**
 * Skema warna kartografis terstandar untuk produk peta P1 - P5
 */
export const COLOR_PALETTES = {
  suitability: {
    S1: '#1B7837', // Sangat Sesuai
    S2: '#66BD63', // Cukup Sesuai
    S3: '#F4A261', // Sesuai Marginal
    N:  '#D62828', // Tidak Sesuai
  },
  rainfall: [
    { min: 0,   max: 100, color: '#E9C46A', label: '< 100 mm (Kering / Defisit)' },
    { min: 100, max: 150, color: '#99D5C9', label: '100 – 150 mm (Agak Kering)' },
    { min: 150, max: 250, color: '#2A9D8F', label: '150 – 250 mm (Optimal Kakao)' },
    { min: 250, max: 320, color: '#1D70A2', label: '250 – 320 mm (Basah)' },
    { min: 320, max: 9999, color: '#14365D', label: '> 320 mm (Sangat Basah / Risiko PBK)' },
  ],
  accessibility: {
    Tinggi: '#16A34A', // < 5 km
    Sedang: '#EAB308', // 5 - 12 km
    Rendah: '#DC2626', // > 12 km
  },
  priority: {
    'Prioritas 1 (Kritis)':   '#B91C1C',
    'Prioritas 2 (Tinggi)':   '#EA580C',
    'Prioritas 3 (Sedang)':   '#D97706',
    'Prioritas 4 (Terjaga)':  '#15803D',
  },
};

/**
 * Definisi 5 Produk Peta Analitik (P1 - P5)
 */
export const MAP_PRODUCTS = {
  P1: {
    id: 'P1',
    code: 'P1',
    name: 'Peta Lokasi Studi',
    shortName: 'P1 · Lokasi Studi',
    subtitle: 'Batas 11 Kecamatan, Jalan, Kebun & Pengepul',
    unit: 'Wilayah Administrasi (11 Kec.)',
    classification: 'Nominal (Batas & Titik Lokasi)',
    dssTarget: 'Dinas Perkebunan, PUPR & Koperasi',
  },
  P2: {
    id: 'P2',
    code: 'P2',
    name: 'Peta Tematik Kualitatif',
    shortName: 'P2 · Tematik Kualitatif',
    subtitle: 'Kelas Kesesuaian Lahan Kakao (S1, S2, S3, N)',
    unit: 'Kelas Kesesuaian (S1-N)',
    classification: 'Ordinal · Weighted Overlay (FAO/Balittri)',
    dssTarget: 'Dinas Perkebunan & Kelompok Tani',
  },
  P3: {
    id: 'P3',
    code: 'P3',
    name: 'Peta Tematik Kuantitatif',
    shortName: 'P3 · Tematik Kuantitatif',
    subtitle: 'Curah Hujan Bulanan CHIRPS (mm/bulan)',
    unit: 'mm/bulan',
    classification: 'Interval Agroekologi Kakao (5 Kelas)',
    dssTarget: 'Dinas Perkebunan & Koperasi',
  },
  P4: {
    id: 'P4',
    code: 'P4',
    name: 'Peta Hasil Analisis (DSS)',
    shortName: 'P4 · Hasil Analisis & Buffer',
    subtitle: 'Prioritas Intervensi & Zona Buffer Pengepul',
    unit: 'Prioritas 1-4 & Radius km',
    classification: 'Multi-Ring Buffer (3.5 & 7.5 km) + Matriks DSS',
    dssTarget: 'Dinas PUPR, Disbun & Koperasi',
  },
  P5: {
    id: 'P5',
    code: 'P5',
    name: 'Peta Dinamis WebGIS',
    shortName: 'P5 · Peta Dinamis',
    subtitle: 'Dinamika Kesesuaian & Hujan per Periode',
    unit: 'mm/bln & Skor (1-4)',
    classification: 'Spasio-Temporal Dinamis (20+ Periode)',
    dssTarget: 'Disbun, PUPR & Koperasi',
  },
};
