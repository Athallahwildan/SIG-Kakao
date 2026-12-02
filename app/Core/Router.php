<?php
declare(strict_types=1);

namespace App\Core;

/**
 * Router.php
 * Router ringan PHP Native MVC mendukung HTTP GET & POST,
 * baik melalui Pretty URL (.htaccess / php -S) maupun fallback ?route=...
 */
class Router
{
    /** @var array<string, array<string, array{0: class-string, 1: string}>> */
    private array $routes = [
        'GET' => [],
        'POST' => [],
        'PUT' => [],
        'PATCH' => [],
        'DELETE' => [],
    ];

    public function get(string $path, array $handler): void
    {
        $this->routes['GET'][$this->normalizePath($path)] = $handler;
    }

    public function post(string $path, array $handler): void
    {
        $this->routes['POST'][$this->normalizePath($path)] = $handler;
    }

    public function put(string $path, array $handler): void
    {
        $this->routes['PUT'][$this->normalizePath($path)] = $handler;
    }

    public function delete(string $path, array $handler): void
    {
        $this->routes['DELETE'][$this->normalizePath($path)] = $handler;
    }

    public function dispatch(string $method, string $requestUri, string $basePath = ''): void
    {
        $method = strtoupper($method);

        // Dukungan opsional ?route=/api/... jika mod_rewrite Apache tidak aktif
        if (!empty($_GET['route']) && is_string($_GET['route'])) {
            $path = $this->normalizePath($_GET['route']);
        } else {
            $uriPath = parse_url($requestUri, PHP_URL_PATH) ?: '/';
            if ($basePath !== '' && str_starts_with($uriPath, $basePath)) {
                $uriPath = substr($uriPath, strlen($basePath)) ?: '/';
            }
            // Hilangkan /api/index.php atau /index.php bila diakses via rewrite serverless/Apache
            if (str_starts_with($uriPath, '/api/index.php')) {
                $uriPath = substr($uriPath, strlen('/api/index.php')) ?: '/';
            } elseif (str_starts_with($uriPath, '/index.php')) {
                $uriPath = substr($uriPath, strlen('/index.php')) ?: '/';
            }
            $path = $this->normalizePath($uriPath);
        }

        $handler = $this->routes[$method][$path] ?? null;

        if ($handler === null) {
            http_response_code(404);
            if (str_starts_with($path, '/api/')) {
                header('Content-Type: application/json; charset=utf-8');
                echo json_encode([
                    'ok' => false,
                    'error' => 'Endpoint tidak ditemukan: ' . $path,
                ], JSON_UNESCAPED_UNICODE);
            } else {
                echo '404 — Halaman tidak ditemukan.';
            }
            return;
        }

        [$controllerClass, $action] = $handler;
        $controller = new $controllerClass();
        $controller->$action();
    }

    private function normalizePath(string $path): string
    {
        $clean = '/' . trim($path, '/');
        return $clean === '/' ? '/' : rtrim($clean, '/');
    }
}
