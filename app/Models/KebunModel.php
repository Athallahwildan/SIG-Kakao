<?php
declare(strict_types=1);

namespace App\Models;

use App\Config\Config;
use App\Core\SupabaseClient;

/**
 * KebunModel.php
 * Mengelola operasi CRUD poligon sentra kebun kakao:
 * 1. Prioritas utama: Supabase PostgreSQL + PostGIS (tabel `kebun_kakao`)
 * 2. Fallback otomatis: GeoJSON / FallbackDataModel + overlay `storage/local_kebun.json` & `storage/local_kebun_state.json`
 */
class KebunModel
{
    private SupabaseClient $supabase;
    private WilayahModel $wilayah;

    public function __construct(?SupabaseClient $supabase = null, ?WilayahModel $wilayahModel = null)
    {
        $this->supabase = $supabase ?? new SupabaseClient();
        $this->wilayah = $wilayahModel ?? new WilayahModel($this->supabase);
    }

    private function localStoreFile(): string
    {
        return Config::storageDir() . DIRECTORY_SEPARATOR . 'local_kebun.json';
    }

    private function localStateFile(): string
    {
        return Config::storageDir() . DIRECTORY_SEPARATOR . 'local_kebun_state.json';
    }

    /**
     * Memuat seluruh FeatureCollection kebun beserta overlay/penghapusan lokal.
     *
     * @param array<int, array<string, mixed>> $kecFeatures
     * @return array{data: array<string, mixed>, source: string}
     */
    public function getAll(array $kecFeatures = []): array
    {
        $base = $this->wilayah->loadBaseKebun($kecFeatures);
        $source = (string) ($base['source'] ?? 'simulasi');
        $rawFeatures = is_array($base['data']['features'] ?? null) ? $base['data']['features'] : [];

        $features = [];
        foreach ($rawFeatures as $idx => $feat) {
            if (!is_array($feat)) {
                continue;
            }
            $features[] = $this->normalizeFeature($feat, $idx, false);
        }

        $localFeatures = $this->readLocalStore();
        foreach ($localFeatures as $idx => $feat) {
            if (!is_array($feat)) {
                continue;
            }
            $features[] = $this->normalizeFeature($feat, count($features) + $idx, true);
        }

        $state = $this->readLocalState();
        $deletedSet = array_flip($state['deleted']);
        $updatedMap = $state['updated'];

        $finalFeatures = [];
        foreach ($features as $feat) {
            $id = (string) ($feat['properties']['id'] ?? '');
            if ($id !== '' && isset($deletedSet[$id])) {
                continue;
            }
            if ($id !== '' && isset($updatedMap[$id]) && is_array($updatedMap[$id])) {
                $feat = $this->normalizeFeature($updatedMap[$id], 0, true);
                $feat['properties']['id'] = $id;
            }
            $finalFeatures[] = $feat;
        }

        return [
            'data' => [
                'type' => 'FeatureCollection',
                'features' => $finalFeatures,
            ],
            'source' => $source,
        ];
    }

    /**
     * Menambahkan sentra kebun kakao baru (poligon).
     *
     * @param array<string, mixed> $payload
     * @return array{feature: array<string, mixed>, persistedTo: string, warning: ?string}
     */
    public function create(array $payload): array
    {
        $sanitized = $this->validateAndSanitize($payload, null);
        $warning = null;

        if ($this->supabase->isConfigured()) {
            $res = $this->supabase->insert(Config::TABLE_KEBUN, [$sanitized['dbRow']]);
            if ($res['ok'] && is_array($res['data']) && !empty($res['data'][0])) {
                $row = $res['data'][0];
                $newId = (string) ($row['id'] ?? '');
                if ($newId !== '') {
                    $feature = $this->buildFeature($newId, $sanitized['props'], $sanitized['geometry'], false);
                    return [
                        'feature' => $feature,
                        'persistedTo' => 'supabase',
                        'warning' => null,
                    ];
                }
            }
            $warning = 'Supabase tidak menerima penulisan tabel kebun_kakao (' . ($res['error'] ?? 'HTTP ' . $res['status']) . '), data disimpan ke penyimpanan lokal.';
        }

        $local = $this->readLocalStore();
        $newId = 'KB-LOCAL-' . substr((string) time(), -5) . '-' . random_int(10, 99);
        $feature = $this->buildFeature($newId, $sanitized['props'], $sanitized['geometry'], true);

        $local[] = $feature;
        $this->writeLocalStore($local);

        return [
            'feature' => $feature,
            'persistedTo' => 'local',
            'warning' => $warning,
        ];
    }

