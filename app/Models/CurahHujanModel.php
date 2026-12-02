<?php
declare(strict_types=1);

namespace App\Models;

use App\Config\Config;
use App\Core\SupabaseClient;

/**
 * CurahHujanModel.php
 * Mengelola data curah hujan bulanan CHIRPS (2025-04 s.d. 2026-11):
 * - SELECT & UPSERT ke Supabase (`curah_hujan`)
 * - Parsing berkas CSV CHIRPS di sisi server PHP
 * - Fallback otomatis ke FallbackDataModel + storage/local_rainfall.json
 */
class CurahHujanModel
{
    private SupabaseClient $supabase;

    public function __construct(?SupabaseClient $supabase = null)
    {
        $this->supabase = $supabase ?? new SupabaseClient();
    }

    private function localStoreFile(): string
    {
        return Config::storageDir() . DIRECTORY_SEPARATOR . 'local_rainfall.json';
    }

    /**
     * @return array{records: array<int, array<string, mixed>>, source: string}
     */
    public function getAll(): array
    {
        if ($this->supabase->isConfigured()) {
            $res = $this->supabase->select(
                Config::TABLE_CURAH_HUJAN,
                'select=id,kode_kec,nama_kecamatan,periode,curah_hujan_mm,sumber&order=periode.asc&limit=5000'
            );
            if ($res['ok'] && is_array($res['data']) && count($res['data']) > 0) {
                $records = [];
                foreach ($res['data'] as $row) {
                    $records[] = [
                        'id' => $row['id'] ?? '',
                        'kode_kec' => (string) ($row['kode_kec'] ?? ''),
                        'nama_kecamatan' => (string) ($row['nama_kecamatan'] ?? ''),
                        'periode' => (string) ($row['periode'] ?? ''),
                        'curah_hujan_mm' => (float) ($row['curah_hujan_mm'] ?? 0),
                        'sumber' => (string) ($row['sumber'] ?? 'Supabase CHIRPS'),
                    ];
                }
                return ['records' => $records, 'source' => 'supabase'];
            }
        }

        // Gabungkan simulasi 220 rekaman + override CSV lokal
        $merged = [];
        foreach (FallbackDataModel::getRainfallRecords() as $rec) {
            $key = strtolower($rec['nama_kecamatan']) . '|' . $rec['periode'];
            $merged[$key] = $rec;
        }

        $localRows = $this->readLocalStore();
        foreach ($localRows as $rec) {
            $key = strtolower((string) $rec['nama_kecamatan']) . '|' . $rec['periode'];
            $merged[$key] = $rec;
        }

        return [
            'records' => array_values($merged),
            'source' => count($localRows) > 0 ? 'simulasi+csv' : 'simulasi',
        ];
    }

