/**
 * analysis.js
 * Mesin Analisis Spasial & Sistem Pendukung Keputusan (DSS):
 * 1. Skoring Biofisik Kakao (Lereng, Elevasi, Curah Hujan CHIRPS) & Weighted Overlay (P1)
 * 2. Analisis Variabilitas Curah Hujan Bulanan & Agregasi Kabupaten (P2)
 * 3. Analisis Aksesibilitas Kebun -> Pengepul Terdekat dengan Turf.js (nearestPoint, distance) (P3)
 * 4. Routing Jalan Nyata via OSRM Public API dengan fallback otomatis ke garis lurus Turf.js (P3)
 * 5. Multi-Ring Buffer Zona Layanan Pengepul dengan Turf.js buffer (P4)
 * 6. Matriks Prioritas Intervensi DSS untuk Disbun, PUPR, dan Kelompok Tani/Koperasi (P5)
 */

import { COLOR_PALETTES, OSRM_CONFIG } from './config.js';

// Cache rute OSRM di memori agar klik berulang cepat dan hemat kuota public API
const osrmRouteCache = new Map();

/**
 * ============================================================================
 * 1. SKORING BIOFISIK & WEIGHTED OVERLAY KESESUAIAN LAHAN KAKAO (P1)
 * ============================================================================
 */

export function scoreSlope(lerengPersen) {
  const val = Number(lerengPersen) || 0;
  if (val <= 8) return { score: 4, label: 'Datar – Landai (≤8%)', cls: 'S1' };
  if (val <= 15) return { score: 3, label: 'Berombak (8–15%)', cls: 'S2' };
  if (val <= 25) return { score: 2, label: 'Berbukit (15–25%)', cls: 'S3' };
  return { score: 1, label: 'Curam (>25%)', cls: 'N' };
}

export function scoreElevation(elevasiMdpl) {
  const val = Number(elevasiMdpl) || 0;
  if (val >= 50 && val <= 400) return { score: 4, label: 'Optimal (50–400 mdpl)', cls: 'S1' };
  if ((val >= 0 && val < 50) || (val > 400 && val <= 600)) return { score: 3, label: 'Cukup Sesuai (0–50 / 400–600 mdpl)', cls: 'S2' };
  if (val > 600 && val <= 800) return { score: 2, label: 'Marginal (600–800 mdpl)', cls: 'S3' };
  return { score: 1, label: 'Tidak Sesuai (>800 mdpl)', cls: 'N' };
}

export function scoreRainfall(hujanMmBulan) {
  const val = Number(hujanMmBulan) || 0;
  if (val >= 150 && val <= 250) return { score: 4, label: 'Optimal (150–250 mm/bln)', cls: 'S1' };
  if ((val >= 115 && val < 150) || (val > 250 && val <= 310)) return { score: 3, label: 'Cukup Sesuai (115–150 / 250–310 mm)', cls: 'S2' };
  if ((val >= 80 && val < 115) || (val > 310 && val <= 360)) return { score: 2, label: 'Marginal (Defisit/Basah Ekstrem)', cls: 'S3' };
  return { score: 1, label: 'Tidak Sesuai (<80 / >360 mm)', cls: 'N' };
}

export function classifySuitabilityScore(compositeScore) {
  if (compositeScore >= 3.35) {
    return { code: 'S1', name: 'Sangat Sesuai', color: COLOR_PALETTES.suitability.S1 };
  }
  if (compositeScore >= 2.65) {
    return { code: 'S2', name: 'Cukup Sesuai', color: COLOR_PALETTES.suitability.S2 };
  }
  if (compositeScore >= 1.95) {
    return { code: 'S3', name: 'Sesuai Marginal', color: COLOR_PALETTES.suitability.S3 };
  }
  return { code: 'N', name: 'Tidak Sesuai', color: COLOR_PALETTES.suitability.N };
}

/**
 * Menghitung Weighted Overlay untuk seluruh kecamatan pada periode/mode hujan tertentu
 */
