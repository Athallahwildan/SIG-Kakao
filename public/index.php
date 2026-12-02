<?php
declare(strict_types=1);

ini_set('display_errors', '0');
error_reporting(E_ALL & ~E_DEPRECATED & ~E_USER_DEPRECATED);
if (ob_get_level() === 0) {
    ob_start();
}

/**
 * public/index.php
 * Front Controller PHP Native MVC — WebGIS Kakao Kabupaten Pesawaran (IK-02)
 *
 * Cara menjalankan cepat di lokal:
 *   php -S localhost:8000 -t public
 * Atau arahkan Document Root Laragon / XAMPP ke folder `public/`.
 */

// 1. Jika dijalankan via PHP built-in server (`php -S`), layani file statis langsung
if (PHP_SAPI === 'cli-server') {
    $uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    $staticFile = __DIR__ . $uriPath;
    if ($uriPath !== '/' && is_file($staticFile)) {
        return false;
    }
}

// 2. PSR-4 Autoloader ringan tanpa Composer untuk namespace `App\` -> `app/`
spl_autoload_register(function (string $class): void {
    $prefix = 'App\\';
    if (!str_starts_with($class, $prefix)) {
        return;
    }
    $relative = substr($class, strlen($prefix));
    $file = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'app' . DIRECTORY_SEPARATOR . str_replace('\\', DIRECTORY_SEPARATOR, $relative) . '.php';
    if (is_file($file)) {
        require_once $file;
    }
});

use App\Config\Config;
use App\Controllers\ApiController;
use App\Controllers\MapController;
use App\Core\Router;

// 3. Registrasi Route MVC (Halaman & API JSON)
$router = new Router();

// View Utama
$router->get('/', [MapController::class, 'index']);

// REST API JSON (Model <-> Supabase PostGIS / Fallback Server)
$router->get('/api/bootstrap', [ApiController::class, 'bootstrap']);
$router->post('/api/pengepul', [ApiController::class, 'storePengepul']);
$router->put('/api/pengepul', [ApiController::class, 'updatePengepul']);
$router->delete('/api/pengepul', [ApiController::class, 'deletePengepul']);
$router->post('/api/pengepul/update', [ApiController::class, 'updatePengepul']);
$router->post('/api/pengepul/delete', [ApiController::class, 'deletePengepul']);
$router->post('/api/kebun', [ApiController::class, 'storeKebun']);
$router->put('/api/kebun', [ApiController::class, 'updateKebun']);
$router->delete('/api/kebun', [ApiController::class, 'deleteKebun']);
$router->post('/api/kebun/update', [ApiController::class, 'updateKebun']);
$router->post('/api/kebun/delete', [ApiController::class, 'deleteKebun']);
$router->post('/api/curah-hujan', [ApiController::class, 'upsertRainfall']);
$router->post('/api/curah-hujan/csv', [ApiController::class, 'upsertRainfall']);
$router->get('/api/curah-hujan/template', [ApiController::class, 'downloadCsvTemplate']);
$router->post('/api/settings/supabase', [ApiController::class, 'saveSupabaseSettings']);
$router->post('/api/demo/reset', [ApiController::class, 'resetDemoData']);

// 4. Jalankan Dispatcher
$router->dispatch(
    $_SERVER['REQUEST_METHOD'] ?? 'GET',
    $_SERVER['REQUEST_URI'] ?? '/',
    Config::baseUrl()
);
