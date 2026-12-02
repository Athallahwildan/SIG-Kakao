<?php
declare(strict_types=1);

namespace App\Models;

use App\Config\Config;
use App\Core\SupabaseClient;

/**
 * WilayahModel.php
 * Memuat layer vektor GeoJSON asli dari public/data/*.geojson bila tersedia & memiliki fitur,
 * mendukung pembacaan kebun_kakao langsung dari Supabase PostGIS bila tersedia,
 * mendukung variasi nama berkas QGIS (batas_kecamatan.geojson, batas_kabupaten.geojson),
 * konversi otomatis UTM 48S (EPSG:32748) -> WGS 84 (EPSG:4326) & poligon kebun,
 * serta fallback ke FallbackDataModel jika belum ada/masih kosong.
 */
class WilayahModel
{
    private SupabaseClient $supabase;
    /** @var ?array<int, array<string, mixed>> */
    private static ?array $cachedKecamatanFeatures = null;
    /** @var array<int, array{0: float, 1: float, 2: float, 3: float}> */
    private static array $cachedKecamatanBboxes = [];

    public function __construct(?SupabaseClient $supabase = null)
    {
        $this->supabase = $supabase ?? new SupabaseClient();
    }

    /**
     * @return array{kecamatan: array<string, mixed>, kebun: array<string, mixed>, jalan: array<string, mixed>, layerTambahan: array<string, mixed>, sources: array<string, string>}
     */
    public function getSpatialLayers(bool $allowStaticRef = false): array
    {
        $kec = $allowStaticRef
            ? $this->resolveStaticOrFallback(['kecamatan.geojson', 'batas_kecamatan.geojson'], fn() => FallbackDataModel::getKecamatanGeoJSON())
            : $this->loadFirstAvailableGeoJson(['kecamatan.geojson', 'batas_kecamatan.geojson'], fn() => FallbackDataModel::getKecamatanGeoJSON());
        if (!$allowStaticRef && $kec['source'] === 'geojson') {
            $kec['data'] = $this->enrichKecamatanGeoJson($kec['data']);
        }

        $kecFeatures = $allowStaticRef ? [] : ($kec['data']['features'] ?? []);

        $keb = (new KebunModel($this->supabase, $this))->getAll($kecFeatures);

        $jln = $allowStaticRef
            ? $this->resolveStaticOrFallback(['jalan_pesawaran.geojson'], fn() => FallbackDataModel::getJalanGeoJSON())
            : $this->loadFirstAvailableGeoJson(['jalan_pesawaran.geojson'], fn() => FallbackDataModel::getJalanGeoJSON());

        $ext = $allowStaticRef
            ? $this->resolveStaticOrFallback(['layer_tambahan.geojson', 'batas_kabupaten.geojson'], fn() => ['type' => 'FeatureCollection', 'features' => []])
            : $this->loadFirstAvailableGeoJson(['layer_tambahan.geojson', 'batas_kabupaten.geojson'], fn() => ['type' => 'FeatureCollection', 'features' => []]);

        return [
            'kecamatan' => $kec['data'],
            'kebun' => $keb['data'],
            'jalan' => $jln['data'],
            'layerTambahan' => $ext['data'],
            'sources' => [
                'kecamatan' => $kec['source'],
                'kebun' => $keb['source'],
                'jalan' => $jln['source'],
                'layerTambahan' => $ext['source'] === 'geojson' ? 'geojson' : 'kosong',
            ],
        ];
    }

    /**
     * Memuat layer dasar kebun_kakao dari Supabase PostGIS, GeoJSON lokal, atau fallback simulasi.
     *
     * @param array<int, array<string, mixed>> $kecFeatures
     * @return array{data: array<string, mixed>, source: string}
     */
    public function loadBaseKebun(array $kecFeatures = []): array
    {
        $keb = $this->loadKebunFromSupabase();
        if ($keb !== null) {
            return $keb;
        }

        $keb = $this->loadFirstAvailableGeoJson(
            ['kebun_kakao.geojson'],
            fn() => FallbackDataModel::getKebunGeoJSON()
        );
        if ($keb['source'] === 'geojson') {
            if (empty($kecFeatures)) {
                $kecFeatures = self::loadKecamatanFeatures();
            }
            $keb['data'] = $this->normalizeKebunGeoJson($keb['data'], $kecFeatures);
        }

        return $keb;
    }

