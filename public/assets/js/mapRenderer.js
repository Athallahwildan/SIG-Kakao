import { APP_INFO, COLOR_PALETTES, MAP_PRODUCTS } from './config.js';
import { classifyRainfall } from './analysis.js';

export class MapRenderer {
  constructor(containerId, callbacks = {}) {
    this.containerId = containerId;
    this.callbacks = callbacks;
    this.map = null;
    this.basemaps = {};
    this.activeBasemapKey = 'osm';
    this.isPickingCoord = false;
    this.pickPreviewMarker = null;

    this.layers = {
      kecamatan: null,
      kecamatanLabels: null,
      jalan: null,
      bufferOuter: null,
      bufferInner: null,
      kebun: null,
      pengepul: null,
    };

    this.visibility = {
      kecamatan: true,
      jalan: true,
      kebun: true,
      pengepul: true,
      buffer: false,
    };

    this.kecamatanFeatureLayers = new Map();
    this.selectedKecamatanKey = null;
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
    });

    this.map.createPane('paneKecamatan').style.zIndex = 410;
    this.map.createPane('paneBuffer').style.zIndex = 420;
    this.map.createPane('paneJalan').style.zIndex = 430;
    this.map.createPane('panePoints').style.zIndex = 460;

    this.basemaps = {
      osm: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }),
      satellite: L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Tiles &copy; Esri World Imagery',
          maxZoom: 18,
        }
      ),
    };

    this.basemaps.osm.addTo(this.map);

    L.control.zoom({ position: 'topright' }).addTo(this.map);
    L.control.scale({ position: 'bottomleft', metric: true, imperial: false, maxWidth: 130 }).addTo(this.map);
    this._addNorthArrowControl();
    this._addDynamicLegendControl();

    this.layers.kecamatan = L.layerGroup().addTo(this.map);
    this.layers.kecamatanLabels = L.layerGroup().addTo(this.map);
    this.layers.bufferOuter = L.layerGroup();
    this.layers.bufferInner = L.layerGroup();
    this.layers.jalan = L.layerGroup().addTo(this.map);
    this.layers.kebun = L.layerGroup().addTo(this.map);
    this.layers.pengepul = L.layerGroup().addTo(this.map);

    this.map.on('mousemove', (e) => {
      if (this.callbacks.onMouseMove) {
        this.callbacks.onMouseMove(e.latlng.lat, e.latlng.lng);
      }
    });

    this.map.on('click', (e) => {
      if (this.callbacks.onMapClick) {
        this.callbacks.onMapClick(e.latlng.lat, e.latlng.lng);
      }
    });
  }

  _addNorthArrowControl() {
    const L = window.L;
    const NorthArrow = L.Control.extend({
      options: { position: 'topright' },
      onAdd() {
        const div = L.DomUtil.create('div', 'leaflet-control-north-arrow');
        div.title = 'Arah Utara (WGS 84 / EPSG:4326)';
        div.innerHTML = `
          <svg viewBox="0 0 44 52" width="34" height="40" aria-label="Arah Utara">
            <text x="22" y="12" text-anchor="middle" font-size="11" font-weight="700" fill="#1B4332" font-family="Plus Jakarta Sans, sans-serif">U</text>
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
    const toggle = (grp, show) => {
      if (!grp) return;
      if (show && !this.map.hasLayer(grp)) grp.addTo(this.map);
      if (!show && this.map.hasLayer(grp)) this.map.removeLayer(grp);
    };

    if (layerKey === 'kecamatan') {
      toggle(this.layers.kecamatan, visible);
      toggle(this.layers.kecamatanLabels, visible);
    }
    if (layerKey === 'jalan') toggle(this.layers.jalan, visible);
    if (layerKey === 'kebun') toggle(this.layers.kebun, visible);
    if (layerKey === 'pengepul') toggle(this.layers.pengepul, visible);
    if (layerKey === 'buffer') {
      toggle(this.layers.bufferOuter, visible);
      toggle(this.layers.bufferInner, visible);
    }
  }

  renderAll({
    activeProduct,
    activePeriod,
    periodRangeText,
    sourceLabel,
    kecamatanGeoJSON,
    jalanGeoJSON,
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

    this._renderKecamatan(activeProduct, activePeriod, kecamatanGeoJSON, suitabilityMap, rainfallLookup, dssPriorities);
    this._renderJalan(jalanGeoJSON);
    this._renderBuffers(buffers, activeProduct);
    this._renderKebun(kebunAnalysis, activeProduct);
    this._renderPengepul(pengepulRecords);
    this._updateLegend({
      activeProduct,
      activePeriod,
      periodRangeText,
      sourceLabel,
      bufferInnerKm,
      bufferOuterKm,
      kebunCount: kebunAnalysis?.items?.length || 0,
    });
  }

  _renderKecamatan(activeProduct, activePeriod, kecamatanGeoJSON, suitabilityMap, rainfallLookup, dssPriorities) {
    const L = window.L;
    this.layers.kecamatan.clearLayers();
    this.layers.kecamatanLabels.clearLayers();
    this.kecamatanFeatureLayers.clear();

    const geoLayer = L.geoJSON(kecamatanGeoJSON, {
      pane: 'paneKecamatan',
      style: (feature) => this._styleKecamatan(feature, activeProduct, activePeriod, suitabilityMap, rainfallLookup, dssPriorities),
      onEachFeature: (feature, layer) => {
        const props = feature.properties || {};
        const nama = props.nama_kecamatan || props.NAMOBJ || 'Kecamatan';
        this.kecamatanFeatureLayers.set(nama.toLowerCase(), layer);

        const tooltipHtml = this._buildTooltip(nama, activeProduct, activePeriod, suitabilityMap, rainfallLookup, dssPriorities);
        layer.bindTooltip(tooltipHtml, {
          sticky: true,
          direction: 'top',
          className: 'custom-map-tooltip',
          opacity: 0.96,
        });

        layer.on('mouseover', () => {
          layer.setStyle({ weight: 2.5, color: '#111827' });
          if (!L.Browser.ie && !L.Browser.opera && !L.Browser.edge) {
            layer.bringToFront();
          }
        });

        layer.on('mouseout', () => {
          geoLayer.resetStyle(layer);
        });

        layer.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          if (this.isPickingCoord) {
            if (this.callbacks.onMapClick) this.callbacks.onMapClick(e.latlng.lat, e.latlng.lng);
            return;
          }
          if (this.callbacks.onSelectKecamatan) {
            this.callbacks.onSelectKecamatan(nama);
          }
        });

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

  _styleKecamatan(feature, activeProduct, activePeriod, suitabilityMap, rainfallLookup, dssPriorities) {
    const nama = feature.properties?.nama_kecamatan || feature.properties?.NAMOBJ || '';
    const kKey = nama.toLowerCase();
    const isSelected = this.selectedKecamatanKey === kKey;

    let fillColor = '#dce8e1';
    let fillOpacity = 0.42;
    let borderColor = isSelected ? '#111827' : '#ffffff';

    if (activeProduct === 'P1') {
      fillColor = '#dce8e1';
      fillOpacity = 0.42;
      borderColor = isSelected ? '#111827' : '#1b4332';
    } else if (activeProduct === 'P2') {
      const suit = suitabilityMap.get(kKey);
      fillColor = suit ? suit.warna_kesesuaian : '#cbd5e1';
      fillOpacity = 0.72;
    } else if (activeProduct === 'P3' || activeProduct === 'P5') {
      const rainVal = rainfallLookup.byKecPeriod.get(`${kKey}|${activePeriod}`) ?? 180;
      fillColor = classifyRainfall(rainVal).color;
      fillOpacity = 0.76;
    } else if (activeProduct === 'P4') {
      const dss = dssPriorities.priorityMap.get(kKey);
      fillColor = dss ? dss.color : '#cbd5e1';
      fillOpacity = 0.62;
    }

    return {
      color: borderColor,
      weight: isSelected ? 3 : 1.5,
      fillColor,
      fillOpacity: isSelected ? Math.min(0.88, fillOpacity + 0.12) : fillOpacity,
    };
  }

  _buildTooltip(nama, activeProduct, activePeriod, suitabilityMap, rainfallLookup, dssPriorities) {
    const kKey = nama.toLowerCase();
    const suit = suitabilityMap.get(kKey);
    const rainVal = rainfallLookup.byKecPeriod.get(`${kKey}|${activePeriod}`) ?? 0;
    const dss = dssPriorities.priorityMap.get(kKey);

    if (activeProduct === 'P1' && suit) {
      return `
        <div class="tt-title">${nama}</div>
        <div class="tt-row"><span>Luas Kakao:</span> <strong>${suit.luas_kakao_ha.toLocaleString('id-ID')} ha</strong></div>
        <div class="tt-row"><span>Lereng / Elevasi:</span> ${suit.lereng_persen}% · ${suit.elevasi_mdpl} mdpl</div>
      `;
    }
    if (activeProduct === 'P2' && suit) {
      return `
        <div class="tt-title">${nama}</div>
        <div class="tt-row"><span>Kelas Lahan:</span> <strong>${suit.kelas_kesesuaian} (${suit.label_kesesuaian})</strong></div>
        <div class="tt-row"><span>Skor Overlay:</span> <strong>${suit.skor_total} / 4.00</strong></div>
      `;
    }
    if (activeProduct === 'P3') {
      const cls = classifyRainfall(rainVal);
      return `
        <div class="tt-title">${nama}</div>
        <div class="tt-row"><span>Periode:</span> <strong>${activePeriod}</strong></div>
        <div class="tt-row"><span>Curah Hujan:</span> <strong>${rainVal.toFixed(1)} mm/bln</strong></div>
        <div class="tt-row"><span>Kategori:</span> ${cls.label}</div>
      `;
    }
    if (activeProduct === 'P4' && dss) {
      return `
        <div class="tt-title">${nama}</div>
        <div class="tt-row"><span>Prioritas DSS:</span> <strong>${dss.tier}</strong></div>
        <div class="tt-row"><span>Lahan / Jarak:</span> ${dss.kelas_kesesuaian} · ${dss.avg_jarak_km} km</div>
        <div class="tt-row"><span>Pengepul:</span> ${dss.pengepul_count} unit</div>
      `;
    }
    if (activeProduct === 'P5' && suit) {
      return `
        <div class="tt-title">${nama} (${activePeriod})</div>
        <div class="tt-row"><span>Curah Hujan:</span> <strong>${rainVal.toFixed(1)} mm/bln</strong></div>
        <div class="tt-row"><span>Kesesuaian:</span> <strong>${suit.kelas_kesesuaian} (${suit.skor_total}/4)</strong></div>
      `;
    }
    return `<div class="tt-title">${nama}</div>`;
  }

  _renderJalan(jalanGeoJSON) {
    const L = window.L;
    this.layers.jalan.clearLayers();
    if (!jalanGeoJSON?.features) return;

    const roadLayer = L.geoJSON(jalanGeoJSON, {
      pane: 'paneJalan',
      interactive: false,
      style: (feat) => {
        const kelas = String(feat.properties?.kelas || '').toLowerCase();
        if (kelas.includes('arteri')) return { color: '#7c2d12', weight: 2.8, opacity: 0.75 };
        if (kelas.includes('kolektor')) return { color: '#9a3412', weight: 1.9, opacity: 0.6 };
        return { color: '#b45309', weight: 1.4, opacity: 0.55, dashArray: '4 4' };
      },
    });
    this.layers.jalan.addLayer(roadLayer);
  }

  _renderBuffers(buffers, activeProduct) {
    const L = window.L;
    this.layers.bufferOuter.clearLayers();
    this.layers.bufferInner.clearLayers();
    if (!buffers?.outer || !buffers?.inner) return;

    this.layers.bufferOuter.addLayer(
      L.geoJSON(buffers.outer, {
        pane: 'paneBuffer',
        interactive: false,
        style: {
          color: '#0284c7',
          weight: 1.4,
          dashArray: '5 4',
          fillColor: '#38bdf8',
          fillOpacity: activeProduct === 'P4' ? 0.14 : 0.08,
        },
      })
    );

    this.layers.bufferInner.addLayer(
      L.geoJSON(buffers.inner, {
        pane: 'paneBuffer',
        interactive: false,
        style: {
          color: '#059669',
          weight: 1.4,
          fillColor: '#10b981',
          fillOpacity: activeProduct === 'P4' ? 0.22 : 0.12,
        },
      })
    );
  }

  _renderKebun(kebunAnalysis, activeProduct) {
    const L = window.L;
    this.layers.kebun.clearLayers();
    if (!kebunAnalysis?.items) return;

    kebunAnalysis.items.forEach((item) => {
      const isBlankspot = !item.inBufferOuter;
      const fillColor = activeProduct === 'P4' ? (isBlankspot ? '#dc2626' : '#16a34a') : '#2e7d32';
      const radius = activeProduct === 'P4' && isBlankspot ? 7.5 : 6;
      const isPolygon = item.geometry?.type === 'Polygon' || item.geometry?.type === 'MultiPolygon';

      const layer = isPolygon
        ? L.geoJSON(
            { type: 'Feature', properties: {}, geometry: item.geometry },
            {
              pane: 'panePoints',
              style: {
                color: '#14532d',
                weight: 1.6,
                fillColor,
                fillOpacity: 0.72,
              },
            }
          )
        : L.circleMarker([item.lat, item.lng], {
            pane: 'panePoints',
            radius,
            color: '#ffffff',
            weight: 2,
            fillColor,
            fillOpacity: 0.95,
          });

      layer.bindTooltip(
        `<div class="tt-title">${item.nama}</div>
         <div class="tt-row"><span>Kecamatan:</span> ${item.kecamatan}</div>
         <div class="tt-row"><span>Pengepul Terdekat:</span> <strong>${item.nearestPengepul?.nama || '-'}</strong></div>
         <div class="tt-row"><span>Est. Jarak:</span> <strong>${item.estRoadKm} km</strong> (${isBlankspot ? 'Blankspot' : 'Terlayani'})</div>`,
        { direction: 'top', className: 'custom-map-tooltip' }
      );

      layer.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (this.isPickingCoord) {
          if (this.callbacks.onMapClick) this.callbacks.onMapClick(e.latlng.lat, e.latlng.lng);
          return;
        }
        if (this.callbacks.onSelectKebun) this.callbacks.onSelectKebun(item);
      });

      this.layers.kebun.addLayer(layer);
    });
  }

  _renderPengepul(pengepulRecords) {
    const L = window.L;
    this.layers.pengepul.clearLayers();
    if (!pengepulRecords) return;

    pengepulRecords.forEach((pg) => {
      const icon = L.divIcon({
        className: 'pengepul-div-icon',
        html: `<div class="pg-marker pg-marker-std" title="${pg.nama}"><span>P</span></div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });

      const marker = L.marker([pg.lat, pg.lng], { icon, pane: 'panePoints' });
      marker.bindTooltip(
        `<div class="tt-title">${pg.nama}</div>
         <div class="tt-row"><span>Kecamatan:</span> ${pg.kecamatan}</div>`,
        { direction: 'top', className: 'custom-map-tooltip' }
      );

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (this.isPickingCoord) {
          if (this.callbacks.onMapClick) this.callbacks.onMapClick(e.latlng.lat, e.latlng.lng);
          return;
        }
        if (this.callbacks.onSelectPengepul) this.callbacks.onSelectPengepul(pg);
      });

      this.layers.pengepul.addLayer(marker);
    });
  }

  setPickMode(active) {
    this.isPickingCoord = Boolean(active);
  }

  setPickPreview(lat, lng) {
    const L = window.L;
    this.clearPickPreview();
    this.pickPreviewMarker = L.circleMarker([lat, lng], {
      pane: 'panePoints',
      radius: 8,
      color: '#1e293b',
      weight: 2.5,
      fillColor: '#f59e0b',
      fillOpacity: 0.95,
    }).addTo(this.map);
  }

  clearPickPreview() {
    if (this.pickPreviewMarker && this.map) {
      this.map.removeLayer(this.pickPreviewMarker);
      this.pickPreviewMarker = null;
    }
  }

  flyToKecamatan(namaKecamatan) {
    const layer = this.kecamatanFeatureLayers.get(String(namaKecamatan || '').toLowerCase());
    if (layer) {
      this.map.fitBounds(layer.getBounds().pad(0.25), { maxZoom: 12 });
    }
  }

  resetView() {
    this.map.flyTo(APP_INFO.center, APP_INFO.defaultZoom, { duration: 0.6 });
  }

  invalidateSize() {
    if (this.map) {
      setTimeout(() => this.map.invalidateSize(), 210);
    }
  }

  _updateLegend({ activeProduct, activePeriod, periodRangeText, sourceLabel, bufferInnerKm, bufferOuterKm, kebunCount }) {
    const el = document.getElementById('dynamicMapLegend');
    if (!el) return;

    const prod = MAP_PRODUCTS[activeProduct] || MAP_PRODUCTS.P1;
    let bodyHtml = '';

    if (activeProduct === 'P1') {
      bodyHtml = `
        <div class="legend-items">
          <div class="legend-row"><i class="sw" style="background:#dce8e1;border:1.5px solid #1b4332"></i><span>Wilayah Studi (11 Kecamatan)</span></div>
          <div class="legend-row"><i class="sw" style="background:#7c2d12;height:3px"></i><span>Jaringan Jalan Utama</span></div>
        </div>`;
    } else if (activeProduct === 'P2') {
      bodyHtml = `
        <div class="legend-items">
          <div class="legend-row"><i class="sw" style="background:${COLOR_PALETTES.suitability.S1}"></i><span>S1 · Sangat Sesuai (≥ 3.35)</span></div>
          <div class="legend-row"><i class="sw" style="background:${COLOR_PALETTES.suitability.S2}"></i><span>S2 · Cukup Sesuai (2.65-3.34)</span></div>
          <div class="legend-row"><i class="sw" style="background:${COLOR_PALETTES.suitability.S3}"></i><span>S3 · Sesuai Marginal (1.95-2.64)</span></div>
          <div class="legend-row"><i class="sw" style="background:${COLOR_PALETTES.suitability.N}"></i><span>N · Tidak Sesuai (&lt; 1.95)</span></div>
        </div>`;
    } else if (activeProduct === 'P3' || activeProduct === 'P5') {
      bodyHtml = `
        <div class="legend-items">
          ${COLOR_PALETTES.rainfall.map((b) => `<div class="legend-row"><i class="sw" style="background:${b.color}"></i><span>${b.label}</span></div>`).join('')}
        </div>`;
    } else if (activeProduct === 'P4') {
      bodyHtml = `
        <div class="legend-items">
          ${Object.entries(COLOR_PALETTES.priority)
            .map(([label, col]) => `<div class="legend-row"><i class="sw" style="background:${col}"></i><span>${label}</span></div>`)
            .join('')}
          <div class="legend-row"><i class="sw" style="background:rgba(16,185,129,0.35);border:1.5px solid #059669"></i><span>Buffer Inti (${bufferInnerKm} km)</span></div>
          <div class="legend-row"><i class="sw" style="background:rgba(56,189,248,0.25);border:1.5px dashed #0284c7"></i><span>Buffer Luar (${bufferOuterKm} km)</span></div>
          <div class="legend-row"><i class="dot" style="background:#dc2626"></i><span>Sentra Blankspot (&gt; ${bufferOuterKm} km)</span></div>
        </div>`;
    }

    el.classList.toggle('is-collapsed', this.legendCollapsed);
    el.innerHTML = `
      <button type="button" class="legend-header-btn" id="btnToggleLegend" aria-expanded="${!this.legendCollapsed}">
        <span class="legend-header-left">
          <span class="legend-badge">${prod.code}</span>
          <strong>Legenda</strong>
        </span>
        <span class="legend-caret" aria-hidden="true">${this.legendCollapsed ? 'Buka' : 'Tutup'}</span>
      </button>
      <div class="legend-body">
        ${bodyHtml}
        <div class="legend-divider"></div>
        <div class="legend-symbols">
          <span><i class="sym-kebun"></i> Kebun (${kebunCount})</span>
          <span><i class="sym-kop">K</i> Koperasi</span>
          <span><i class="sym-pg">P</i> Pengepul</span>
        </div>
        <div class="legend-meta">
          <div><strong>Satuan:</strong> ${prod.unit}</div>
          <div><strong>Metode:</strong> ${prod.classification}</div>
          <div><strong>Periode:</strong> ${activePeriod} (${periodRangeText})</div>
          <div><strong>Sumber:</strong> ${sourceLabel} · CRS WGS 84</div>
        </div>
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
