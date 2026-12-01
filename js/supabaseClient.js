/**
 * supabaseClient.js
 * Lapisan akses data:
 * 1. Memuat GeoJSON asli dari folder /data/ jika tersedia (otomatis fallback ke fallbackData.js)
 * 2. Koneksi Supabase (@supabase/supabase-js v2 CDN) untuk read/insert/upsert tabel:
 *    - pengepul (PostgreSQL + PostGIS geography Point 4326)
 *    - curah_hujan (CHIRPS bulanan 11 kecamatan)
 * 3. Mode Fallback Lokal otomatis dengan persistensi localStorage jika kredensial kosong/offline
 */

import { SUPABASE_CONFIG, DATA_PATHS } from './config.js';
import {
  FALLBACK_KECAMATAN_GEOJSON,
  FALLBACK_KEBUN_GEOJSON,
  FALLBACK_JALAN_GEOJSON,
  FALLBACK_PENGEPUL_RECORDS,
  FALLBACK_RAINFALL_RECORDS,
} from './fallbackData.js';

const LS_KEYS = {
  supabaseUrl: 'webgis_kakao_sb_url',
  supabaseKey: 'webgis_kakao_sb_key',
  localPengepul: 'webgis_kakao_local_pengepul_v1',
  localRainfall: 'webgis_kakao_local_rainfall_v1',
};

let supabaseInstance = null;
let activeCredentials = {
  url: '',
  anonKey: '',
};

/**
 * Mengambil kredensial efektif (prioritas: localStorage UI override > config.js)
 */
export function getSupabaseCredentials() {
  const savedUrl = (localStorage.getItem(LS_KEYS.supabaseUrl) || '').trim();
  const savedKey = (localStorage.getItem(LS_KEYS.supabaseKey) || '').trim();
  return {
    url: savedUrl || (SUPABASE_CONFIG.url || '').trim(),
    anonKey: savedKey || (SUPABASE_CONFIG.anonKey || '').trim(),
  };
}

/**
 * Menyimpan kredensial Supabase dari UI Settings Modal dan menginisialisasi ulang klien
 */
export function saveSupabaseCredentials(url, anonKey) {
  const cleanUrl = (url || '').trim();
  const cleanKey = (anonKey || '').trim();
  if (cleanUrl && cleanKey) {
    localStorage.setItem(LS_KEYS.supabaseUrl, cleanUrl);
    localStorage.setItem(LS_KEYS.supabaseKey, cleanKey);
  } else {
    localStorage.removeItem(LS_KEYS.supabaseUrl);
    localStorage.removeItem(LS_KEYS.supabaseKey);
  }
  return initSupabase();
}

/**
 * Inisialisasi Supabase client via CDN global window.supabase
 */
export function initSupabase() {
  const creds = getSupabaseCredentials();
  activeCredentials = creds;
  supabaseInstance = null;

  if (!creds.url || !creds.anonKey) {
    return { connected: false, mode: 'fallback', reason: 'Kredensial Supabase belum diisi' };
  }

  if (typeof window === 'undefined' || !window.supabase || typeof window.supabase.createClient !== 'function') {
    return { connected: false, mode: 'fallback', reason: 'Library CDN @supabase/supabase-js belum termuat' };
  }

  try {
    supabaseInstance = window.supabase.createClient(creds.url, creds.anonKey, {
      auth: { persistSession: false },
    });
    return { connected: true, mode: 'supabase', url: creds.url };
  } catch (err) {
    console.warn('[Supabase] Gagal inisialisasi client, beralih ke fallback:', err);
    supabaseInstance = null;
    return { connected: false, mode: 'fallback', reason: err.message };
  }
}

export function isSupabaseActive() {
  return Boolean(supabaseInstance);
}

/**
 * Helper: mencoba memuat GeoJSON dari folder /data/ dengan fallback otomatis
 */
async function tryFetchGeoJSON(path, fallbackObj, label) {
  try {
    const resp = await fetch(path, { cache: 'no-store' });
    if (!resp.ok) {
      return { data: structuredClone(fallbackObj), source: 'simulasi', label };
    }
    const json = await resp.json();
    if (json && json.type === 'FeatureCollection' && Array.isArray(json.features) && json.features.length > 0) {
      return { data: json, source: 'geojson', label };
    }
    return { data: structuredClone(fallbackObj), source: 'simulasi', label };
  } catch {
    return { data: structuredClone(fallbackObj), source: 'simulasi', label };
  }
}

/**
 * Memuat seluruh layer vektor GeoJSON (kecamatan, kebun kakao, jalan)
 */