    /**
     * Memuat layer kebun_kakao dari Supabase PostGIS (RPC get_kebun_kakao_geojson) bila tersedia & terisi.
     *
     * @return ?array{data: array<string, mixed>, source: string}
     */
    private function loadKebunFromSupabase(): ?array
    {
        if (!$this->supabase->isConfigured()) {
            return null;
        }
        $res = $this->supabase->rpc('get_kebun_kakao_geojson');
        if (
            $res['ok']
            && is_array($res['data'])
            && ($res['data']['type'] ?? '') === 'FeatureCollection'
            && !empty($res['data']['features'])
        ) {
            return ['data' => $res['data'], 'source' => 'supabase'];
        }
        return null;
    }

    /**
     * Mengembalikan referensi file statis GeoJSON agar tidak membebani RAM PHP.
     *
     * @param array<int, string> $fileNames
     * @param callable(): array<string, mixed> $fallbackFn
     * @return array{data: array<string, mixed>, source: string}
     */
    private function resolveStaticOrFallback(array $fileNames, callable $fallbackFn): array
    {
        $dataDir = Config::publicDir() . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR;
        foreach ($fileNames as $fileName) {
            $path = $dataDir . $fileName;
            if (is_file($path) && filesize($path) > 600) {
                return [
                    'data' => ['staticFile' => 'data/' . $fileName],
                    'source' => 'geojson',
                ];
            }
        }
        return ['data' => $fallbackFn(), 'source' => 'simulasi'];
    }

    /**
     * Memuat GeoJSON kecamatan aktif (untuk pencocokan titik-dalam-poligon).
     *
     * @return array<int, array<string, mixed>>
     */
    public static function loadKecamatanFeatures(): array
    {
        if (self::$cachedKecamatanFeatures !== null) {
            return self::$cachedKecamatanFeatures;
        }
        $model = new self();
        $kec = $model->loadFirstAvailableGeoJson(
            ['kecamatan.geojson', 'batas_kecamatan.geojson'],
            fn() => FallbackDataModel::getKecamatanGeoJSON()
        );
        self::$cachedKecamatanFeatures = $kec['data']['features'] ?? [];
        self::$cachedKecamatanBboxes = [];
        return self::$cachedKecamatanFeatures;
    }

    /**
     * Mencari nama kecamatan berdasarkan titik koordinat [lng, lat] (Point-in-Polygon).
     *
     * @param array<int, array<string, mixed>> $kecFeatures
     */
    public static function findKecamatanByPoint(float $lng, float $lat, array $kecFeatures, string $default = 'Gedong Tataan'): string
    {
        foreach ($kecFeatures as $idx => $feat) {
            $geom = $feat['geometry'] ?? null;
            if (!is_array($geom)) {
                continue;
            }
            $bbox = self::$cachedKecamatanBboxes[$idx] ?? null;
            if ($bbox === null) {
                $bbox = self::computeGeometryBbox($geom);
                if ($bbox !== null) {
                    self::$cachedKecamatanBboxes[$idx] = $bbox;
                }
            }
            if ($bbox !== null && ($lng < $bbox[0] || $lng > $bbox[1] || $lat < $bbox[2] || $lat > $bbox[3])) {
                continue;
            }
            if (self::pointInGeometry($lng, $lat, $geom)) {
                $props = $feat['properties'] ?? [];
                $name = $props['nama_kecamatan'] ?? $props['NAMOBJ'] ?? $props['WADMKC'] ?? null;
                if (is_string($name) && trim($name) !== '') {
                    return trim($name);
                }
            }
        }
        return $default;
    }

    /**
     * @param array<string, mixed> $geometry
     * @return ?array{0: float, 1: float, 2: float, 3: float}
     */
    private static function computeGeometryBbox(array $geometry): ?array
    {
        $type = $geometry['type'] ?? '';
        $coords = $geometry['coordinates'] ?? [];
        $polys = $type === 'Polygon' ? [$coords] : ($type === 'MultiPolygon' ? $coords : []);
        if (empty($polys)) {
            return null;
        }
        $minX = INF;
        $maxX = -INF;
        $minY = INF;
        $maxY = -INF;
        foreach ($polys as $rings) {
            $outer = $rings[0] ?? [];
            foreach ($outer as $pt) {
                $x = (float) ($pt[0] ?? 0);
                $y = (float) ($pt[1] ?? 0);
                if ($x < $minX) $minX = $x;
                if ($x > $maxX) $maxX = $x;
                if ($y < $minY) $minY = $y;
                if ($y > $maxY) $maxY = $y;
            }
        }
        return is_finite($minX) ? [$minX, $maxX, $minY, $maxY] : null;
    }

