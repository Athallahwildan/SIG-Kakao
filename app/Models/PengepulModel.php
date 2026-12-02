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

    public function __construct(?SupabaseClient $supabase = null)
    {
        $this->supabase = $supabase ?? new SupabaseClient();
    }

    private function localStoreFile(): string
    {
        return Config::storageDir() . DIRECTORY_SEPARATOR . 'local_pengepul.json';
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
        }

        // Cek apakah public/data/pengepul.geojson tersedia
        $baseRecords = FallbackDataModel::getPengepulRecords();
        $source = 'simulasi';
        $geoPath = Config::publicDir() . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'pengepul.geojson';
        if (is_file($geoPath)) {
            $gj = json_decode((string) file_get_contents($geoPath), true);
            if (is_array($gj) && ($gj['type'] ?? '') === 'FeatureCollection' && !empty($gj['features'])) {
                $baseRecords = [];
                foreach ($gj['features'] as $i => $feat) {
                    $coords = $feat['geometry']['coordinates'] ?? [0, 0];
                    $props = $feat['properties'] ?? [];
                    $props['lng'] = $coords[0] ?? 0;
                    $props['lat'] = $coords[1] ?? 0;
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

        return ['records' => $baseRecords, 'source' => $source];
    }

    /**
     * @param array<string, mixed> $payload
     * @return array{record: array<string, mixed>, persistedTo: string}
     */
    public function create(array $payload): array
    {
        $nama = trim((string) ($payload['nama'] ?? ''));
        $lat = isset($payload['lat']) ? (float) $payload['lat'] : NAN;
        $lng = isset($payload['lng']) ? (float) $payload['lng'] : NAN;

        if ($nama === '') {
            throw new \InvalidArgumentException('Nama pengepul / koperasi wajib diisi.');
        }
        if (is_nan($lat) || is_nan($lng) || $lat < -90 || $lat > 90 || $lng < -180 || $lng > 180) {
            throw new \InvalidArgumentException('Koordinat lintang/bujur tidak valid.');
        }

        $clean = [
            'nama' => $nama,
            'jenis' => trim((string) ($payload['jenis'] ?? 'Koperasi')) ?: 'Koperasi',
            'kecamatan' => trim((string) ($payload['kecamatan'] ?? 'Gedong Tataan')) ?: 'Gedong Tataan',
            'alamat' => trim((string) ($payload['alamat'] ?? 'Kabupaten Pesawaran')) ?: 'Kabupaten Pesawaran',
            'kapasitas_ton_bln' => max(1, (float) ($payload['kapasitas_ton_bln'] ?? 25)),
            'harga_per_kg' => max(1000, (int) ($payload['harga_per_kg'] ?? 51500)),
            'kontak' => trim((string) ($payload['kontak'] ?? '-')) ?: '-',
            'lat' => $lat,
            'lng' => $lng,
        ];

        if ($this->supabase->isConfigured()) {
            $sbBody = $clean;
            $sbBody['geom'] = sprintf('SRID=4326;POINT(%F %F)', $lng, $lat);
            $res = $this->supabase->insert(Config::TABLE_PENGEPUL, [$sbBody]);
            if ($res['ok'] && is_array($res['data']) && !empty($res['data'][0])) {
                return [
                    'record' => $this->normalizeRow($res['data'][0], 0, true),
                    'persistedTo' => 'supabase',
                ];
            }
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

    public function resetLocal(): void
    {
        $file = $this->localStoreFile();
        if (is_file($file)) {
            @unlink($file);
        }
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
        return [
            'id' => (string) ($row['id'] ?? ('PG-' . ($idx + 1))),
            'nama' => (string) ($row['nama'] ?? $row['nama_pengepul'] ?? 'Pengepul Kakao'),
            'jenis' => (string) ($row['jenis'] ?? 'Pengepul Besar'),
            'kecamatan' => (string) ($row['kecamatan'] ?? $row['nama_kecamatan'] ?? 'Gedong Tataan'),
            'alamat' => (string) ($row['alamat'] ?? '-'),
            'kapasitas_ton_bln' => (float) ($row['kapasitas_ton_bln'] ?? $row['kapasitas'] ?? 25),
            'harga_per_kg' => (int) ($row['harga_per_kg'] ?? 51000),
            'kontak' => (string) ($row['kontak'] ?? '-'),
            'lat' => (float) ($row['lat'] ?? $row['latitude'] ?? 0),
            'lng' => (float) ($row['lng'] ?? $row['longitude'] ?? $row['lon'] ?? 0),
            'isUserAdded' => $isUserAdded || !empty($row['isUserAdded']),
        ];
    }
}
