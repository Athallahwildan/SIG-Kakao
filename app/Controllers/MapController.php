<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Controller;

/**
 * MapController.php
 * Controller halaman utama WebGIS (GET /) — menyajikan View HTML murni app/Views/map/index.html
 */
class MapController extends Controller
{
    public function index(): void
    {
        $this->renderHtml('map/index.html');
    }
}
