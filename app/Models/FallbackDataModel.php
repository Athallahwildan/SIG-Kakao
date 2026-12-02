<?php
declare(strict_types=1);

namespace App\Models;

use App\Config\Config;

/**
 * FallbackDataModel.php
 * Dataset simulasi realistis Kabupaten Pesawaran (EPSG:4326) di sisi server PHP.
 * Digunakan otomatis bila file GeoJSON asli di /public/data atau kredensial Supabase belum diisi.
 */
class FallbackDataModel
{
    /**
     * 1. GeoJSON 11 Poligon Kecamatan Kabupaten Pesawaran (kontigu, simpul bersama)
     *
     * @return array<string, mixed>
     */
    public static function getKecamatanGeoJSON(): array
    {
        $n = [
            'tgNW' => [105.125, -5.125], 'tgN'  => [105.210, -5.105], 'tgNE' => [105.295, -5.145],
            'tgE'  => [105.310, -5.235], 'tgSE' => [105.245, -5.295], 'tgSW' => [105.165, -5.285], 'tgW' => [105.120, -5.215],
            'nkNW' => [105.015, -5.195], 'nkN'  => [105.075, -5.175], 'nkW'  => [104.995, -5.295],
            'nkSW' => [105.035, -5.340], 'nkS'  => [105.105, -5.330], 'nkSE' => [105.160, -5.320],
            'gtE'  => [105.240, -5.375], 'gtSE' => [105.235, -5.445], 'gtS'  => [105.155, -5.445], 'gtSW' => [105.100, -5.425],
            'wlNW' => [104.960, -5.335], 'wlW'  => [104.940, -5.415], 'wlSW' => [105.025, -5.435],
            'kdNW' => [104.915, -5.455], 'kdW'  => [104.910, -5.545], 'kdSW' => [104.965, -5.580],
            'kdS'  => [105.020, -5.555], 'kdE'  => [105.035, -5.515],
            'wkE'  => [105.145, -5.515], 'wkS'  => [105.090, -5.535],
            'tpE'  => [105.275, -5.495], 'tpSE' => [105.265, -5.565], 'tpS'  => [105.200, -5.565], 'tpSW' => [105.150, -5.555],
            'wrW'  => [104.995, -5.625], 'wrSW' => [105.035, -5.665], 'wrS'  => [105.115, -5.660], 'wrE' => [105.140, -5.610],
            'pcE'  => [105.245, -5.615], 'pcSE' => [105.220, -5.675], 'pcS'  => [105.160, -5.680],
            'mpW'  => [105.015, -5.720], 'mpSW' => [105.025, -5.765], 'mpS'  => [105.105, -5.760],
            'mpSE' => [105.175, -5.745], 'mpE'  => [105.195, -5.710],
            'ppW'  => [104.995, -5.815], 'ppSW' => [105.025, -5.875], 'ppS'  => [105.095, -5.885],
            'ppSE' => [105.155, -5.845], 'ppE'  => [105.165, -5.795],
        ];

        $items = [
            ['180903', 'Tegineneng',    'Tegineneng',    15102,  4.8,  68, 2180, 1640, 18, 'Podsolik Merah Kuning / Latosol', 1.42, [$n['tgNW'], $n['tgN'], $n['tgNE'], $n['tgE'], $n['tgSE'], $n['tgSW'], $n['tgW'], $n['tgNW']]],
            ['180902', 'Negeri Katon',  'Negeri Katon',  15268,  5.6,  92, 2940, 2390, 24, 'Latosol Coklat Kemerahan',        1.35, [$n['nkNW'], $n['nkN'], $n['tgW'], $n['tgSW'], $n['nkSE'], $n['nkS'], $n['nkSW'], $n['nkW'], $n['nkNW']]],
            ['180901', 'Gedong Tataan', 'Gedong Tataan',  9706,  7.4, 138, 4620, 4180, 36, 'Latosol / Andosol Lembah',        1.78, [$n['nkS'], $n['nkSE'], $n['tgSW'], $n['tgSE'], $n['gtE'], $n['gtSE'], $n['gtS'], $n['gtSW'], $n['nkS']]],
            ['180904', 'Way Lima',      'Way Lima',      11145, 10.2, 215, 5180, 4720, 39, 'Andosol / Latosol Subur',         1.24, [$n['wlNW'], $n['nkSW'], $n['nkS'], $n['gtSW'], $n['wlSW'], $n['wlW'], $n['wlNW']]],
            ['180907', 'Kedondong',     'Kedondong',     10248, 13.8, 295, 5890, 5410, 42, 'Andosol Vulkanik Lereng',         1.05, [$n['kdNW'], $n['wlW'], $n['wlSW'], $n['kdE'], $n['kdS'], $n['kdSW'], $n['kdW'], $n['kdNW']]],
            ['180909', 'Way Khilau',    'Gunung Sari',    7640, 11.4, 235, 4120, 3690, 31, 'Latosol Coklat',                  1.12, [$n['wlSW'], $n['gtSW'], $n['gtS'], $n['wkE'], $n['wkS'], $n['kdE'], $n['wlSW']]],
            ['180910', 'Teluk Pandan',  'Hanura',         7490, 12.6, 118, 1850, 1390, 15, 'Kambisol / Aluvial Pantai',       1.48, [$n['gtS'], $n['gtSE'], $n['tpE'], $n['tpSE'], $n['tpS'], $n['tpSW'], $n['wkE'], $n['gtS']]],
            ['180911', 'Way Ratai',     'Wates',         11840, 15.2, 340, 5460, 4950, 38, 'Andosol / Latosol Perbukitan',    0.89, [$n['kdS'], $n['kdE'], $n['wkS'], $n['wkE'], $n['tpSW'], $n['wrE'], $n['wrS'], $n['wrSW'], $n['wrW'], $n['kdS']]],
            ['180905', 'Padang Cermin', 'Padang Cermin', 12615, 13.9, 156, 3420, 2880, 26, 'Kambisol / Latosol',              0.98, [$n['tpSW'], $n['tpS'], $n['tpSE'], $n['pcE'], $n['pcSE'], $n['pcS'], $n['wrS'], $n['wrE'], $n['tpSW']]],
            ['180908', 'Marga Punduh',  'Tajur',         11065, 21.6, 265, 2790, 2140, 21, 'Podsolik / Kambisol Berbukit',    0.68, [$n['wrSW'], $n['wrS'], $n['pcS'], $n['mpE'], $n['mpSE'], $n['mpS'], $n['mpSW'], $n['mpW'], $n['wrSW']]],
            ['180906', 'Punduh Pidada', 'Bawang',        12055, 26.8, 315, 2410, 1760, 19, 'Podsolik / Regosol Lereng Curam', 0.54, [$n['mpSW'], $n['mpS'], $n['mpSE'], $n['ppE'], $n['ppSE'], $n['ppS'], $n['ppSW'], $n['ppW'], $n['mpSW']]],
        ];

        $features = [];
        foreach ($items as $it) {
            $features[] = [
                'type' => 'Feature',
                'properties' => [
                    'kode_kec' => $it[0],
                    'nama_kecamatan' => $it[1],
                    'ibu_kota' => $it[2],
                    'luas_ha' => $it[3],
                    'lereng_persen' => $it[4],
                    'elevasi_mdpl' => $it[5],
                    'luas_kakao_ha' => $it[6],
                    'produksi_ton' => $it[7],
                    'jumlah_poktan' => $it[8],
                    'jenis_tanah' => $it[9],
                    'kepadatan_jalan' => $it[10],
                ],
                'geometry' => [
                    'type' => 'Polygon',
                    'coordinates' => [$it[11]],
                ],
            ];
        }

        return [
            'type' => 'FeatureCollection',
            'name' => 'kecamatan_pesawaran_simulasi',
            'features' => $features,
        ];
    }

