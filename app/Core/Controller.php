<?php
declare(strict_types=1);

namespace App\Core;

use App\Config\Config;

/**
 * Controller.php
 * Base Controller untuk menyajikan View HTML murni dan merespons JSON API
 */
abstract class Controller
{
    /**
     * Menyajikan berkas View HTML murni dari folder app/Views/
     */
    protected function renderHtml(string $relativeHtmlPath): void
    {
        $viewsDir = Config::viewsDir();
        $fullPath = $viewsDir . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, ltrim($relativeHtmlPath, '/'));

        if (!is_file($fullPath)) {
            if (!headers_sent()) {
                http_response_code(500);
            }
            echo 'View HTML tidak ditemukan: ' . htmlspecialchars($relativeHtmlPath, ENT_QUOTES, 'UTF-8');
            return;
        }

        if (!headers_sent()) {
            header('Content-Type: text/html; charset=utf-8');
        }
        readfile($fullPath);
    }

    /**
     * Mengirim respons JSON terstandar
     *
     * @param mixed $payload
     */
    protected function json($payload, int $statusCode = 200): void
    {
        while (ob_get_level() > 0) {
            ob_end_clean();
        }
        if (!headers_sent()) {
            http_response_code($statusCode);
            header('Content-Type: application/json; charset=utf-8');
            header('Cache-Control: no-store, no-cache, must-revalidate');
        }
        echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    /**
     * Membaca body JSON dari request POST
     *
     * @return array<string, mixed>
     */
    protected function inputJson(): array
    {
        $raw = file_get_contents('php://input');
        if ($raw === false || trim($raw) === '') {
            return $_POST;
        }
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : $_POST;
    }
}
