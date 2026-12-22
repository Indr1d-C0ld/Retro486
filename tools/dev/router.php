<?php
// Retro486 - router per il server di sviluppo di PHP (php -S 127.0.0.1:8486 -t dist tools/dev/router.php).
// Aggiunge le intestazioni di isolamento (COOP/COEP) che servono a SharedArrayBuffer,
// come fa la configurazione di Apache su Balthasar, e imita le sue regole di accesso:
// - risponde solo a localhost (niente DNS rebinding o accessi dalla rete se il server ascolta su 0.0.0.0);
// - serve solo file dentro dist/ (e dentro dati/, che in dist è un collegamento a ../data);
// - esegue PHP solo in api/, mai _comune.php; in dati/ niente file nascosti, .tmp o invii a metà.
// Qui si è admin senza password (vedi admin() in api/_comune.php; R486_OSPITE=1 per provare da ospite).

$host = strtolower(preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? ''));
if (!in_array($host, ['localhost', '127.0.0.1', '[::1]'], true)) { http_response_code(403); echo "403 host $host"; return true; }

header('Cross-Origin-Opener-Policy: same-origin');
header('Cross-Origin-Embedder-Policy: require-corp');
header('Cross-Origin-Resource-Policy: same-origin');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-cache');

$nega = function (int $codice = 404) use (&$uri) { http_response_code($codice); echo "$codice $uri"; return true; };
$uri = urldecode((string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
if (str_contains($uri, "\0") || preg_match('#(^|/)\.\.(/|$)#', $uri)) return $nega(400);

$radice = realpath($_SERVER['DOCUMENT_ROOT']);
$dati = realpath($radice . '/dati');
$file = realpath($radice . $uri);
$dentro = fn($f, $r) => $r && $f && ($f === $r || str_starts_with($f, $r . DIRECTORY_SEPARATOR));
if ($file && !$dentro($file, $radice) && !$dentro($file, $dati)) return $nega(404);

if (str_ends_with($uri, '.php')) {
    if (!preg_match('#^/api/[a-z]+\.php$#', $uri) || $uri === '/api/_comune.php') return $nega(403);
    return false; // lo esegue PHP
}
if (str_starts_with($uri, '/dati/') && preg_match('#/(\.[^/]*|[^/]*\.(tmp|php|phtml|phar))$#', $uri)) return $nega(403);

// Balthasar nega i .md a tutti i siti (gallery.conf): anche qui, così un errore si vede subito
if (str_ends_with(strtolower($uri), '.md')) return $nega(403);

// documenti riservati: come Apache, solo all'admin
if (str_starts_with($uri, '/dati/manuali/riservati') && getenv('R486_OSPITE') === '1') return $nega(401);

if ($file && is_dir($file)) $file = realpath($file . '/index.html');
if (!$file || !is_file($file)) return $nega(404);

$tipi = ['html' => 'text/html; charset=utf-8', 'js' => 'text/javascript', 'mjs' => 'text/javascript', 'css' => 'text/css',
  'wasm' => 'application/wasm', 'json' => 'application/json', 'svg' => 'image/svg+xml', 'png' => 'image/png', 'jpg' => 'image/jpeg', 'webp' => 'image/webp', 'gif' => 'image/gif', 'ico' => 'image/x-icon',
  'woff' => 'font/woff', 'webmanifest' => 'application/manifest+json', 'gz' => 'application/octet-stream', 'txt' => 'text/plain; charset=utf-8', 'pdf' => 'application/pdf'];
$ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
header('Content-Type: ' . ($tipi[$ext] ?? 'application/octet-stream'));
header('Content-Length: ' . filesize($file));
readfile($file);
return true;
