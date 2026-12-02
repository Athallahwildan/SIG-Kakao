<?php
declare(strict_types=1);

namespace App\Core;

use App\Config\Config;

/**
 * SupabaseClient.php
 * Klien REST API Supabase (PostgreSQL + PostGIS) di sisi server PHP Native.
 * Menggunakan PHP cURL (otomatis fallback ke stream HTTP bila cURL tidak aktif).
 *
 * Keunggulan di PHP MVC:
 * - Kredensial Supabase disimpan aman di sisi server (Config.php / storage/supabase_runtime.json),
 *   tidak terekspos di kode JavaScript klien.
 * - Menggunakan skema tabel PostGIS yang 100% sama dengan supabase/schema.sql.
 */
class SupabaseClient
{
    private string $url = '';
    private string $anonKey = '';

    public function __construct()
    {
        $creds = self::getCredentials();
        $cleanUrl = rtrim($creds['url'], '/');
        if (str_ends_with($cleanUrl, '/rest/v1')) {
            $cleanUrl = substr($cleanUrl, 0, -strlen('/rest/v1'));
        }
        $this->url = $cleanUrl;
        $this->anonKey = $creds['anonKey'];
    }

    public static function runtimeConfigFile(): string
    {
        return Config::storageDir() . DIRECTORY_SEPARATOR . 'supabase_runtime.json';
    }

    /**
     * Mengambil kredensial efektif (prioritas: ENV > runtime JSON dari UI Settings > Config.php)
     *
     * @return array{url: string, anonKey: string}
     */
    public static function getCredentials(): array
    {
        $envUrl = trim((string) getenv('SUPABASE_URL'));
        $envKey = trim((string) getenv('SUPABASE_ANON_KEY'));
        if ($envUrl !== '' && $envKey !== '') {
            return ['url' => $envUrl, 'anonKey' => $envKey];
        }

        $runtimeFile = self::runtimeConfigFile();
        if (is_file($runtimeFile)) {
            $json = json_decode((string) file_get_contents($runtimeFile), true);
            if (is_array($json)) {
                $rUrl = trim((string) ($json['url'] ?? ''));
                $rKey = trim((string) ($json['anonKey'] ?? ''));
                if ($rUrl !== '' && $rKey !== '') {
                    return ['url' => $rUrl, 'anonKey' => $rKey];
                }
            }
        }

        return [
            'url' => trim(Config::SUPABASE_URL),
            'anonKey' => trim(Config::SUPABASE_ANON_KEY),
        ];
    }

    /**
     * Menyimpan kredensial Supabase runtime dari Modal Pengaturan UI
     */
    public static function saveRuntimeCredentials(string $url, string $anonKey): array
    {
        $cleanUrl = rtrim(trim($url), '/');
        $cleanKey = trim($anonKey);
        $file = self::runtimeConfigFile();

        if ($cleanUrl === '' || $cleanKey === '') {
            if (is_file($file)) {
                @unlink($file);
            }
            return ['configured' => false, 'mode' => 'fallback'];
        }

        file_put_contents($file, json_encode([
            'url' => $cleanUrl,
            'anonKey' => $cleanKey,
            'updated_at' => date('c'),
        ], JSON_PRETTY_PRINT));

        return ['configured' => true, 'mode' => 'supabase', 'url' => $cleanUrl];
    }

    public function isConfigured(): bool
    {
        return $this->url !== '' && $this->anonKey !== '';
    }

    /**
     * SELECT dari tabel Supabase via PostgREST API
     *
     * @return array{ok: bool, status: int, data: mixed, error: ?string}
     */
    public function select(string $table, string $query = 'select=*'): array
    {
        if (!$this->isConfigured()) {
            return ['ok' => false, 'status' => 0, 'data' => null, 'error' => 'Supabase belum dikonfigurasi'];
        }

        $endpoint = $this->url . '/rest/v1/' . rawurlencode($table) . '?' . $query;
        return $this->request('GET', $endpoint);
    }

    /**
     * INSERT baris baru ke tabel Supabase
     *
     * @param array<string, mixed>|array<int, array<string, mixed>> $rows
     * @return array{ok: bool, status: int, data: mixed, error: ?string}
     */
    public function insert(string $table, array $rows): array
    {
        if (!$this->isConfigured()) {
            return ['ok' => false, 'status' => 0, 'data' => null, 'error' => 'Supabase belum dikonfigurasi'];
        }

        $endpoint = $this->url . '/rest/v1/' . rawurlencode($table);
        return $this->request('POST', $endpoint, $rows, [
            'Prefer: return=representation',
        ]);
    }

    /**
     * UPSERT batch baris ke tabel Supabase berdasarkan kolom conflict
     *
     * @param array<int, array<string, mixed>> $rows
     * @return array{ok: bool, status: int, data: mixed, error: ?string}
     */
    public function upsert(string $table, array $rows, string $onConflict): array
    {
        if (!$this->isConfigured()) {
            return ['ok' => false, 'status' => 0, 'data' => null, 'error' => 'Supabase belum dikonfigurasi'];
        }

        $endpoint = $this->url . '/rest/v1/' . rawurlencode($table) . '?on_conflict=' . rawurlencode($onConflict);
        return $this->request('POST', $endpoint, $rows, [
            'Prefer: resolution=merge-duplicates,return=minimal',
        ]);
    }