export function computeWeightedOverlay(kecamatanGeoJSON, rainfallLookup, weights, activePeriod, rainfallMode = 'selected') {
  const totalW = (Number(weights.lereng) || 0) + (Number(weights.elevasi) || 0) + (Number(weights.hujan) || 0);
  const wL = totalW > 0 ? Number(weights.lereng) / totalW : 0.35;
  const wE = totalW > 0 ? Number(weights.elevasi) / totalW : 0.30;
  const wH = totalW > 0 ? Number(weights.hujan) / totalW : 0.35;

  const resultMap = new Map();

  kecamatanGeoJSON.features.forEach((feat) => {
    const p = feat.properties || {};
    const nama = p.nama_kecamatan || p.NAMOBJ || p.kecamatan || 'Tanpa Nama';
    const lereng = Number(p.lereng_persen ?? p.slope ?? 10);
    const elevasi = Number(p.elevasi_mdpl ?? p.elevation ?? 150);

    const rainInfo = getKecamatanRainfallInfo(rainfallLookup, nama, activePeriod);
    const rainVal = rainfallMode === 'annual_avg' ? rainInfo.avgAllPeriods : rainInfo.currentMonth;

    const sL = scoreSlope(lereng);
    const sE = scoreElevation(elevasi);
    const sH = scoreRainfall(rainVal);

    const composite = Number((wL * sL.score + wE * sE.score + wH * sH.score).toFixed(2));
    const kelas = classifySuitabilityScore(composite);

    resultMap.set(nama.toLowerCase(), {
      nama_kecamatan: nama,
      kode_kec: p.kode_kec || '',
      lereng_persen: lereng,
      elevasi_mdpl: elevasi,
      hujan_digunakan_mm: Number(rainVal.toFixed(1)),
      hujan_bulan_aktif_mm: Number(rainInfo.currentMonth.toFixed(1)),
      hujan_rata_rata_mm: Number(rainInfo.avgAllPeriods.toFixed(1)),
      skor_lereng: sL,
      skor_elevasi: sE,
      skor_hujan: sH,
      bobot_efektif: { lereng: wL, elevasi: wE, hujan: wH },
      skor_total: composite,
      kelas_kesesuaian: kelas.code,
      label_kesesuaian: kelas.name,
      warna_kesesuaian: kelas.color,
      luas_kakao_ha: Number(p.luas_kakao_ha || 0),
      produksi_ton: Number(p.produksi_ton || 0),
    });
  });

  return resultMap;
}

/**
 * ============================================================================
 * 2. ANALISIS CURAH HUJAN CHIRPS (P2)
 * ============================================================================
 */

export function buildRainfallLookup(rainfallRecords) {
  const byKecPeriod = new Map();
  const byKecAll = new Map();
  const byPeriodAll = new Map();
  const periodsSet = new Set();

  rainfallRecords.forEach((rec) => {
    const kKey = String(rec.nama_kecamatan || '').trim().toLowerCase();
    const pKey = String(rec.periode || '').trim();
    const val = Number(rec.curah_hujan_mm);
    if (!kKey || !pKey || Number.isNaN(val)) return;

    periodsSet.add(pKey);
    byKecPeriod.set(`${kKey}|${pKey}`, val);

    if (!byKecAll.has(kKey)) byKecAll.set(kKey, []);
    byKecAll.get(kKey).push(val);

    if (!byPeriodAll.has(pKey)) byPeriodAll.set(pKey, []);
    byPeriodAll.get(pKey).push(val);
  });

  const sortedPeriods = Array.from(periodsSet).sort();

  return {
    byKecPeriod,
    byKecAll,
    byPeriodAll,
    periods: sortedPeriods,
  };
}

