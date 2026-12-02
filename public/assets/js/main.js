import {
  CHIRPS_PERIODS,
  DEFAULT_ANALYSIS_PARAMS,
  DEFAULT_WEIGHTS,
  KECAMATAN_LIST,
  MAP_PRODUCTS,
} from './config.js';
import {
  fetchBootstrapData,
  createPengepul,
  updatePengepul,
  deletePengepul,
  upsertCurahHujanRows,
  resetDemoDataOnServer,
} from './apiClient.js';
import {
  buildRainfallLookup,
  computeWeightedOverlay,
  getChartSeriesData,
  analyzeKebunAccessibility,
  generatePengepulBuffers,
  computeDSSPriorities,
} from './analysis.js';
import { MapRenderer } from './mapRenderer.js';
import { RainfallChartManager } from './chartManager.js';

const state = {
  kecamatanGeoJSON: null,
  kebunGeoJSON: null,
  jalanGeoJSON: null,
  pengepulRecords: [],
  rainfallRecords: [],
  isRealSpatial: false,

  activeProduct: 'P1',
  weights: { ...DEFAULT_WEIGHTS },
  bufferInnerKm: DEFAULT_ANALYSIS_PARAMS.bufferInnerKm,
  bufferOuterKm: DEFAULT_ANALYSIS_PARAMS.bufferOuterKm,

  periods: [...CHIRPS_PERIODS],
  activePeriodIdx: CHIRPS_PERIODS.length - 1,
  isPlaying: false,
  animIntervalId: null,
  animSpeedMs: 1100,

  rainfallLookup: null,
  suitabilityMap: new Map(),
  kebunAnalysis: null,
  buffers: null,
  dssPriorities: null,
  selectedKecamatan: null,
  isPickingPengepulCoord: false,
};

let mapRenderer = null;
let chartManager = null;

async function bootstrap() {
  initSelectOptions();
  initResponsiveSidebar();

  mapRenderer = new MapRenderer('map', {
    onMouseMove: (lat, lng) => {
      const el = document.getElementById('coordReadout');
      if (el) el.textContent = `WGS 84 · ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    },
    onSelectKecamatan: (nama) => handleSelectKecamatan(nama),
    onSelectKebun: (kebun) => handleSelectKebun(kebun),
    onSelectPengepul: (pg) => handleSelectPengepul(pg),
    onMapClick: (lat, lng) => {
      if (!state.isPickingPengepulCoord) return;
      document.getElementById('inpPgLat').value = lat.toFixed(5);
      document.getElementById('inpPgLng').value = lng.toFixed(5);
      setPickCoordMode(false);
      showToast(`Koordinat dipilih: ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
    },
  });

  chartManager = new RainfallChartManager('rainfallChart');
  bindEvents();

  await loadAllData();
}

async function loadAllData() {
  const errBanner = document.getElementById('dataLoadErrorBanner');
  if (errBanner) errBanner.classList.add('hidden');

  try {
    const res = await fetchBootstrapData();

    state.kecamatanGeoJSON = res.data.kecamatan;
    state.kebunGeoJSON = res.data.kebun;
    state.jalanGeoJSON = res.data.jalan;
    state.pengepulRecords = res.data.pengepul || [];
    state.rainfallRecords = res.data.rainfall || [];

    const src = res.sources || {};
    state.isRealSpatial =
      src.kecamatan === 'geojson' ||
      src.kebun === 'geojson' ||
      src.jalan === 'geojson' ||
      src.pengepul === 'supabase' ||
      src.curahHujan === 'supabase';

    rebuildPeriods();
    updateDataStatusBadge();
    recomputeAndRender();
    renderDefaultInspector();
  } catch (err) {
    if (errBanner) {
      const txt = document.getElementById('dataLoadErrorText');
      if (txt) txt.textContent = err?.message || 'Data spasial gagal dimuat.';
      errBanner.classList.remove('hidden');
    }
    const box = document.getElementById('inspectorContent');
    if (box) {
      box.innerHTML = `<p class="helper-text">Data gagal dimuat. Klik Muat Ulang untuk mencoba lagi.</p>`;
    }
    showToast('Gagal memuat data aplikasi.', 'error');
  }
}

