/**
 * main.js
 * Controller utama aplikasi WebGIS Kesesuaian Lahan Kakao & Aksesibilitas Kebun ke Pengepul
 * Kabupaten Pesawaran, Provinsi Lampung — Kelompok IK-02 (S1 Ilmu Komputer, Unila)
 *
 * Mengelola:
 * - Inisialisasi state, Supabase/GeoJSON loader, Leaflet MapRenderer, & Chart.js
 * - Pergantian Produk Peta P1-P5, 3 Basemap, dan Layer Overlays
 * - Time Slider 20 Periode CHIRPS (2025-04 s.d. 2026-11) + Animasi Play/Pause & Speed
 * - Weighted Overlay Sliders, Buffer Radius Sliders, dan OSRM Road Routing
 * - Form Demo Tambah Titik Pengepul (dengan klik koordinat di peta)
 * - Upload CSV Curah Hujan CHIRPS + Generator Template CSV
 * - Panel Inspeksi Fitur & Matriks Rekomendasi DSS (Disbun, PUPR, Koperasi)
 */

import {
  CHIRPS_PERIODS,
  DEFAULT_ANALYSIS_PARAMS,
  DEFAULT_WEIGHTS,
  KECAMATAN_LIST,
  MAP_PRODUCTS,
  QGIS_SLOT_DEFS,
} from './config.js';
import { parseQgisSlotFile } from './qgisSlotManager.js';
import {
  initSupabase,
  getSupabaseCredentials,
  saveSupabaseCredentials,
  loadSpatialLayers,
  fetchPengepul,
  insertPengepul,
  fetchCurahHujan,
  upsertCurahHujan,
  resetLocalDemoData,
} from './supabaseClient.js';
import {
  buildRainfallLookup,
  classifyRainfall,
  computeWeightedOverlay,
  getChartSeriesData,
  analyzeKebunAccessibility,
  generatePengepulBuffers,
  fetchOSRMRoute,
  computeDSSPriorities,
} from './analysis.js';
import { MapRenderer } from './mapRenderer.js';
import { RainfallChartManager } from './chartManager.js';

// ============================================================================
// APPLICATION STATE
// ============================================================================
const state = {
  // Raw datasets
  kecamatanGeoJSON: null,
  kebunGeoJSON: null,
  jalanGeoJSON: null,
  customOverlayGeoJSON: { type: 'FeatureCollection', features: [] },
  pengepulRecords: [],
  rainfallRecords: [],
  sources: {
    db: 'simulasi',
    kecamatan: 'simulasi',
    kebun: 'simulasi',
    jalan: 'simulasi',
    pengepul: 'simulasi',
    layerTambahan: 'kosong',
    curahHujan: 'simulasi',
  },
  qgisSlotMeta: {
    kecamatan: { status: 'empty', fileName: '', count: 0, error: '' },
    kebun: { status: 'empty', fileName: '', count: 0, error: '' },
    jalan: { status: 'empty', fileName: '', count: 0, error: '' },
    pengepul: { status: 'empty', fileName: '', count: 0, error: '' },
    layerTambahan: { status: 'empty', fileName: '', count: 0, error: '' },
  },

  // Parameters
  activeProduct: DEFAULT_ANALYSIS_PARAMS.activeProduct,
  activeStakeholder: DEFAULT_ANALYSIS_PARAMS.activeStakeholder,
  rainfallMode: DEFAULT_ANALYSIS_PARAMS.rainfallMode,
  weights: { ...DEFAULT_WEIGHTS },
  bufferInnerKm: DEFAULT_ANALYSIS_PARAMS.bufferInnerKm,
  bufferOuterKm: DEFAULT_ANALYSIS_PARAMS.bufferOuterKm,

  // Time series
  periods: [...CHIRPS_PERIODS],
  activePeriodIdx: CHIRPS_PERIODS.length - 1, // Default: 2026-11 (periode terbaru)
  isPlaying: false,
  animIntervalId: null,
  animSpeedMs: 1100,

  // Computed analytical outputs
  rainfallLookup: null,
  suitabilityMap: new Map(),
  kebunAnalysis: null,
  buffers: null,
  dssPriorities: null,

  // Selection & transient
  selectedKecamatan: null,
  selectedKebun: null,
  selectedPengepul: null,
  lastRouteResult: null,
  parsedCsvRows: [],
  pickerActive: false,
};

let mapRenderer = null;
let chartManager = null;