    /**
     * @param array<int, string> $fileNames
     * @param callable(): array<string, mixed> $fallbackFn
     * @return array{data: array<string, mixed>, source: string}
     */
    private function loadFirstAvailableGeoJson(array $fileNames, callable $fallbackFn): array
    {
        $dataDir = Config::publicDir() . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR;
        foreach ($fileNames as $fileName) {
            $path = $dataDir . $fileName;
            if (is_file($path)) {
                $decoded = json_decode((string) file_get_contents($path), true);
                if (is_array($decoded) && ($decoded['type'] ?? '') === 'FeatureCollection' && !empty($decoded['features'])) {
                    return ['data' => $decoded, 'source' => 'geojson'];
                }
            }
        }
        return ['data' => $fallbackFn(), 'source' => 'simulasi'];
    }

    /**
     * Melengkapi atribut lereng_persen, elevasi_mdpl, dan data kakao bila GeoJSON QGIS
     * hanya berisi batas administrasi (mis. NAMOBJ / WADMKC).
     *
     * @param array<string, mixed> $fc
     * @return array<string, mixed>
     */
    private function enrichKecamatanGeoJson(array $fc): array
    {
        $fallback = FallbackDataModel::getKecamatanGeoJSON();
        $refMap = [];
        foreach ($fallback['features'] as $f) {
            $p = $f['properties'] ?? [];
            $key = strtolower(trim((string) ($p['nama_kecamatan'] ?? '')));
            if ($key !== '') {
                $refMap[$key] = $p;
            }
        }

        foreach ($fc['features'] as &$feat) {
            $props = $feat['properties'] ?? [];
            $nama = trim((string) ($props['nama_kecamatan'] ?? $props['NAMOBJ'] ?? $props['WADMKC'] ?? ''));
            $ref = $refMap[strtolower($nama)] ?? null;

            if ($nama !== '' && empty($props['nama_kecamatan'])) {
                $props['nama_kecamatan'] = $nama;
            }
            if ($ref !== null) {
                foreach (['kode_kec', 'lereng_persen', 'elevasi_mdpl', 'luas_ha', 'luas_kakao_ha', 'produksi_ton'] as $field) {
                    if (!isset($props[$field]) || $props[$field] === null || $props[$field] === '') {
                        $props[$field] = $ref[$field];
                    }
                }
            }
            $feat['properties'] = $props;
        }
        unset($feat);

        return $fc;
    }

