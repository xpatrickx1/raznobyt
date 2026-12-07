<?php
/**
 * Розпаковує архів зі змінами сайту, який GitHub Actions залив по FTP
 * (крок «Deploy via archive» у .github/workflows/deploy.yml, архів робить scripts/deploy-pack.mjs).
 *
 * Розміщення на хостингу: <корінь сайту>/_deploy/unpack.php — та сама тека, що й у репозиторії.
 * Заливається вручну по FTP; в архіви деплою не потрапляє (його немає в dist/).
 * Поза публічною частиною сайту, у DEPLOY_DIR:
 *   config.php   <?php return ['key' => '<секретний ключ, той самий, що DEPLOY_KEY у GitHub Secrets>'];
 *   incoming/    сюди FTP кладе архіви
 *
 * Запит: POST, заголовок X-Deploy-Key, тіло JSON {"archive": "site-<run>-<n>.zip", "sha256": "<hex>"}.
 */

declare(strict_types=1);

const DEPLOY_DIR = '/home/raznobyt/sites/site-deploy';
const MANIFEST_NAME = '__deploy.json';
const ALLOWED_EXT = [
    'html', 'htm', 'js', 'css', 'json', 'xml', 'txt', 'map',
    'webp', 'jpg', 'jpeg', 'png', 'gif', 'svg', 'ico', 'avif',
    'woff', 'woff2', 'ttf', 'otf', 'eot',
    'pdf', 'doc', 'docx', 'p7s', 'mp4', 'webm',
];

header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex');
header('Cache-Control: no-store');

function respond(int $status, array $payload): never
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(int $status, string $error): never
{
    respond($status, ['ok' => false, 'error' => $error]);
}

/** Відносний шлях усередині сайту або null, якщо він небезпечний чи не дозволений. */
function safe_path(string $rel): ?string
{
    if ($rel === '' || strlen($rel) > 400 || preg_match('/[\x00-\x1f\\\\:]/', $rel)) {
        return null;
    }
    if ($rel[0] === '/') {
        return null;
    }
    if ($rel === '.htaccess') {
        return $rel; // лише в корені
    }
    foreach (explode('/', $rel) as $seg) {
        if ($seg === '' || $seg === '.' || $seg === '..' || $seg[0] === '.') {
            return null; // жодних прихованих файлів і тек, зокрема .htaccess глибше кореня
        }
    }
    if (str_starts_with($rel, '_deploy/')) {
        return null;
    }
    return $rel;
}

function allowed_file(string $rel): bool
{
    if ($rel === '.htaccess') {
        return true;
    }
    $ext = strtolower(pathinfo($rel, PATHINFO_EXTENSION));
    return in_array($ext, ALLOWED_EXT, true);
}

function order_key(string $rel): int
{
    if ($rel === '.htaccess') {
        return 2;
    }
    return str_ends_with(strtolower($rel), '.html') ? 1 : 0;
}

/* ---------- Перевірка запиту ---------- */

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    fail(405, 'Method not allowed');
}

$config = is_file(DEPLOY_DIR . '/config.php') ? require DEPLOY_DIR . '/config.php' : null;
$key = is_array($config) ? (string) ($config['key'] ?? '') : '';
if (strlen($key) < 32) {
    fail(500, 'Deploy is not configured');
}

$given = (string) ($_SERVER['HTTP_X_DEPLOY_KEY'] ?? '');
if (!hash_equals($key, $given)) {
    usleep(500000);
    fail(403, 'Forbidden');
}

$body = json_decode((string) file_get_contents('php://input'), true);
$archiveName = is_array($body) ? (string) ($body['archive'] ?? '') : '';
$expectedHash = is_array($body) ? strtolower((string) ($body['sha256'] ?? '')) : '';

if (!preg_match('/^site-[0-9]{1,20}-[0-9]{1,4}\.zip$/', $archiveName) || !preg_match('/^[0-9a-f]{64}$/', $expectedHash)) {
    fail(400, 'Bad request');
}

$archivePath = DEPLOY_DIR . '/incoming/' . $archiveName;
if (!is_file($archivePath)) {
    fail(404, 'Archive not found');
}
if (!hash_equals($expectedHash, hash_file('sha256', $archivePath))) {
    fail(422, 'Archive checksum mismatch (incomplete upload?)');
}

