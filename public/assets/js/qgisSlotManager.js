/**
 * qgisSlotManager.js
 * Parser & normalizer untuk slot data QGIS (.zip Shapefile atau .geojson EPSG:4326).
 * Memungkinkan tim menaruh file permanen di /data/*.geojson maupun uji langsung di browser.
 */

import { QGIS_SLOT_DEFS } from './config.js';

function pickProp(props, candidates, fallback = '') {
  if (!props || typeof props !== 'object') return fallback;
  const lowerMap = new Map();
  Object.keys(props).forEach((k) => lowerMap.set(k.toLowerCase(), props[k]));
  for (const key of candidates) {
    const val = lowerMap.get(key.toLowerCase());
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return val;
    }
  }
  return fallback;
}

function pickNumber(props, candidates, fallback = 0) {
  const raw = pickProp(props, candidates, null);
  if (raw === null || raw === '') return fallback;
  const n = Number(String(raw).replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
}

function extractFeatureCollection(raw) {
  if (!raw) throw new Error('Berkas kosong atau tidak terbaca.');

  // shpjs dapat mengembalikan array FeatureCollection bila .zip berisi beberapa layer .shp
  if (Array.isArray(raw)) {
    const mergedFeatures = [];
    raw.forEach((fc) => {
      if (fc?.type === 'FeatureCollection' && Array.isArray(fc.features)) {
        mergedFeatures.push(...fc.features);
      }
    });
    if (mergedFeatures.length === 0) {
      throw new Error('Arsip ZIP tidak memiliki fitur geometri yang valid.');
    }
    return { type: 'FeatureCollection', features: mergedFeatures };
  }

  if (raw.type === 'FeatureCollection' && Array.isArray(raw.features)) {
    if (raw.features.length === 0) {
      throw new Error('Berkas GeoJSON tidak memiliki fitur (features kosong).');
    }
    return raw;
  }

  if (raw.type === 'Feature' && raw.geometry) {
    return { type: 'FeatureCollection', features: [raw] };
  }

  throw new Error('Format bukan GeoJSON FeatureCollection yang valid.');
}

function normalizeKecamatanFeatures(fc) {
  const features = fc.features.map((f, idx) => {
    const p = f.properties || {};
    const nama = String(
      pickProp(p, ['nama_kecamatan', 'NAMOBJ', 'WADMKC', 'KECAMATAN', 'kecamatan', 'nama', 'NAME_3', 'NAME'], `Kecamatan ${idx + 1}`)
    ).trim();
    return {
      ...f,
      properties: {
        ...p,
        kode_kec: String(pickProp(p, ['kode_kec', 'KDPPUM', 'KDCPUM', 'ID_KEC', 'kode'], `1809${String(idx + 1).padStart(2, '0')}`)),
        nama_kecamatan: nama,
        lereng_persen: pickNumber(p, ['lereng_persen', 'lereng', 'slope', 'slope_mean', 'kemiringan'], 12),
        elevasi_mdpl: pickNumber(p, ['elevasi_mdpl', 'elevasi', 'elev', 'elevation', 'dem_mean', 'altitude'], 140),
        luas_ha: pickNumber(p, ['luas_ha', 'luas', 'shape_area', 'area_ha'], 0),
        luas_kakao_ha: pickNumber(p, ['luas_kakao_ha', 'luas_kakao', 'kakao_ha'], 0),
        produksi_ton: pickNumber(p, ['produksi_ton', 'produksi', 'prod_ton'], 0),
      },
    };
  });
  return { type: 'FeatureCollection', features };
}

function normalizeKebunFeatures(fc) {
  const turf = window.turf;
  const features = fc.features
    .map((f, idx) => {
      let geom = f.geometry;
      if (!geom) return null;

      // Jika data SHP kebun berupa poligon atau multipoint, ambil centroid agar siap untuk analisis jarak P3
      if ((geom.type === 'Polygon' || geom.type === 'MultiPolygon' || geom.type === 'MultiPoint') && turf?.centroid) {
        try {
          geom = turf.centroid(f).geometry;
        } catch {
          // Biarkan geometri asli jika gagal centroid
        }
      }

      const p = f.properties || {};
      return {
        type: 'Feature',
        geometry: geom,
        properties: {
          ...p,
          id: String(pickProp(p, ['id', 'id_kebun', 'kode'], `KB-QGIS-${idx + 1}`)),
          nama: String(pickProp(p, ['nama', 'nama_kebun', 'NAMOBJ', 'sentra', 'blok', 'name'], `Sentra Kebun ${idx + 1}`)),
          desa: String(pickProp(p, ['desa', 'pekon', 'WADMKD', 'kelurahan'], '-')),
          kecamatan: String(pickProp(p, ['kecamatan', 'nama_kecamatan', 'WADMKC', 'kec'], 'Gedong Tataan')),
          poktan: String(pickProp(p, ['poktan', 'kelompok_tani', 'koperasi'], '-')),
          luas_ha: pickNumber(p, ['luas_ha', 'luas', 'area_ha'], 25),
          produksi_ton: pickNumber(p, ['produksi_ton', 'produksi', 'prod_ton'], 18),
          kondisi_jalan: String(pickProp(p, ['kondisi_jalan', 'kondisi', 'akses'], 'Perkerasan Makadam')),
        },
      };
    })
    .filter(Boolean);

  return { type: 'FeatureCollection', features };
}

function normalizeJalanFeatures(fc) {
  const features = fc.features.map((f, idx) => {
    const p = f.properties || {};
    return {
      ...f,
      properties: {
        ...p,
        nama: String(pickProp(p, ['nama', 'nama_jalan', 'NAMRJL', 'NAMOBJ', 'name'], `Ruas Jalan ${idx + 1}`)),
        kelas: String(pickProp(p, ['kelas', 'REMARK', 'fclass', 'highway', 'fungsi'], 'Jalan Lokal/Produksi')),
        kondisi: String(pickProp(p, ['kondisi', 'status', 'surface'], 'Sedang')),
      },
    };
  });
  return { type: 'FeatureCollection', features };
}

function normalizePengepulToRecords(fc) {
  const turf = window.turf;
  return fc.features
    .map((f, idx) => {
      let coords = f.geometry?.coordinates;
      if (f.geometry?.type === 'MultiPoint' && Array.isArray(coords?.[0])) {
        coords = coords[0];
      } else if (f.geometry?.type !== 'Point' && turf?.centroid) {
        try {
          coords = turf.centroid(f).geometry.coordinates;
        } catch {
          coords = null;
        }
      }
      if (!Array.isArray(coords) || coords.length < 2) return null;
      const [lng, lat] = coords;
      const p = f.properties || {};
      return {
        id: String(pickProp(p, ['id', 'kode'], `PG-QGIS-${idx + 1}`)),
        nama: String(pickProp(p, ['nama', 'nama_pengepul', 'NAMOBJ', 'name'], `Pengepul ${idx + 1}`)),
        jenis: String(pickProp(p, ['jenis', 'tipe', 'kategori'], 'Pengepul Besar')),
        kecamatan: String(pickProp(p, ['kecamatan', 'nama_kecamatan', 'WADMKC'], 'Gedong Tataan')),
        alamat: String(pickProp(p, ['alamat', 'desa', 'lokasi'], 'Kabupaten Pesawaran')),
        kapasitas_ton_bln: pickNumber(p, ['kapasitas_ton_bln', 'kapasitas', 'kap_ton'], 25),
        harga_per_kg: pickNumber(p, ['harga_per_kg', 'harga', 'price'], 51000),
        kontak: String(pickProp(p, ['kontak', 'telepon', 'hp', 'wa'], '-')),
        lat: Number(lat),
        lng: Number(lng),
        isUserAdded: false,
      };
    })
    .filter(Boolean);
}

/**
 * Membaca berkas .zip (Shapefile QGIS) atau .geojson/.json dan memvalidasinya untuk slot tertentu.
 */
export async function parseQgisSlotFile(slotKey, file) {
  if (!file) throw new Error('Tidak ada berkas yang dipilih.');

  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.shp')) {
    throw new Error(
      'Berkas .shp tunggal tidak memuat atribut (.dbf) dan proyeksi (.prj). Kompres .shp, .dbf, .shx, dan .prj ke satu file .zip, atau ekspor GeoJSON dari QGIS.'
    );
  }

  let rawGeoJSON = null;

  if (lowerName.endsWith('.zip')) {
    if (typeof window === 'undefined' || typeof window.shp !== 'function') {
      throw new Error('Library pembaca Shapefile (shpjs) belum termuat. Gunakan berkas .geojson atau periksa koneksi internet.');
    }
    const buffer = await file.arrayBuffer();
    rawGeoJSON = await window.shp(buffer);
  } else if (lowerName.endsWith('.geojson') || lowerName.endsWith('.json')) {
    const text = await file.text();
    try {
      rawGeoJSON = JSON.parse(text);
    } catch {
      throw new Error('Isi berkas JSON/GeoJSON tidak valid atau rusak.');
    }
  } else {
    throw new Error('Format berkas tidak didukung. Gunakan .zip (Shapefile QGIS) atau .geojson.');
  }

  const fc = extractFeatureCollection(rawGeoJSON);

  // Validasi sederhana tipe geometri jika slot memiliki aturan tipe
  const slotDef = QGIS_SLOT_DEFS.find((s) => s.key === slotKey);
  if (slotDef && slotDef.expectedTypes.length > 0) {
    const firstType = fc.features.find((f) => f.geometry?.type)?.geometry?.type;
    if (firstType && !slotDef.expectedTypes.includes(firstType)) {
      throw new Error(
        `Geometri berkas bertipe ${firstType}, sedangkan slot ${slotDef.label} mengharapkan ${slotDef.geometryLabel}.`
      );
    }
  }

  if (slotKey === 'kecamatan') {
    const normalized = normalizeKecamatanFeatures(fc);
    return { data: normalized, featureCount: normalized.features.length, fileName: file.name };
  }
  if (slotKey === 'kebun') {
    const normalized = normalizeKebunFeatures(fc);
    return { data: normalized, featureCount: normalized.features.length, fileName: file.name };
  }
  if (slotKey === 'jalan') {
    const normalized = normalizeJalanFeatures(fc);
    return { data: normalized, featureCount: normalized.features.length, fileName: file.name };
  }
  if (slotKey === 'pengepul') {
    const records = normalizePengepulToRecords(fc);
    if (records.length === 0) {
      throw new Error('Tidak ditemukan titik koordinat pengepul yang valid.');
    }
    return { data: records, featureCount: records.length, fileName: file.name };
  }

  // layerTambahan (custom overlay)
  return {
    data: fc,
    featureCount: fc.features.length,
    fileName: file.name,
  };
}