    /**
     * Memperbarui data & poligon sentra kebun berdasarkan ID.
     *
     * @param array<string, mixed> $payload
     * @return array{feature: array<string, mixed>, persistedTo: string, warning: ?string}
     */
    public function update(string $id, array $payload): array
    {
        $id = trim($id);
        if ($id === '') {
            throw new \InvalidArgumentException('ID kebun wajib disertakan untuk pembaruan.');
        }

        $existingFeature = $this->findFeatureById($id);
        if ($existingFeature === null) {
            throw new \InvalidArgumentException('Data kebun dengan ID "' . $id . '" tidak ditemukan.');
        }

        $existingGeometry = is_array($existingFeature['geometry'] ?? null) ? $existingFeature['geometry'] : null;
        $sanitized = $this->validateAndSanitize($payload, $existingGeometry);
        $warning = null;

        if ($this->supabase->isConfigured() && ctype_digit($id)) {
            $res = $this->supabase->update(Config::TABLE_KEBUN, 'id=eq.' . $id, $sanitized['dbRow']);
            if ($res['ok'] && is_array($res['data']) && !empty($res['data'][0])) {
                $this->clearLocalEntry($id);
                $feature = $this->buildFeature($id, $sanitized['props'], $sanitized['geometry'], false);
                return [
                    'feature' => $feature,
                    'persistedTo' => 'supabase',
                    'warning' => null,
                ];
            }
            $warning = $res['ok']
                ? 'Supabase tidak memperbarui baris pada tabel kebun_kakao (0 baris terdampak — pastikan policy UPDATE RLS aktif), perubahan disimpan ke penyimpanan lokal.'
                : 'Supabase gagal memperbarui tabel kebun_kakao (' . ($res['error'] ?? 'HTTP ' . $res['status']) . '), perubahan disimpan ke penyimpanan lokal.';
        }

        $feature = $this->buildFeature($id, $sanitized['props'], $sanitized['geometry'], true);
        $local = $this->readLocalStore();
        $foundInLocal = false;
        foreach ($local as $idx => $row) {
            if ((string) ($row['properties']['id'] ?? '') === $id) {
                $local[$idx] = $feature;
                $foundInLocal = true;
                break;
            }
        }

        if ($foundInLocal) {
            $this->writeLocalStore($local);
        } else {
            $state = $this->readLocalState();
            $state['updated'][$id] = $feature;
            $this->writeLocalState($state);
        }

        return [
            'feature' => $feature,
            'persistedTo' => 'local',
            'warning' => $warning,
        ];
    }

