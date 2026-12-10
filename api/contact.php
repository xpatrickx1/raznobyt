
<?php
use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

header('Content-Type: application/json; charset=utf-8');

function respond(array $data, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    respond(['success' => false, 'message' => 'Method not allowed'], 405);
}

/* -------------------------------------------------------------------------- */
/* Anti-spam                                                                  */
/* Bots get a normal "success" answer, so they do not adapt; nothing is sent  */
/* to the CRM or by email. Every rejection is logged with its reason.         */
/* -------------------------------------------------------------------------- */

function reject_spam(string $reason): void
{
    error_log(sprintf(
        '[raznobyt-contact] spam rejected (%s) ip=%s',
        $reason,
        $_SERVER['REMOTE_ADDR'] ?? '-'
    ));

    report_spam_to_crm($reason);

    respond([
        'success' => true,
        'message' => 'Заявку успішно відправлено',
    ]);
}

/**
 * Copies a rejected submission to the CRM («Спам» section), so a real customer
 * caught by the filter can still be found. Best effort: short timeout, errors ignored.
 */
function report_spam_to_crm(string $reason): void
{
    $configFile = dirname(__DIR__, 2) . '/mail-config.php';
    $config = is_file($configFile) ? (require $configFile) : [];
    $leadsUrl = (string) ($config['crm_api_url'] ?? '');
    $token = (string) ($config['crm_api_token'] ?? '');
    if ($leadsUrl === '' || $token === '' || !function_exists('curl_init')) {
        return;
    }
    // .../integrations/website/leads -> .../integrations/website/spam
    $url = preg_replace('#/leads/?$#', '/spam', $leadsUrl);
    $field = static fn (string $k, int $max) => mb_substr(trim((string) ($_POST[$k] ?? '')), 0, $max);
    $payload = [
        'reason' => mb_substr($reason, 0, 255),
        'name' => $field('name', 160),
        'phone' => $field('contact', 60),
        'product' => $field('product', 255),
        'message' => $field('message', 5000),
        'page_url' => $field('page_url', 500),
        'referrer' => $field('referrer', 500),
        'utm_source' => $field('utm_source', 255),
        'utm_medium' => $field('utm_medium', 255),
        'utm_campaign' => $field('utm_campaign', 255),
        'ip' => (string) ($_SERVER['REMOTE_ADDR'] ?? ''),
        'user_agent' => mb_substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255),
    ];
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 2,
        CURLOPT_TIMEOUT => 3,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'X-Website-Token: ' . $token],
        CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE),
    ]);
    @curl_exec($ch);
    curl_close($ch);
}

/** Max $limit submissions per IP within $window seconds (file-based, outside the web root). */
function rate_limit_exceeded(int $limit, int $window): bool
{
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    if ($ip === '') {
        return false;
    }

    $dir = dirname(__DIR__, 2) . '/contact-rate-limit';
    if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) {
        error_log('[raznobyt-contact] rate limit storage unavailable');
        return false; // never block real visitors because of a storage problem
    }

    $file = $dir . '/' . hash('sha256', $ip) . '.json';
    $handle = @fopen($file, 'c+');
    if ($handle === false) {
        return false;
    }

    flock($handle, LOCK_EX);
    $now = time();
    $times = json_decode((string) stream_get_contents($handle), true);
    $times = array_values(array_filter(
        is_array($times) ? $times : [],
        static fn ($t) => is_int($t) && $t > $now - $window
    ));

    $exceeded = count($times) >= $limit;
    if (!$exceeded) {
        $times[] = $now;
    }

    ftruncate($handle, 0);
    rewind($handle);
    fwrite($handle, json_encode($times));
    flock($handle, LOCK_UN);
    fclose($handle);

    return $exceeded;
}

// 1. Honeypot: hidden field that people never fill in.
if (!empty($_POST['website'])) {
    reject_spam('honeypot');
}

// 2. The site's form always reports how long it was open; bots posting directly do not.
//    Until the date below, pages opened before the update (old JavaScript without
//    form_elapsed) are still accepted, but only if the other checks pass; then strict.
$formElapsed = $_POST['form_elapsed'] ?? null;
$hasFormElapsed = is_string($formElapsed) && preg_match('/^\d{1,10}$/', $formElapsed) === 1;

if (!$hasFormElapsed) {
    if (gmdate('Y-m-d') >= '2026-12-13') {
        reject_spam('no form_elapsed');
    }
    error_log('[raznobyt-contact] legacy form without form_elapsed ip=' . ($_SERVER['REMOTE_ADDR'] ?? '-'));
} elseif ((int) $formElapsed < 3000) {
    reject_spam('too fast: ' . $formElapsed . 'ms');
}

// 3. No more than 5 submissions from one IP in 10 minutes.
if (rate_limit_exceeded(5, 600)) {
    reject_spam('rate limit');
}

// Private configuration
$config = require dirname(__DIR__, 2) . '/mail-config.php';

// PHPMailer
require __DIR__ . '/PHPMailer/Exception.php';
require __DIR__ . '/PHPMailer/PHPMailer.php';
require __DIR__ . '/PHPMailer/SMTP.php';