    /**
     * Parsing CSV CHIRPS di sisi server PHP (mendukung pemisah koma maupun titik koma)
     *
     * @return array<int, array<string, mixed>>
     */
    public function parseCsvContent(string $csvText): array
    {
        // Hapus UTF-8 BOM jika ada
        $csvText = preg_replace('/^\xEF\xBB\xBF/', '', $csvText) ?? $csvText;
        $lines = array_values(array_filter(
            array_map('trim', preg_split('/\r\n|\r|\n/', $csvText) ?: []),
            fn(string $l) => $l !== ''
        ));

        if (count($lines) < 2) {
            throw new \InvalidArgumentException('Berkas CSV kosong atau tidak memiliki baris data.');
        }

        $delimiter = str_contains($lines[0], ';') ? ';' : ',';
        $headers = array_map(
            fn($h) => strtolower(trim((string) $h, " \t\n\r\0\x0B\"'")),
            str_getcsv($lines[0], $delimiter)
        );

        $idxNama = $this->findColumnIndex($headers, ['nama_kecamatan', 'kecamatan', 'nama']);
        $idxPeriode = $this->findColumnIndex($headers, ['periode', 'bulan', 'period', 'date']);
        $idxHujan = $this->findColumnIndex($headers, ['curah_hujan_mm', 'curah_hujan', 'hujan', 'rainfall_mm', 'chirps_mm']);
        $idxKode = $this->findColumnIndex($headers, ['kode_kec', 'kode', 'id_kec']);

        if ($idxNama === -1 || $idxPeriode === -1 || $idxHujan === -1) {
            throw new \InvalidArgumentException('Header CSV wajib memuat kolom: nama_kecamatan, periode, curah_hujan_mm.');
        }

        $kodeMap = [];
        foreach (Config::KECAMATAN_LIST as $k) {
            $kodeMap[strtolower($k['nama'])] = $k['kode'];
        }

        $rows = [];
        for ($i = 1; $i < count($lines); $i++) {
            $cols = str_getcsv($lines[$i], $delimiter);
            $nama = trim((string) ($cols[$idxNama] ?? ''));
            $periode = trim((string) ($cols[$idxPeriode] ?? ''));
            $rawHujan = str_replace(',', '.', trim((string) ($cols[$idxHujan] ?? '')));

            if ($nama === '' || $periode === '' || !is_numeric($rawHujan)) {
                continue;
            }

            $kode = ($idxKode >= 0 && !empty($cols[$idxKode]))
                ? trim((string) $cols[$idxKode])
                : ($kodeMap[strtolower($nama)] ?? '');

            $rows[] = [
                'kode_kec' => $kode,
                'nama_kecamatan' => $nama,
                'periode' => $periode,
                'curah_hujan_mm' => max(0.0, round((float) $rawHujan, 2)),
                'sumber' => 'Upload CSV CHIRPS (PHP Server)',
            ];
        }

        if (count($rows) === 0) {
            throw new \InvalidArgumentException('Tidak ditemukan baris angka curah hujan yang valid pada CSV.');
        }

        return $rows;
    }

    /**
     * Upsert batch curah hujan ke Supabase atau storage/local_rainfall.json
     *
     * @param array<int, array<string, mixed>> $rows
     * @return array{count: int, persistedTo: string}
     */
    public function upsertBatch(array $rows): array
    {
        if (count($rows) === 0) {
            throw new \InvalidArgumentException('Tidak ada data curah hujan untuk di-upsert.');
        }

        if ($this->supabase->isConfigured()) {
            $res = $this->supabase->upsert(Config::TABLE_CURAH_HUJAN, $rows, 'nama_kecamatan,periode');
            if ($res['ok']) {
                return ['count' => count($rows), 'persistedTo' => 'supabase'];
            }
        }

        // Simpan ke fallback JSON server
        $existing = $this->readLocalStore();
        $map = [];
        foreach ($existing as $r) {
            $map[strtolower((string) $r['nama_kecamatan']) . '|' . $r['periode']] = $r;
        }
        foreach ($rows as $r) {
            $map[strtolower((string) $r['nama_kecamatan']) . '|' . $r['periode']] = $r;
        }

        file_put_contents(
            $this->localStoreFile(),
            json_encode(array_values($map), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)
        );

        return ['count' => count($rows), 'persistedTo' => 'local'];
    }

    public function buildCsvTemplate(): string
    {
        $lines = ['kode_kec,nama_kecamatan,periode,curah_hujan_mm'];
        foreach (Config::KECAMATAN_LIST as $idx => $k) {
            $lines[] = sprintf('%s,%s,2026-11,%d', $k['kode'], $k['nama'], 235 + ($idx * 7));
        }
        return implode("\n", $lines) . "\n";
    }

    public function resetLocal(): void
    {
        $file = $this->localStoreFile();
        if (is_file($file)) {
            @unlink($file);
        }
    }

    /**
     * @param array<int, string> $headers
     * @param array<int, string> $candidates
     */
    private function findColumnIndex(array $headers, array $candidates): int
    {
        foreach ($headers as $idx => $h) {
            if (in_array($h, $candidates, true)) {
                return $idx;
            }
        }
        return -1;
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
}