function initSelectOptions() {
  const chartSel = document.getElementById('selChartKecamatan');
  const demoSel = document.getElementById('inpNewKecamatan');
  const pgKecSel = document.getElementById('inpPgKecamatan');

  KECAMATAN_LIST.forEach((k) => {
    const opt1 = document.createElement('option');
    opt1.value = k.nama;
    opt1.textContent = `Kec. ${k.nama}`;
    chartSel.appendChild(opt1);

    const opt2 = document.createElement('option');
    opt2.value = k.nama;
    opt2.textContent = `Kec. ${k.nama}`;
    demoSel.appendChild(opt2);

    if (pgKecSel) {
      const opt3 = document.createElement('option');
      opt3.value = k.nama;
      opt3.textContent = `Kec. ${k.nama}`;
      pgKecSel.appendChild(opt3);
    }
  });
}

function getNextMonthYM(ym) {
  const [yStr, mStr] = String(ym || '2026-11').split('-');
  let y = Number(yStr) || 2026;
  let m = (Number(mStr) || 11) + 1;
  if (m > 12) {
    m = 1;
    y += 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

function rebuildPeriods(selectPeriod = null) {
  state.rainfallLookup = buildRainfallLookup(state.rainfallRecords);
  state.periods = state.rainfallLookup.periods.length > 0 ? state.rainfallLookup.periods : [...CHIRPS_PERIODS];

  const slider = document.getElementById('rngTimeSlider');
  slider.max = String(Math.max(0, state.periods.length - 1));

  if (selectPeriod) {
    const idx = state.periods.indexOf(selectPeriod);
    if (idx >= 0) state.activePeriodIdx = idx;
  } else if (state.activePeriodIdx >= state.periods.length) {
    state.activePeriodIdx = state.periods.length - 1;
  }

  slider.value = String(state.activePeriodIdx);
  updatePeriodLabel();

  const latest = state.periods[state.periods.length - 1];
  const periodInput = document.getElementById('inpNewPeriod');
  if (periodInput) periodInput.value = getNextMonthYM(latest);
}

function getActivePeriod() {
  return state.periods[state.activePeriodIdx] || CHIRPS_PERIODS[CHIRPS_PERIODS.length - 1];
}

function getSourceLabel() {
  return state.isRealSpatial ? 'GeoJSON / Data Asli' : 'CHIRPS & Spasial (SIMULASI)';
}

function recomputeAndRender() {
  if (!state.kecamatanGeoJSON) return;
  const activePeriod = getActivePeriod();

  state.suitabilityMap = computeWeightedOverlay(
    state.kecamatanGeoJSON,
    state.rainfallLookup,
    state.weights,
    activePeriod,
    'selected'
  );

  state.kebunAnalysis = analyzeKebunAccessibility(
    state.kebunGeoJSON,
    state.pengepulRecords,
    state.bufferInnerKm,
    state.bufferOuterKm
  );

  state.buffers = generatePengepulBuffers(
    state.pengepulRecords,
    state.bufferInnerKm,
    state.bufferOuterKm
  );

  state.dssPriorities = computeDSSPriorities(
    state.suitabilityMap,
    state.kebunAnalysis.byKecamatan,
    state.pengepulRecords
  );

  const periodRangeText = `${state.periods[0]} s.d. ${state.periods[state.periods.length - 1]}`;

  mapRenderer.renderAll({
    activeProduct: state.activeProduct,
    activePeriod,
    periodRangeText,
    sourceLabel: getSourceLabel(),
    kecamatanGeoJSON: state.kecamatanGeoJSON,
    jalanGeoJSON: state.jalanGeoJSON,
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

  updateProductBanner();
  updateChart();
  renderTopPriorities();

  document.getElementById('countKebunBadge').textContent = String(state.kebunAnalysis.items.length);
  document.getElementById('countPengepulBadge').textContent = String(state.pengepulRecords.length);

  if (state.selectedKecamatan) {
    renderKecamatanInspector(state.selectedKecamatan);
  }
}

function updateDataStatusBadge() {
  const badge = document.getElementById('badgeDataStatus');
  if (!badge) return;
  badge.className = `status-pill ${state.isRealSpatial ? 'is-real' : 'is-sim'}`;
  badge.innerHTML = `<i class="dot" aria-hidden="true"></i> ${state.isRealSpatial ? 'DATA: ASLI' : 'DATA: SIMULASI'}`;
}

function updateProductBanner() {
  const prod = MAP_PRODUCTS[state.activeProduct] || MAP_PRODUCTS.P1;
  document.getElementById('bannerProdCode').textContent = prod.code;
  document.getElementById('bannerProdTitle').textContent = prod.name;
  document.getElementById('bannerProdMeta').textContent =
    `Satuan: ${prod.unit} · Periode: ${getActivePeriod()} · ${state.isRealSpatial ? 'Data Asli' : 'SIMULASI'}`;
}

function formatPeriodIndonesian(ym) {
  const [y, m] = String(ym || '').split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const idx = Math.max(0, Number(m) - 1);
  return `${ym} · ${names[idx] || m} ${y || ''}`;
}

function updatePeriodLabel() {
  document.getElementById('lblActivePeriod').textContent = formatPeriodIndonesian(getActivePeriod());
}

function updateChart() {
  const series = getChartSeriesData(state.rainfallLookup, state.selectedKecamatan);
  chartManager.renderOrUpdate({
    ...series,
    selectedKecamatanName: state.selectedKecamatan,
    activePeriod: getActivePeriod(),
  });
}

function renderDefaultInspector() {
  const badge = document.getElementById('inspectorBadge');
  const box = document.getElementById('inspectorContent');
  if (!box) return;

  let s1s2 = 0;
  state.suitabilityMap.forEach((s) => {
    if (s.kelas_kesesuaian === 'S1' || s.kelas_kesesuaian === 'S2') s1s2 += 1;
  });
  const summary = state.kebunAnalysis?.summary || { avgDistKm: 0, coveragePct: 0, blankspotCount: 0 };

  badge.textContent = 'Kabupaten';
  box.innerHTML = `
    <div class="insp-grid">
      <div class="insp-stat"><span>Lahan S1/S2</span><strong>${s1s2} / 11 Kec.</strong></div>
      <div class="insp-stat"><span>Cakupan Buffer</span><strong>${summary.coveragePct}%</strong></div>
      <div class="insp-stat"><span>Rerata Jarak</span><strong>${summary.avgDistKm} km</strong></div>
      <div class="insp-stat"><span>Sentra Blankspot</span><strong>${summary.blankspotCount} kebun</strong></div>
    </div>
    <p class="helper-text" style="margin:0">
      Klik kecamatan, kebun, atau pengepul di peta untuk melihat detail dan rekomendasi DSS.
    </p>
  `;
}

function renderTopPriorities() {
  const el = document.getElementById('topPriorityList');
  if (!el || !state.dssPriorities) return;

  const topItems = (state.dssPriorities.rankedList || []).slice(0, 4);
  if (topItems.length === 0) {
    el.innerHTML = `<p class="helper-text">Belum ada data prioritas kecamatan.</p>`;
    return;
  }

  el.innerHTML = topItems
    .map(
      (item) => `
      <button type="button" class="priority-row" data-kec="${item.nama_kecamatan}">
        <span>
          <strong>${item.nama_kecamatan}</strong>
          <small>Lahan ${item.kelas_kesesuaian} · Jarak ${item.avg_jarak_km} km</small>
        </span>
        <span class="dss-tier-tag"><i class="dss-tier-dot" style="background:${item.color}" aria-hidden="true"></i>${item.tier.split(' ')[0]} ${item.tier.split(' ')[1]}</span>
      </button>
    `
    )
    .join('');

  el.querySelectorAll('.priority-row').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kec = btn.getAttribute('data-kec');
      handleSelectKecamatan(kec);
      mapRenderer.flyToKecamatan(kec);
    });
  });
}