    /**
     * UPDATE baris di tabel Supabase berdasarkan filter query PostgREST (mis. id=eq.1)
     *
     * @param array<string, mixed> $data
     * @return array{ok: bool, status: int, data: mixed, error: ?string}
     */
    public function update(string $table, string $filterQuery, array $data): array
    {
        if (!$this->isConfigured()) {
            return ['ok' => false, 'status' => 0, 'data' => null, 'error' => 'Supabase belum dikonfigurasi'];
        }

        $endpoint = $this->url . '/rest/v1/' . rawurlencode($table) . '?' . $filterQuery;
        return $this->request('PATCH', $endpoint, $data, [
            'Prefer: return=representation',
        ]);
    }

    /**
     * DELETE baris di tabel Supabase berdasarkan filter query PostgREST (mis. id=eq.1)
     *
     * @return array{ok: bool, status: int, data: mixed, error: ?string}
     */
    public function delete(string $table, string $filterQuery): array
    {
        if (!$this->isConfigured()) {
            return ['ok' => false, 'status' => 0, 'data' => null, 'error' => 'Supabase belum dikonfigurasi'];
        }

        $endpoint = $this->url . '/rest/v1/' . rawurlencode($table) . '?' . $filterQuery;
        return $this->request('DELETE', $endpoint, null, [
            'Prefer: return=representation',
        ]);
    }

    /**
     * Memanggil fungsi RPC PostgreSQL di Supabase
     *
     * @param array<string, mixed> $params
     * @return array{ok: bool, status: int, data: mixed, error: ?string}
     */
    public function rpc(string $functionName, array $params = []): array
    {
        if (!$this->isConfigured()) {
            return ['ok' => false, 'status' => 0, 'data' => null, 'error' => 'Supabase belum dikonfigurasi'];
        }

        $endpoint = $this->url . '/rest/v1/rpc/' . rawurlencode($functionName);
        return $this->request('POST', $endpoint, (object) $params);
    }

    /**
     * Eksekusi HTTP request ke PostgREST Supabase
     *
     * @param mixed $body
     * @param array<int, string> $extraHeaders
     * @return array{ok: bool, status: int, data: mixed, error: ?string}
     */
    private function request(string $method, string $url, $body = null, array $extraHeaders = []): array
    {
        $baseHeaders = [
            'apikey: ' . $this->anonKey,
            'Accept: application/json',
            'Content-Type: application/json',
        ];
        if (!str_starts_with($this->anonKey, 'sb_')) {
            $baseHeaders[] = 'Authorization: Bearer ' . $this->anonKey;
        }
        $headers = array_merge($baseHeaders, $extraHeaders);

        $payload = $body !== null ? json_encode($body, JSON_UNESCAPED_UNICODE) : null;

        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
            curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
            curl_setopt($ch, CURLOPT_TIMEOUT, 8);
            curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 5);
            $caInfo = (string) ini_get('curl.cainfo');
            if (PHP_OS_FAMILY === 'Windows') {
                if ($caInfo === '' || !is_file($caInfo)) {
                    curl_setopt($ch, CURLOPT_CAINFO, '');
                    if (defined('CURLSSLOPT_NATIVE_CA')) {
                        curl_setopt($ch, CURLOPT_SSL_OPTIONS, CURLSSLOPT_NATIVE_CA);
                    }
                }
            } elseif ($caInfo !== '' && !is_file($caInfo)) {
                foreach (['/etc/ssl/certs/ca-certificates.crt', '/etc/pki/tls/certs/ca-bundle.crt', '/etc/ssl/ca-bundle.pem'] as $bundle) {
                    if (is_file($bundle)) {
                        curl_setopt($ch, CURLOPT_CAINFO, $bundle);
                        break;
                    }
                }
            }
            if ($payload !== null) {
                curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
            }

            $response = curl_exec($ch);
            $curlErr = curl_error($ch);
            $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            unset($ch);

            if ($response === false) {
                return ['ok' => false, 'status' => 0, 'data' => null, 'error' => 'cURL error: ' . $curlErr];
            }

            $decoded = $response !== '' ? json_decode($response, true) : null;
            $ok = $status >= 200 && $status < 300;

            return [
                'ok' => $ok,
                'status' => $status,
                'data' => $decoded,
                'error' => $ok ? null : ($decoded['message'] ?? ('HTTP ' . $status)),
            ];
        }

        // Fallback tanpa ekstensi cURL menggunakan PHP HTTP stream
        $opts = [
            'http' => [
                'method' => $method,
                'header' => implode("\r\n", $headers),
                'timeout' => 8,
                'ignore_errors' => true,
            ],
        ];
        if ($payload !== null) {
            $opts['http']['content'] = $payload;
        }

        $context = stream_context_create($opts);
        $response = @file_get_contents($url, false, $context);
        $status = 0;
        if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $m)) {
            $status = (int) $m[1];
        }
        if ($response === false) {
            return ['ok' => false, 'status' => $status, 'data' => null, 'error' => 'Gagal terhubung ke Supabase'];
        }

        $decoded = $response !== '' ? json_decode($response, true) : null;
        $ok = $status >= 200 && $status < 300;
        return [
            'ok' => $ok,
            'status' => $status,
            'data' => $decoded,
            'error' => $ok ? null : ($decoded['message'] ?? ('HTTP ' . $status)),
        ];
    }
}