    /**
     * Menormalkan layer kebun kakao:
     * - Reproyeksi otomatis bila CRS adalah UTM Zone 48S (EPSG:32748) ke WGS 84 (EPSG:4326)
     * - Konversi Polygon/MultiPolygon ke Point centroid agar kompatibel dengan analisis Turf.js
     * - Melengkapi nama & kecamatan otomatis via Point-in-Polygon
     *
     * @param array<string, mixed> $fc
     * @param array<int, array<string, mixed>> $kecFeatures
     * @return array<string, mixed>
     */
    public function normalizeKebunGeoJson(array $fc, array $kecFeatures): array
    {
        $crsName = (string) ($fc['crs']['properties']['name'] ?? '');
        $isUtm48S = str_contains($crsName, '32748');
        $normalizedFeatures = [];

        foreach ($fc['features'] as $idx => $feat) {
            $geom = $feat['geometry'] ?? null;
            if (!is_array($geom) || empty($geom['coordinates'])) {
                continue;
            }

            $coords = $geom['coordinates'];
            if ($isUtm48S || $this->looksLikeProjectedCoords($coords)) {
                $coords = $this->reprojectUtm48SToWgs84Recursive($coords);
            }

            $type = (string) ($geom['type'] ?? 'Point');
            $pointCoords = null;
            if ($type === 'Point') {
                $pointCoords = [(float) $coords[0], (float) $coords[1]];
            } elseif ($type === 'Polygon') {
                $pointCoords = $this->polygonCentroid($coords);
            } elseif ($type === 'MultiPolygon') {
                $pointCoords = $this->multiPolygonCentroid($coords);
            }

            if ($pointCoords === null) {
                continue;
            }

            [$lng, $lat] = $pointCoords;
            $props = $feat['properties'] ?? [];
            $kecamatan = trim((string) ($props['kecamatan'] ?? $props['nama_kecamatan'] ?? ''));
            if ($kecamatan === '') {
                $kecamatan = self::findKecamatanByPoint($lng, $lat, $kecFeatures, 'Pesawaran');
            }

            $props['id'] = (string) ($props['id'] ?? ('KB-' . ($idx + 1)));
            if (empty($props['nama'])) {
                $props['nama'] = 'Sentra Kebun #' . ($idx + 1) . ' (' . $kecamatan . ')';
            }
            $props['kecamatan'] = $kecamatan;
            $props['desa'] = (string) ($props['desa'] ?? '-');
            $props['poktan'] = (string) ($props['poktan'] ?? '-');
            $props['luas_ha'] = isset($props['luas_ha']) ? (float) $props['luas_ha'] : 15.0;
            $props['produksi_ton'] = isset($props['produksi_ton']) ? (float) $props['produksi_ton'] : 12.0;
            $props['kondisi_jalan'] = (string) ($props['kondisi_jalan'] ?? 'Sedang');
            $props['centroid_lng'] = round($lng, 6);
            $props['centroid_lat'] = round($lat, 6);

            $normalizedFeatures[] = [
                'type' => 'Feature',
                'properties' => $props,
                'geometry' => [
                    'type' => $type,
                    'coordinates' => $coords,
                ],
            ];
        }

        return [
            'type' => 'FeatureCollection',
            'features' => $normalizedFeatures,
        ];
    }

    /**
     * @param mixed $coords
     */
    private function looksLikeProjectedCoords($coords): bool
    {
        $ptr = $coords;
        while (is_array($ptr) && isset($ptr[0]) && is_array($ptr[0])) {
            $ptr = $ptr[0];
        }
        if (!is_array($ptr) || count($ptr) < 2) {
            return false;
        }
        return abs((float) $ptr[0]) > 180 || abs((float) $ptr[1]) > 90;
    }

    /**
     * @param mixed $coords
     * @return mixed
     */
    private function reprojectUtm48SToWgs84Recursive($coords)
    {
        if (!is_array($coords)) {
            return $coords;
        }
        if (isset($coords[0]) && !is_array($coords[0]) && count($coords) >= 2) {
            return $this->utm48SToWgs84((float) $coords[0], (float) $coords[1]);
        }
        return array_map(fn($c) => $this->reprojectUtm48SToWgs84Recursive($c), $coords);
    }