export async function loadSpatialLayers() {
  const emptyCustom = { type: 'FeatureCollection', features: [] };
  const [kecamatanRes, kebunRes, jalanRes, customRes] = await Promise.all([
    tryFetchGeoJSON(DATA_PATHS.kecamatan, FALLBACK_KECAMATAN_GEOJSON, 'Kecamatan'),
    tryFetchGeoJSON(DATA_PATHS.kebunKakao, FALLBACK_KEBUN_GEOJSON, 'Sentra Kebun'),
    tryFetchGeoJSON(DATA_PATHS.jalan, FALLBACK_JALAN_GEOJSON, 'Jaringan Jalan'),
    tryFetchGeoJSON(DATA_PATHS.layerTambahan, emptyCustom, 'Layer Tambahan'),
  ]);

  return {
    kecamatan: kecamatanRes.data,
    kebun: kebunRes.data,
    jalan: jalanRes.data,
    layerTambahan: customRes.data,
    sources: {
      kecamatan: kecamatanRes.source,
      kebun: kebunRes.source,
      jalan: jalanRes.source,
      layerTambahan: customRes.source === 'geojson' ? 'geojson' : 'kosong',
    },
  };
}

/**
 * Normalisasi objek pengepul dari Supabase / GeoJSON / Fallback
 */
function normalizePengepulRow(row, idx = 0) {
  const lat = Number(row.lat ?? row.latitude ?? row.y ?? 0);
  const lng = Number(row.lng ?? row.longitude ?? row.lon ?? row.x ?? 0);
  return {
    id: String(row.id ?? `PG-${idx + 1}`),
    nama: String(row.nama || row.nama_pengepul || 'Pengepul Kakao'),
    jenis: String(row.jenis || 'Pengepul Besar'),
    kecamatan: String(row.kecamatan || row.nama_kecamatan || 'Gedong Tataan'),
    alamat: String(row.alamat || '-'),
    kapasitas_ton_bln: Number(row.kapasitas_ton_bln ?? row.kapasitas ?? 25),
    harga_per_kg: Number(row.harga_per_kg ?? 51000),
    kontak: String(row.kontak || '-'),
    lat,
    lng,
    isUserAdded: Boolean(row.isUserAdded || false),
  };
}