export function getKecamatanRainfallInfo(rainfallLookup, namaKecamatan, periode) {
  const kKey = String(namaKecamatan || '').trim().toLowerCase();
  const currentMonth = rainfallLookup.byKecPeriod.get(`${kKey}|${periode}`) ?? 180;
  const allVals = rainfallLookup.byKecAll.get(kKey) || [currentMonth];
  const avgAllPeriods = allVals.reduce((a, b) => a + b, 0) / allVals.length;
  return {
    currentMonth,
    avgAllPeriods,
  };
}

export function classifyRainfall(mm) {
  const val = Number(mm) || 0;
  for (const band of COLOR_PALETTES.rainfall) {
    if (val >= band.min && val < band.max) {
      return band;
    }
  }
  return COLOR_PALETTES.rainfall[COLOR_PALETTES.rainfall.length - 1];
}

export function getChartSeriesData(rainfallLookup, selectedKecamatanName) {
  const periods = rainfallLookup.periods;
  const kabAvg = periods.map((p) => {
    const vals = rainfallLookup.byPeriodAll.get(p) || [];
    if (vals.length === 0) return 0;
    return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1));
  });

  let kecSeries = null;
  if (selectedKecamatanName) {
    const kKey = selectedKecamatanName.toLowerCase();
    kecSeries = periods.map((p) => {
      const v = rainfallLookup.byKecPeriod.get(`${kKey}|${p}`);
      return v !== undefined ? Number(v.toFixed(1)) : null;
    });
  }

  return { periods, kabAvg, kecSeries };
}

/**
 * ============================================================================
 * 3. ANALISIS AKSESIBILITAS KEBUN -> PENGEPUL & BUFFER TURF.JS (P3 & P4)
 * ============================================================================
 */

export function classifyAccessibility(distanceKm) {
  if (distanceKm < 5) {
    return { kelas: 'Tinggi', label: 'Tinggi (< 5 km)', color: COLOR_PALETTES.accessibility.Tinggi };
  }
  if (distanceKm <= 12) {
    return { kelas: 'Sedang', label: 'Sedang (5 – 12 km)', color: COLOR_PALETTES.accessibility.Sedang };
  }
  return { kelas: 'Rendah', label: 'Rendah (> 12 km)', color: COLOR_PALETTES.accessibility.Rendah };
}