    /**
     * 2. 220 Rekaman Curah Hujan CHIRPS (20 Periode 2025-04 s.d. 2026-11 x 11 Kecamatan)
     *
     * @return array<int, array<string, mixed>>
     */
    public static function getRainfallRecords(): array
    {
        $basePattern = [
            '2025-04' => 218, '2025-05' => 176, '2025-06' => 134, '2025-07' => 94,
            '2025-08' => 76,  '2025-09' => 108, '2025-10' => 168, '2025-11' => 248,
            '2025-12' => 312, '2026-01' => 338, '2026-02' => 296, '2026-03' => 264,
            '2026-04' => 205, '2026-05' => 162, '2026-06' => 124, '2026-07' => 88,
            '2026-08' => 82,  '2026-09' => 116, '2026-10' => 184, '2026-11' => 258,
        ];

        $orographic = [
            'Tegineneng'    => 0.88,
            'Negeri Katon'  => 0.94,
            'Gedong Tataan' => 1.02,
            'Way Lima'      => 1.09,
            'Kedondong'     => 1.16,
            'Way Khilau'    => 1.07,
            'Teluk Pandan'  => 0.91,
            'Way Ratai'     => 1.18,
            'Padang Cermin' => 0.99,
            'Marga Punduh'  => 1.04,
            'Punduh Pidada' => 1.06,
        ];

        $kecamatan = self::getKecamatanGeoJSON()['features'];
        $records = [];

        foreach ($kecamatan as $kIdx => $feat) {
            $nama = $feat['properties']['nama_kecamatan'];
            $kode = $feat['properties']['kode_kec'];
            $factor = $orographic[$nama] ?? 1.0;

            foreach (Config::CHIRPS_PERIODS as $pIdx => $periode) {
                $base = $basePattern[$periode] ?? 180;
                $wave = sin(($kIdx + 1) * 1.3 + $pIdx * 0.7) * 9.5;
                $val = max(45.0, round($base * $factor + $wave, 1));
                $records[] = [
                    'id' => "sim-{$kode}-{$periode}",
                    'kode_kec' => $kode,
                    'nama_kecamatan' => $nama,
                    'periode' => $periode,
                    'curah_hujan_mm' => $val,
                    'sumber' => 'CHIRPS v2.0 (Simulasi Pesawaran)',
                ];
            }
        }

        return $records;
    }