function switchTab(targetId) {
  document.querySelectorAll('.tab-btn').forEach((b) => {
    const active = b.getAttribute('data-tab') === targetId;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('active', p.id === targetId);
  });
}

function handleSelectKecamatan(nama) {
  state.selectedKecamatan = nama;
  const sel = document.getElementById('selChartKecamatan');
  if (sel) sel.value = nama;

  switchTab('tabDss');
  renderKecamatanInspector(nama);
  recomputeAndRender();
}

function renderKecamatanInspector(nama) {
  const kKey = nama.toLowerCase();
  const suit = state.suitabilityMap.get(kKey);
  const acc = state.kebunAnalysis.byKecamatan.get(kKey);
  const dss = state.dssPriorities.priorityMap.get(kKey);
  const badge = document.getElementById('inspectorBadge');
  const box = document.getElementById('inspectorContent');
  if (!suit || !box) return;

  badge.textContent = 'Kecamatan';
  box.innerHTML = `
    <h3 class="insp-title">Kecamatan ${suit.nama_kecamatan}</h3>
    <p class="insp-sub">Luas Kakao: ${suit.luas_kakao_ha.toLocaleString('id-ID')} ha · Produksi: ${suit.produksi_ton.toLocaleString('id-ID')} t/thn</p>
    <div class="insp-grid">
      <div class="insp-stat">
        <span>Kesesuaian (P2)</span>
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
            <strong>PUPR:</strong> ${dss.rekomendasi.pupr}
          </div>`
        : ''
    }
  `;
}

function handleSelectKebun(kebun) {
  state.selectedKecamatan = kebun.kecamatan;
  const sel = document.getElementById('selChartKecamatan');
  if (sel) sel.value = kebun.kecamatan;
  switchTab('tabDss');
  updateChart();

  document.getElementById('inspectorBadge').textContent = 'Sentra Kebun';
  document.getElementById('inspectorContent').innerHTML = `
    <h3 class="insp-title">${kebun.nama}</h3>
    <p class="insp-sub">Desa ${kebun.desa}, Kec. ${kebun.kecamatan} · ${kebun.poktan}</p>
    <div class="insp-grid">
      <div class="insp-stat"><span>Luas / Produksi</span><strong>${kebun.luas_ha} ha · ${kebun.produksi_ton} t</strong></div>
      <div class="insp-stat"><span>Status Buffer</span><strong>${kebun.inBufferOuter ? 'Terlayani' : 'Blankspot'}</strong></div>
      <div class="insp-stat"><span>Pengepul Terdekat</span><strong style="font-family:var(--font-sans);font-size:11.5px">${kebun.nearestPengepul?.nama || '-'}</strong></div>
      <div class="insp-stat"><span>Est. Jarak Jalan</span><strong>${kebun.estRoadKm} km</strong></div>
    </div>
  `;
}

function handleSelectPengepul(pg) {
  state.selectedKecamatan = pg.kecamatan;
  const sel = document.getElementById('selChartKecamatan');
  if (sel) sel.value = pg.kecamatan;
  switchTab('tabDss');
  updateChart();

  const served = state.kebunAnalysis.items.filter((k) => k.nearestPengepul?.id === pg.id);
  document.getElementById('inspectorBadge').textContent = pg.jenis || 'Pengepul';
  document.getElementById('inspectorContent').innerHTML = `
    <h3 class="insp-title">${pg.nama}</h3>
    <p class="insp-sub">${pg.alamat} · Kec. ${pg.kecamatan}</p>
    <div class="insp-grid">
      <div class="insp-stat"><span>Kapasitas</span><strong>${pg.kapasitas_ton_bln} ton/bln</strong></div>
      <div class="insp-stat"><span>Harga Indikatif</span><strong>Rp ${Number(pg.harga_per_kg || 0).toLocaleString('id-ID')}/kg</strong></div>
      <div class="insp-stat"><span>Sentra Terdekat</span><strong>${served.length} kebun</strong></div>
      <div class="insp-stat"><span>Koordinat</span><strong>${pg.lat.toFixed(3)}, ${pg.lng.toFixed(3)}</strong></div>
    </div>
    <div class="insp-actions">
      <button type="button" id="btnEditSelectedPengepul" class="btn-secondary">Ubah Data</button>
      <button type="button" id="btnDeleteSelectedPengepul" class="btn-danger-ghost">Hapus</button>
    </div>
  `;

  document.getElementById('btnEditSelectedPengepul')?.addEventListener('click', () => {
    startEditPengepul(pg);
  });

  document.getElementById('btnDeleteSelectedPengepul')?.addEventListener('click', async () => {
    if (!window.confirm(`Hapus titik pengepul "${pg.nama}"?`)) return;
    try {
      const res = await deletePengepul(pg.id);
      state.pengepulRecords = state.pengepulRecords.filter((item) => String(item.id) !== String(pg.id));
      if (document.getElementById('inpPgId')?.value === String(pg.id)) {
        resetPengepulForm();
      }
      recomputeAndRender();
      renderDefaultInspector();
      showToast(
        `Pengepul "${pg.nama}" dihapus (${res.persistedTo === 'supabase' ? 'Supabase' : 'PHP Lokal'}).`
      );
    } catch (err) {
      showToast(err?.message || 'Gagal menghapus titik pengepul.', 'error');
    }
  });
}

function setPickCoordMode(active) {
  state.isPickingPengepulCoord = active;
  const btn = document.getElementById('btnPickPgCoord');
  const mapEl = document.getElementById('map');
  if (btn) {
    btn.textContent = active ? 'Klik Lokasi di Peta... (Batal)' : 'Pilih Koordinat di Peta';
  }
  if (mapEl) {
    mapEl.style.cursor = active ? 'crosshair' : '';
  }
}

function startEditPengepul(pg) {
  switchTab('tabDemo');
  document.getElementById('inpPgId').value = String(pg.id);
  document.getElementById('inpPgNama').value = pg.nama || '';
  document.getElementById('inpPgJenis').value = pg.jenis || 'Koperasi';
  document.getElementById('inpPgKecamatan').value = pg.kecamatan || KECAMATAN_LIST[0].nama;
  document.getElementById('inpPgAlamat').value = pg.alamat || '';
  document.getElementById('inpPgKapasitas').value = pg.kapasitas_ton_bln ?? 25;
  document.getElementById('inpPgHarga').value = pg.harga_per_kg ?? 51500;
  document.getElementById('inpPgKontak').value = pg.kontak || '';
  document.getElementById('inpPgLat').value = Number(pg.lat).toFixed(5);
  document.getElementById('inpPgLng').value = Number(pg.lng).toFixed(5);

  document.getElementById('pgFormModeBadge').textContent = 'Mode Ubah';
  document.getElementById('btnSubmitPengepul').textContent = 'Simpan Perubahan';
  document.getElementById('btnCancelEditPengepul').classList.remove('hidden');
  document.getElementById('inpPgNama').focus();
}

function resetPengepulForm() {
  const form = document.getElementById('formPengepul');
  if (form) form.reset();
  document.getElementById('inpPgId').value = '';
  document.getElementById('inpPgKapasitas').value = '25';
  document.getElementById('inpPgHarga').value = '51500';
  document.getElementById('inpPgLat').value = '-5.4015';
  document.getElementById('inpPgLng').value = '105.0842';
  document.getElementById('pgFormModeBadge').textContent = 'Tambah Baru';
  document.getElementById('btnSubmitPengepul').textContent = 'Tambah Pengepul';
  document.getElementById('btnCancelEditPengepul').classList.add('hidden');
  setPickCoordMode(false);
}

function setActiveProduct(code) {
  state.activeProduct = code;

  document.querySelectorAll('#productSelector .product-card').forEach((card) => {
    const match = card.getAttribute('data-product') === code;
    card.classList.toggle('active', match);
    const radio = card.querySelector('input[type="radio"]');
    if (radio) radio.checked = match;
  });

  const showBuffer = code === 'P4';
  document.getElementById('chkLayerBuffer').checked = showBuffer;
  mapRenderer.setOverlayVisibility('buffer', showBuffer);

  recomputeAndRender();
}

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

  if (state.activeProduct === 'P1' || state.activeProduct === 'P4') {
    setActiveProduct('P5');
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

function syncSidebarState() {
  const sidebar = document.getElementById('mainSidebar');
  const btn = document.getElementById('btnToggleSidebar');
  const backdrop = document.getElementById('mobileDrawerBackdrop');
  const isOpen = sidebar && !sidebar.classList.contains('collapsed');

  if (btn) btn.setAttribute('aria-expanded', String(Boolean(isOpen)));
  if (backdrop) backdrop.classList.toggle('hidden', !(window.innerWidth <= 860 && isOpen));
}

function initResponsiveSidebar() {
  if (window.innerWidth <= 860) {
    document.getElementById('mainSidebar')?.classList.add('collapsed');
  }
  syncSidebarState();
}

function bindEvents() {
  document.getElementById('btnToggleSidebar').addEventListener('click', () => {
    document.getElementById('mainSidebar').classList.toggle('collapsed');
    syncSidebarState();
    mapRenderer.invalidateSize();
  });

  document.getElementById('mobileDrawerBackdrop').addEventListener('click', () => {
    document.getElementById('mainSidebar').classList.add('collapsed');
    syncSidebarState();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && window.innerWidth <= 860) {
      const sidebar = document.getElementById('mainSidebar');
      if (sidebar && !sidebar.classList.contains('collapsed')) {
        sidebar.classList.add('collapsed');
        syncSidebarState();
      }
    }
  });

  document.getElementById('btnResetMapView').addEventListener('click', () => mapRenderer.resetView());
  document.getElementById('btnRetryLoadData').addEventListener('click', () => loadAllData());

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
  });

  document.querySelectorAll('#productSelector .product-card').forEach((card) => {
    card.addEventListener('click', () => setActiveProduct(card.getAttribute('data-product')));
  });

  document.querySelectorAll('#basemapSelector .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#basemapSelector .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      mapRenderer.setBasemap(btn.getAttribute('data-basemap'));
    });
  });

  [
    ['chkLayerKecamatan', 'kecamatan'],
    ['chkLayerJalan', 'jalan'],
    ['chkLayerKebun', 'kebun'],
    ['chkLayerPengepul', 'pengepul'],
    ['chkLayerBuffer', 'buffer'],
  ].forEach(([id, key]) => {
    document.getElementById(id).addEventListener('change', (e) => {
      mapRenderer.setOverlayVisibility(key, e.target.checked);
    });
  });

  document.getElementById('selChartKecamatan').addEventListener('change', (e) => {
    const val = e.target.value;
    state.selectedKecamatan = val || null;
    if (val) {
      renderKecamatanInspector(val);
      mapRenderer.flyToKecamatan(val);
    } else {
      renderDefaultInspector();
    }
    recomputeAndRender();
  });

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
    } else {
      state.animSpeedMs = 1100;
      e.target.textContent = '1x';
    }
    if (state.isPlaying) {
      stopAnimation();
      startAnimation();
    }
  });

  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('inpNewRain').value = btn.getAttribute('data-rain');
    });
  });

  // CRUD Titik Pengepul: Tambah & Ubah -> dikirim ke PHP ApiController -> Supabase / Storage Lokal
  document.getElementById('btnPickPgCoord')?.addEventListener('click', () => {
    setPickCoordMode(!state.isPickingPengepulCoord);
    if (state.isPickingPengepulCoord) {
      showToast('Klik titik lokasi pengepul pada peta.');
    }
  });

  document.getElementById('btnCancelEditPengepul')?.addEventListener('click', () => {
    resetPengepulForm();
  });

  document.getElementById('formPengepul')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('inpPgId').value.trim();
    const payload = {
      id,
      nama: document.getElementById('inpPgNama').value.trim(),
      jenis: document.getElementById('inpPgJenis').value,
      kecamatan: document.getElementById('inpPgKecamatan').value,
      alamat: document.getElementById('inpPgAlamat').value.trim() || 'Kabupaten Pesawaran',
      kapasitas_ton_bln: Number(document.getElementById('inpPgKapasitas').value),
      harga_per_kg: Number(document.getElementById('inpPgHarga').value),
      kontak: document.getElementById('inpPgKontak').value.trim() || '-',
      lat: Number(document.getElementById('inpPgLat').value),
      lng: Number(document.getElementById('inpPgLng').value),
    };

    try {
      if (id) {
        const res = await updatePengepul(payload);
        const idx = state.pengepulRecords.findIndex((item) => String(item.id) === String(id));
        if (idx >= 0) {
          state.pengepulRecords[idx] = res.record;
        }
        recomputeAndRender();
        handleSelectPengepul(res.record);
        resetPengepulForm();
        showToast(
          `Pengepul "${res.record.nama}" diperbarui (${res.persistedTo === 'supabase' ? 'Supabase' : 'PHP Lokal'}).`
        );
      } else {
        const res = await createPengepul(payload);
        state.pengepulRecords.push(res.record);
        recomputeAndRender();
        handleSelectPengepul(res.record);
        resetPengepulForm();
        showToast(
          `Pengepul "${res.record.nama}" ditambahkan (${res.persistedTo === 'supabase' ? 'Supabase' : 'PHP Lokal'}).`
        );
      }
    } catch (err) {
      showToast(err?.message || 'Gagal menyimpan data pengepul.', 'error');
    }
  });

  // Live Demo: Input 1 Periode Baru -> dikirim ke PHP ApiController -> Supabase / Storage Lokal
  document.getElementById('formAddPeriod').addEventListener('submit', async (e) => {
    e.preventDefault();
    const periode = document.getElementById('inpNewPeriod').value.trim();
    const targetKec = document.getElementById('inpNewKecamatan').value;
    const rainVal = Number(document.getElementById('inpNewRain').value);

    if (!periode || Number.isNaN(rainVal)) {
      showToast('Periode dan nilai curah hujan wajib diisi.', 'warn');
      return;
    }

    const latestPeriod = state.periods[state.periods.length - 1];
    const rows = KECAMATAN_LIST.map((k) => {
      const isTarget = targetKec === 'ALL' || k.nama === targetKec;
      const fallbackPrev =
        state.rainfallLookup?.byKecPeriod.get(`${k.nama.toLowerCase()}|${latestPeriod}`) ?? 200;
      return {
        kode_kec: k.kode,
        nama_kecamatan: k.nama,
        periode,
        curah_hujan_mm: isTarget ? rainVal : Number(fallbackPrev.toFixed(1)),
        sumber: 'Input Demo Live',
      };
    });

    try {
      const res = await upsertCurahHujanRows(rows);
      state.rainfallRecords = res.rainfall || state.rainfallRecords;

      stopAnimation();
      rebuildPeriods(periode);
      setActiveProduct('P5');
      if (targetKec !== 'ALL') {
        state.selectedKecamatan = targetKec;
        document.getElementById('selChartKecamatan').value = targetKec;
        mapRenderer.flyToKecamatan(targetKec);
      }
      recomputeAndRender();

      showToast(
        `Periode ${periode} (${rainVal} mm/bln) ditambahkan (${res.persistedTo === 'supabase' ? 'Supabase' : 'PHP Lokal'}). Peta dinamis & grafik tren diperbarui.`
      );
    } catch (err) {
      showToast(err?.message || 'Gagal menyimpan periode baru.', 'error');
    }
  });

  document.getElementById('btnResetDemoData').addEventListener('click', async () => {
    try {
      stopAnimation();
      await resetDemoDataOnServer();
      state.selectedKecamatan = null;
      document.getElementById('selChartKecamatan').value = '';
      await loadAllData();
      showToast('Data demo lokal dikembalikan ke 20 periode awal.', 'warn');
    } catch (err) {
      showToast(err?.message || 'Gagal mereset data demo.', 'error');
    }
  });
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type === 'warn' ? 'warn' : type === 'error' ? 'error' : ''}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.22s ease';
    setTimeout(() => toast.remove(), 240);
  }, 3400);
}

window.addEventListener('DOMContentLoaded', bootstrap);
