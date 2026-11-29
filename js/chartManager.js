/**
 * chartManager.js
 * Visualisasi Grafik Tren Curah Hujan CHIRPS (2025-04 s.d. 2026-11) berbasis Chart.js CDN
 * - Membandingkan rata-rata Kabupaten Pesawaran vs Kecamatan terpilih
 * - Menyorot zona optimal curah hujan kakao (150 - 250 mm/bulan)
 * - Menyorot garis vertikal periode aktif dari Time Slider
 */

export class RainfallChartManager {
  constructor(canvasId) {
    this.canvasId = canvasId;
    this.chart = null;
    this.activePeriodIndex = 0;
  }

  /**
   * Plugin kustom Chart.js untuk pita zona optimal kakao (150-250 mm/bln) dan garis bulan aktif
   */
  _createCartoOverlayPlugin() {
    const self = this;
    return {
      id: 'cacaoRainfallZones',
      beforeDatasetsDraw(chart) {
        const { ctx, chartArea, scales } = chart;
        if (!chartArea || !scales.y) return;

        const yTop = scales.y.getPixelForValue(250);
        const yBottom = scales.y.getPixelForValue(150);

        ctx.save();
        // Zona optimal kakao (150 - 250 mm/bulan)
        ctx.fillStyle = 'rgba(42, 157, 143, 0.11)';
        ctx.fillRect(
          chartArea.left,
          Math.max(chartArea.top, yTop),
          chartArea.right - chartArea.left,
          Math.min(chartArea.bottom, yBottom) - Math.max(chartArea.top, yTop)
        );

        // Garis indikator bulan aktif pada time slider
        if (scales.x && self.activePeriodIndex >= 0) {
          const xPos = scales.x.getPixelForValue(self.activePeriodIndex);
          if (xPos >= chartArea.left && xPos <= chartArea.right) {
            ctx.beginPath();
            ctx.setLineDash([4, 3]);
            ctx.strokeStyle = 'rgba(180, 83, 9, 0.78)';
            ctx.lineWidth = 1.6;
            ctx.moveTo(xPos, chartArea.top);
            ctx.lineTo(xPos, chartArea.bottom);
            ctx.stroke();
          }
        }
        ctx.restore();
      },
    };
  }

  renderOrUpdate({ periods, kabAvg, kecSeries, selectedKecamatanName, activePeriod }) {
    const Chart = window.Chart;
    const canvas = document.getElementById(this.canvasId);
    if (!Chart || !canvas) return;

    this.activePeriodIndex = Math.max(0, periods.indexOf(activePeriod));

    const shortLabels = periods.map((p) => {
      const [y, m] = p.split('-');
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      const mIdx = Math.max(0, Number(m) - 1);
      return `${months[mIdx] || m} '${(y || '').slice(2)}`;
    });

    const datasets = [
      {
        label: 'Rata-Rata Kab. Pesawaran',
        data: kabAvg,
        borderColor: '#1B4332',
        backgroundColor: 'rgba(27, 67, 50, 0.08)',
        borderWidth: 2,
        borderDash: selectedKecamatanName ? [4, 4] : [],
        pointRadius: periods.map((_, i) => (i === this.activePeriodIndex ? 5 : 2.2)),
        pointBackgroundColor: periods.map((_, i) => (i === this.activePeriodIndex ? '#B45309' : '#1B4332')),
        tension: 0.34,
        fill: !selectedKecamatanName,
      },
    ];

    if (selectedKecamatanName && Array.isArray(kecSeries)) {
      datasets.push({
        label: `Kec. ${selectedKecamatanName}`,
        data: kecSeries,
        borderColor: '#C47B2B',
        backgroundColor: 'rgba(196, 123, 43, 0.16)',
        borderWidth: 2.6,
        pointRadius: periods.map((_, i) => (i === this.activePeriodIndex ? 6 : 2.8)),
        pointBackgroundColor: periods.map((_, i) => (i === this.activePeriodIndex ? '#DC2626' : '#C47B2B')),
        tension: 0.34,
        fill: true,
      });
    }

    if (this.chart) {
      this.chart.data.labels = shortLabels;
      this.chart.data.datasets = datasets;
      this.chart.update('none');
      return;
    }

    this.chart = new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: shortLabels,
        datasets,
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: {
            display: true,
            position: 'top',
            labels: {
              boxWidth: 12,
              boxHeight: 8,
              padding: 10,
              font: { family: "'Plus Jakarta Sans', sans-serif", size: 11, weight: '600' },
              color: '#334155',
            },
          },
          tooltip: {
            backgroundColor: 'rgba(15, 23, 42, 0.92)',
            titleFont: { family: "'Plus Jakarta Sans', sans-serif", size: 11 },
            bodyFont: { family: "'JetBrains Mono', monospace", size: 11 },
            padding: 9,
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y} mm/bln`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              maxRotation: 45,
              minRotation: 0,
              autoSkip: true,
              maxTicksLimit: 7,
              font: { size: 10, family: "'Plus Jakarta Sans', sans-serif" },
              color: '#64748B',
            },
          },
          y: {
            beginAtZero: true,
            suggestedMax: 400,
            grid: { color: 'rgba(148, 163, 184, 0.18)' },
            ticks: {
              font: { size: 10, family: "'JetBrains Mono', monospace" },
              color: '#64748B',
              callback: (v) => `${v}`,
            },
            title: {
              display: true,
              text: 'mm/bulan',
              font: { size: 10, weight: '600' },
              color: '#64748B',
            },
          },
        },
      },
      plugins: [this._createCartoOverlayPlugin()],
    });
  }
}