    /**
     * Konversi koordinat UTM Zone 48S (EPSG:32748) -> WGS 84 [lng, lat]
     *
     * @return array{0: float, 1: float}
     */
    private function utm48SToWgs84(float $easting, float $northing): array
    {
        $a = 6378137.0;
        $f = 1.0 / 298.257223563;
        $e2 = $f * (2.0 - $f);
        $ePrime2 = $e2 / (1.0 - $e2);
        $k0 = 0.9996;

        $x = $easting - 500000.0;
        $y = $northing - 10000000.0; // Southern hemisphere

        $m = $y / $k0;
        $mu = $m / ($a * (1.0 - $e2 / 4.0 - 3.0 * ($e2 ** 2) / 64.0 - 5.0 * ($e2 ** 3) / 256.0));

        $e1 = (1.0 - sqrt(1.0 - $e2)) / (1.0 + sqrt(1.0 - $e2));
        $phi1 = $mu
            + (3.0 * $e1 / 2.0 - 27.0 * ($e1 ** 3) / 32.0) * sin(2.0 * $mu)
            + (21.0 * ($e1 ** 2) / 16.0 - 55.0 * ($e1 ** 4) / 32.0) * sin(4.0 * $mu)
            + (151.0 * ($e1 ** 3) / 96.0) * sin(6.0 * $mu)
            + (1097.0 * ($e1 ** 4) / 512.0) * sin(8.0 * $mu);

        $sinPhi1 = sin($phi1);
        $cosPhi1 = cos($phi1);
        $tanPhi1 = tan($phi1);

        $n1 = $a / sqrt(1.0 - $e2 * ($sinPhi1 ** 2));
        $t1 = $tanPhi1 ** 2;
        $c1 = $ePrime2 * ($cosPhi1 ** 2);
        $r1 = $a * (1.0 - $e2) / ((1.0 - $e2 * ($sinPhi1 ** 2)) ** 1.5);
        $d = $x / ($n1 * $k0);

        $latRad = $phi1 - ($n1 * $tanPhi1 / $r1) * (
            ($d ** 2) / 2.0
            - (5.0 + 3.0 * $t1 + 10.0 * $c1 - 4.0 * ($c1 ** 2) - 9.0 * $ePrime2) * ($d ** 4) / 24.0
            + (61.0 + 90.0 * $t1 + 298.0 * $c1 + 45.0 * ($t1 ** 2) - 252.0 * $ePrime2 - 3.0 * ($c1 ** 2)) * ($d ** 6) / 720.0
        );

        $lon0 = deg2rad(105.0); // Central meridian Zone 48
        $lonRad = $lon0 + (
            $d
            - (1.0 + 2.0 * $t1 + $c1) * ($d ** 3) / 6.0
            + (5.0 - 2.0 * $c1 + 28.0 * $t1 - 3.0 * ($c1 ** 2) + 8.0 * $ePrime2 + 24.0 * ($t1 ** 2)) * ($d ** 5) / 120.0
        ) / $cosPhi1;

        return [rad2deg($lonRad), rad2deg($latRad)];
    }

    /**
     * @param array<int, array<int, array<int, float>>> $rings
     * @return ?array{0: float, 1: float}
     */
    private function polygonCentroid(array $rings): ?array
    {
        $ring = $rings[0] ?? [];
        if (empty($ring)) {
            return null;
        }
        $sumX = 0.0;
        $sumY = 0.0;
        $n = count($ring);
        foreach ($ring as $pt) {
            $sumX += (float) $pt[0];
            $sumY += (float) $pt[1];
        }
        return [$sumX / $n, $sumY / $n];
    }

    /**
     * @param array<int, array<int, array<int, array<int, float>>>> $polys
     * @return ?array{0: float, 1: float}
     */
    private function multiPolygonCentroid(array $polys): ?array
    {
        if (empty($polys)) {
            return null;
        }
        return $this->polygonCentroid($polys[0]);
    }

    /**
     * @param array<string, mixed> $geometry
     */
    private static function pointInGeometry(float $lng, float $lat, array $geometry): bool
    {
        $type = $geometry['type'] ?? '';
        $coords = $geometry['coordinates'] ?? [];
        if ($type === 'Polygon') {
            return self::pointInPolygonRings($lng, $lat, $coords);
        }
        if ($type === 'MultiPolygon') {
            foreach ($coords as $polyRings) {
                if (self::pointInPolygonRings($lng, $lat, $polyRings)) {
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * @param array<int, array<int, array<int, float>>> $rings
     */
    private static function pointInPolygonRings(float $lng, float $lat, array $rings): bool
    {
        if (empty($rings) || !self::pointInRing($lng, $lat, $rings[0])) {
            return false;
        }
        for ($i = 1, $len = count($rings); $i < $len; $i++) {
            if (self::pointInRing($lng, $lat, $rings[$i])) {
                return false; // inside hole
            }
        }
        return true;
    }

    /**
     * @param array<int, array<int, float>> $ring
     */
    private static function pointInRing(float $x, float $y, array $ring): bool
    {
        $inside = false;
        $n = count($ring);
        for ($i = 0, $j = $n - 1; $i < $n; $j = $i++) {
            $xi = (float) $ring[$i][0];
            $yi = (float) $ring[$i][1];
            $xj = (float) $ring[$j][0];
            $yj = (float) $ring[$j][1];

            $intersect = (($yi > $y) !== ($yj > $y))
                && ($x < ($xj - $xi) * ($y - $yi) / (($yj - $yi) ?: 1e-12) + $xi);
            if ($intersect) {
                $inside = !$inside;
            }
        }
        return $inside;
    }
}