$siteRoot = realpath(dirname(__DIR__));
if ($siteRoot === false) {
    fail(500, 'Site root not found');
}

@set_time_limit(300);
ignore_user_abort(true);

/* ---------- Одна публікація за раз ---------- */

$lock = fopen(DEPLOY_DIR . '/deploy.lock', 'c');
if ($lock === false || !flock($lock, LOCK_EX | LOCK_NB)) {
    fail(409, 'Another deploy is running');
}

$zip = new ZipArchive();
if ($zip->open($archivePath, ZipArchive::RDONLY) !== true) {
    fail(422, 'Cannot open archive');
}

$manifestRaw = $zip->getFromName(MANIFEST_NAME);
$manifest = $manifestRaw === false ? null : json_decode($manifestRaw, true);
if (!is_array($manifest)) {
    fail(422, 'Manifest missing');
}

/* ---------- Перевіряємо все до того, як щось записати ---------- */

$entries = [];
for ($i = 0; $i < $zip->numFiles; $i++) {
    $name = (string) $zip->getNameIndex($i);
    if ($name === MANIFEST_NAME || str_ends_with($name, '/')) {
        continue;
    }
    $rel = safe_path($name);
    if ($rel === null || !allowed_file($rel)) {
        fail(422, 'Rejected path in archive: ' . $name);
    }
    $entries[] = $rel;
}
usort($entries, fn($a, $b) => order_key($a) <=> order_key($b) ?: strcmp($a, $b));

$toDelete = [];
foreach ((array) ($manifest['delete'] ?? []) as $item) {
    $rel = safe_path((string) ($item['name'] ?? ''));
    if ($rel === null) {
        continue; // небезпечні шляхи просто ігноруємо
    }
    $toDelete[] = ['type' => ($item['type'] ?? '') === 'folder' ? 'folder' : 'file', 'name' => $rel];
}

/* ---------- Запис: тимчасовий файл → перейменування ---------- */

$written = 0;
foreach ($entries as $rel) {
    $dest = $siteRoot . '/' . $rel;
    $dir = dirname($dest);
    if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
        fail(500, 'Cannot create folder: ' . dirname($rel));
    }
    $in = $zip->getStream($rel);
    if ($in === false) {
        fail(500, 'Cannot read from archive: ' . $rel);
    }
    $tmp = $dest . '.deploy-tmp-' . bin2hex(random_bytes(4));
    $out = fopen($tmp, 'wb');
    if ($out === false) {
        fail(500, 'Cannot write: ' . $rel);
    }
    $ok = stream_copy_to_stream($in, $out) !== false;
    fclose($in);
    $ok = fclose($out) && $ok;
    @chmod($tmp, 0644);
    if (!$ok || !rename($tmp, $dest)) {
        @unlink($tmp);
        fail(500, 'Cannot replace: ' . $rel);
    }
    $written++;
}
$zip->close();

/* ---------- Видалення файлів, яких більше немає в збірці ---------- */

$deleted = 0;
$folders = [];
foreach ($toDelete as $item) {
    $rel = $item['name'];
    if ($item['type'] === 'folder') {
        $folders[] = $rel;
        continue;
    }
    // Старі JS/CSS лишаємо: відкриті у браузерах сторінки ще можуть на них посилатися
    if (str_starts_with($rel, 'assets/') || !allowed_file($rel)) {
        continue;
    }
    $path = $siteRoot . '/' . $rel;
    if (is_file($path) && !is_link($path) && @unlink($path)) {
        $deleted++;
    }
}
// Теки — від найглибших; видаляються лише порожні
usort($folders, fn($a, $b) => substr_count($b, '/') <=> substr_count($a, '/'));
foreach ($folders as $rel) {
    $path = $siteRoot . '/' . $rel;
    if (is_dir($path) && !is_link($path)) {
        @rmdir($path);
    }
}

@unlink($archivePath);
flock($lock, LOCK_UN);

respond(200, ['ok' => true, 'written' => $written, 'deleted' => $deleted]);
