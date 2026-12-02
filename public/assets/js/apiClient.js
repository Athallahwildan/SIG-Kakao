/**
 * public/assets/js/apiClient.js
 * Klien komunikasi Frontend (HTML/JS murni) <-> PHP MVC ApiController
 */

function apiUrl(path) {
  // Resolve otomatis ke root folder `public/` tempat index.php berada
  // (jalan di http://localhost:8000/, http://webgis-kakao.test/, maupun subfolder /public/)
  const rootUrl = new URL('../..', import.meta.url);
  const cleanPath = String(path || '').replace(/^\/+/, '');
  return new URL(cleanPath, rootUrl).href;
}

async function parseJsonResponse(resp) {
  const json = await resp.json().catch(() => null);
  if (!resp.ok || !json || json.ok === false) {
    throw new Error(json?.error || `HTTP ${resp.status}`);
  }
  return json;
}

export async function fetchBootstrapData() {
  const resp = await fetch(apiUrl('/api/bootstrap'), { cache: 'no-store' });
  return parseJsonResponse(resp);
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
