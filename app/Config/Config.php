<?php
declare(strict_types=1);

namespace App\Config;

/**
 * Config.php
 * Konfigurasi pusat aplikasi WebGIS PHP Native MVC + Supabase (PostgreSQL/PostGIS)
 * Kabupaten Pesawaran, Provinsi Lampung — Kelompok IK-02 (S1 Ilmu Komputer, Unila)
 */
class Config
{
    public const APP_TITLE = 'WebGIS Kesesuaian Lahan Kakao & Aksesibilitas Kebun ke Pengepul';
    public const APP_SHORT_TITLE = 'WebGIS Kakao Pesawaran';
    public const APP_REGION = 'Kabupaten Pesawaran, Provinsi Lampung';
    public const APP_GROUP = 'Kelompok IK-02 — S1 Ilmu Komputer, Universitas Lampung';

    /**
     * Kredensial Supabase (opsional — dapat juga diisi lewat modal "Supabase & Data" di UI).
     * Jika kosong, aplikasi otomatis berjalan pada Mode Fallback Lokal di sisi server PHP.
     */
    public const SUPABASE_URL = 'https://vdrzrhzmcpiosocxnrfv.supabase.co/rest/v1/';      // Contoh: 'https://xxxxxxxxxxxx.supabase.co'
    public const SUPABASE_ANON_KEY = ''; // Contoh: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'

    public const TABLE_PENGEPUL = 'pengepul';
    public const TABLE_CURAH_HUJAN = 'curah_hujan';

    public const DEFAULT_WEIGHTS = [
        'lereng' => 35,
        'elevasi' => 30,
        'hujan' => 35,
    ];

    public const CHIRPS_PERIODS = [
        '2025-04', '2025-05', '2025-06', '2025-07', '2025-08', '2025-09',
        '2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03',
        '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09',
        '2026-10', '2026-11',
    ];

    public const KECAMATAN_LIST = [
        ['kode' => '180901', 'nama' => 'Gedong Tataan', 'ibuKota' => 'Gedong Tataan', 'zona' => 'Tengah-Timur'],
        ['kode' => '180902', 'nama' => 'Negeri Katon',  'ibuKota' => 'Negeri Katon',  'zona' => 'Utara'],
        ['kode' => '180903', 'nama' => 'Tegineneng',    'ibuKota' => 'Tegineneng',    'zona' => 'Timur Laut'],
        ['kode' => '180904', 'nama' => 'Way Lima',      'ibuKota' => 'Way Lima',      'zona' => 'Tengah-Barat'],
        ['kode' => '180905', 'nama' => 'Padang Cermin', 'ibuKota' => 'Padang Cermin', 'zona' => 'Selatan Pesisir'],
        ['kode' => '180906', 'nama' => 'Punduh Pidada', 'ibuKota' => 'Bawang',        'zona' => 'Selatan Semenanjung'],
        ['kode' => '180907', 'nama' => 'Kedondong',     'ibuKota' => 'Kedondong',     'zona' => 'Barat Perbukitan'],
        ['kode' => '180908', 'nama' => 'Marga Punduh',  'ibuKota' => 'Tajur',         'zona' => 'Barat Daya Pesisir'],
        ['kode' => '180909', 'nama' => 'Way Khilau',    'ibuKota' => 'Gunung Sari',   'zona' => 'Tengah'],
        ['kode' => '180910', 'nama' => 'Teluk Pandan',  'ibuKota' => 'Hanura',        'zona' => 'Tenggara Pesisir'],
        ['kode' => '180911', 'nama' => 'Way Ratai',     'ibuKota' => 'Wates',         'zona' => 'Tengah-Selatan'],
    ];

    public static function rootDir(): string
    {
        return dirname(__DIR__, 2);
    }

    public static function publicDir(): string
    {
        return self::rootDir() . DIRECTORY_SEPARATOR . 'public';
    }

    public static function storageDir(): string
    {
        $dir = self::rootDir() . DIRECTORY_SEPARATOR . 'storage';
        if (!is_dir($dir)) {
            @mkdir($dir, 0775, true);
        }
        if (is_dir($dir) && is_writable($dir)) {
            return $dir;
        }
        // Fallback ke direktori sementara sistem (mis. /tmp pada Vercel serverless)
        $tmpDir = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'sig_kakao_storage';
        if (!is_dir($tmpDir)) {
            @mkdir($tmpDir, 0775, true);
        }
        return $tmpDir;
    }

    public static function viewsDir(): string
    {
        return dirname(__DIR__) . DIRECTORY_SEPARATOR . 'Views';
    }

    /**
     * Menghitung BASE_URL otomatis agar jalan di Virtual Host, Laragon/XAMPP subfolder, maupun php -S
     */
    public static function baseUrl(): string
    {
        $scriptName = str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? '/index.php');
        if ($scriptName === '/api/index.php') {
            return '';
        }
        $dir = rtrim(dirname($scriptName), '/');
        return ($dir === '' || $dir === '.') ? '' : $dir;
    }
}