    /**
     * 3. GeoJSON 22 Sentra Kebun Kakao (2 per kecamatan)
     *
     * @return array<string, mixed>
     */
    public static function getKebunGeoJSON(): array
    {
        $rows = [
            ['KB-01', 'Sentra Kakao Bernung',          'Bernung',       'Gedong Tataan', 'Poktan Sinar Kakao',      145, 132, 'Aspal Baik',         -5.378, 105.178],
            ['KB-02', 'Sentra Kakao Bagelen',          'Bagelen',       'Gedong Tataan', 'Poktan Harapan Tani',     168, 154, 'Aspal Baik',         -5.398, 105.134],
            ['KB-03', 'Sentra Kakao Roworejo',         'Roworejo',      'Negeri Katon',  'Poktan Makmur Jaya',      112,  94, 'Aspal Sedang',       -5.245, 105.085],
            ['KB-04', 'Sentra Kakao Lumbirejo',        'Lumbirejo',     'Negeri Katon',  'Poktan Tunas Baru',       126, 102, 'Onderlagh/Perkerasan', -5.292, 105.052],
            ['KB-05', 'Sentra Kakao Kejadian',         'Kejadian',      'Tegineneng',    'Poktan Karya Mandiri',     96,  74, 'Aspal Baik',         -5.182, 105.215],
            ['KB-06', 'Sentra Kakao Trimulyo',         'Trimulyo',      'Tegineneng',    'Poktan Bumi Sejahtera',    88,  66, 'Aspal Sedang',       -5.238, 105.252],
            ['KB-07', 'Sentra Kakao Cipadang',         'Cipadang',      'Way Lima',      'Poktan Kakao Unggul',     210, 196, 'Aspal Sedang',       -5.372, 105.035],
            ['KB-08', 'Sentra Kakao Gunung Rejo',      'Gunung Rejo',   'Way Lima',      'Poktan Subur Lestari',    185, 171, 'Perkerasan Makadam', -5.405, 104.992],
            ['KB-09', 'Sentra Kakao Pasar Baru',       'Pasar Baru',    'Kedondong',     'Poktan Pesawaran Hijau',  235, 218, 'Aspal Sedang',       -5.492, 104.988],
            ['KB-10', 'Sentra Kakao Sinar Harapan',    'Sinar Harapan', 'Kedondong',     'Poktan Bukit Kakao',      198, 179, 'Jalan Tanah/Batu',   -5.535, 104.948],
            ['KB-11', 'Sentra Kakao Gunung Sari',      'Gunung Sari',   'Way Khilau',    'Poktan Khilau Maju',      174, 158, 'Aspal Sedang',       -5.475, 105.088],
            ['KB-12', 'Sentra Kakao Kota Jawa',        'Kota Jawa',     'Way Khilau',    'Poktan Sari Tani',        162, 145, 'Perkerasan Makadam', -5.502, 105.068],
            ['KB-13', 'Sentra Kakao Wates Way Ratai',  'Wates',         'Way Ratai',     'Poktan Ratai Sejahtera',  224, 205, 'Perkerasan Makadam', -5.588, 105.085],
            ['KB-14', 'Sentra Kakao Bunut Sebrang',    'Bunut',         'Way Ratai',     'Poktan Gunung Ratai',     208, 188, 'Jalan Tanah/Batu',   -5.622, 105.042],
            ['KB-15', 'Sentra Kakao Hanura',           'Hanura',        'Teluk Pandan',  'Poktan Pesisir Makmur',    84,  65, 'Aspal Baik',         -5.502, 105.218],
            ['KB-16', 'Sentra Kakao Gebang',           'Gebang',        'Teluk Pandan',  'Poktan Teluk Hijau',       76,  58, 'Aspal Sedang',       -5.538, 105.210],
            ['KB-17', 'Sentra Kakao Sanggi',           'Sanggi',        'Padang Cermin', 'Poktan Cermin Tani',      154, 129, 'Aspal Sedang',       -5.602, 105.192],
            ['KB-18', 'Sentra Kakao Way Urang',        'Way Urang',     'Padang Cermin', 'Poktan Karya Pesisir',    138, 114, 'Perkerasan Makadam', -5.642, 105.168],
            ['KB-19', 'Sentra Kakao Tajur',            'Tajur',         'Marga Punduh',  'Poktan Punduh Jaya',      132,  98, 'Perkerasan Rusak',   -5.708, 105.125],
            ['KB-20', 'Sentra Kakao Pekon Ampai',      'Pekon Ampai',   'Marga Punduh',  'Poktan Lereng Selatan',   118,  86, 'Jalan Tanah/Batu',   -5.735, 105.058],
            ['KB-21', 'Sentra Kakao Bawang',           'Bawang',        'Punduh Pidada', 'Poktan Pidada Lestari',   124,  89, 'Perkerasan Rusak',   -5.805, 105.095],
            ['KB-22', 'Sentra Kakao Sukarame Pidada',  'Sukarame',      'Punduh Pidada', 'Poktan Ujung Selatan',    109,  74, 'Jalan Tanah/Batu',   -5.845, 105.052],
        ];

        $features = [];
        foreach ($rows as $r) {
            $features[] = [
                'type' => 'Feature',
                'properties' => [
                    'id' => $r[0],
                    'nama' => $r[1],
                    'desa' => $r[2],
                    'kecamatan' => $r[3],
                    'poktan' => $r[4],
                    'luas_ha' => $r[5],
                    'produksi_ton' => $r[6],
                    'kondisi_jalan' => $r[7],
                    'lat' => $r[8],
                    'lng' => $r[9],
                ],
                'geometry' => [
                    'type' => 'Point',
                    'coordinates' => [$r[9], $r[8]],
                ],
            ];
        }

        return [
            'type' => 'FeatureCollection',
            'name' => 'kebun_kakao_pesawaran_simulasi',
            'features' => $features,
        ];
    }