export function analyzeKebunAccessibility(kebunGeoJSON, pengepulRecords, bufferInnerKm = 3.5, bufferOuterKm = 7.5) {
  const turf = window.turf;
  if (!turf || !pengepulRecords || pengepulRecords.length === 0) {
    return { items: [], byKecamatan: new Map(), summary: { avgDistKm: 0, inInnerCount: 0, inOuterCount: 0, blankspotCount: 0, coveragePct: 0 } };
  }

  const pengepulFC = turf.featureCollection(
    pengepulRecords.map((pg) => turf.point([pg.lng, pg.lat], { ...pg }))
  );

  const items = [];
  const byKecamatan = new Map();
  let sumDist = 0;
  let inInnerCount = 0;
  let inOuterCount = 0;
  let blankspotCount = 0;

  kebunGeoJSON.features.forEach((feat, idx) => {
    const p = feat.properties || {};
    const geomType = feat.geometry?.type;
    let coords = null;
    if (geomType === 'Point') {
      coords = feat.geometry?.coordinates;
    } else if (Number.isFinite(Number(p.centroid_lng)) && Number.isFinite(Number(p.centroid_lat))) {
      coords = [Number(p.centroid_lng), Number(p.centroid_lat)];
    } else if (feat.geometry) {
      coords = turf.centroid(feat)?.geometry?.coordinates;
    }
    if (!coords || coords.length < 2) return;

    const kebunPt = turf.point(coords, p);
    const nearest = turf.nearestPoint(kebunPt, pengepulFC);
    const straightKm = turf.distance(kebunPt, nearest, { units: 'kilometers' });
    const estRoadKm = straightKm * OSRM_CONFIG.detourFactor;
    const estTimeMin = (estRoadKm / OSRM_CONFIG.fallbackSpeedKmh) * 60;
    const acc = classifyAccessibility(estRoadKm);

    let zoneStatus = 'Blankspot (> Zona Layanan)';
    if (straightKm <= bufferInnerKm) {
      zoneStatus = `Zona Inti (≤ ${bufferInnerKm} km)`;
      inInnerCount += 1;
      inOuterCount += 1;
    } else if (straightKm <= bufferOuterKm) {
      zoneStatus = `Zona Layanan (≤ ${bufferOuterKm} km)`;
      inOuterCount += 1;
    } else {
      blankspotCount += 1;
    }

    const item = {
      id: p.id || `KB-${idx + 1}`,
      nama: p.nama || `Sentra Kebun ${idx + 1}`,
      desa: p.desa || '-',
      kecamatan: p.kecamatan || p.nama_kecamatan || '-',
      poktan: p.poktan || '-',
      luas_ha: Number(p.luas_ha || 0),
      produksi_ton: Number(p.produksi_ton || 0),
      kondisi_jalan: p.kondisi_jalan || 'Sedang',
      lat: coords[1],
      lng: coords[0],
      geometry: feat.geometry || null,
      nearestPengepul: nearest.properties,
      straightKm: Number(straightKm.toFixed(2)),
      estRoadKm: Number(estRoadKm.toFixed(2)),
      estTimeMin: Math.round(estTimeMin),
      akses_kelas: acc.kelas,
      akses_label: acc.label,
      akses_warna: acc.color,
      inBufferOuter: straightKm <= bufferOuterKm,
      inBufferInner: straightKm <= bufferInnerKm,
      zoneStatus,
    };

    items.push(item);
    sumDist += estRoadKm;

    const kKey = item.kecamatan.toLowerCase();
    if (!byKecamatan.has(kKey)) {
      byKecamatan.set(kKey, {
        kecamatan: item.kecamatan,
        kebunCount: 0,
        totalEstRoadKm: 0,
        totalStraightKm: 0,
        blankspotCount: 0,
        kebunList: [],
      });
    }
    const bucket = byKecamatan.get(kKey);
    bucket.kebunCount += 1;
    bucket.totalEstRoadKm += estRoadKm;
    bucket.totalStraightKm += straightKm;
    if (!item.inBufferOuter) bucket.blankspotCount += 1;
    bucket.kebunList.push(item);
  });

  // Hitung rata-rata per kecamatan
  byKecamatan.forEach((b) => {
    b.avgEstRoadKm = Number((b.totalEstRoadKm / b.kebunCount).toFixed(2));
    b.avgStraightKm = Number((b.totalStraightKm / b.kebunCount).toFixed(2));
    b.blankspotRatio = b.blankspotCount / b.kebunCount;
    b.akses = classifyAccessibility(b.avgEstRoadKm);
  });

  const total = items.length || 1;
  return {
    items,
    byKecamatan,
    summary: {
      totalKebun: items.length,
      avgDistKm: Number((sumDist / total).toFixed(2)),
      inInnerCount,
      inOuterCount,
      blankspotCount,
      coveragePct: Math.round((inOuterCount / total) * 100),
    },
  };
}

/**
 * Membuat GeoJSON Multi-Ring Buffer Zona Layanan Pengepul dengan Turf.js
 */
export function generatePengepulBuffers(pengepulRecords, innerKm = 3.5, outerKm = 7.5) {
  const turf = window.turf;
  if (!turf || !pengepulRecords || pengepulRecords.length === 0) {
    return { inner: null, outer: null };
  }

  const ptsFC = turf.featureCollection(
    pengepulRecords.map((pg) => turf.point([pg.lng, pg.lat], { id: pg.id, nama: pg.nama }))
  );

  const inner = turf.buffer(ptsFC, Math.max(0.5, Number(innerKm)), { units: 'kilometers', steps: 32 });
  const outer = turf.buffer(ptsFC, Math.max(1.0, Number(outerKm)), { units: 'kilometers', steps: 32 });

  return { inner, outer };
}

