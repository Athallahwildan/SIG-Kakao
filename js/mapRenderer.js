/**
 * mapRenderer.js
 * Pengelola Peta Interaktif Leaflet.js:
 * - 3 Basemap (CartoDB Positron, OpenStreetMap, Esri World Imagery Satelit)
 * - Rendering 5 Produk Peta Analitik (P1 - P5)
 * - Layer Overlays: Batas 11 Kecamatan, Sentra Kebun Kakao, Titik Pengepul, Jaringan Jalan, Buffer Turf.js, Rute OSRM
 * - Unsur Kartografis: Legenda Dinamis, Scale Bar Metrik, North Arrow (Panah Utara), Live Koordinat
 */

import { APP_INFO, COLOR_PALETTES, MAP_PRODUCTS } from './config.js';
import { classifyRainfall } from './analysis.js';

export class MapRenderer {
  constructor(containerId, callbacks = {}) {
    this.containerId = containerId;
    this.callbacks = callbacks;
    this.map = null;
    this.basemaps = {};
    this.activeBasemapKey = 'osm';

    // Layer groups
    this.layers = {
      kecamatan: null,
      kecamatanLabels: null,
      jalan: null,
      customOverlay: null,
      bufferOuter: null,
      bufferInner: null,
      spiderLines: null,
      activeRoute: null,
      kebun: null,
      pengepul: null,
    };

    // Visibility state
    this.visibility = {
      kecamatan: true,
      labels: true,
      jalan: true,
      customOverlay: true,
      kebun: true,
      pengepul: true,
      buffer: false,
      spiderLines: false,
    };

    this.kecamatanFeatureLayers = new Map();
    this.selectedKecamatanKey = null;
    this.pickerMode = false;
    this.pickerMarker = null;
    this.legendControl = null;
    this.legendCollapsed = false;

    this._initMap();
  }