    /**
     * 4. 15 Titik Pengepul / Koperasi Kakao
     *
     * @return array<int, array<string, mixed>>
     */
    public static function getPengepulRecords(): array
    {
        $rows = [
            ['PG-01', 'Koperasi Kakao Pesawaran Mandiri',    'Koperasi',           'Gedong Tataan', 'Jl. A. Yani Km 24, Gedong Tataan', 65, 52500, '0812-7901-1101', -5.384, 105.152],
            ['PG-02', 'UD Bumi Kakao Bernung',               'Pengepul Besar',     'Gedong Tataan', 'Desa Bernung, Gedong Tataan',      55, 51800, '0813-6902-2202', -5.374, 105.195],
            ['PG-03', 'CV Agro Lampung Sentosa',             'Pengepul Besar',     'Gedong Tataan', 'Desa Sukaraja, Gedong Tataan',     70, 53000, '0812-7203-3303', -5.412, 105.146],
            ['PG-04', 'Pengepul Kakao Tani Makmur',          'Pedagang Pengumpul', 'Negeri Katon',  'Pasar Negeri Katon',               30, 50500, '0821-8104-4404', -5.265, 105.115],
            ['PG-05', 'Koperasi Tani Jaya Roworejo',         'Koperasi',           'Negeri Katon',  'Desa Roworejo, Negeri Katon',      38, 51200, '0813-7705-5505', -5.235, 105.072],
            ['PG-06', 'UD Sumber Rejeki Tegineneng',         'Pengepul Besar',     'Tegineneng',    'Jl. Lintas Tengah, Tegineneng',    48, 51500, '0812-7406-6606', -5.196, 105.198],
            ['PG-07', 'Pengepul Karya Tani Kejadian',        'Pedagang Pengumpul', 'Tegineneng',    'Desa Kejadian, Tegineneng',        24, 50200, '0852-6907-7707', -5.168, 105.238],
            ['PG-08', 'KUD Kakao Cipadang Sejahtera',        'Koperasi',           'Way Lima',      'Desa Cipadang, Way Lima',          52, 52200, '0812-7908-8808', -5.382, 105.052],
            ['PG-09', 'Pengepul Way Lima Prima',             'Pengepul Besar',     'Way Lima',      'Pasar Way Lima',                   44, 51600, '0813-7909-9909', -5.414, 105.038],
            ['PG-10', 'Koperasi Kakao Fermentasi Kedondong', 'Koperasi',           'Kedondong',     'Pasar Baru, Kedondong',            58, 53200, '0812-7110-1010', -5.485, 105.012],
            ['PG-11', 'UD Sari Kakao Kedondong',             'Pengepul Besar',     'Kedondong',     'Desa Kedondong',                   42, 51400, '0821-7211-1111', -5.468, 104.996],
            ['PG-12', 'Pengepul Gunung Sari Khilau',         'Pedagang Pengumpul', 'Way Khilau',    'Desa Gunung Sari, Way Khilau',     34, 51000, '0853-7312-1212', -5.468, 105.105],
            ['PG-13', 'Koperasi Agro Way Ratai',             'Koperasi',           'Way Ratai',     'Desa Wates, Way Ratai',            46, 52000, '0812-7413-1313', -5.568, 105.118],
            ['PG-14', 'UD Pesisir Kakao Hanura',             'Pedagang Pengumpul', 'Teluk Pandan',  'Jl. Way Ratai, Hanura',            28, 50800, '0813-7514-1414', -5.512, 105.232],
            ['PG-15', 'Pengepul Sentra Padang Cermin',       'Pengepul Besar',     'Padang Cermin', 'Pasar Padang Cermin',              40, 51300, '0822-7615-1515', -5.595, 105.205],
        ];

        $out = [];
        foreach ($rows as $r) {
            $out[] = [
                'id' => $r[0],
                'nama' => $r[1],
                'jenis' => $r[2],
                'kecamatan' => $r[3],
                'alamat' => $r[4],
                'kapasitas_ton_bln' => $r[5],
                'harga_per_kg' => $r[6],
                'kontak' => $r[7],
                'lat' => $r[8],
                'lng' => $r[9],
                'isUserAdded' => false,
            ];
        }
        return $out;
    }