$name = trim($_POST['name'] ?? '');
$contact = trim($_POST['contact'] ?? '');
$message = trim($_POST['message'] ?? '');
$product = trim($_POST['product'] ?? '');

$pageUrl = trim($_POST['page_url'] ?? 'Не визначено');
$referrer = trim($_POST['referrer'] ?? 'Прямий перехід або невідомо');

$utmSource = trim($_POST['utm_source'] ?? '');
$utmMedium = trim($_POST['utm_medium'] ?? '');
$utmCampaign = trim($_POST['utm_campaign'] ?? '');

// 4. Phone must match the site's mask: +38 (0XX) XXX-XX-XX = 12 digits starting with 380.
$phoneDigits = preg_replace('/\D+/', '', $contact);
if (!preg_match('/^380\d{9}$/', (string) $phoneDigits)) {
    reject_spam('invalid phone: ' . mb_substr($contact, 0, 40));
}

if ($name === '' || $contact === '' || $message === '') {
    respond([
        'success' => false,
        'message' => 'Заповніть обов’язкові поля'
    ], 422);
}

if (
    mb_strlen($name) > 100 ||
    mb_strlen($contact) > 200 ||
    mb_strlen($message) > 5000 ||
    mb_strlen($product) > 255 ||
    mb_strlen($utmSource) > 255 ||
    mb_strlen($utmMedium) > 255 ||
    mb_strlen($utmCampaign) > 255
) {
    respond([
        'success' => false,
        'message' => 'Перевищено допустиму довжину поля'
    ], 422);
}

// 1. Send lead to CRM
$crmPayload = [
    'name' => $name,
    'phone' => $contact,
    'product' => $product,
    'message' => $message,
    'page_url' => $pageUrl,
    'referrer' => $referrer,
    'utm_source' => $utmSource,
    'utm_medium' => $utmMedium,
    'utm_campaign' => $utmCampaign,
];

$crmUrl = $config['crm_api_url'] ?? '';
$crmToken = $config['crm_api_token'] ?? '';

if ($crmUrl === '' || $crmToken === '') {
    error_log('CRM integration error: missing configuration');
    respond([
        'success' => false,
        'message' => 'Не вдалося відправити заявку. Спробуйте пізніше.'
    ], 502);
}

$ch = curl_init($crmUrl);

curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        'Content-Type: application/json',
        'Accept: application/json',
        'X-Website-Token: ' . $crmToken,
    ],
    CURLOPT_POSTFIELDS => json_encode(
        $crmPayload,
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    ),
    CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_TIMEOUT => 15,
    CURLOPT_SSL_VERIFYPEER => true,
    CURLOPT_SSL_VERIFYHOST => 2,
]);

$crmResponse = curl_exec($ch);
$crmHttpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$crmError = curl_error($ch);

curl_close($ch);

$crmData = is_string($crmResponse)
    ? json_decode($crmResponse, true)
    : null;

if (
    $crmResponse === false ||
    $crmHttpCode !== 201 ||
    !is_array($crmData) ||
    empty($crmData['success']) ||
    empty($crmData['leadId'])
) {
    error_log(
        'CRM integration failed. HTTP: ' . $crmHttpCode .
        '; cURL error: ' . $crmError .
        '; response: ' . (is_string($crmResponse) ? $crmResponse : 'no response')
    );

    respond([
        'success' => false,
        'message' => 'Не вдалося відправити заявку. Спробуйте пізніше.'
    ], 502);
}

// 2. Send email notification (CRM lead already created)
try {
    $mail = new PHPMailer(true);

    $mail->isSMTP();
    $mail->Host = $config['host'];
    $mail->SMTPAuth = true;
    $mail->Username = $config['username'];
    $mail->Password = $config['password'];
    $mail->SMTPSecure = PHPMailer::ENCRYPTION_STARTTLS;
    $mail->Port = $config['port'];
    $mail->CharSet = 'UTF-8';

    $mail->setFrom($config['from_email'], $config['from_name']);
    $mail->addAddress($config['to_email']);

    $mail->Subject = 'Нова заявка з сайту Різнобит';

    $mail->Body =
        "Нова заявка з сайту raznobyt.com\n\n" .
        "CRM ID: {$crmData['leadId']}\n" .
        "Ім'я: {$name}\n" .
        "Контакт: {$contact}\n" .
        "Товар: {$product}\n\n" .
        "Повідомлення:\n{$message}\n\n" .
        "Сторінка: {$pageUrl}\n" .
        "Звідки перейшов: {$referrer}\n" .
        "UTM Source: {$utmSource}\n" .
        "UTM Medium: {$utmMedium}\n" .
        "UTM Campaign: {$utmCampaign}\n";

    $mail->send();

} catch (Exception $e) {
    error_log('Contact email error: ' . $e->getMessage());
}

// CRM прийняла заявку — повертаємо успіх
respond([
    'success' => true,
    'message' => 'Заявку успішно відправлено',
    'leadId' => $crmData['leadId'],
]);
