<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Controller;
use App\Core\SupabaseClient;
use App\Models\CurahHujanModel;
use App\Models\KebunModel;
use App\Models\PengepulModel;
use App\Models\WilayahModel;

/**
 * REST JSON Controller untuk komunikasi Frontend Leaflet/Chart.js <-> Model PHP <-> Supabase PostGIS
 */
class ApiController extends Controller
{
    /**
     * Memuat seluruh data awal (spasial, pengepul, curah hujan CHIRPS, & status sumber data)
     */
    public function bootstrap(): void
    {
        try {
            $supabase = new SupabaseClient();
            $wilayahModel = new WilayahModel($supabase);
            $pengepulModel = new PengepulModel($supabase);
            $curahHujanModel = new CurahHujanModel($supabase);

            $spatial = $wilayahModel->getSpatialLayers(true);
            $pengepul = $pengepulModel->getAll();
            $rainfall = $curahHujanModel->getAll();

            $isDbLive = ($pengepul['source'] === 'supabase' || $rainfall['source'] === 'supabase' || $spatial['sources']['kebun'] === 'supabase');
            $creds = SupabaseClient::getCredentials();

            $this->json([
                'ok' => true,
                'data' => [
                    'kecamatan' => $spatial['kecamatan'],
                    'kebun' => $spatial['kebun'],
                    'jalan' => $spatial['jalan'],
                    'layerTambahan' => $spatial['layerTambahan'],
                    'pengepul' => $pengepul['records'],
                    'rainfall' => $rainfall['records'],
                ],
                'sources' => [
                    'db' => $isDbLive ? 'supabase' : 'simulasi',
                    'kecamatan' => $spatial['sources']['kecamatan'],
                    'kebun' => $spatial['sources']['kebun'],
                    'jalan' => $spatial['sources']['jalan'],
                    'layerTambahan' => $spatial['sources']['layerTambahan'],
                    'pengepul' => $pengepul['source'],
                    'curahHujan' => $rainfall['source'],
                ],
                'supabase' => [
                    'configured' => $supabase->isConfigured(),
                    'url' => $creds['url'],
                    'error' => $pengepulModel->getLastSupabaseError(),
                ],
            ]);
        } catch (\Throwable $e) {
            $this->json(['ok' => false, 'error' => 'Bootstrap error: ' . $e->getMessage()], 500);
        }
    }