  _initMap() {
    const L = window.L;
    this.map = L.map(this.containerId, {
      center: APP_INFO.center,
      zoom: APP_INFO.defaultZoom,
      minZoom: APP_INFO.minZoom,
      maxZoom: APP_INFO.maxZoom,
      zoomControl: false,
      preferCanvas: false,
    });

    // Panes untuk mengontrol urutan z-index kartografis secara presisi
    this.map.createPane('paneKecamatan');
    this.map.getPane('paneKecamatan').style.zIndex = 410;

    this.map.createPane('paneBuffer');
    this.map.getPane('paneBuffer').style.zIndex = 420;

    this.map.createPane('paneJalan');
    this.map.getPane('paneJalan').style.zIndex = 430;

    this.map.createPane('paneCustom');
    this.map.getPane('paneCustom').style.zIndex = 435;

    this.map.createPane('paneRoute');
    this.map.getPane('paneRoute').style.zIndex = 445;

    this.map.createPane('panePoints');
    this.map.getPane('panePoints').style.zIndex = 460;

    // 3 Basemaps
    this.basemaps = {
      positron: L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap &copy; CARTO',
        subdomains: 'abcd',
        maxZoom: 19,
      }),
      osm: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }),
      satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Tiles &copy; Esri &mdash; World Imagery',
        maxZoom: 18,
      }),
    };

    this.basemaps.osm.addTo(this.map);

    // Zoom Control kanan atas (di bawah north arrow)
    L.control.zoom({ position: 'topright' }).addTo(this.map);

    // Scale Bar Metrik kiri bawah
    L.control.scale({
      position: 'bottomleft',
      metric: true,
      imperial: false,
      maxWidth: 130,
    }).addTo(this.map);

    // North Arrow (Panah Utara Kartografis) kanan atas
    this._addNorthArrowControl();

    // Legenda Kartografis Dinamis kanan bawah
    this._addDynamicLegendControl();

    // Layer Groups (tambahkan ke peta sesuai status visibility awal)
    this.layers.kecamatan = L.layerGroup().addTo(this.map);
    this.layers.kecamatanLabels = L.layerGroup().addTo(this.map);
    this.layers.bufferOuter = L.layerGroup();
    this.layers.bufferInner = L.layerGroup();
    this.layers.jalan = L.layerGroup().addTo(this.map);
    this.layers.customOverlay = L.layerGroup().addTo(this.map);
    this.layers.spiderLines = L.layerGroup();
    this.layers.activeRoute = L.layerGroup().addTo(this.map);
    this.layers.kebun = L.layerGroup().addTo(this.map);
    this.layers.pengepul = L.layerGroup().addTo(this.map);

    // Live coordinates listener
    this.map.on('mousemove', (e) => {
      if (this.callbacks.onMouseMove) {
        this.callbacks.onMouseMove(e.latlng.lat, e.latlng.lng);
      }
    });

    // Click handler untuk mode Pilih Titik di Peta (Form Tambah Pengepul)
    this.map.on('click', (e) => {
      if (this.pickerMode) {
        const { lat, lng } = e.latlng;
        this._setPickerPreviewMarker(lat, lng);
        if (this.callbacks.onPickCoordinate) {
          this.callbacks.onPickCoordinate(lat, lng);
        }
      }
    });
  }

  _addNorthArrowControl() {
    const L = window.L;
    const NorthArrow = L.Control.extend({
      options: { position: 'topright' },
      onAdd() {
        const div = L.DomUtil.create('div', 'leaflet-control-north-arrow');
        div.title = 'Arah Utara Peta (WGS 84 / EPSG:4326)';
        div.innerHTML = `
          <svg viewBox="0 0 44 52" width="38" height="44" aria-label="Panah Utara">
            <text x="22" y="12" text-anchor="middle" font-size="11" font-weight="800" fill="#1B4332" font-family="Plus Jakarta Sans, sans-serif">U</text>
            <polygon points="22,15 31,42 22,35" fill="#1B4332"/>
            <polygon points="22,15 13,42 22,35" fill="#74C69D" stroke="#1B4332" stroke-width="1.2"/>
            <circle cx="22" cy="35" r="2.2" fill="#FFFFFF" stroke="#1B4332" stroke-width="1"/>
          </svg>
        `;
        return div;
      },
    });
    new NorthArrow().addTo(this.map);
  }

  _addDynamicLegendControl() {
    const L = window.L;
    const Legend = L.Control.extend({
      options: { position: 'bottomright' },
      onAdd() {
        const div = L.DomUtil.create('div', 'map-legend-card');
        div.id = 'dynamicMapLegend';
        L.DomEvent.disableClickPropagation(div);
        L.DomEvent.disableScrollPropagation(div);
        return div;
      },
    });
    this.legendControl = new Legend();
    this.legendControl.addTo(this.map);
  }

  setBasemap(key) {
    if (!this.basemaps[key] || key === this.activeBasemapKey) return;
    this.map.removeLayer(this.basemaps[this.activeBasemapKey]);
    this.basemaps[key].addTo(this.map);
    this.activeBasemapKey = key;
  }

  setOverlayVisibility(layerKey, visible) {
    this.visibility[layerKey] = visible;
    const map = this.map;

    const toggle = (grp, show) => {
      if (!grp) return;
      if (show && !map.hasLayer(grp)) grp.addTo(map);
      if (!show && map.hasLayer(grp)) map.removeLayer(grp);
    };

    if (layerKey === 'kecamatan') toggle(this.layers.kecamatan, visible);
    if (layerKey === 'labels') toggle(this.layers.kecamatanLabels, visible);
    if (layerKey === 'jalan') toggle(this.layers.jalan, visible);
    if (layerKey === 'customOverlay') toggle(this.layers.customOverlay, visible);
    if (layerKey === 'kebun') toggle(this.layers.kebun, visible);
    if (layerKey === 'pengepul') toggle(this.layers.pengepul, visible);
    if (layerKey === 'buffer') {
      toggle(this.layers.bufferOuter, visible);
      toggle(this.layers.bufferInner, visible);
    }
    if (layerKey === 'spiderLines') toggle(this.layers.spiderLines, visible);
  }

  setCoordinatePickerMode(enabled) {
    this.pickerMode = enabled;
    const container = this.map.getContainer();
    container.style.cursor = enabled ? 'crosshair' : '';
    if (!enabled && this.pickerMarker) {
      this.map.removeLayer(this.pickerMarker);
      this.pickerMarker = null;
    }
  }

  _setPickerPreviewMarker(lat, lng) {
    const L = window.L;
    if (this.pickerMarker) {
      this.pickerMarker.setLatLng([lat, lng]);
    } else {
      this.pickerMarker = L.circleMarker([lat, lng], {
        radius: 8,
        color: '#B45309',
        fillColor: '#F59E0B',
        fillOpacity: 0.9,
        weight: 2.5,
        pane: 'panePoints',
      }).addTo(this.map);
    }
  }

  /**
   * Render ulang seluruh peta sesuai produk aktif (P1 - P5) dan hasil analisis terbaru
   */
  renderAll({
    activeProduct,
    activePeriod,
    kecamatanGeoJSON,
    jalanGeoJSON,
    customOverlayGeoJSON,
    suitabilityMap,
    rainfallLookup,
    kebunAnalysis,
    pengepulRecords,
    buffers,
    dssPriorities,
    bufferInnerKm,
    bufferOuterKm,
    selectedKecamatan,
  }) {
    this.selectedKecamatanKey = selectedKecamatan ? selectedKecamatan.toLowerCase() : null;

    this._renderKecamatan(activeProduct, activePeriod, kecamatanGeoJSON, suitabilityMap, rainfallLookup, kebunAnalysis, dssPriorities);
    this._renderJalan(jalanGeoJSON);
    this._renderCustomOverlay(customOverlayGeoJSON);
    this._renderBuffers(buffers, activeProduct);
    this._renderSpiderLines(kebunAnalysis, activeProduct);
    this._renderKebun(kebunAnalysis, activeProduct);
    this._renderPengepul(pengepulRecords);
    this._updateLegend(activeProduct, activePeriod, bufferInnerKm, bufferOuterKm);
  }

  _escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  _renderCustomOverlay(customGeoJSON) {
    const L = window.L;
    this.layers.customOverlay.clearLayers();
    if (!customGeoJSON || !Array.isArray(customGeoJSON.features) || customGeoJSON.features.length === 0) {
      return;
    }

    const layer = L.geoJSON(customGeoJSON, {
      pane: 'paneCustom',
      style: () => ({
        color: '#0F766E',
        weight: 2,
        opacity: 0.9,
        fillColor: '#14B8A6',
        fillOpacity: 0.18,
        dashArray: '5, 4',
      }),
      pointToLayer: (feature, latlng) =>
        L.circleMarker(latlng, {
          radius: 6,
          color: '#FFFFFF',
          weight: 1.5,
          fillColor: '#0F766E',
          fillOpacity: 0.92,
          pane: 'paneCustom',
        }),
      onEachFeature: (feature, lyr) => {
        const props = feature.properties || {};
        const entries = Object.entries(props).slice(0, 8);
        const rowsHtml =
          entries.length > 0
            ? entries
                .map(
                  ([k, v]) =>
                    `<div class="tooltip-row"><span>${this._escapeHtml(k)}</span><strong>${this._escapeHtml(v ?? '-')}</strong></div>`
                )
                .join('')
            : '<div class="tooltip-row"><span>Atribut</span><strong>Tidak ada atribut</strong></div>';
        lyr.bindPopup(
          `<div class="custom-map-tooltip"><div class="tooltip-title">Layer Tambahan QGIS</div>${rowsHtml}</div>`,
          { maxWidth: 260 }
        );
      },
    });

    layer.addTo(this.layers.customOverlay);
  }

  _renderKecamatan(activeProduct, activePeriod, kecamatanGeoJSON, suitabilityMap, rainfallLookup, kebunAnalysis, dssPriorities) {
    const L = window.L;
    this.layers.kecamatan.clearLayers();
    this.layers.kecamatanLabels.clearLayers();
    this.kecamatanFeatureLayers.clear();

    const geoLayer = L.geoJSON(kecamatanGeoJSON, {
      pane: 'paneKecamatan',
      style: (feature) => this._styleKecamatan(feature, activeProduct, activePeriod, suitabilityMap, rainfallLookup, kebunAnalysis, dssPriorities),
      onEachFeature: (feature, layer) => {
        const props = feature.properties || {};
        const nama = props.nama_kecamatan || props.NAMOBJ || 'Kecamatan';
        const kKey = nama.toLowerCase();
        this.kecamatanFeatureLayers.set(kKey, layer);

        // Tooltip dinamis saat hover
        const tooltipHtml = this._buildKecamatanTooltip(nama, activeProduct, activePeriod, suitabilityMap, rainfallLookup, kebunAnalysis, dssPriorities);
        layer.bindTooltip(tooltipHtml, {
          sticky: true,
          direction: 'top',
          className: 'custom-map-tooltip',
          opacity: 0.97,
        });

        layer.on('mouseover', () => {
          layer.setStyle({ weight: 2.6, color: '#0F172A' });
          if (!L.Browser.ie && !L.Browser.opera && !L.Browser.edge) {
            layer.bringToFront();
          }
        });

        layer.on('mouseout', () => {
          geoLayer.resetStyle(layer);
        });

        layer.on('click', (e) => {
          if (this.pickerMode) return; // Biarkan event click map menangani picker
          L.DomEvent.stopPropagation(e);
          if (this.callbacks.onSelectKecamatan) {
            this.callbacks.onSelectKecamatan(nama, feature);
          }
        });

        // Label nama kecamatan di centroid visual
        const center = layer.getBounds().getCenter();
        const labelMarker = L.marker(center, {
          interactive: false,
          icon: L.divIcon({
            className: 'kecamatan-label-icon',
            html: `<span>${nama}</span>`,
            iconSize: [110, 18],
            iconAnchor: [55, 9],
          }),
        });
        this.layers.kecamatanLabels.addLayer(labelMarker);
      },
    });

    this.layers.kecamatan.addLayer(geoLayer);
  }

  _styleKecamatan(feature, activeProduct, activePeriod, suitabilityMap, rainfallLookup, kebunAnalysis, dssPriorities) {
    const nama = feature.properties?.nama_kecamatan || feature.properties?.NAMOBJ || '';
    const kKey = nama.toLowerCase();
    const isSelected = this.selectedKecamatanKey === kKey;

    let fillColor = '#E2E8F0';
    let fillOpacity = 0.68;

    if (activeProduct === 'P1') {
      const suit = suitabilityMap.get(kKey);
      fillColor = suit ? suit.warna_kesesuaian : '#CBD5E1';
      fillOpacity = 0.72;
    } else if (activeProduct === 'P2') {
      const rainVal = rainfallLookup.byKecPeriod.get(`${kKey}|${activePeriod}`) ?? 180;
      fillColor = classifyRainfall(rainVal).color;
      fillOpacity = 0.76;
    } else if (activeProduct === 'P3') {
      const acc = kebunAnalysis.byKecamatan.get(kKey);
      fillColor = acc ? acc.akses.color : '#CBD5E1';
      fillOpacity = 0.24; // Transparan halus agar rute & titik menonjol
    } else if (activeProduct === 'P4') {
      fillColor = '#F1F5F9';
      fillOpacity = 0.35; // Netral agar multi-ring buffer Turf.js sangat jelas
    } else if (activeProduct === 'P5') {
      const dss = dssPriorities.priorityMap.get(kKey);
      fillColor = dss ? dss.color : '#CBD5E1';
      fillOpacity = 0.72;
    }

    return {
      color: isSelected ? '#0F172A' : '#FFFFFF',
      weight: isSelected ? 3 : 1.4,
      fillColor,
      fillOpacity: isSelected ? Math.min(0.88, fillOpacity + 0.12) : fillOpacity,
    };
  }

  _buildKecamatanTooltip(nama, activeProduct, activePeriod, suitabilityMap, rainfallLookup, kebunAnalysis, dssPriorities) {
    const kKey = nama.toLowerCase();
    const suit = suitabilityMap.get(kKey);
    const rainVal = rainfallLookup.byKecPeriod.get(`${kKey}|${activePeriod}`) ?? 0;
    const acc = kebunAnalysis.byKecamatan.get(kKey);
    const dss = dssPriorities.priorityMap.get(kKey);

    if (activeProduct === 'P1' && suit) {
      return `
        <div class="tt-title">${nama}</div>
        <div class="tt-row"><span>Kesesuaian:</span> <strong>${suit.kelas_kesesuaian} (${suit.label_kesesuaian})</strong></div>
        <div class="tt-row"><span>Skor Overlay:</span> <strong>${suit.skor_total} / 4.00</strong></div>
        <div class="tt-row"><span>Lereng / Elevasi:</span> ${suit.lereng_persen}% · ${suit.elevasi_mdpl} mdpl</div>
        <div class="tt-row"><span>Hujan CHIRPS:</span> ${suit.hujan_digunakan_mm} mm/bln</div>
      `;
    }
    if (activeProduct === 'P2') {
      const cls = classifyRainfall(rainVal);
      return `
        <div class="tt-title">${nama}</div>
        <div class="tt-row"><span>Periode:</span> <strong>${activePeriod}</strong></div>
        <div class="tt-row"><span>Curah Hujan:</span> <strong>${rainVal.toFixed(1)} mm/bln</strong></div>
        <div class="tt-row"><span>Status:</span> ${cls.label}</div>
      `;
    }
    if (activeProduct === 'P3' && acc) {
      return `
        <div class="tt-title">${nama}</div>
        <div class="tt-row"><span>Aksesibilitas:</span> <strong>${acc.akses.kelas}</strong></div>
        <div class="tt-row"><span>Rerata Est. Jalan:</span> <strong>${acc.avgEstRoadKm} km</strong></div>
        <div class="tt-row"><span>Sentra Kebun:</span> ${acc.kebunCount} titik (${acc.blankspotCount} blankspot)</div>
      `;
    }
    if (activeProduct === 'P5' && dss) {
      return `
        <div class="tt-title">${nama}</div>
        <div class="tt-row"><span>Status DSS:</span> <strong>${dss.tier}</strong></div>
        <div class="tt-row"><span>Lahan / Jarak:</span> ${dss.kelas_kesesuaian} · ${dss.avg_jarak_km} km</div>
        <div class="tt-row"><span>Pengepul Aktif:</span> ${dss.pengepul_count} unit</div>
      `;
    }
    return `<div class="tt-title">${nama}</div><div class="tt-row">Klik untuk detail kecamatan</div>`;
  }

  _renderJalan(jalanGeoJSON) {
    const L = window.L;
    this.layers.jalan.clearLayers();
    if (!jalanGeoJSON || !jalanGeoJSON.features) return;

    const roadLayer = L.geoJSON(jalanGeoJSON, {
      pane: 'paneJalan',
      interactive: true,
      style: (feat) => {
        const kelas = String(feat.properties?.kelas || '').toLowerCase();
        if (kelas.includes('arteri')) {
          return { color: '#7C2D12', weight: 3.0, opacity: 0.78 };
        }
        if (kelas.includes('kolektor')) {
          return { color: '#9A3412', weight: 2.0, opacity: 0.65 };
        }
        return { color: '#B45309', weight: 1.5, opacity: 0.6, dashArray: '4 4' };
      },
      onEachFeature: (feat, layer) => {
        const p = feat.properties || {};
        if (p.nama) {
          layer.bindTooltip(`<strong>${p.nama}</strong><br/>Kelas: ${p.kelas || '-'} · Kondisi: ${p.kondisi || '-'}`, {
            sticky: true,
            className: 'custom-map-tooltip',
          });
        }
      },
    });

    this.layers.jalan.addLayer(roadLayer);
  }

  _renderBuffers(buffers, activeProduct) {
    const L = window.L;
    this.layers.bufferOuter.clearLayers();
    this.layers.bufferInner.clearLayers();

    if (!buffers || !buffers.outer || !buffers.inner) return;

    const outerLayer = L.geoJSON(buffers.outer, {
      pane: 'paneBuffer',
      interactive: false,
      style: {
        color: '#0284C7',
        weight: 1.5,
        dashArray: '5 4',
        fillColor: '#38BDF8',
        fillOpacity: activeProduct === 'P4' ? 0.18 : 0.1,
      },
    });

    const innerLayer = L.geoJSON(buffers.inner, {
      pane: 'paneBuffer',
      interactive: false,
      style: {
        color: '#059669',
        weight: 1.6,
        fillColor: '#10B981',
        fillOpacity: activeProduct === 'P4' ? 0.28 : 0.16,
      },
    });

    this.layers.bufferOuter.addLayer(outerLayer);
    this.layers.bufferInner.addLayer(innerLayer);
  }

  _renderSpiderLines(kebunAnalysis, activeProduct) {
    const L = window.L;
    this.layers.spiderLines.clearLayers();
    if (!kebunAnalysis || !kebunAnalysis.items) return;

    kebunAnalysis.items.forEach((item) => {
      if (!item.nearestPengepul) return;
      const line = L.polyline(
        [
          [item.lat, item.lng],
          [item.nearestPengepul.lat, item.nearestPengepul.lng],
        ],
        {
          pane: 'paneRoute',
          color: item.akses_warna,
          weight: activeProduct === 'P3' ? 1.8 : 1.2,
          opacity: 0.72,
          dashArray: '4 5',
          interactive: false,
        }
      );
      this.layers.spiderLines.addLayer(line);
    });
  }

  _renderKebun(kebunAnalysis, activeProduct) {
    const L = window.L;
    this.layers.kebun.clearLayers();
    if (!kebunAnalysis || !kebunAnalysis.items) return;

    kebunAnalysis.items.forEach((item) => {
      let fillColor = '#2E7D32';
      let borderColor = '#FFFFFF';
      let radius = 6.5;

      if (activeProduct === 'P3') {
        fillColor = item.akses_warna;
        radius = 7.5;
      } else if (activeProduct === 'P4') {
        fillColor = item.inBufferInner ? '#10B981' : item.inBufferOuter ? '#0EA5E9' : '#DC2626';
        borderColor = item.inBufferOuter ? '#FFFFFF' : '#FEF2F2';
        radius = item.inBufferOuter ? 6.8 : 8.5;
      }

      const marker = L.circleMarker([item.lat, item.lng], {
        pane: 'panePoints',
        radius,
        color: borderColor,
        weight: 2,
        fillColor,
        fillOpacity: 0.95,
      });

      marker.bindTooltip(
        `<div class="tt-title">${item.nama}</div>
         <div class="tt-row"><span>Kecamatan:</span> ${item.kecamatan}</div>
         <div class="tt-row"><span>Pengepul Terdekat:</span> <strong>${item.nearestPengepul?.nama || '-'}</strong></div>
         <div class="tt-row"><span>Est. Jarak Jalan:</span> <strong>${item.estRoadKm} km</strong> (${item.akses_kelas})</div>
         <div class="tt-hint">Klik untuk inspeksi &amp; rute OSRM</div>`,
        { direction: 'top', className: 'custom-map-tooltip' }
      );

      marker.on('click', (e) => {
        if (this.pickerMode) return;
        L.DomEvent.stopPropagation(e);
        if (this.callbacks.onSelectKebun) {
          this.callbacks.onSelectKebun(item);
        }
      });

      this.layers.kebun.addLayer(marker);
    });
  }

  _renderPengepul(pengepulRecords) {
    const L = window.L;
    this.layers.pengepul.clearLayers();
    if (!pengepulRecords) return;

    pengepulRecords.forEach((pg) => {
      const isKoperasi = String(pg.jenis || '').toLowerCase().includes('koperasi');
      const badgeClass = pg.isUserAdded
        ? 'pg-marker pg-marker-new'
        : isKoperasi
        ? 'pg-marker pg-marker-kop'
        : 'pg-marker pg-marker-std';

      const icon = L.divIcon({
        className: 'pengepul-div-icon',
        html: `<div class="${badgeClass}" title="${pg.nama}"><span>${isKoperasi ? 'K' : 'P'}</span></div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      const marker = L.marker([pg.lat, pg.lng], {
        icon,
        pane: 'panePoints',
      });

      marker.bindTooltip(
        `<div class="tt-title">${pg.nama}</div>
         <div class="tt-row"><span>Jenis:</span> <strong>${pg.jenis}</strong></div>
         <div class="tt-row"><span>Kecamatan:</span> ${pg.kecamatan}</div>
         <div class="tt-row"><span>Kapasitas:</span> ${pg.kapasitas_ton_bln} ton/bln</div>
         <div class="tt-row"><span>Harga Indikatif:</span> Rp ${Number(pg.harga_per_kg || 0).toLocaleString('id-ID')}/kg</div>`,
        { direction: 'top', className: 'custom-map-tooltip' }
      );

      marker.on('click', (e) => {
        if (this.pickerMode) return;
        L.DomEvent.stopPropagation(e);
        if (this.callbacks.onSelectPengepul) {
          this.callbacks.onSelectPengepul(pg);
        }
      });

      this.layers.pengepul.addLayer(marker);
    });
  }

  /**
   * Menampilkan rute OSRM (jalan nyata) atau fallback Turf.js pada peta
   */
  renderActiveRoute(routeResult) {
    const L = window.L;
    this.layers.activeRoute.clearLayers();
    if (!routeResult || !routeResult.geometry) return;

    const isFallback = Boolean(routeResult.isFallback);

    // Garis halo putih di bawah agar rute kontras di semua basemap
    const halo = L.geoJSON(routeResult.geometry, {
      pane: 'paneRoute',
      style: {
        color: '#FFFFFF',
        weight: 7,
        opacity: 0.88,
      },
    });

    const routeLine = L.geoJSON(routeResult.geometry, {
      pane: 'paneRoute',
      style: {
        color: isFallback ? '#D97706' : '#1D4ED8',
        weight: 4,
        opacity: 0.95,
        dashArray: isFallback ? '8 6' : null,
      },
    });

    const badgeText = isFallback
      ? `Fallback Garis Lurus Turf.js (${routeResult.fallbackReason || 'Offline'})`
      : 'Rute Jalan Nyata (OSRM Driving)';

    routeLine.bindPopup(`
      <div class="route-popup">
        <div class="route-popup-badge ${isFallback ? 'is-fallback' : 'is-osrm'}">${badgeText}</div>
        <strong>${routeResult.origin?.nama || 'Sentra Kebun'}</strong><br/>
        <span style="color:#64748b">menuju</span> <strong>${routeResult.destination?.nama || 'Pengepul Terdekat'}</strong>
        <div class="route-popup-metrics">
          <div><span>Jarak</span><strong>${routeResult.distanceKm} km</strong></div>
          <div><span>Est. Waktu</span><strong>${routeResult.durationMin} mnt</strong></div>
        </div>
      </div>
    `);

    this.layers.activeRoute.addLayer(halo);
    this.layers.activeRoute.addLayer(routeLine);

    // Zoom halus agar seluruh rute terlihat jelas
    const bounds = routeLine.getBounds();
    if (bounds.isValid()) {
      this.map.fitBounds(bounds.pad(0.32), { maxZoom: 14 });
    }
    routeLine.openPopup();
  }

  clearActiveRoute() {
    this.layers.activeRoute.clearLayers();
  }

  flyToKecamatan(namaKecamatan) {
    const layer = this.kecamatanFeatureLayers.get(String(namaKecamatan || '').toLowerCase());
    if (layer) {
      this.map.fitBounds(layer.getBounds().pad(0.25), { maxZoom: 12 });
    }
  }

  flyToPoint(lat, lng, zoom = 13) {
    this.map.flyTo([lat, lng], zoom, { duration: 0.7 });
  }

  resetView() {
    this.map.flyTo(APP_INFO.center, APP_INFO.defaultZoom, { duration: 0.7 });
  }

  invalidateSize() {
    if (this.map) {
      setTimeout(() => this.map.invalidateSize(), 220);
    }
  }

  /**
   * Memperbarui konten Legenda Kartografis secara dinamis berdasarkan produk peta (P1-P5)
   */
  _updateLegend(activeProduct, activePeriod, bufferInnerKm, bufferOuterKm) {
    const el = document.getElementById('dynamicMapLegend');
    if (!el) return;

    const prod = MAP_PRODUCTS[activeProduct] || MAP_PRODUCTS.P1;
    let bodyHtml = '';

    if (activeProduct === 'P1') {
      bodyHtml = `
        <div class="legend-items">
          <div class="legend-row"><i class="sw" style="background:${COLOR_PALETTES.suitability.S1}"></i><span>S1 · Sangat Sesuai (≥ 3.35)</span></div>
          <div class="legend-row"><i class="sw" style="background:${COLOR_PALETTES.suitability.S2}"></i><span>S2 · Cukup Sesuai (2.65–3.34)</span></div>
          <div class="legend-row"><i class="sw" style="background:${COLOR_PALETTES.suitability.S3}"></i><span>S3 · Sesuai Marginal (1.95–2.64)</span></div>
          <div class="legend-row"><i class="sw" style="background:${COLOR_PALETTES.suitability.N}"></i><span>N · Tidak Sesuai (&lt; 1.95)</span></div>
        </div>`;
    } else if (activeProduct === 'P2') {
      bodyHtml = `
        <div class="legend-sub">Periode CHIRPS: <strong>${activePeriod}</strong></div>
        <div class="legend-items">
          ${COLOR_PALETTES.rainfall.map((b) => `<div class="legend-row"><i class="sw" style="background:${b.color}"></i><span>${b.label}</span></div>`).join('')}
        </div>`;
    } else if (activeProduct === 'P3') {
      bodyHtml = `
        <div class="legend-items">
          <div class="legend-row"><i class="dot" style="background:${COLOR_PALETTES.accessibility.Tinggi}"></i><span>Akses Tinggi (&lt; 5 km)</span></div>
          <div class="legend-row"><i class="dot" style="background:${COLOR_PALETTES.accessibility.Sedang}"></i><span>Akses Sedang (5 – 12 km)</span></div>
          <div class="legend-row"><i class="dot" style="background:${COLOR_PALETTES.accessibility.Rendah}"></i><span>Akses Rendah (&gt; 12 km)</span></div>
          <div class="legend-row"><i class="line-solid"></i><span>Rute Jalan Nyata (OSRM)</span></div>
          <div class="legend-row"><i class="line-dash"></i><span>Fallback Garis Lurus Turf.js</span></div>
        </div>`;
    } else if (activeProduct === 'P4') {
      bodyHtml = `
        <div class="legend-items">
          <div class="legend-row"><i class="sw" style="background:rgba(16,185,129,0.45);border:1.5px solid #059669"></i><span>Buffer Inti (≤ ${bufferInnerKm} km)</span></div>
          <div class="legend-row"><i class="sw" style="background:rgba(56,189,248,0.3);border:1.5px dashed #0284C7"></i><span>Buffer Layanan (≤ ${bufferOuterKm} km)</span></div>
          <div class="legend-row"><i class="dot" style="background:#DC2626"></i><span>Sentra Blankspot (&gt; ${bufferOuterKm} km)</span></div>
        </div>`;
    } else if (activeProduct === 'P5') {
      bodyHtml = `
        <div class="legend-items">
          ${Object.entries(COLOR_PALETTES.priority)
            .map(([label, col]) => `<div class="legend-row"><i class="sw" style="background:${col}"></i><span>${label}</span></div>`)
            .join('')}
        </div>`;
    }

    el.classList.toggle('is-collapsed', this.legendCollapsed);
    el.innerHTML = `
      <button type="button" class="legend-header-btn" id="btnToggleLegend" aria-expanded="${!this.legendCollapsed}">
        <span class="legend-header-left">
          <span class="legend-badge">${prod.code}</span>
          <strong>Legenda Peta</strong>
        </span>
        <span class="legend-caret" aria-hidden="true">${this.legendCollapsed ? 'Buka' : 'Tutup'}</span>
      </button>
      <div class="legend-body">
        ${bodyHtml}
        <div class="legend-divider"></div>
        <div class="legend-symbols">
          <span><i class="sym-kebun"></i> Kebun (22)</span>
          <span><i class="sym-kop">K</i> Koperasi</span>
          <span><i class="sym-pg">P</i> Pengepul</span>
        </div>
        <div class="legend-footer">CRS: WGS 84 (EPSG:4326)</div>
      </div>
    `;

    const toggleBtn = el.querySelector('#btnToggleLegend');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        this.legendCollapsed = !this.legendCollapsed;
        el.classList.toggle('is-collapsed', this.legendCollapsed);
        toggleBtn.setAttribute('aria-expanded', String(!this.legendCollapsed));
        const caret = toggleBtn.querySelector('.legend-caret');
        if (caret) caret.textContent = this.legendCollapsed ? 'Buka' : 'Tutup';
      });
    }
  }
}