function getLocalStoredPengepul() {
  try {
    const raw = localStorage.getItem(LS_KEYS.localPengepul);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function getLocalStoredRainfall() {
  try {
    const raw = localStorage.getItem(LS_KEYS.localRainfall);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/**
 * Mengambil data pengepul:
 * Urutan prioritas: Supabase DB -> /data/pengepul.geojson -> FALLBACK_PENGEPUL_RECORDS (+ tambahan lokal)
 */
export async function fetchPengepul() {
  if (supabaseInstance) {
    try {
      const { data, error } = await supabaseInstance
        .from(SUPABASE_CONFIG.tables.pengepul)
        .select('id, nama, jenis, kecamatan, alamat, kapasitas_ton_bln, harga_per_kg, kontak, lat, lng, created_at')
        .order('id', { ascending: true });

      if (!error && Array.isArray(data) && data.length > 0) {
        return {
          records: data.map((r, i) => normalizePengepulRow(r, i)),
          source: 'supabase',
        };
      }
      if (error) {
        console.warn('[Supabase] Error fetch pengepul, fallback aktif:', error.message);
      }
    } catch (err) {
      console.warn('[Supabase] Exception fetch pengepul, fallback aktif:', err);
    }
  }

  // Coba muat ./data/pengepul.geojson terlebih dahulu jika ada
  let baseRecords = FALLBACK_PENGEPUL_RECORDS.map((r, i) => normalizePengepulRow(r, i));
  let source = 'simulasi';

  try {
    const resp = await fetch(DATA_PATHS.pengepul, { cache: 'no-store' });
    if (resp.ok) {
      const gj = await resp.json();
      if (gj?.type === 'FeatureCollection' && Array.isArray(gj.features) && gj.features.length > 0) {
        baseRecords = gj.features.map((f, i) => {
          const [lng, lat] = f.geometry?.coordinates || [0, 0];
          return normalizePengepulRow({ ...f.properties, lat, lng }, i);
        });
        source = 'geojson';
      }
    }
  } catch {
    // Abaikan, tetap gunakan fallback
  }

  const localAdded = getLocalStoredPengepul().map((r, i) => normalizePengepulRow({ ...r, isUserAdded: true }, baseRecords.length + i));
  return {
    records: [...baseRecords, ...localAdded],
    source,
  };
}

/**
 * Menambahkan titik pengepul baru (Supabase PostGIS atau fallback localStorage)
 */
export async function insertPengepul(payload) {
  const cleanRecord = {
    nama: String(payload.nama || '').trim(),
    jenis: String(payload.jenis || 'Koperasi').trim(),
    kecamatan: String(payload.kecamatan || 'Gedong Tataan').trim(),
    alamat: String(payload.alamat || 'Kabupaten Pesawaran').trim(),
    kapasitas_ton_bln: Number(payload.kapasitas_ton_bln) || 25,
    harga_per_kg: Number(payload.harga_per_kg) || 51500,
    kontak: String(payload.kontak || '-').trim(),
    lat: Number(payload.lat),
    lng: Number(payload.lng),
  };

  if (Number.isNaN(cleanRecord.lat) || Number.isNaN(cleanRecord.lng)) {
    throw new Error('Koordinat lintang dan bujur tidak valid.');
  }

  if (supabaseInstance) {
    try {
      const insertBody = {
        ...cleanRecord,
        geom: `SRID=4326;POINT(${cleanRecord.lng} ${cleanRecord.lat})`,
      };
      const { data, error } = await supabaseInstance
        .from(SUPABASE_CONFIG.tables.pengepul)
        .insert([insertBody])
        .select('id, nama, jenis, kecamatan, alamat, kapasitas_ton_bln, harga_per_kg, kontak, lat, lng')
        .single();

      if (!error && data) {
        return {
          record: normalizePengepulRow({ ...data, isUserAdded: true }),
          persistedTo: 'supabase',
        };
      }
      console.warn('[Supabase] Insert pengepul gagal, simpan ke fallback lokal:', error?.message);
    } catch (err) {
      console.warn('[Supabase] Exception insert pengepul, simpan ke fallback lokal:', err);
    }
  }

  // Simpan di localStorage (mode fallback)
  const localList = getLocalStoredPengepul();
  const newItem = normalizePengepulRow({
    ...cleanRecord,
    id: `PG-LOCAL-${Date.now().toString().slice(-5)}`,
    isUserAdded: true,
  });
  localList.push(newItem);
  localStorage.setItem(LS_KEYS.localPengepul, JSON.stringify(localList));

  return {
    record: newItem,
    persistedTo: 'local',
  };
}

/**
 * Mengambil seluruh data curah hujan CHIRPS (Supabase atau fallback + CSV lokal)
 */
export async function fetchCurahHujan() {
  if (supabaseInstance) {
    try {
      const { data, error } = await supabaseInstance
        .from(SUPABASE_CONFIG.tables.curahHujan)
        .select('id, kode_kec, nama_kecamatan, periode, curah_hujan_mm, sumber')
        .order('periode', { ascending: true });

      if (!error && Array.isArray(data) && data.length > 0) {
        return {
          records: data.map((r) => ({
            id: r.id,
            kode_kec: r.kode_kec || '',
            nama_kecamatan: r.nama_kecamatan,
            periode: r.periode,
            curah_hujan_mm: Number(r.curah_hujan_mm),
            sumber: r.sumber || 'Supabase CHIRPS',
          })),
          source: 'supabase',
        };
      }
      if (error) {
        console.warn('[Supabase] Error fetch curah_hujan, fallback aktif:', error.message);
      }
    } catch (err) {
      console.warn('[Supabase] Exception fetch curah_hujan, fallback aktif:', err);
    }
  }

  // Gabungkan fallback records dengan override dari CSV lokal (upsert by kecamatan+periode)
  const mergedMap = new Map();
  FALLBACK_RAINFALL_RECORDS.forEach((r) => {
    mergedMap.set(`${r.nama_kecamatan.toLowerCase()}|${r.periode}`, { ...r });
  });

  const localOverrides = getLocalStoredRainfall();
  localOverrides.forEach((r) => {
    mergedMap.set(`${r.nama_kecamatan.toLowerCase()}|${r.periode}`, { ...r });
  });

  return {
    records: Array.from(mergedMap.values()),
    source: localOverrides.length > 0 ? 'simulasi+csv' : 'simulasi',
  };
}

/**
 * Upsert batch data curah hujan hasil Upload CSV ke Supabase atau localStorage fallback
 */
export async function upsertCurahHujan(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('Tidak ada baris data curah hujan valid untuk disimpan.');
  }

  const normalized = rows.map((r) => ({
    kode_kec: String(r.kode_kec || '').trim(),
    nama_kecamatan: String(r.nama_kecamatan || '').trim(),
    periode: String(r.periode || '').trim(),
    curah_hujan_mm: Number(r.curah_hujan_mm),
    sumber: String(r.sumber || 'Upload CSV Pengguna').trim(),
  }));

  if (supabaseInstance) {
    try {
      const { error } = await supabaseInstance
        .from(SUPABASE_CONFIG.tables.curahHujan)
        .upsert(normalized, { onConflict: 'nama_kecamatan,periode' });

      if (!error) {
        return { count: normalized.length, persistedTo: 'supabase' };
      }
      console.warn('[Supabase] Upsert curah_hujan gagal, simpan ke fallback lokal:', error.message);
    } catch (err) {
      console.warn('[Supabase] Exception upsert curah_hujan, simpan ke fallback lokal:', err);
    }
  }

  // Simpan ke localStorage fallback (merge upsert)
  const existing = getLocalStoredRainfall();
  const map = new Map();
  existing.forEach((r) => map.set(`${r.nama_kecamatan.toLowerCase()}|${r.periode}`, r));
  normalized.forEach((r) => map.set(`${r.nama_kecamatan.toLowerCase()}|${r.periode}`, r));
  localStorage.setItem(LS_KEYS.localRainfall, JSON.stringify(Array.from(map.values())));

  return { count: normalized.length, persistedTo: 'local' };
}

/**
 * Menghapus data demo lokal (pengepul tambahan & CSV lokal) agar kembali bersih ke simulasi awal
 */
export function resetLocalDemoData() {
  localStorage.removeItem(LS_KEYS.localPengepul);
  localStorage.removeItem(LS_KEYS.localRainfall);
}