// ============================================================================
// INITIALIZATION
// ============================================================================
async function bootstrap() {
  initUIStaticOptions();
  initResponsiveDrawers();

  mapRenderer = new MapRenderer('map', {
    onMouseMove: (lat, lng) => {
      const el = document.getElementById('coordReadout');
      if (el) el.textContent = `WGS 84 · ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    },
    onSelectKecamatan: (nama) => handleSelectKecamatan(nama),
    onSelectKebun: (kebunItem) => handleSelectKebun(kebunItem),
    onSelectPengepul: (pg) => handleSelectPengepul(pg),
    onPickCoordinate: (lat, lng) => {
      document.getElementById('inpPgLat').value = lat.toFixed(5);
      document.getElementById('inpPgLng').value = lng.toFixed(5);
      showToast(`Koordinat terpilih: ${lat.toFixed(4)}, ${lng.toFixed(4)}`);
      toggleCoordinatePicker(false);
    },
  });

  chartManager = new RainfallChartManager('rainfallChart');

  bindEventListeners();

  initSupabase();
  await loadAllData();
}

async function loadAllData() {
  const errBanner = document.getElementById('dataLoadErrorBanner');
  if (errBanner) errBanner.classList.add('hidden');

  try {
    const [spatialRes, pengepulRes, rainfallRes] = await Promise.all([
      loadSpatialLayers(),
      fetchPengepul(),
      fetchCurahHujan(),
    ]);

    state.kecamatanGeoJSON = spatialRes.kecamatan;
    state.kebunGeoJSON = spatialRes.kebun;
    state.jalanGeoJSON = spatialRes.jalan;
    state.customOverlayGeoJSON = spatialRes.layerTambahan || { type: 'FeatureCollection', features: [] };
    state.pengepulRecords = pengepulRes.records;
    state.rainfallRecords = rainfallRes.records;

    state.sources = {
      db: pengepulRes.source === 'supabase' || rainfallRes.source === 'supabase' ? 'supabase' : 'simulasi',
      kecamatan: spatialRes.sources.kecamatan,
      kebun: spatialRes.sources.kebun,
      jalan: spatialRes.sources.jalan,
      pengepul: pengepulRes.source,
      layerTambahan: spatialRes.sources.layerTambahan || 'kosong',
      curahHujan: rainfallRes.source,
    };

    syncQgisSlotMetaFromLoadedData();
    rebuildRainfallAndPeriods();
    populateKebunRouteDropdown();
    updateStatusBadges();
    renderQgisSlots();
    recomputeAndRender();

    if (!state.selectedKecamatan && !state.selectedKebun && !state.selectedPengepul) {
      resetInspectorPrompt();
    }
  } catch (err) {
    if (errBanner) {
      const errText = document.getElementById('dataLoadErrorText');
      if (errText) errText.textContent = err?.message || 'Gagal memuat data spasial.';
      errBanner.classList.remove('hidden');
    }
    const box = document.getElementById('inspectorContent');
    if (box) {
      box.innerHTML = `<p class="inspector-placeholder">Data gagal dimuat. Klik Muat Ulang untuk mencoba lagi.</p>`;
    }
    showToast('Gagal memuat data aplikasi.', 'error');
  }
}

function resetInspectorPrompt() {
  const badge = document.getElementById('inspectorBadge');
  const box = document.getElementById('inspectorContent');
  if (badge) badge.textContent = 'Kabupaten';
  if (box) {
    box.innerHTML = `
      <p class="inspector-placeholder">
        Klik poligon kecamatan, titik sentra kebun, atau pengepul di peta untuk melihat detail dan menghitung rute jalan OSRM.
      </p>
    `;
  }
}

function rebuildRainfallAndPeriods() {
  state.rainfallLookup = buildRainfallLookup(state.rainfallRecords);
  state.periods = state.rainfallLookup.periods.length > 0 ? state.rainfallLookup.periods : [...CHIRPS_PERIODS];

  const slider = document.getElementById('rngTimeSlider');
  slider.max = String(Math.max(0, state.periods.length - 1));
  if (state.activePeriodIdx >= state.periods.length) {
    state.activePeriodIdx = state.periods.length - 1;
  }
  slider.value = String(state.activePeriodIdx);
  updatePeriodLabel();
}

function getActivePeriod() {
  return state.periods[state.activePeriodIdx] || CHIRPS_PERIODS[CHIRPS_PERIODS.length - 1];
}

// ============================================================================
// CORE ANALYSIS & RENDERING PIPELINE
// ============================================================================
function recomputeAndRender() {
  const activePeriod = getActivePeriod();

  // 1. Weighted Overlay Kesesuaian Lahan (P1)
  state.suitabilityMap = computeWeightedOverlay(
    state.kecamatanGeoJSON,
    state.rainfallLookup,
    state.weights,
    activePeriod,
    state.rainfallMode
  );

  // 2. Aksesibilitas Kebun -> Pengepul Terdekat (P3)
  state.kebunAnalysis = analyzeKebunAccessibility(
    state.kebunGeoJSON,
    state.pengepulRecords,
    state.bufferInnerKm,
    state.bufferOuterKm
  );

  // 3. Multi-Ring Buffer Zona Layanan Pengepul (P4)
  state.buffers = generatePengepulBuffers(
    state.pengepulRecords,
    state.bufferInnerKm,
    state.bufferOuterKm
  );

  // 4. Matriks Prioritas DSS (P5)
  state.dssPriorities = computeDSSPriorities(
    state.suitabilityMap,
    state.kebunAnalysis.byKecamatan,
    state.pengepulRecords
  );

  // 5. Render Peta Leaflet
  mapRenderer.renderAll({
    activeProduct: state.activeProduct,
    activePeriod,
    kecamatanGeoJSON: state.kecamatanGeoJSON,
    jalanGeoJSON: state.jalanGeoJSON,
    customOverlayGeoJSON: state.customOverlayGeoJSON,
    suitabilityMap: state.suitabilityMap,
    rainfallLookup: state.rainfallLookup,
    kebunAnalysis: state.kebunAnalysis,
    pengepulRecords: state.pengepulRecords,
    buffers: state.buffers,
    dssPriorities: state.dssPriorities,
    bufferInnerKm: state.bufferInnerKm,
    bufferOuterKm: state.bufferOuterKm,
    selectedKecamatan: state.selectedKecamatan,
  });

  // 6. Perbarui KPI, Chart.js, DSS Cards, & Inspector
  updateKpiCards();
  updateChart();
  renderDssList();
  updateProductBanner();

  // Perbarui count badge di sidebar
  document.getElementById('countKebunBadge').textContent = String(state.kebunAnalysis.items.length);
  document.getElementById('countPengepulBadge').textContent = String(state.pengepulRecords.length);
  const customCountEl = document.getElementById('countCustomBadge');
  if (customCountEl) {
    customCountEl.textContent = String(state.customOverlayGeoJSON?.features?.length || 0);
  }

  // Segarkan inspector bila kecamatan sedang dipilih
  if (state.selectedKecamatan && !state.selectedKebun && !state.selectedPengepul) {
    renderKecamatanInspector(state.selectedKecamatan);
  }
}

// ============================================================================
// UI UPDATERS
// ============================================================================
function initUIStaticOptions() {
  // Dropdown Kecamatan pada Form Tambah Pengepul & Chart Pembanding
  const pgKecSelect = document.getElementById('inpPgKecamatan');
  const chartKecSelect = document.getElementById('selChartKecamatan');

  KECAMATAN_LIST.forEach((k) => {
    const opt1 = document.createElement('option');
    opt1.value = k.nama;
    opt1.textContent = k.nama;
    if (k.nama === 'Punduh Pidada') opt1.selected = true; // Default ke daerah blankspot untuk demo DSS
    pgKecSelect.appendChild(opt1);

    const opt2 = document.createElement('option');
    opt2.value = k.nama;
    opt2.textContent = `Kec. ${k.nama}`;
    chartKecSelect.appendChild(opt2);
  });
}

function populateKebunRouteDropdown() {
  const sel = document.getElementById('selRouteKebun');
  if (!sel || !state.kebunGeoJSON) return;
  sel.innerHTML = '';
  state.kebunGeoJSON.features.forEach((f, idx) => {
    const p = f.properties || {};
    const opt = document.createElement('option');
    opt.value = p.id || `KB-${idx + 1}`;
    opt.textContent = `${p.nama || 'Sentra'} (${p.kecamatan || '-'})`;
    sel.appendChild(opt);
  });
}

function updateStatusBadges() {
  const dbBadge = document.getElementById('badgeDbStatus');
  const geoBadge = document.getElementById('badgeGeoStatus');

  const isDbLive = state.sources.db === 'supabase';
  dbBadge.className = `status-pill ${isDbLive ? 'is-live' : 'is-fallback'}`;
  dbBadge.innerHTML = `<i class="dot" aria-hidden="true"></i> DB: ${isDbLive ? 'Supabase' : 'Simulasi'}`;

  const hasAnyRealGeo =
    ['geojson', 'upload'].includes(state.sources.kecamatan) ||
    ['geojson', 'upload'].includes(state.sources.kebun) ||
    ['geojson', 'upload'].includes(state.sources.jalan) ||
    ['geojson', 'upload'].includes(state.sources.layerTambahan);
  const hasUpload = Object.values(state.sources).includes('upload');
  geoBadge.className = `status-pill ${hasAnyRealGeo ? 'is-live' : 'is-fallback'}`;
  geoBadge.innerHTML = `<i class="dot" aria-hidden="true"></i> Spasial: ${
    hasUpload ? 'QGIS Upload' : hasAnyRealGeo ? 'GeoJSON' : 'Simulasi'
  }`;

  // Isi ringkasan status di Modal Settings
  const summaryEl = document.getElementById('dataSourcesSummary');
  if (summaryEl) {
    const items = [
      { label: 'Poligon Kecamatan', src: state.sources.kecamatan },
      { label: 'Sentra Kebun Kakao', src: state.sources.kebun },
      { label: 'Jaringan Jalan', src: state.sources.jalan },
      { label: 'Titik Pengepul', src: state.sources.pengepul },
      { label: 'Layer Tambahan QGIS', src: state.sources.layerTambahan },
      { label: 'Curah Hujan CHIRPS', src: state.sources.curahHujan },
      { label: 'Supabase PostGIS', src: isDbLive ? 'supabase' : 'simulasi' },
    ];
    summaryEl.innerHTML = items
      .map((it) => {
        const isReal = it.src === 'supabase' || it.src === 'geojson' || it.src === 'upload';
        const tagLabel =
          it.src === 'supabase'
            ? 'Supabase Live'
            : it.src === 'upload'
            ? 'Upload QGIS'
            : it.src === 'geojson'
            ? 'GeoJSON'
            : it.src === 'kosong'
            ? 'Slot Kosong'
            : it.src === 'simulasi+csv'
            ? 'Simulasi + CSV'
            : 'Simulasi';
        return `<div class="source-item"><span>${it.label}</span><span class="source-tag ${isReal ? 'real' : 'sim'}">${tagLabel}</span></div>`;
      })
      .join('');
  }
}

function updateProductBanner() {
  const prod = MAP_PRODUCTS[state.activeProduct] || MAP_PRODUCTS.P1;
  document.getElementById('bannerProdCode').textContent = prod.code;
  document.getElementById('bannerProdTitle').textContent = prod.name;
  document.getElementById('bannerProdSubtitle').textContent = getActivePeriod();
}

function formatPeriodIndonesian(ym) {
  const [y, m] = String(ym || '').split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const idx = Math.max(0, Number(m) - 1);
  return `${ym} · ${names[idx] || m} ${y || ''}`;
}

function updatePeriodLabel() {
  const p = getActivePeriod();
  document.getElementById('lblActivePeriod').textContent = formatPeriodIndonesian(p);
}

function updateKpiCards() {
  let s1s2Count = 0;
  let totalSuit = 0;
  state.suitabilityMap.forEach((s) => {
    totalSuit += 1;
    if (s.kelas_kesesuaian === 'S1' || s.kelas_kesesuaian === 'S2') s1s2Count += 1;
  });

  const activePeriod = getActivePeriod();
  const vals = state.rainfallLookup.byPeriodAll.get(activePeriod) || [];
  const avgRain = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  const rainBand = classifyRainfall(avgRain);

  const summary = state.kebunAnalysis.summary;

  document.getElementById('kpiSuitability').textContent = `${s1s2Count} / ${totalSuit}`;
  document.getElementById('kpiSuitabilitySub').textContent = `S1/S2 (${state.rainfallMode === 'annual_avg' ? 'Rata-rata' : activePeriod})`;

  document.getElementById('kpiRainfall').textContent = `${avgRain.toFixed(0)} mm`;
  document.getElementById('kpiRainfallSub').textContent = rainBand.label.split('(')[1]?.replace(')', '') || 'CHIRPS';

  document.getElementById('kpiDistance').textContent = `${summary.avgDistKm} km`;
  document.getElementById('kpiDistanceSub').textContent = `Est. jalan (${state.pengepulRecords.length} pengepul)`;

  document.getElementById('kpiCoverage').textContent = `${summary.coveragePct}%`;
  document.getElementById('kpiCoverageSub').textContent = `${summary.blankspotCount} sentra blankspot (> ${state.bufferOuterKm} km)`;
}

function updateChart() {
  const series = getChartSeriesData(state.rainfallLookup, state.selectedKecamatan);
  chartManager.renderOrUpdate({
    ...series,
    selectedKecamatanName: state.selectedKecamatan,
    activePeriod: getActivePeriod(),
  });
}

function renderDssList() {
  const container = document.getElementById('dssPriorityList');
  if (!container || !state.dssPriorities) return;

  const list = state.dssPriorities.rankedList || [];
  if (list.length === 0) {
    container.innerHTML = `<p class="inspector-placeholder">Belum ada data kecamatan untuk dianalisis.</p>`;
    return;
  }

  const role = state.activeStakeholder;
  container.innerHTML = list
    .map((item) => {
      let recHtml = '';
      if (role === 'disbun') {
        recHtml = `<strong>Disbun:</strong> ${item.rekomendasi.disbun}`;
      } else if (role === 'pupr') {
        recHtml = `<strong>PUPR:</strong> ${item.rekomendasi.pupr}`;
      } else if (role === 'koperasi') {
        recHtml = `<strong>Koperasi:</strong> ${item.rekomendasi.koperasi}`;
      } else {
        recHtml = `<strong>Disbun:</strong> ${item.rekomendasi.disbun}<br/><strong>PUPR:</strong> ${item.rekomendasi.pupr}`;
      }

      return `
        <button type="button" class="dss-item" data-kec="${item.nama_kecamatan}">
          <div class="dss-item-head">
            <strong>${item.nama_kecamatan}</strong>
            <span class="dss-tier-tag"><i class="dss-tier-dot" style="background:${item.color}" aria-hidden="true"></i>${item.tier}</span>
          </div>
          <div class="dss-metrics">
            <span>Lahan: ${item.kelas_kesesuaian} (${item.skor_kesesuaian})</span>
            <span>Jarak: ${item.avg_jarak_km} km</span>
            <span>Pengepul: ${item.pengepul_count}</span>
          </div>
          <p class="dss-rec-text">${recHtml}</p>
        </button>
      `;
    })
    .join('');

  container.querySelectorAll('.dss-item').forEach((card) => {
    card.addEventListener('click', () => {
      const kecName = card.getAttribute('data-kec');
      handleSelectKecamatan(kecName);
      mapRenderer.flyToKecamatan(kecName);
    });
  });
}

// Feature selection and inspector
function switchRightTab(targetId) {
  document.querySelectorAll('.rtab-btn').forEach((b) => {
    const active = b.getAttribute('data-rtab') === targetId;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.rtab-panel').forEach((p) => {
    p.classList.toggle('active', p.id === targetId);
  });
}

function handleSelectKecamatan(namaKecamatan) {
  state.selectedKecamatan = namaKecamatan;
  state.selectedKebun = null;
  state.selectedPengepul = null;

  const sel = document.getElementById('selChartKecamatan');
  if (sel) sel.value = namaKecamatan;

  switchRightTab('rtabOverview');
  renderKecamatanInspector(namaKecamatan);
  recomputeAndRender();
}

function renderKecamatanInspector(namaKecamatan) {
  const kKey = namaKecamatan.toLowerCase();
  const suit = state.suitabilityMap.get(kKey);
  const acc = state.kebunAnalysis.byKecamatan.get(kKey);
  const dss = state.dssPriorities.priorityMap.get(kKey);
  const badge = document.getElementById('inspectorBadge');
  const box = document.getElementById('inspectorContent');

  badge.textContent = 'Kecamatan';
  if (!suit) return;

  box.innerHTML = `
    <h3 class="insp-title">Kecamatan ${suit.nama_kecamatan}</h3>
    <p class="insp-sub">BPS: ${suit.kode_kec || '-'} · Luas: ${suit.luas_kakao_ha.toLocaleString('id-ID')} ha · Produksi: ${suit.produksi_ton.toLocaleString('id-ID')} t/thn</p>
    <div class="insp-grid">
      <div class="insp-stat">
        <span>Kesesuaian (P1)</span>
        <strong><i class="suit-swatch" style="background:${suit.warna_kesesuaian}" aria-hidden="true"></i>${suit.kelas_kesesuaian} (${suit.skor_total}/4)</strong>
      </div>
      <div class="insp-stat">
        <span>Hujan ${getActivePeriod()}</span>
        <strong>${suit.hujan_bulan_aktif_mm} mm/bln</strong>
      </div>
      <div class="insp-stat">
        <span>Lereng / Elevasi</span>
        <strong>${suit.lereng_persen}% · ${suit.elevasi_mdpl} mdpl</strong>
      </div>
      <div class="insp-stat">
        <span>Akses Kebun</span>
        <strong>${acc ? `${acc.avgEstRoadKm} km (${acc.akses.kelas})` : '-'}</strong>
      </div>
    </div>
    ${
      dss
        ? `<div class="dss-summary-box">
            <strong>Status DSS:</strong> ${dss.tier}<br/>
            <strong>Disbun:</strong> ${dss.rekomendasi.disbun}<br/>
            <strong>PUPR:</strong> ${dss.rekomendasi.pupr}<br/>
            <strong>Koperasi:</strong> ${dss.rekomendasi.koperasi}
          </div>`
        : ''
    }
  `;
}

function handleSelectKebun(kebunItem) {
  state.selectedKebun = kebunItem;
  state.selectedPengepul = null;
  state.selectedKecamatan = kebunItem.kecamatan;

  const sel = document.getElementById('selChartKecamatan');
  if (sel) sel.value = kebunItem.kecamatan;
  const routeSel = document.getElementById('selRouteKebun');
  if (routeSel) routeSel.value = kebunItem.id;

  switchRightTab('rtabOverview');
  updateChart();
  renderKebunInspector(kebunItem, null);
}

function renderKebunInspector(kebunItem, routeResult) {
  const badge = document.getElementById('inspectorBadge');
  const box = document.getElementById('inspectorContent');
  badge.textContent = 'Sentra Kebun';

  const pg = kebunItem.nearestPengepul;
  let routeHtml = '';
  if (routeResult) {
    routeHtml = `
      <div class="route-result-box ${routeResult.isFallback ? 'is-fallback' : ''}">
        <strong>${routeResult.isFallback ? 'Fallback Garis Lurus Turf.js' : 'Rute Jalan Nyata OSRM'}</strong><br/>
        Jarak: <strong>${routeResult.distanceKm} km</strong> · Waktu: <strong>${routeResult.durationMin} menit</strong>
        ${routeResult.isFallback ? `<br/><small>Catatan: OSRM sedang ${routeResult.fallbackReason}; estimasi jalan memakai faktor detour 1.28x.</small>` : ''}
      </div>
    `;
  }

  box.innerHTML = `
    <h3 class="insp-title">${kebunItem.nama}</h3>
    <p class="insp-sub">Desa ${kebunItem.desa}, Kec. ${kebunItem.kecamatan} · ${kebunItem.poktan}</p>
    <div class="insp-grid">
      <div class="insp-stat">
        <span>Luas / Produksi</span>
        <strong>${kebunItem.luas_ha} ha · ${kebunItem.produksi_ton} t</strong>
      </div>
      <div class="insp-stat">
        <span>Status Buffer</span>
        <strong>${kebunItem.inBufferOuter ? 'Terlayani' : 'Blankspot'}</strong>
      </div>
      <div class="insp-stat">
        <span>Pengepul Terdekat</span>
        <strong style="font-family:var(--font-sans);font-size:11.5px">${pg ? pg.nama : '-'}</strong>
      </div>
      <div class="insp-stat">
        <span>Jarak Garis Lurus</span>
        <strong>${kebunItem.straightKm} km (Est. ${kebunItem.estRoadKm} km)</strong>
      </div>
    </div>
    <div class="btn-row">
      <button type="button" id="btnInspectorRoute" class="btn-primary">Hitung Rute OSRM</button>
      <button type="button" id="btnInspectorClearRoute" class="btn-secondary">Reset</button>
    </div>
    ${routeHtml}
  `;

  const btnRoute = document.getElementById('btnInspectorRoute');
  if (btnRoute) {
    btnRoute.addEventListener('click', () => triggerOSRMRouteForKebun(kebunItem));
  }
  const btnClear = document.getElementById('btnInspectorClearRoute');
  if (btnClear) {
    btnClear.addEventListener('click', () => {
      mapRenderer.clearActiveRoute();
      state.lastRouteResult = null;
      renderKebunInspector(kebunItem, null);
    });
  }
}

function handleSelectPengepul(pg) {
  state.selectedPengepul = pg;
  state.selectedKebun = null;
  state.selectedKecamatan = pg.kecamatan;

  switchRightTab('rtabOverview');

  const badge = document.getElementById('inspectorBadge');
  const box = document.getElementById('inspectorContent');
  badge.textContent = pg.jenis || 'Pengepul';

  const served = state.kebunAnalysis.items.filter((k) => k.nearestPengepul?.id === pg.id);

  box.innerHTML = `
    <h3 class="insp-title">${pg.nama}</h3>
    <p class="insp-sub">${pg.alamat} · Kec. ${pg.kecamatan}</p>
    <div class="insp-grid">
      <div class="insp-stat">
        <span>Jenis Lembaga</span>
        <strong style="font-family:var(--font-sans);font-size:12px">${pg.jenis}</strong>
      </div>
      <div class="insp-stat">
        <span>Kapasitas Serap</span>
        <strong>${pg.kapasitas_ton_bln} ton/bln</strong>
      </div>
      <div class="insp-stat">
        <span>Harga Indikatif</span>
        <strong>Rp ${Number(pg.harga_per_kg || 0).toLocaleString('id-ID')}/kg</strong>
      </div>
      <div class="insp-stat">
        <span>Sentra Terdekat</span>
        <strong>${served.length} kebun</strong>
      </div>
    </div>
    <p class="helper-text" style="margin:0">
      Koordinat: <code>${pg.lat.toFixed(4)}, ${pg.lng.toFixed(4)}</code> · Kontak: ${pg.kontak || '-'}
    </p>
  `;

  updateChart();
}

async function triggerOSRMRouteForKebun(kebunItem) {
  if (!kebunItem || !kebunItem.nearestPengepul) {
    showToast('Titik pengepul terdekat belum tersedia.', 'warn');
    return;
  }

  showToast(`Menghitung rute jalan nyata OSRM dari ${kebunItem.nama}...`);
  const route = await fetchOSRMRoute(
    { lat: kebunItem.lat, lng: kebunItem.lng, nama: kebunItem.nama },
    { lat: kebunItem.nearestPengepul.lat, lng: kebunItem.nearestPengepul.lng, nama: kebunItem.nearestPengepul.nama }
  );

  state.lastRouteResult = route;
  mapRenderer.renderActiveRoute(route);
  renderKebunInspector(kebunItem, route);

  if (route.isFallback) {
    showToast(`OSRM tidak terjangkau, fallback Turf.js aktif (${route.distanceKm} km, ~${route.durationMin} mnt)`, 'warn');
  } else {
    showToast(`Rute OSRM ditemukan: ${route.distanceKm} km (${route.durationMin} menit)`);
  }
}

// ============================================================================
// TIME SLIDER & PLAY/PAUSE ANIMATION
// ============================================================================
function togglePlayAnimation() {
  if (state.isPlaying) {
    stopAnimation();
  } else {
    startAnimation();
  }
}

function startAnimation() {
  state.isPlaying = true;
  document.getElementById('iconPlay').classList.add('hidden');
  document.getElementById('iconPause').classList.remove('hidden');

  // Otomatis pindah ke P2 jika sedang berada di P3/P4 agar animasi hujan terlihat jelas
  if (state.activeProduct === 'P3' || state.activeProduct === 'P4') {
    setActiveProduct('P2');
  }

  state.animIntervalId = setInterval(() => {
    state.activePeriodIdx = (state.activePeriodIdx + 1) % state.periods.length;
    document.getElementById('rngTimeSlider').value = String(state.activePeriodIdx);
    updatePeriodLabel();
    recomputeAndRender();
  }, state.animSpeedMs);
}

function stopAnimation() {
  state.isPlaying = false;
  document.getElementById('iconPlay').classList.remove('hidden');
  document.getElementById('iconPause').classList.add('hidden');
  if (state.animIntervalId) {
    clearInterval(state.animIntervalId);
    state.animIntervalId = null;
  }
}

// ============================================================================
// PRODUCT SWITCHING & SMART LAYER AUTO-VISIBILITY
// ============================================================================
function setActiveProduct(productCode) {
  state.activeProduct = productCode;

  // Update radio & active class
  document.querySelectorAll('#productSelector .product-card').forEach((card) => {
    const isMatch = card.getAttribute('data-product') === productCode;
    card.classList.toggle('active', isMatch);
    const radio = card.querySelector('input[type="radio"]');
    if (radio) radio.checked = isMatch;
  });

  // Smart overlay toggling sesuai konteks produk P1-P5
  const showBuffer = productCode === 'P4';
  const showSpider = productCode === 'P3';

  document.getElementById('chkLayerBuffer').checked = showBuffer;
  document.getElementById('chkLayerSpider').checked = showSpider;
  mapRenderer.setOverlayVisibility('buffer', showBuffer);
  mapRenderer.setOverlayVisibility('spiderLines', showSpider);

  recomputeAndRender();
}

// ============================================================================
// COORDINATE PICKER, FORM PENGEPUL & CSV CHIRPS PARSER
// ============================================================================
function toggleCoordinatePicker(forceState) {
  const next = typeof forceState === 'boolean' ? forceState : !state.pickerActive;
  state.pickerActive = next;
  mapRenderer.setCoordinatePickerMode(next);
  document.getElementById('btnPickCoord').classList.toggle('active', next);
  document.getElementById('pickerModeBanner').classList.toggle('hidden', !next);
}

function parseRainfallCSV(csvText) {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error('Berkas CSV kosong atau tidak memiliki baris data.');
  }

  const delimiter = lines[0].includes(';') ? ';' : ',';
  const headers = lines[0].split(delimiter).map((h) => h.trim().toLowerCase().replace(/^"|"$/g, ''));

  const idxNama = headers.findIndex((h) => ['nama_kecamatan', 'kecamatan', 'nama'].includes(h));
  const idxPeriode = headers.findIndex((h) => ['periode', 'bulan', 'period', 'date'].includes(h));
  const idxHujan = headers.findIndex((h) => ['curah_hujan_mm', 'curah_hujan', 'hujan', 'rainfall_mm', 'chirps_mm'].includes(h));
  const idxKode = headers.findIndex((h) => ['kode_kec', 'kode', 'id_kec'].includes(h));

  if (idxNama === -1 || idxPeriode === -1 || idxHujan === -1) {
    throw new Error('Header CSV harus memuat kolom: nama_kecamatan, periode, curah_hujan_mm.');
  }

  const kodeLookup = new Map(KECAMATAN_LIST.map((k) => [k.nama.toLowerCase(), k.kode]));
  const rows = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));
    const nama = cols[idxNama];
    const periode = cols[idxPeriode];
    const hujan = Number(String(cols[idxHujan] || '').replace(',', '.'));

    if (!nama || !periode || Number.isNaN(hujan)) continue;

    rows.push({
      kode_kec: idxKode >= 0 && cols[idxKode] ? cols[idxKode] : kodeLookup.get(nama.toLowerCase()) || '',
      nama_kecamatan: nama,
      periode,
      curah_hujan_mm: hujan,
      sumber: 'Upload CSV CHIRPS',
    });
  }

  if (rows.length === 0) {
    throw new Error('Tidak ditemukan baris angka curah hujan yang valid di dalam CSV.');
  }

  return rows;
}

function downloadCsvTemplate() {
  const header = 'kode_kec,nama_kecamatan,periode,curah_hujan_mm\n';
  const sampleRows = KECAMATAN_LIST.map((k, idx) => `${k.kode},${k.nama},2026-11,${235 + idx * 7}`).join('\n');
  const blob = new Blob([header + sampleRows + '\n'], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'template_chirps_pesawaran.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Template CSV curah hujan CHIRPS berhasil diunduh.');
}

function syncDrawerState() {
  const left = document.getElementById('leftSidebar');
  const right = document.getElementById('rightSidebar');
  const btnLeft = document.getElementById('btnToggleLeft');
  const btnRight = document.getElementById('btnToggleRight');
  const backdrop = document.getElementById('mobileDrawerBackdrop');

  const leftOpen = left && !left.classList.contains('collapsed');
  const rightOpen = right && !right.classList.contains('collapsed');

  if (btnLeft) btnLeft.setAttribute('aria-expanded', String(Boolean(leftOpen)));
  if (btnRight) btnRight.setAttribute('aria-expanded', String(Boolean(rightOpen)));

  if (backdrop) {
    const showBackdrop = window.innerWidth <= 900 && (leftOpen || rightOpen);
    backdrop.classList.toggle('hidden', !showBackdrop);
  }
}

function initResponsiveDrawers() {
  if (window.innerWidth <= 900) {
    document.getElementById('leftSidebar')?.classList.add('collapsed');
    document.getElementById('rightSidebar')?.classList.add('collapsed');
  }
  syncDrawerState();
}

function bindEventListeners() {
  document.getElementById('btnToggleLeft').addEventListener('click', () => {
    const left = document.getElementById('leftSidebar');
    const right = document.getElementById('rightSidebar');
    const willOpen = left.classList.contains('collapsed');
    left.classList.toggle('collapsed');
    if (willOpen && window.innerWidth <= 900) {
      right.classList.add('collapsed');
    }
    syncDrawerState();
    mapRenderer.invalidateSize();
  });

  document.getElementById('btnToggleRight').addEventListener('click', () => {
    const left = document.getElementById('leftSidebar');
    const right = document.getElementById('rightSidebar');
    const willOpen = right.classList.contains('collapsed');
    right.classList.toggle('collapsed');
    if (willOpen && window.innerWidth <= 900) {
      left.classList.add('collapsed');
    }
    syncDrawerState();
    mapRenderer.invalidateSize();
  });

  document.getElementById('mobileDrawerBackdrop')?.addEventListener('click', () => {
    document.getElementById('leftSidebar').classList.add('collapsed');
    document.getElementById('rightSidebar').classList.add('collapsed');
    syncDrawerState();
  });

  document.getElementById('btnRetryLoadData')?.addEventListener('click', () => {
    loadAllData();
  });

  // Left sidebar tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-tab');
      document.querySelectorAll('.tab-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-selected', String(b === btn));
      });
      document.querySelectorAll('.tab-panel').forEach((p) => {
        p.classList.toggle('active', p.id === targetId);
      });
    });
  });

  // Right sidebar tabs
  document.querySelectorAll('.rtab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchRightTab(btn.getAttribute('data-rtab'));
    });
  });

  // Map Products P1-P5
  document.querySelectorAll('#productSelector .product-card').forEach((card) => {
    card.addEventListener('click', () => {
      const code = card.getAttribute('data-product');
      setActiveProduct(code);
    });
  });

  // 3 Basemaps
  document.querySelectorAll('#basemapSelector .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#basemapSelector .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      mapRenderer.setBasemap(btn.getAttribute('data-basemap'));
    });
  });

  // Overlay Checkboxes
  const overlayBindings = [
    ['chkLayerKecamatan', 'kecamatan'],
    ['chkLayerLabels', 'labels'],
    ['chkLayerJalan', 'jalan'],
    ['chkLayerKebun', 'kebun'],
    ['chkLayerPengepul', 'pengepul'],
    ['chkLayerBuffer', 'buffer'],
    ['chkLayerSpider', 'spiderLines'],
    ['chkLayerCustom', 'customOverlay'],
  ];
  overlayBindings.forEach(([elId, key]) => {
    const el = document.getElementById(elId);
    if (!el) return;
    el.addEventListener('change', (e) => {
      mapRenderer.setOverlayVisibility(key, e.target.checked);
    });
  });

  // Reset semua slot QGIS upload
  const resetAllSlotsBtn = document.getElementById('btnResetAllQgisSlots');
  if (resetAllSlotsBtn) {
    resetAllSlotsBtn.addEventListener('click', async () => {
      await loadAllData();
      showToast('Semua slot QGIS dikembalikan ke kondisi awal.', 'warn');
    });
  }

  // Weighted Overlay Sliders
  const updateWeightsUI = () => {
    state.weights.lereng = Number(document.getElementById('rngWeightLereng').value);
    state.weights.elevasi = Number(document.getElementById('rngWeightElevasi').value);
    state.weights.hujan = Number(document.getElementById('rngWeightHujan').value);

    const total = state.weights.lereng + state.weights.elevasi + state.weights.hujan || 1;
    const pL = Math.round((state.weights.lereng / total) * 100);
    const pE = Math.round((state.weights.elevasi / total) * 100);
    const pH = 100 - pL - pE;

    document.getElementById('valWeightLereng').textContent = `${state.weights.lereng}%`;
    document.getElementById('valWeightElevasi').textContent = `${state.weights.elevasi}%`;
    document.getElementById('valWeightHujan').textContent = `${state.weights.hujan}%`;
    document.getElementById('weightEffectiveSummary').textContent = `Bobot efektif: Lereng ${pL}% · Elevasi ${pE}% · Hujan ${pH}%`;

    recomputeAndRender();
  };

  ['rngWeightLereng', 'rngWeightElevasi', 'rngWeightHujan'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updateWeightsUI);
  });

  document.getElementById('btnResetWeights').addEventListener('click', () => {
    document.getElementById('rngWeightLereng').value = DEFAULT_WEIGHTS.lereng;
    document.getElementById('rngWeightElevasi').value = DEFAULT_WEIGHTS.elevasi;
    document.getElementById('rngWeightHujan').value = DEFAULT_WEIGHTS.hujan;
    updateWeightsUI();
    showToast('Bobot Weighted Overlay dikembalikan ke default.');
  });

  document.getElementById('selRainfallMode').addEventListener('change', (e) => {
    state.rainfallMode = e.target.value;
    recomputeAndRender();
  });

  // Buffer Sliders
  const updateBufferUI = () => {
    let inner = Number(document.getElementById('rngBufferInner').value);
    let outer = Number(document.getElementById('rngBufferOuter').value);
    if (inner >= outer) {
      outer = inner + 1.5;
      document.getElementById('rngBufferOuter').value = String(outer);
    }
    state.bufferInnerKm = inner;
    state.bufferOuterKm = outer;
    document.getElementById('valBufferInner').textContent = `${inner.toFixed(1)} km`;
    document.getElementById('valBufferOuter').textContent = `${outer.toFixed(1)} km`;
    recomputeAndRender();
  };
  document.getElementById('rngBufferInner').addEventListener('input', updateBufferUI);
  document.getElementById('rngBufferOuter').addEventListener('input', updateBufferUI);

  // Quick OSRM Route Calculation
  document.getElementById('btnCalcSelectedRoute').addEventListener('click', () => {
    const selectedId = document.getElementById('selRouteKebun').value;
    const item = state.kebunAnalysis.items.find((k) => k.id === selectedId);
    if (item) {
      handleSelectKebun(item);
      triggerOSRMRouteForKebun(item);
    }
  });

  document.getElementById('btnClearRoute').addEventListener('click', () => {
    mapRenderer.clearActiveRoute();
    state.lastRouteResult = null;
    showToast('Rute aktif pada peta telah dibersihkan.');
  });

  // Time Slider & Play/Pause Animation
  document.getElementById('rngTimeSlider').addEventListener('input', (e) => {
    state.activePeriodIdx = Number(e.target.value);
    updatePeriodLabel();
    recomputeAndRender();
  });

  document.getElementById('btnPlayPause').addEventListener('click', togglePlayAnimation);

  document.getElementById('btnAnimSpeed').addEventListener('click', (e) => {
    if (state.animSpeedMs === 1100) {
      state.animSpeedMs = 550;
      e.target.textContent = '2x';
    } else if (state.animSpeedMs === 550) {
      state.animSpeedMs = 1700;
      e.target.textContent = '0.5x';
    } else {
      state.animSpeedMs = 1100;
      e.target.textContent = '1x';
    }
    if (state.isPlaying) {
      stopAnimation();
      startAnimation();
    }
  });

  // Chart Kecamatan Selector
  document.getElementById('selChartKecamatan').addEventListener('change', (e) => {
    const val = e.target.value;
    state.selectedKecamatan = val || null;
    state.selectedKebun = null;
    state.selectedPengepul = null;
    if (val) {
      renderKecamatanInspector(val);
      mapRenderer.flyToKecamatan(val);
    }
    recomputeAndRender();
  });

  // DSS Role Filter Pills
  document.querySelectorAll('#dssRoleFilter .pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#dssRoleFilter .pill-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.activeStakeholder = btn.getAttribute('data-role');
      renderDssList();
    });
  });

  // Header Reset View & Settings Modal
  document.getElementById('btnResetMapView').addEventListener('click', () => mapRenderer.resetView());

  const modal = document.getElementById('settingsModal');
  const openSettingsBtn = document.getElementById('btnOpenSettings');
  const closeSettingsModal = () => {
    modal.classList.add('hidden');
    openSettingsBtn?.focus();
  };

  openSettingsBtn.addEventListener('click', () => {
    const creds = getSupabaseCredentials();
    document.getElementById('inpSbUrl').value = creds.url;
    document.getElementById('inpSbKey').value = creds.anonKey;
    updateStatusBadges();
    modal.classList.remove('hidden');
    document.getElementById('inpSbUrl')?.focus();
  });

  document.getElementById('btnCloseSettings').addEventListener('click', closeSettingsModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeSettingsModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!modal.classList.contains('hidden')) {
      closeSettingsModal();
      return;
    }
    if (state.pickerActive) {
      toggleCoordinatePicker(false);
      return;
    }
    if (window.innerWidth <= 900) {
      const left = document.getElementById('leftSidebar');
      const right = document.getElementById('rightSidebar');
      if (!left.classList.contains('collapsed') || !right.classList.contains('collapsed')) {
        left.classList.add('collapsed');
        right.classList.add('collapsed');
        syncDrawerState();
      }
    }
  });

  document.getElementById('formSupabaseConfig').addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = document.getElementById('inpSbUrl').value.trim();
    const key = document.getElementById('inpSbKey').value.trim();
    const res = saveSupabaseCredentials(url, key);
    modal.classList.add('hidden');
    await loadAllData();
    showToast(
      res.connected
        ? 'Koneksi Supabase berhasil diaktifkan dan data dimuat ulang.'
        : 'Kredensial kosong, berjalan pada Mode Simulasi Fallback.',
      res.connected ? 'info' : 'warn'
    );
  });

  document.getElementById('btnClearSbConfig').addEventListener('click', async () => {
    saveSupabaseCredentials('', '');
    document.getElementById('inpSbUrl').value = '';
    document.getElementById('inpSbKey').value = '';
    modal.classList.add('hidden');
    await loadAllData();
    showToast('Beralih ke Mode Simulasi Lokal.', 'warn');
  });

  // Form Demo Tambah Pengepul
  document.getElementById('btnPickCoord').addEventListener('click', () => toggleCoordinatePicker());
  document.getElementById('btnCancelPicker').addEventListener('click', () => toggleCoordinatePicker(false));

  document.getElementById('formAddPengepul').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      nama: document.getElementById('inpPgNama').value,
      jenis: document.getElementById('inpPgJenis').value,
      kecamatan: document.getElementById('inpPgKecamatan').value,
      kapasitas_ton_bln: Number(document.getElementById('inpPgKapasitas').value),
      harga_per_kg: Number(document.getElementById('inpPgHarga').value),
      lat: Number(document.getElementById('inpPgLat').value),
      lng: Number(document.getElementById('inpPgLng').value),
      alamat: `Kec. ${document.getElementById('inpPgKecamatan').value}, Kab. Pesawaran`,
    };

    try {
      const { record, persistedTo } = await insertPengepul(payload);
      state.pengepulRecords.push(record);
      toggleCoordinatePicker(false);
      recomputeAndRender();
      mapRenderer.flyToPoint(record.lat, record.lng, 12);
      handleSelectPengepul(record);

      document.getElementById('inpPgNama').value = '';
      showToast(
        `Titik pengepul "${record.nama}" disimpan ke ${persistedTo === 'supabase' ? 'Supabase PostGIS' : 'penyimpanan lokal'}! Buffer & DSS diperbarui.`
      );
    } catch (err) {
      showToast(err.message || 'Gagal menambahkan pengepul.', 'error');
    }
  });

  // Upload CSV Curah Hujan CHIRPS
  document.getElementById('btnDownloadCsvTemplate').addEventListener('click', downloadCsvTemplate);

  document.getElementById('inpCsvFile').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    const statusEl = document.getElementById('csvPreviewStatus');
    const uploadBtn = document.getElementById('btnUploadCsv');
    state.parsedCsvRows = [];
    uploadBtn.disabled = true;

    if (!file) {
      statusEl.textContent = 'Belum ada berkas CSV dipilih.';
      return;
    }

    try {
      const text = await file.text();
      const rows = parseRainfallCSV(text);
      state.parsedCsvRows = rows;
      const uniquePeriods = new Set(rows.map((r) => r.periode)).size;
      statusEl.innerHTML = `<strong style="color:#166534">Siap upsert:</strong> ${rows.length} baris valid (${uniquePeriods} periode) dari <em>${file.name}</em>.`;
      uploadBtn.disabled = false;
    } catch (err) {
      statusEl.innerHTML = `<strong style="color:#b91c1c">Format tidak valid:</strong> ${err.message}`;
    }
  });

  document.getElementById('btnUploadCsv').addEventListener('click', async () => {
    if (!state.parsedCsvRows || state.parsedCsvRows.length === 0) return;
    try {
      const res = await upsertCurahHujan(state.parsedCsvRows);
      const rainRes = await fetchCurahHujan();
      state.rainfallRecords = rainRes.records;
      state.sources.curahHujan = rainRes.source;

      rebuildRainfallAndPeriods();
      updateStatusBadges();
      recomputeAndRender();

      document.getElementById('inpCsvFile').value = '';
      document.getElementById('btnUploadCsv').disabled = true;
      document.getElementById('csvPreviewStatus').textContent = 'Data berhasil diproses.';
      showToast(
        `${res.count} baris curah hujan CHIRPS berhasil di-upsert (${res.persistedTo === 'supabase' ? 'Supabase' : 'Fallback Lokal'}).`
      );
    } catch (err) {
      showToast(err.message || 'Gagal mengunggah data CSV.', 'error');
    }
  });

  // Reset Local Demo Data
  document.getElementById('btnResetDemoData').addEventListener('click', async () => {
    resetLocalDemoData();
    mapRenderer.clearActiveRoute();
    await loadAllData();
    showToast('Data demo lokal telah direset ke kondisi simulasi awal.', 'warn');
  });
}

// ============================================================================
// QGIS / SHP SLOT CONTROLLER
// ============================================================================
function syncQgisSlotMetaFromLoadedData(onlyKey = null) {
  const counts = {
    kecamatan: state.kecamatanGeoJSON?.features?.length || 0,
    kebun: state.kebunGeoJSON?.features?.length || 0,
    jalan: state.jalanGeoJSON?.features?.length || 0,
    pengepul: state.pengepulRecords?.length || 0,
    layerTambahan: state.customOverlayGeoJSON?.features?.length || 0,
  };

  QGIS_SLOT_DEFS.forEach((slot) => {
    if (onlyKey && slot.key !== onlyKey) return;
    const src = state.sources[slot.key];
    if (src === 'geojson') {
      state.qgisSlotMeta[slot.key] = {
        status: 'file',
        fileName: slot.filePath,
        count: counts[slot.key],
        error: '',
      };
    } else if (src === 'supabase') {
      state.qgisSlotMeta[slot.key] = {
        status: 'file',
        fileName: 'Supabase PostGIS',
        count: counts[slot.key],
        error: '',
      };
    } else if (src !== 'upload') {
      state.qgisSlotMeta[slot.key] = {
        status: 'empty',
        fileName: '',
        count: 0,
        error: '',
      };
    }
  });
}

function renderQgisSlots() {
  const container = document.getElementById('qgisSlotsContainer');
  if (!container) return;

  const hasAnyUpload = Object.values(state.qgisSlotMeta).some((m) => m.status === 'uploaded');
  const resetAllBtn = document.getElementById('btnResetAllQgisSlots');
  if (resetAllBtn) {
    resetAllBtn.classList.toggle('hidden', !hasAnyUpload);
  }

  container.innerHTML = '';

  QGIS_SLOT_DEFS.forEach((slot) => {
    const meta = state.qgisSlotMeta[slot.key] || { status: 'empty', fileName: '', count: 0, error: '' };
    const card = document.createElement('div');
    const isLoaded = meta.status === 'uploaded' || meta.status === 'file';
    card.className = `qgis-slot-card ${
      meta.status === 'error'
        ? 'is-error'
        : meta.status === 'loading'
        ? 'is-loading'
        : isLoaded
        ? 'is-loaded'
        : 'is-empty'
    }`;

    let statusText = 'Slot kosong (pakai simulasi)';
    if (slot.key === 'layerTambahan' && meta.status === 'empty') {
      statusText = 'Slot kosong (opsional)';
    } else if (meta.status === 'loading') {
      statusText = 'Memproses berkas QGIS...';
    } else if (meta.status === 'uploaded') {
      statusText = `Terisi: ${meta.count} fitur (${meta.fileName})`;
    } else if (meta.status === 'file') {
      statusText = `Aktif: ${meta.count} fitur dari ${meta.fileName}`;
    } else if (meta.status === 'error') {
      statusText = `Gagal: ${meta.error}`;
    }

    const head = document.createElement('div');
    head.className = 'qgis-slot-head';
    const title = document.createElement('span');
    title.className = 'qgis-slot-title';
    title.textContent = slot.label;
    const geom = document.createElement('span');
    geom.className = 'qgis-slot-geom';
    geom.textContent = slot.geometryLabel;
    head.append(title, geom);

    const pathEl = document.createElement('div');
    pathEl.className = 'qgis-slot-path';
    pathEl.textContent = slot.filePath;

    const statusEl = document.createElement('div');
    statusEl.className = 'qgis-slot-status';
    statusEl.textContent = statusText;

    const actions = document.createElement('div');
    actions.className = 'qgis-slot-actions';

    const inputId = `inpQgisSlot_${slot.key}`;
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.id = inputId;
    fileInput.className = 'sr-only';
    fileInput.tabIndex = -1;
    fileInput.accept = '.zip,.geojson,.json,.shp';
    fileInput.setAttribute('aria-label', `Pilih berkas QGIS untuk ${slot.label}`);
    fileInput.addEventListener('change', async (e) => {
      const pickedFile = e.target.files?.[0];
      e.target.value = '';
      if (!pickedFile) return;
      await handleQgisSlotUpload(slot.key, pickedFile);
    });

    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.className = 'qgis-pick-btn';
    pickBtn.disabled = meta.status === 'loading';
    pickBtn.textContent = isLoaded ? 'Ganti SHP / GeoJSON' : 'Isi SHP (.zip) / GeoJSON';
    pickBtn.addEventListener('click', () => fileInput.click());

    actions.append(fileInput, pickBtn);

    if (meta.status === 'uploaded' || meta.status === 'error') {
      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'qgis-clear-btn';
      clearBtn.textContent = 'Kosongkan';
      clearBtn.addEventListener('click', () => resetSingleQgisSlot(slot.key));
      actions.append(clearBtn);
    }

    card.append(head, pathEl, statusEl, actions);
    container.appendChild(card);
  });
}

async function handleQgisSlotUpload(slotKey, file) {
  state.qgisSlotMeta[slotKey] = {
    status: 'loading',
    fileName: file.name,
    count: 0,
    error: '',
  };
  renderQgisSlots();

  try {
    const result = await parseQgisSlotFile(slotKey, file);

    if (slotKey === 'kecamatan') {
      state.kecamatanGeoJSON = result.data;
      state.sources.kecamatan = 'upload';
    } else if (slotKey === 'kebun') {
      state.kebunGeoJSON = result.data;
      state.sources.kebun = 'upload';
      populateKebunRouteDropdown();
    } else if (slotKey === 'jalan') {
      state.jalanGeoJSON = result.data;
      state.sources.jalan = 'upload';
    } else if (slotKey === 'pengepul') {
      state.pengepulRecords = result.data;
      state.sources.pengepul = 'upload';
    } else if (slotKey === 'layerTambahan') {
      state.customOverlayGeoJSON = result.data;
      state.sources.layerTambahan = 'upload';
      const chkCustom = document.getElementById('chkLayerCustom');
      if (chkCustom) {
        chkCustom.checked = true;
        mapRenderer.setOverlayVisibility('customOverlay', true);
      }
    }

    state.qgisSlotMeta[slotKey] = {
      status: 'uploaded',
      fileName: result.fileName,
      count: result.featureCount,
      error: '',
    };

    updateStatusBadges();
    renderQgisSlots();
    recomputeAndRender();

    const slotLabel = QGIS_SLOT_DEFS.find((s) => s.key === slotKey)?.label || slotKey;
    showToast(`Slot ${slotLabel} terisi (${result.featureCount} fitur dari ${result.fileName}).`);
  } catch (err) {
    state.qgisSlotMeta[slotKey] = {
      status: 'error',
      fileName: file.name,
      count: 0,
      error: err?.message || 'Berkas gagal dibaca.',
    };
    renderQgisSlots();
    showToast(err?.message || 'Gagal memuat berkas QGIS.', 'error');
  }
}

async function resetSingleQgisSlot(slotKey) {
  const [spatialRes, pengepulRes] = await Promise.all([loadSpatialLayers(), fetchPengepul()]);
  if (slotKey === 'kecamatan') {
    state.kecamatanGeoJSON = spatialRes.kecamatan;
    state.sources.kecamatan = spatialRes.sources.kecamatan;
  } else if (slotKey === 'kebun') {
    state.kebunGeoJSON = spatialRes.kebun;
    state.sources.kebun = spatialRes.sources.kebun;
    populateKebunRouteDropdown();
  } else if (slotKey === 'jalan') {
    state.jalanGeoJSON = spatialRes.jalan;
    state.sources.jalan = spatialRes.sources.jalan;
  } else if (slotKey === 'pengepul') {
    state.pengepulRecords = pengepulRes.records;
    state.sources.pengepul = pengepulRes.source;
  } else if (slotKey === 'layerTambahan') {
    state.customOverlayGeoJSON = spatialRes.layerTambahan || { type: 'FeatureCollection', features: [] };
    state.sources.layerTambahan = spatialRes.sources.layerTambahan || 'kosong';
  }

  syncQgisSlotMetaFromLoadedData(slotKey);
  updateStatusBadges();
  renderQgisSlots();
  recomputeAndRender();

  const slotLabel = QGIS_SLOT_DEFS.find((s) => s.key === slotKey)?.label || slotKey;
  showToast(`Slot ${slotLabel} dikosongkan ke sumber bawaan.`, 'warn');
}

// ============================================================================
// TOAST NOTIFICATION HELPER
// ============================================================================
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type === 'warn' ? 'warn' : type === 'error' ? 'error' : ''}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.25s ease';
    setTimeout(() => toast.remove(), 260);
  }, 3600);
}

// Start Application
window.addEventListener('DOMContentLoaded', bootstrap);
