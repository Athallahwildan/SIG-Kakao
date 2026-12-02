/**
 * public/assets/js/apiClient.js
 * Klien komunikasi Frontend (HTML/JS murni) <-> PHP MVC ApiController
 */

function staticUrl(path) {
  const rootUrl = new URL('../..', import.meta.url);
  const cleanPath = String(path || '').replace(/^\/+/, '');
  return new URL(cleanPath, rootUrl).href;
}

function apiUrl(path) {
  // Gunakan ?route=/api/... agar 100% kompatibel di Vercel (vercel-php), Apache, maupun php -S
  const rootUrl = new URL('../..', import.meta.url);
  const cleanPath = '/' + String(path || '').replace(/^\/+/, '');
  return new URL('?route=' + encodeURIComponent(cleanPath), rootUrl).href;
}

async function parseJsonResponse(resp) {
  const json = await resp.json().catch(() => null);
  if (!json) {
    throw new Error(`Respons server tidak valid (HTTP ${resp.status})`);
  }
  if (!resp.ok || json.ok === false) {
    throw new Error(json.error || `HTTP ${resp.status}`);
  }
  return json;
}

async function resolveStaticGeoJson(layerOrRef) {
  if (layerOrRef && typeof layerOrRef.staticFile === 'string') {
    const resp = await fetch(staticUrl(layerOrRef.staticFile));
    if (!resp.ok) {
      throw new Error(`Gagal memuat ${layerOrRef.staticFile} (HTTP ${resp.status})`);
    }
    return resp.json();
  }
  return layerOrRef;
}

export async function fetchBootstrapData() {
  const resp = await fetch(apiUrl('/api/bootstrap'), { cache: 'no-store' });
  const json = await parseJsonResponse(resp);
  if (json?.data) {
    const [kecamatan, jalan, layerTambahan] = await Promise.all([
      resolveStaticGeoJson(json.data.kecamatan),
      resolveStaticGeoJson(json.data.jalan),
      resolveStaticGeoJson(json.data.layerTambahan),
    ]);
    json.data.kecamatan = kecamatan;
    json.data.jalan = jalan;
    json.data.layerTambahan = layerTambahan;
  }
  return json;
}

export async function createPengepul(payload) {
  const resp = await fetch(apiUrl('/api/pengepul'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(resp);
}

export async function updatePengepul(payload) {
  const resp = await fetch(apiUrl('/api/pengepul/update'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(resp);
}

export async function deletePengepul(id) {
  const resp = await fetch(apiUrl('/api/pengepul/delete'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  });
  return parseJsonResponse(resp);
}

export async function createKebun(payload) {
  const resp = await fetch(apiUrl('/api/kebun'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(resp);
}

export async function updateKebun(payload) {
  const resp = await fetch(apiUrl('/api/kebun/update'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(resp);
}

export async function deleteKebun(id) {
  const resp = await fetch(apiUrl('/api/kebun/delete'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  });
  return parseJsonResponse(resp);
}

export async function upsertCurahHujanRows(rows) {
  const resp = await fetch(apiUrl('/api/curah-hujan'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rows }),
  });
  return parseJsonResponse(resp);
}

export async function uploadRainfallCsvFile(file) {
  const formData = new FormData();
  formData.append('csv_file', file);

  const resp = await fetch(apiUrl('/api/curah-hujan/csv'), {
    method: 'POST',
    body: formData,
  });
  return parseJsonResponse(resp);
}

export async function saveSupabaseSettings(url, anonKey) {
  const resp = await fetch(apiUrl('/api/settings/supabase'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, anonKey }),
  });
  return parseJsonResponse(resp);
}

export async function resetDemoDataOnServer() {
  const resp = await fetch(apiUrl('/api/demo/reset'), { method: 'POST' });
  return parseJsonResponse(resp);
}