/**
 * ============================================================================
 * 4. ROUTING JALAN NYATA OSRM PUBLIC API + FALLBACK TURF.JS
 * ============================================================================
 */

export async function fetchOSRMRoute(origin, destination) {
  const oLon = Number(origin.lng).toFixed(5);
  const oLat = Number(origin.lat).toFixed(5);
  const dLon = Number(destination.lng).toFixed(5);
  const dLat = Number(destination.lat).toFixed(5);

  const cacheKey = `${oLon},${oLat}->${dLon},${dLat}`;
  if (osrmRouteCache.has(cacheKey)) {
    return osrmRouteCache.get(cacheKey);
  }

  const url = `${OSRM_CONFIG.baseUrl}/${oLon},${oLat};${dLon},${dLat}?overview=full&geometries=geojson&steps=false`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), OSRM_CONFIG.timeoutMs);

  try {
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!resp.ok) {
      throw new Error(`OSRM HTTP ${resp.status}`);
    }

    const json = await resp.json();
    if (json.code !== 'Ok' || !json.routes || json.routes.length === 0) {
      throw new Error('Rute OSRM tidak ditemukan');
    }

    const route = json.routes[0];
    const result = {
      source: 'osrm',
      isFallback: false,
      distanceKm: Number((route.distance / 1000).toFixed(2)),
      durationMin: Math.max(1, Math.round(route.duration / 60)),
      geometry: route.geometry, // GeoJSON LineString
      origin,
      destination,
    };

    osrmRouteCache.set(cacheKey, result);
    return result;
  } catch (err) {
    clearTimeout(timeoutId);
    // Fallback otomatis ke garis lurus Turf.js
    const turf = window.turf;
    const straightKm = turf
      ? turf.distance(turf.point([origin.lng, origin.lat]), turf.point([destination.lng, destination.lat]), { units: 'kilometers' })
      : 5;
    const estKm = Number((straightKm * OSRM_CONFIG.detourFactor).toFixed(2));
    const estMin = Math.max(2, Math.round((estKm / OSRM_CONFIG.fallbackSpeedKmh) * 60));

    return {
      source: 'turf-fallback',
      isFallback: true,
      fallbackReason: err.name === 'AbortError' ? 'Timeout OSRM' : 'Offline / Rate-limited',
      distanceKm: estKm,
      straightKm: Number(straightKm.toFixed(2)),
      durationMin: estMin,
      geometry: {
        type: 'LineString',
        coordinates: [
          [origin.lng, origin.lat],
          [destination.lng, destination.lat],
        ],
      },
      origin,
      destination,
    };
  }
}

/**
 * ============================================================================
 * 5. MATRIKS PRIORITAS INTERVENSI DSS (P5)
 * ============================================================================
 */