    /**
     * Menambahkan titik pengepul baru ke Supabase PostGIS atau storage fallback lokal PHP
     */
    public function storePengepul(): void
    {
        try {
            $payload = $this->inputJson();
            $model = new PengepulModel();
            $result = $model->create($payload);

            $this->json([
                'ok' => true,
                'record' => $result['record'],
                'persistedTo' => $result['persistedTo'],
            ], 201);
        } catch (\InvalidArgumentException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage()], 422);
        } catch (\Throwable $e) {
            $this->json(['ok' => false, 'error' => 'Gagal menyimpan titik pengepul: ' . $e->getMessage()], 500);
        }
    }

    /**
     * Memperbarui data titik pengepul di Supabase PostGIS atau storage lokal PHP
     */
    public function updatePengepul(): void
    {
        try {
            $payload = $this->inputJson();
            $id = (string) ($payload['id'] ?? $_GET['id'] ?? '');
            $model = new PengepulModel();
            $result = $model->update($id, $payload);

            $this->json([
                'ok' => true,
                'record' => $result['record'],
                'persistedTo' => $result['persistedTo'],
            ]);
        } catch (\InvalidArgumentException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage()], 422);
        } catch (\Throwable $e) {
            $this->json(['ok' => false, 'error' => 'Gagal memperbarui titik pengepul: ' . $e->getMessage()], 500);
        }
    }

    /**
     * Menghapus titik pengepul dari Supabase PostGIS atau storage lokal PHP
     */
    public function deletePengepul(): void
    {
        try {
            $payload = $this->inputJson();
            $id = (string) ($payload['id'] ?? $_GET['id'] ?? '');
            $model = new PengepulModel();
            $result = $model->delete($id);

            $this->json([
                'ok' => true,
                'id' => $result['id'],
                'persistedTo' => $result['persistedTo'],
            ]);
        } catch (\InvalidArgumentException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage()], 422);
        } catch (\Throwable $e) {
            $this->json(['ok' => false, 'error' => 'Gagal menghapus titik pengepul: ' . $e->getMessage()], 500);
        }
    }

    /**
     * Menambahkan sentra kebun kakao baru (poligon) ke Supabase PostGIS atau storage lokal PHP
     */
    public function storeKebun(): void
    {
        try {
            $payload = $this->inputJson();
            $model = new KebunModel();
            $result = $model->create($payload);

            $this->json([
                'ok' => true,
                'feature' => $result['feature'],
                'persistedTo' => $result['persistedTo'],
                'warning' => $result['warning'],
            ], 201);
        } catch (\InvalidArgumentException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage()], 422);
        } catch (\Throwable $e) {
            $this->json(['ok' => false, 'error' => 'Gagal menyimpan data kebun: ' . $e->getMessage()], 500);
        }
    }

    /**
     * Memperbarui data & poligon sentra kebun di Supabase PostGIS atau storage lokal PHP
     */
    public function updateKebun(): void
    {
        try {
            $payload = $this->inputJson();
            $id = (string) ($payload['id'] ?? $_GET['id'] ?? '');
            $model = new KebunModel();
            $result = $model->update($id, $payload);

            $this->json([
                'ok' => true,
                'feature' => $result['feature'],
                'persistedTo' => $result['persistedTo'],
                'warning' => $result['warning'],
            ]);
        } catch (\InvalidArgumentException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage()], 422);
        } catch (\Throwable $e) {
            $this->json(['ok' => false, 'error' => 'Gagal memperbarui data kebun: ' . $e->getMessage()], 500);
        }
    }

    /**
     * Menghapus sentra kebun dari Supabase PostGIS atau storage lokal PHP
     */
    public function deleteKebun(): void
    {
        try {
            $payload = $this->inputJson();
            $id = (string) ($payload['id'] ?? $_GET['id'] ?? '');
            $model = new KebunModel();
            $result = $model->delete($id);

            $this->json([
                'ok' => true,
                'id' => $result['id'],
                'persistedTo' => $result['persistedTo'],
                'warning' => $result['warning'],
            ]);
        } catch (\InvalidArgumentException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage()], 422);
        } catch (\Throwable $e) {
            $this->json(['ok' => false, 'error' => 'Gagal menghapus data kebun: ' . $e->getMessage()], 500);
        }
    }

    /**
     * POST /api/curah-hujan & POST /api/curah-hujan/csv
     * Menerima JSON `rows` atau unggahan file CSV CHIRPS,
     */
    public function upsertRainfall(): void
    {
        try {
            $model = new CurahHujanModel();
            $rows = [];

            if (!empty($_FILES['csv_file']['tmp_name']) && is_uploaded_file($_FILES['csv_file']['tmp_name'])) {
                $csvContent = (string) file_get_contents($_FILES['csv_file']['tmp_name']);
                $rows = $model->parseCsvContent($csvContent);
            } else {
                $body = $this->inputJson();
                if (!empty($body['csv_text']) && is_string($body['csv_text'])) {
                    $rows = $model->parseCsvContent($body['csv_text']);
                } elseif (!empty($body['rows']) && is_array($body['rows'])) {
                    $rows = $body['rows'];
                } else {
                    throw new \InvalidArgumentException('Data curah hujan tidak ditemukan pada permintaan.');
                }
            }

            $upsertRes = $model->upsertBatch($rows);
            $latest = $model->getAll();

            $this->json([
                'ok' => true,
                'count' => $upsertRes['count'],
                'persistedTo' => $upsertRes['persistedTo'],
                'rainfall' => $latest['records'],
                'source' => $latest['source'],
            ]);
        } catch (\InvalidArgumentException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage()], 422);
        } catch (\Throwable $e) {
            $this->json(['ok' => false, 'error' => 'Gagal menyimpan curah hujan: ' . $e->getMessage()], 500);
        }
    }

    /**
     * Mengunduh berkas template CSV curah hujan CHIRPS siap isi
     */
    public function downloadCsvTemplate(): void
    {
        $model = new CurahHujanModel();
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="template_chirps_pesawaran.csv"');
        echo $model->buildCsvTemplate();
    }

    /**
     * Menyimpan kredensial Supabase di sisi server (storage/supabase_runtime.json)
     */
    public function saveSupabaseSettings(): void
    {
        $body = $this->inputJson();
        $url = trim((string) ($body['url'] ?? ''));
        $anonKey = trim((string) ($body['anonKey'] ?? ''));

        $res = SupabaseClient::saveRuntimeCredentials($url, $anonKey);
        $this->json([
            'ok' => true,
            'connected' => $res['configured'],
            'mode' => $res['mode'],
            'url' => $res['url'] ?? '',
        ]);
    }

    /**
     * Menghapus data demo lokal di folder storage/ (kembali ke simulasi awal)
     */
    public function resetDemoData(): void
    {
        (new PengepulModel())->resetLocal();
        (new KebunModel())->resetLocal();
        (new CurahHujanModel())->resetLocal();
        $this->json(['ok' => true, 'message' => 'Data demo lokal di server telah direset.']);
    }
}