    /**
     * 5. GeoJSON Jaringan Jalan Utama Kabupaten Pesawaran
     *
     * @return array<string, mixed>
     */
    public static function getJalanGeoJSON(): array
    {
        return [
            'type' => 'FeatureCollection',
            'name' => 'jalan_pesawaran_simulasi',
            'features' => [
                [
                    'type' => 'Feature',
                    'properties' => ['nama' => 'Jl. Lintas Barat Sumatera (Gedong Tataan - Way Lima)', 'kelas' => 'Arteri Primer', 'kondisi' => 'Baik'],
                    'geometry' => [
                        'type' => 'LineString',
                        'coordinates' => [
                            [105.240, -5.376], [105.195, -5.378], [105.152, -5.384],
                            [105.102, -5.392], [105.052, -5.382], [104.992, -5.398], [104.948, -5.405],
                        ],
                    ],
                ],
                [
                    'type' => 'Feature',
                    'properties' => ['nama' => 'Koridor Tegineneng - Negeri Katon - Gedong Tataan', 'kelas' => 'Kolektor Primer', 'kondisi' => 'Baik'],
                    'geometry' => [
                        'type' => 'LineString',
                        'coordinates' => [
                            [105.252, -5.155], [105.198, -5.196], [105.158, -5.242],
                            [105.115, -5.265], [105.134, -5.335], [105.152, -5.384],
                        ],
                    ],
                ],
                [
                    'type' => 'Feature',
                    'properties' => ['nama' => 'Koridor Gedong Tataan - Way Khilau - Kedondong', 'kelas' => 'Kolektor Sekunder', 'kondisi' => 'Sedang'],
                    'geometry' => [
                        'type' => 'LineString',
                        'coordinates' => [
                            [105.152, -5.384], [105.128, -5.432], [105.105, -5.468],
                            [105.062, -5.482], [105.012, -5.485], [104.962, -5.520],
                        ],
                    ],
                ],
                [
                    'type' => 'Feature',
                    'properties' => ['nama' => 'Koridor Kedondong - Way Ratai - Padang Cermin', 'kelas' => 'Kolektor Sekunder', 'kondisi' => 'Sedang-Rusak'],
                    'geometry' => [
                        'type' => 'LineString',
                        'coordinates' => [
                            [105.012, -5.485], [105.048, -5.535], [105.085, -5.588],
                            [105.118, -5.568], [105.168, -5.588], [105.205, -5.595],
                        ],
                    ],
                ],
                [
                    'type' => 'Feature',
                    'properties' => ['nama' => 'Jl. Pesisir Teluk Pandan - Padang Cermin - Marga Punduh - Punduh Pidada', 'kelas' => 'Kolektor Pesisir', 'kondisi' => 'Sedang-Rusak'],
                    'geometry' => [
                        'type' => 'LineString',
                        'coordinates' => [
                            [105.248, -5.472], [105.232, -5.512], [105.222, -5.558],
                            [105.205, -5.595], [105.182, -5.652], [105.145, -5.702],
                            [105.125, -5.708], [105.115, -5.762], [105.095, -5.805], [105.062, -5.845],
                        ],
                    ],
                ],
                [
                    'type' => 'Feature',
                    'properties' => ['nama' => 'Jalan Produksi Way Ratai Barat - Marga Punduh', 'kelas' => 'Jalan Lokal/Produksi', 'kondisi' => 'Rusak'],
                    'geometry' => [
                        'type' => 'LineString',
                        'coordinates' => [
                            [105.085, -5.588], [105.042, -5.622], [105.048, -5.685], [105.058, -5.735],
                        ],
                    ],
                ],
            ],
        ];
    }
}