    /**
     * Menghapus sentra kebun berdasarkan ID.
     *
     * @return array{id: string, persistedTo: string, warning: ?string}
     */
    public function delete(string $id): array
    {
        $id = trim($id);
        if ($id === '') {
            throw new \InvalidArgumentException('ID kebun wajib disertakan untuk penghapusan.');
        }

        $warning = null;
        if ($this->supabase->isConfigured() && ctype_digit($id)) {
            $res = $this->supabase->delete(Config::TABLE_KEBUN, 'id=eq.' . $id);
            if ($res['ok'] && is_array($res['data']) && count($res['data']) > 0) {
                $this->clearLocalEntry($id);
                return [
                    'id' => $id,
                    'persistedTo' => 'supabase',
                    'warning' => null,
                ];
            }
            $warning = $res['ok']
                ? 'Supabase tidak menghapus baris (0 baris terdampak — pastikan policy DELETE RLS aktif pada tabel kebun_kakao), data ditandai terhapus di penyimpanan lokal.'
                : 'Supabase gagal menghapus pada tabel kebun_kakao (' . ($res['error'] ?? 'HTTP ' . $res['status']) . '), data ditandai terhapus di penyimpanan lokal.';
        }

        $local = $this->readLocalStore();
        $filtered = array_values(array_filter(
            $local,
            fn($row) => (string) ($row['properties']['id'] ?? '') !== $id
        ));
        if (count($filtered) !== count($local)) {
            $this->writeLocalStore($filtered);
        }

        $state = $this->readLocalState();
        if (!in_array($id, $state['deleted'], true)) {
            $state['deleted'][] = $id;
        }
        unset($state['updated'][$id]);
        $this->writeLocalState($state);

        return [
            'id' => $id,
            'persistedTo' => 'local',
            'warning' => $warning,
        ];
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
     * @return ?array<string, mixed>
     */
    private function findFeatureById(string $id): ?array
    {
        $all = $this->getAll();
        foreach ($all['data']['features'] ?? [] as $feat) {
            if ((string) ($feat['properties']['id'] ?? '') === $id) {
                return $feat;
            }
        }
        return null;
    }

    /**
     * @param array<string, mixed> $payload
     * @param ?array<string, mixed> $existingGeometry
     * @return array{dbRow: array<string, mixed>, props: array<string, mixed>, geometry: array<string, mixed>}
     */
    private function validateAndSanitize(array $payload, ?array $existingGeometry = null): array
    {
        $nama = trim((string) ($payload['nama'] ?? ''));
        if ($nama === '') {
            throw new \InvalidArgumentException('Nama sentra kebun wajib diisi.');
        }

        $rawGeom = $payload['geometry'] ?? null;
        if (is_array($rawGeom) && !empty($rawGeom)) {
            $geometry = $this->normalizeMultiPolygon($rawGeom);
        } elseif ($existingGeometry !== null && !empty($existingGeometry)) {
            $geometry = $this->normalizeMultiPolygon($existingGeometry);
        } else {
            throw new \InvalidArgumentException('Poligon area kebun wajib digambar di peta (minimal 3 titik).');
        }

        [$cLng, $cLat] = $this->computeCentroid($geometry);

        $kecamatan = trim((string) ($payload['kecamatan'] ?? ''));
        if ($kecamatan === '' || strtoupper($kecamatan) === 'AUTO') {
            $kecFeatures = WilayahModel::loadKecamatanFeatures();
            $kecamatan = WilayahModel::findKecamatanByPoint($cLng, $cLat, $kecFeatures, 'Pesawaran');
        }

        $desa = trim((string) ($payload['desa'] ?? '-'));
        if ($desa === '') {
            $desa = '-';
        }

        $poktan = trim((string) ($payload['poktan'] ?? '-'));
        if ($poktan === '') {
            $poktan = '-';
        }

        $luasHa = isset($payload['luas_ha']) ? (float) $payload['luas_ha'] : 1.0;
        if (!is_finite($luasHa) || $luasHa <= 0) {
            $luasHa = 1.0;
        }
        $luasHa = round($luasHa, 2);

        $produksiTon = isset($payload['produksi_ton']) ? (float) $payload['produksi_ton'] : 0.0;
        if (!is_finite($produksiTon) || $produksiTon < 0) {
            $produksiTon = 0.0;
        }
        $produksiTon = round($produksiTon, 2);

        $kondisiJalan = trim((string) ($payload['kondisi_jalan'] ?? 'Sedang'));
        if (!in_array($kondisiJalan, ['Baik', 'Sedang', 'Rusak'], true)) {
            $kondisiJalan = 'Sedang';
        }

        $props = [
            'nama' => $nama,
            'kecamatan' => $kecamatan,
            'desa' => $desa,
            'poktan' => $poktan,
            'luas_ha' => $luasHa,
            'produksi_ton' => $produksiTon,
            'kondisi_jalan' => $kondisiJalan,
            'centroid_lng' => round($cLng, 6),
            'centroid_lat' => round($cLat, 6),
        ];

        $dbRow = [
            'nama' => $nama,
            'kecamatan' => $kecamatan,
            'desa' => $desa,
            'poktan' => $poktan,
            'luas_ha' => $luasHa,
            'produksi_ton' => $produksiTon,
            'kondisi_jalan' => $kondisiJalan,
            'geom' => $this->geometryToEwkt($geometry),
        ];

        return [
            'dbRow' => $dbRow,
            'props' => $props,
            'geometry' => $geometry,
        ];
    }

    /**
     * Menormalkan Polygon atau MultiPolygon GeoJSON menjadi MultiPolygon valid berlingkar tertutup.
     *
     * @param array<string, mixed> $geometry
     * @return array{type: string, coordinates: array<int, array<int, array<int, array<int, float>>>>}
     */
    private function normalizeMultiPolygon(array $geometry): array
    {
        $type = (string) ($geometry['type'] ?? '');
        $coords = $geometry['coordinates'] ?? null;

        if (!is_array($coords) || empty($coords)) {
            throw new \InvalidArgumentException('Koordinat poligon tidak valid.');
        }

        if ($type === 'Polygon') {
            $polygons = [$coords];
        } elseif ($type === 'MultiPolygon') {
            $polygons = $coords;
        } else {
            throw new \InvalidArgumentException('Geometri kebun harus berupa Polygon atau MultiPolygon.');
        }

        $normalizedPolygons = [];
        foreach ($polygons as $rings) {
            if (!is_array($rings) || empty($rings)) {
                continue;
            }
            $normalizedRings = [];
            foreach ($rings as $ringIdx => $ring) {
                if (!is_array($ring)) {
                    continue;
                }
                $cleanRing = [];
                foreach ($ring as $pt) {
                    if (!is_array($pt) || count($pt) < 2) {
                        continue;
                    }
                    $lng = (float) $pt[0];
                    $lat = (float) $pt[1];
                    if (!is_finite($lng) || !is_finite($lat) || $lng < -180 || $lng > 180 || $lat < -90 || $lat > 90) {
                        throw new \InvalidArgumentException('Koordinat titik poligon berada di luar rentang WGS 84.');
                    }
                    $cleanRing[] = [round($lng, 6), round($lat, 6)];
                }

                if (count($cleanRing) < 3) {
                    if ($ringIdx === 0) {
                        throw new \InvalidArgumentException('Poligon area kebun minimal memiliki 3 titik sudut.');
                    }
                    continue;
                }

                $first = $cleanRing[0];
                $last = $cleanRing[count($cleanRing) - 1];
                if ($first[0] !== $last[0] || $first[1] !== $last[1]) {
                    $cleanRing[] = $first;
                }

                // Pastikan ada minimal 3 titik unik (4 titik setelah ring ditutup)
                $uniqueCheck = [];
                foreach (array_slice($cleanRing, 0, -1) as $pt) {
                    $uniqueCheck[$pt[0] . ',' . $pt[1]] = true;
                }
                if (count($uniqueCheck) < 3) {
                    if ($ringIdx === 0) {
                        throw new \InvalidArgumentException('Poligon area kebun minimal memiliki 3 titik koordinat berbeda.');
                    }
                    continue;
                }

                $normalizedRings[] = $cleanRing;
            }

            if (!empty($normalizedRings)) {
                $normalizedPolygons[] = $normalizedRings;
            }
        }

        if (empty($normalizedPolygons)) {
            throw new \InvalidArgumentException('Poligon area kebun minimal memiliki 3 titik koordinat.');
        }

        return [
            'type' => 'MultiPolygon',
            'coordinates' => $normalizedPolygons,
        ];
    }

    /**
     * Mengubah GeoJSON MultiPolygon menjadi string EWKT SRID=4326 untuk PostgREST / PostGIS.
     *
     * @param array<string, mixed> $multiPolygon
     */
    private function geometryToEwkt(array $multiPolygon): string
    {
        $polyStrings = [];
        foreach ($multiPolygon['coordinates'] ?? [] as $rings) {
            $ringStrings = [];
            foreach ($rings as $ring) {
                $ptStrings = [];
                foreach ($ring as $pt) {
                    $ptStrings[] = sprintf('%.6F %.6F', (float) $pt[0], (float) $pt[1]);
                }
                $ringStrings[] = '(' . implode(', ', $ptStrings) . ')';
            }
            $polyStrings[] = '(' . implode(', ', $ringStrings) . ')';
        }
        return 'SRID=4326;MULTIPOLYGON(' . implode(', ', $polyStrings) . ')';
    }

    /**
     * Menghitung centroid rata-rata dari cincin luar pertama MultiPolygon.
     *
     * @param array<string, mixed> $multiPolygon
     * @return array{0: float, 1: float}
     */
    private function computeCentroid(array $multiPolygon): array
    {
        $ring = $multiPolygon['coordinates'][0][0] ?? [];
        if (empty($ring)) {
            return [105.125, -5.485];
        }

        $count = count($ring);
        if ($count > 1) {
            $first = $ring[0];
            $last = $ring[$count - 1];
            if ($first[0] === $last[0] && $first[1] === $last[1]) {
                $ring = array_slice($ring, 0, -1);
            }
        }

        $n = count($ring);
        if ($n === 0) {
            return [105.125, -5.485];
        }

        $sumX = 0.0;
        $sumY = 0.0;
        foreach ($ring as $pt) {
            $sumX += (float) $pt[0];
            $sumY += (float) $pt[1];
        }

        return [$sumX / $n, $sumY / $n];
    }

    /**
     * @param array<string, mixed> $props
     * @param array<string, mixed> $geometry
     * @return array<string, mixed>
     */
    private function buildFeature(string $id, array $props, array $geometry, bool $isUserAdded): array
    {
        return [
            'type' => 'Feature',
            'properties' => array_merge($props, [
                'id' => $id,
                'isUserAdded' => $isUserAdded,
            ]),
            'geometry' => $geometry,
        ];
    }

    /**
     * @param array<string, mixed> $feat
     * @return array<string, mixed>
     */
    private function normalizeFeature(array $feat, int $idx, bool $isUserAdded): array
    {
        $props = is_array($feat['properties'] ?? null) ? $feat['properties'] : [];
        $geom = is_array($feat['geometry'] ?? null) ? $feat['geometry'] : ['type' => 'Point', 'coordinates' => [105.125, -5.485]];

        $rawId = $props['id'] ?? null;
        $id = ($rawId !== null && trim((string) $rawId) !== '') ? (string) $rawId : ('KB-' . ($idx + 1));

        $cLng = isset($props['centroid_lng']) ? (float) $props['centroid_lng'] : null;
        $cLat = isset($props['centroid_lat']) ? (float) $props['centroid_lat'] : null;
        if ($cLng === null || $cLat === null) {
            if (($geom['type'] ?? '') === 'Point' && is_array($geom['coordinates'] ?? null)) {
                $cLng = (float) ($geom['coordinates'][0] ?? 105.125);
                $cLat = (float) ($geom['coordinates'][1] ?? -5.485);
            } elseif (in_array(($geom['type'] ?? ''), ['Polygon', 'MultiPolygon'], true)) {
                $mp = ($geom['type'] ?? '') === 'Polygon'
                    ? ['type' => 'MultiPolygon', 'coordinates' => [$geom['coordinates'] ?? []]]
                    : $geom;
                [$cLng, $cLat] = $this->computeCentroid($mp);
            } else {
                $cLng = 105.125;
                $cLat = -5.485;
            }
        }

        $props['id'] = $id;
        $props['nama'] = (string) ($props['nama'] ?? ('Sentra Kebun #' . ($idx + 1)));
        $props['kecamatan'] = (string) ($props['kecamatan'] ?? $props['nama_kecamatan'] ?? 'Pesawaran');
        $props['desa'] = (string) ($props['desa'] ?? '-');
        $props['poktan'] = (string) ($props['poktan'] ?? '-');
        $props['luas_ha'] = isset($props['luas_ha']) ? (float) $props['luas_ha'] : 15.0;
        $props['produksi_ton'] = isset($props['produksi_ton']) ? (float) $props['produksi_ton'] : 12.0;
        $props['kondisi_jalan'] = (string) ($props['kondisi_jalan'] ?? 'Sedang');
        $props['centroid_lng'] = round((float) $cLng, 6);
        $props['centroid_lat'] = round((float) $cLat, 6);
        $props['isUserAdded'] = $isUserAdded || !empty($props['isUserAdded']);

        return [
            'type' => 'Feature',
            'properties' => $props,
            'geometry' => $geom,
        ];
    }

    private function clearLocalEntry(string $id): void
    {
        $state = $this->readLocalState();
        $changed = false;
        if (isset($state['updated'][$id])) {
            unset($state['updated'][$id]);
            $changed = true;
        }
        $filteredDeleted = array_values(array_filter($state['deleted'], fn($d) => (string) $d !== $id));
        if (count($filteredDeleted) !== count($state['deleted'])) {
            $state['deleted'] = $filteredDeleted;
            $changed = true;
        }
        if ($changed) {
            $this->writeLocalState($state);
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
     * @param array<int, array<string, mixed>> $rows
     */
    private function writeLocalStore(array $rows): void
    {
        file_put_contents($this->localStoreFile(), json_encode($rows, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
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
}
