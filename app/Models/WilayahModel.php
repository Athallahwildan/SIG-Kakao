<?php
declare(strict_types=1);

namespace App\Models;

use App\Config\Config;

/**
 * WilayahModel.php
 * Memuat layer vektor GeoJSON asli dari public/data/*.geojson bila tersedia & memiliki fitur,
 * dan otomatis fallback ke FallbackDataModel jika belum ada/masih kosong.
 */
class WilayahModel
{
    /**
     * @return array{kecamatan: array<string, mixed>, kebun: array<string, mixed>, jalan: array<string, mixed>, layerTambahan: array<string, mixed>, sources: array<string, string>}
     */
    public function getSpatialLayers(): array
    {
        $kec = $this->loadGeoJsonOrFallback('kecamatan.geojson', fn() => FallbackDataModel::getKecamatanGeoJSON());
        $keb = $this->loadGeoJsonOrFallback('kebun_kakao.geojson', fn() => FallbackDataModel::getKebunGeoJSON());
        $jln = $this->loadGeoJsonOrFallback('jalan_pesawaran.geojson', fn() => FallbackDataModel::getJalanGeoJSON());
        $ext = $this->loadGeoJsonOrFallback('layer_tambahan.geojson', fn() => ['type' => 'FeatureCollection', 'features' => []]);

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
     * @param callable(): array<string, mixed> $fallbackFn
     * @return array{data: array<string, mixed>, source: string}
     */
    private function loadGeoJsonOrFallback(string $fileName, callable $fallbackFn): array
    {
        $path = Config::publicDir() . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . $fileName;
        if (is_file($path)) {
            $decoded = json_decode((string) file_get_contents($path), true);
            if (is_array($decoded) && ($decoded['type'] ?? '') === 'FeatureCollection' && !empty($decoded['features'])) {
                return ['data' => $decoded, 'source' => 'geojson'];
            }
        }
        return ['data' => $fallbackFn(), 'source' => 'simulasi'];
    }
}