export function computeDSSPriorities(suitabilityMap, accessByKecamatan, pengepulRecords) {
  const pengepulCountByKec = new Map();
  pengepulRecords.forEach((pg) => {
    const k = String(pg.kecamatan || '').toLowerCase();
    pengepulCountByKec.set(k, (pengepulCountByKec.get(k) || 0) + 1);
  });

  const priorityMap = new Map();
  const rankedList = [];

  suitabilityMap.forEach((suit, kKey) => {
    const acc = accessByKecamatan.get(kKey) || {
      avgEstRoadKm: 8,
      blankspotCount: 0,
      blankspotRatio: 0,
      kebunCount: 0,
      akses: classifyAccessibility(8),
    };
    const pgCount = pengepulCountByKec.get(kKey) || 0;

    // Indeks hambatan akses (1-4)
    const accessBarrier =
      acc.avgEstRoadKm > 12 || acc.blankspotRatio >= 0.5
        ? 4
        : acc.avgEstRoadKm >= 7.5 || acc.blankspotCount > 0
        ? 3
        : acc.avgEstRoadKm >= 4.5
        ? 2
        : 1;

    // Skor prioritas gabungan: wilayah dengan kesesuaian tinggi (S1/S2) namun akses buruk mendapat prioritas tertinggi
    const suitabilityFactor = suit.skor_total; // 1.0 - 4.0
    const dssScore = Number((suitabilityFactor * 0.45 + accessBarrier * 0.55).toFixed(2));

    let tier = 'Prioritas 4 (Terjaga)';
    if ((suit.kelas_kesesuaian === 'S1' || suit.kelas_kesesuaian === 'S2') && accessBarrier >= 3) {
      tier = 'Prioritas 1 (Kritis)';
    } else if (accessBarrier === 4 || ((suit.kelas_kesesuaian === 'S1' || suit.kelas_kesesuaian === 'S2') && accessBarrier === 2 && pgCount <= 1)) {
      tier = 'Prioritas 2 (Tinggi)';
    } else if (accessBarrier >= 2 || suit.kelas_kesesuaian === 'S3') {
      tier = 'Prioritas 3 (Sedang)';
    }

    // Rekomendasi spesifik 3 pengguna keputusan (DSS)
    const rekomDisbun =
      tier === 'Prioritas 1 (Kritis)'
        ? `Bangun pos pengepul/koperasi baru & peremajaan klon unggul (${suit.luas_kakao_ha.toLocaleString('id-ID')} ha).`
        : suit.kelas_kesesuaian === 'S1'
        ? `Pertahankan sentra kakao utama; fasilitasi sertifikasi fermentasi & penguatan poktan.`
        : `Terapkan konservasi tanah/terasering (lereng ${suit.lereng_persen}%) & penaung kakao.`;

    const rekomPupr =
      acc.avgEstRoadKm > 10 || acc.blankspotCount > 0
        ? `Prioritas peningkatan perkerasan jalan produksi & konektivitas koridor (rerata jarak ${acc.avgEstRoadKm} km).`
        : acc.avgEstRoadKm >= 6
        ? `Pemeliharaan berkala jalan penghubung desa sentra ke pasar kecamatan.`
        : `Kondisi konektivitas memadai (${acc.avgEstRoadKm} km); fokus drainase jalan kebun saat puncak hujan.`;

    const rekomKoperasi =
      pgCount === 0
        ? `Buka unit jemput bola/agen pengumpul mobile karena belum tersedia titik pengepul permanen.`
        : suit.hujan_bulan_aktif_mm > 280
        ? `Waspada kelembaban tinggi (${suit.hujan_bulan_aktif_mm} mm/bln): sediakan alat pengering mekanis & cegah busuk buah.`
        : `Optimalkan konsolidasi panen melalui ${pgCount} titik pengepul aktif untuk menekan biaya angkut.`;

    const item = {
      nama_kecamatan: suit.nama_kecamatan,
      kode_kec: suit.kode_kec,
      kelas_kesesuaian: suit.kelas_kesesuaian,
      skor_kesesuaian: suit.skor_total,
      avg_jarak_km: acc.avgEstRoadKm,
      blankspot_count: acc.blankspotCount,
      pengepul_count: pgCount,
      dss_score: dssScore,
      tier,
      color: COLOR_PALETTES.priority[tier],
      rekomendasi: {
        disbun: rekomDisbun,
        pupr: rekomPupr,
        koperasi: rekomKoperasi,
      },
    };

    priorityMap.set(kKey, item);
    rankedList.push(item);
  });

  // Urutkan dari prioritas paling kritis ke terjaga
  const tierOrder = {
    'Prioritas 1 (Kritis)': 1,
    'Prioritas 2 (Tinggi)': 2,
    'Prioritas 3 (Sedang)': 3,
    'Prioritas 4 (Terjaga)': 4,
  };
  rankedList.sort((a, b) => (tierOrder[a.tier] - tierOrder[b.tier]) || (b.dss_score - a.dss_score));

  return { priorityMap, rankedList };
}
