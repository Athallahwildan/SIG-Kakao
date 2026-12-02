<?php
declare(strict_types=1);

namespace App\Models;

use App\Config\Config;
use App\Core\SupabaseClient;

/**
 * PengepulModel.php
 * Mengelola operasi READ & INSERT titik pengepul kakao:
 * 1. Prioritas utama: Supabase PostgreSQL + PostGIS (tabel `pengepul`)
 * 2. Alternatif berkas: public/data/pengepul.geojson
 * 3. Fallback otomatis: FallbackDataModel + storage/local_pengepul.json (server-side)
 */
class PengepulModel
{
    private SupabaseClient $supabase;
    private ?string $lastSupabaseError = null;

    public function __construct(?SupabaseClient $supabase = null)
    {
        $this->supabase = $supabase ?? new SupabaseClient();
    }

    public function getLastSupabaseError(): ?string
    {
        return $this->lastSupabaseError;
    }

    private function localStoreFile(): string
    {
        return Config::storageDir() . DIRECTORY_SEPARATOR . 'local_pengepul.json';
    }

    private function localStateFile(): string
    {
        return Config::storageDir() . DIRECTORY_SEPARATOR . 'local_pengepul_state.json';
    }

    /**
     * @return array{records: array<int, array<string, mixed>>, source: string}
     */
    public function getAll(): array
    {
        if ($this->supabase->isConfigured()) {
            $res = $this->supabase->select(
                Config::TABLE_PENGEPUL,
                'select=id,nama,jenis,kecamatan,alamat,kapasitas_ton_bln,harga_per_kg,kontak,lat,lng,created_at&order=id.asc'
            );
            if ($res['ok'] && is_array($res['data']) && count($res['data']) > 0) {
                $records = [];
                foreach ($res['data'] as $i => $row) {
                    $records[] = $this->normalizeRow($row, $i, false);
                }
                return ['records' => $records, 'source' => 'supabase'];
            }
            if (!$res['ok']) {
                $this->lastSupabaseError = ($res['error'] ?? 'HTTP ' . $res['status']) . ' (HTTP ' . $res['status'] . ')';
            } elseif (is_array($res['data']) && count($res['data']) === 0) {
                $this->lastSupabaseError = 'Tabel pengepul di Supabase kosong (0 baris).';
            }
        }

        // Cek apakah public/data/pengepul.geojson tersedia
        $baseRecords = FallbackDataModel::getPengepulRecords();
        $source = 'simulasi';
        $geoPath = Config::publicDir() . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'pengepul.geojson';
        if (is_file($geoPath)) {
            $gj = json_decode((string) file_get_contents($geoPath), true);
            if (is_array($gj) && ($gj['type'] ?? '') === 'FeatureCollection' && !empty($gj['features'])) {
                $kecFeatures = WilayahModel::loadKecamatanFeatures();
                $baseRecords = [];
                foreach ($gj['features'] as $i => $feat) {
                    $coords = $feat['geometry']['coordinates'] ?? [0, 0];
                    $props = $feat['properties'] ?? [];
                    $lng = (float) ($coords[0] ?? $props['Longtitude'] ?? $props['lng'] ?? 0);
                    $lat = (float) ($coords[1] ?? $props['Latitude'] ?? $props['lat'] ?? 0);
                    $props['lng'] = $lng;
                    $props['lat'] = $lat;
                    if (empty($props['kecamatan']) && empty($props['nama_kecamatan'])) {
                        $props['kecamatan'] = WilayahModel::findKecamatanByPoint($lng, $lat, $kecFeatures, 'Pesawaran');
                    }
                    $baseRecords[] = $this->normalizeRow($props, $i, false);
                }
                $source = 'geojson';
            }
        }

        // Gabungkan tambahan lokal yang tersimpan di server storage
        $localRows = $this->readLocalStore();
        foreach ($localRows as $idx => $row) {
            $baseRecords[] = $this->normalizeRow($row, count($baseRecords) + $idx, true);
        }

        // Terapkan perubahan & penghapusan lokal (untuk mode non-Supabase)
        $state = $this->readLocalState();
        $deletedSet = array_flip($state['deleted']);
        $updatedMap = $state['updated'];

        $finalRecords = [];
        foreach ($baseRecords as $rec) {
            $id = (string) $rec['id'];
            if (isset($deletedSet[$id])) {
                continue;
            }
            if (isset($updatedMap[$id]) && is_array($updatedMap[$id])) {
                $rec = $this->normalizeRow(array_merge($rec, $updatedMap[$id], ['id' => $id]), 0, true);
            }
            $finalRecords[] = $rec;
        }

        return ['records' => $finalRecords, 'source' => $source];
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    private function validateAndSanitize(array $payload): array
    {
        $nama = trim((string) ($payload['nama'] ?? ''));
        $lat = isset($payload['lat']) ? (float) $payload['lat'] : NAN;
        $lng = isset($payload['lng']) ? (float) $payload['lng'] : NAN;

        if ($nama === '') {
            throw new \InvalidArgumentException('Nama pengepul wajib diisi.');
        }
        if (is_nan($lat) || is_nan($lng) || $lat < -90 || $lat > 90 || $lng < -180 || $lng > 180) {
            throw new \InvalidArgumentException('Koordinat lintang/bujur tidak valid.');
        }

        $kecamatan = trim((string) ($payload['kecamatan'] ?? ''));
        if ($kecamatan === '') {
            $kecFeatures = WilayahModel::loadKecamatanFeatures();
            $kecamatan = WilayahModel::findKecamatanByPoint($lng, $lat, $kecFeatures, 'Pesawaran');
        }

        return [
            'nama' => $nama,
            'jenis' => 'Pengepul',
            'kecamatan' => $kecamatan,
            'alamat' => trim((string) ($payload['alamat'] ?? 'Kabupaten Pesawaran')) ?: 'Kabupaten Pesawaran',
            'kapasitas_ton_bln' => 0,
            'harga_per_kg' => 0,
            'kontak' => '-',
            'lat' => $lat,
            'lng' => $lng,
        ];
    }

    /**
     * @param array<string, mixed> $payload
     * @return array{record: array<string, mixed>, persistedTo: string}
     */
    public function create(array $payload): array
    {
        $clean = $this->validateAndSanitize($payload);

        if ($this->supabase->isConfigured()) {
            $res = $this->supabase->insert(Config::TABLE_PENGEPUL, [$clean]);
            if ($res['ok'] && is_array($res['data']) && !empty($res['data'][0])) {
                return [
                    'record' => $this->normalizeRow($res['data'][0], 0, true),
                    'persistedTo' => 'supabase',
                ];
            }
            throw new \RuntimeException('Gagal menyimpan ke Supabase: ' . ($res['error'] ?? 'HTTP ' . $res['status']));
        }

        // Simpan ke storage/local_pengepul.json (mode fallback server)
        $local = $this->readLocalStore();
        $newRecord = $this->normalizeRow(array_merge($clean, [
            'id' => 'PG-LOCAL-' . substr((string) time(), -5),
        ]), count($local), true);

        $local[] = $newRecord;
        file_put_contents($this->localStoreFile(), json_encode($local, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));

        return [
            'record' => $newRecord,
            'persistedTo' => 'local',
        ];
    }

    /**
     * Memperbarui data titik pengepul berdasarkan ID
     *
     * @param array<string, mixed> $payload
     * @return array{record: array<string, mixed>, persistedTo: string}
     */
    public function update(string $id, array $payload): array
    {
        $id = trim($id);
        if ($id === '') {
            throw new \InvalidArgumentException('ID pengepul wajib disertakan untuk pembaruan.');
        }

        $clean = $this->validateAndSanitize($payload);

        if ($this->supabase->isConfigured() && ctype_digit($id)) {
            $res = $this->supabase->update(Config::TABLE_PENGEPUL, 'id=eq.' . $id, $clean);
            if ($res['ok'] && is_array($res['data']) && !empty($res['data'][0])) {
                return [
                    'record' => $this->normalizeRow($res['data'][0], 0, true),
                    'persistedTo' => 'supabase',
                ];
            }
            if (!$res['ok']) {
                throw new \RuntimeException('Gagal memperbarui data di Supabase: ' . ($res['error'] ?? 'HTTP ' . $res['status']));
            }
        }

        // Mode fallback lokal: cek apakah ada di local_pengepul.json
        $local = $this->readLocalStore();
        $foundInLocal = false;
        foreach ($local as $idx => $row) {
            if ((string) ($row['id'] ?? '') === $id) {
                $local[$idx] = $this->normalizeRow(array_merge($clean, ['id' => $id]), $idx, true);
                $foundInLocal = true;
                break;
            }
        }
        if ($foundInLocal) {
            file_put_contents($this->localStoreFile(), json_encode($local, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        } else {
            // Simpan override untuk data simulasi/GeoJSON awal
            $state = $this->readLocalState();
            $state['updated'][$id] = array_merge($clean, ['id' => $id]);
            $this->writeLocalState($state);
        }

        return [
            'record' => $this->normalizeRow(array_merge($clean, ['id' => $id]), 0, true),
            'persistedTo' => 'local',
        ];
    }

    /**
     * Menghapus titik pengepul berdasarkan ID
     *
     * @return array{id: string, persistedTo: string}
     */
    public function delete(string $id): array
    {
        $id = trim($id);
        if ($id === '') {
            throw new \InvalidArgumentException('ID pengepul wajib disertakan untuk penghapusan.');
        }

        if ($this->supabase->isConfigured() && ctype_digit($id)) {
            $res = $this->supabase->delete(Config::TABLE_PENGEPUL, 'id=eq.' . $id);
            if ($res['ok'] && is_array($res['data']) && count($res['data']) > 0) {
                return ['id' => $id, 'persistedTo' => 'supabase'];
            }
            if ($res['ok']) {
                throw new \RuntimeException('Data pengepul tidak terhapus di Supabase (0 baris terdampak — periksa ID atau policy DELETE RLS).');
            }
            throw new \RuntimeException('Gagal menghapus data di Supabase: ' . ($res['error'] ?? 'HTTP ' . $res['status']));
        }

        // Mode fallback lokal
        $local = $this->readLocalStore();
        $filtered = array_values(array_filter($local, fn($row) => (string) ($row['id'] ?? '') !== $id));
        if (count($filtered) !== count($local)) {
            file_put_contents($this->localStoreFile(), json_encode($filtered, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        }

        $state = $this->readLocalState();
        if (!in_array($id, $state['deleted'], true)) {
            $state['deleted'][] = $id;
        }
        unset($state['updated'][$id]);
        $this->writeLocalState($state);

        return ['id' => $id, 'persistedTo' => 'local'];
    }

    public function resetLocal(): void
    {
        foreach ([$this->localStoreFile(), $this->localStateFile()] as $file) {
            if (is_file($file)) {
                @unlink($file);
            }
        }
    }

    /**
     * @return array{updated: array<string, array<string, mixed>>, deleted: array<int, string>}
     */
    private function readLocalState(): array
    {
        $file = $this->localStateFile();
        if (!is_file($file)) {
            return ['updated' => [], 'deleted' => []];
        }
        $decoded = json_decode((string) file_get_contents($file), true);
        if (!is_array($decoded)) {
            return ['updated' => [], 'deleted' => []];
        }
        return [
            'updated' => is_array($decoded['updated'] ?? null) ? $decoded['updated'] : [],
            'deleted' => is_array($decoded['deleted'] ?? null) ? array_values($decoded['deleted']) : [],
        ];
    }

    /**
     * @param array{updated: array<string, array<string, mixed>>, deleted: array<int, string>} $state
     */
    private function writeLocalState(array $state): void
    {
        file_put_contents($this->localStateFile(), json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function readLocalStore(): array
    {
        $file = $this->localStoreFile();
        if (!is_file($file)) {
            return [];
        }
        $decoded = json_decode((string) file_get_contents($file), true);
        return is_array($decoded) ? $decoded : [];
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function normalizeRow(array $row, int $idx, bool $isUserAdded): array
    {
        $rawId = $row['id'] ?? null;
        $id = ($rawId !== null && trim((string) $rawId) !== '') ? (string) $rawId : ('PG-' . ($idx + 1));

        return [
            'id' => $id,
            'nama' => (string) ($row['nama'] ?? $row['nama_pengepul'] ?? $row['Name'] ?? $row['name'] ?? 'Pengepul Kakao'),
            'jenis' => 'Pengepul',
            'kecamatan' => (string) ($row['kecamatan'] ?? $row['nama_kecamatan'] ?? 'Gedong Tataan'),
            'alamat' => (string) ($row['alamat'] ?? $row['description'] ?? '-'),
            'kapasitas_ton_bln' => (float) ($row['kapasitas_ton_bln'] ?? $row['kapasitas'] ?? 25),
            'harga_per_kg' => (int) ($row['harga_per_kg'] ?? 51000),
            'kontak' => (string) ($row['kontak'] ?? '-'),
            'lat' => (float) ($row['lat'] ?? $row['latitude'] ?? $row['Latitude'] ?? 0),
            'lng' => (float) ($row['lng'] ?? $row['longitude'] ?? $row['Longtitude'] ?? $row['lon'] ?? 0),
            'isUserAdded' => $isUserAdded || !empty($row['isUserAdded']),
        ];
    }
}
