<?php
// Retro486 - funzioni comuni del backend.
// I dati stanno in ../dati (fuori dalla cartella pubblicata con --delete).
// L'accesso al sito è protetto da Basic Auth in Apache; qui si controllano
// metodo, nomi dei file e un'intestazione che un altro sito non può inviare
// senza una richiesta preflight CORS (che il server non autorizza).

declare(strict_types=1);

const DATI = __DIR__ . '/../dati';

function rispondi($dati, int $codice = 200): never {
    http_response_code($codice);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($dati, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    exit;
}

function errore(string $msg, int $codice = 400): never {
    rispondi(['errore' => $msg], $codice);
}

function metodo(string ...$ammessi): string {
    $m = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if (!in_array($m, $ammessi, true)) {
        header('Allow: ' . implode(', ', $ammessi));
        errore("Metodo $m non ammesso", 405);
    }
    if ($m !== 'GET' && ($_SERVER['HTTP_X_RETRO486'] ?? '') !== '1') {
        errore('Intestazione X-Retro486 mancante', 403);
    }
    if ($m !== 'GET' && !admin()) errore('Solo l\'amministratore può scrivere sul server', 403);
    return $m;
}

// Admin: l'utente autenticato da Apache (Basic Auth, vedi deploy/balthasar/retro486.conf).
// Apache chiede la password per ogni scrittura: questo controllo e' una seconda difesa.
// Nel server di sviluppo (php -S) si e' admin, salvo R486_OSPITE=1 nell'ambiente.
function admin(): bool {
    if (PHP_SAPI === 'cli-server') return getenv('R486_OSPITE') !== '1';
    return ($_SERVER['REMOTE_USER'] ?? '') !== '';
}

function nome_sicuro(string $n, string $re = '/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/'): string {
    if (!preg_match($re, $n) || str_contains($n, '..')) errore("Nome non valido: $n");
    return $n;
}

function cartella(string $sub): string {
    $d = DATI . '/' . $sub;
    if (!is_dir($d) && !mkdir($d, 02775, true)) errore("Impossibile creare $sub", 500);
    return $d;
}

// Copia il corpo della richiesta in un file temporaneo, con un limite di byte. Un corpo arrivato a
// metà (connessione caduta, disco pieno) non diventa mai un file buono: si confronta con
// Content-Length e si controlla ogni scrittura.
function ricevi_corpo(string $dir, int $max): string {
    $tmp = tempnam($dir, '.ricevo-');
    if ($tmp === false || realpath(dirname($tmp)) !== realpath($dir)) { if ($tmp) unlink($tmp); errore('Cartella dei dati non scrivibile', 500); }
    $in = fopen('php://input', 'rb');
    $out = fopen($tmp, 'wb');
    $atteso = isset($_SERVER['CONTENT_LENGTH']) ? (int) $_SERVER['CONTENT_LENGTH'] : -1;
    $n = 0;
    $fallito = function (string $msg, int $codice) use (&$out, $tmp) { if ($out) fclose($out); @unlink($tmp); errore($msg, $codice); };
    while (!feof($in)) {
        $buf = fread($in, 1 << 20);
        if ($buf === false) break;
        $n += strlen($buf);
        if ($n > $max) $fallito("File troppo grande (limite " . intdiv($max, 1 << 20) . " MB)", 413);
        if ($buf !== '' && fwrite($out, $buf) !== strlen($buf)) $fallito('Scrittura non riuscita sul server (disco pieno?)', 507);
    }
    fclose($in);
    if (!fflush($out) || !fclose($out)) { $out = null; @unlink($tmp); errore('Scrittura non riuscita sul server (disco pieno?)', 507); }
    $out = null;
    if ($n === 0) { unlink($tmp); errore('Corpo della richiesta vuoto'); }
    if ($atteso >= 0 && $n !== $atteso) { unlink($tmp); errore("Invio interrotto: arrivati $n byte di $atteso", 400); }
    chmod($tmp, 0664);
    return $tmp;
}

// Taglia una stringa UTF-8 a $max caratteri (anche dove manca l'estensione mbstring).
function taglia(string $s, int $max): string {
    if (function_exists('mb_substr')) return mb_substr($s, 0, $max);
    return preg_match('/^.{0,' . $max . '}/us', $s, $m) ? $m[0] : substr($s, 0, $max);
}

function json_atomico(string $file, $dati): void {
    $tmp = $file . '.tmp';
    file_put_contents($tmp, json_encode($dati, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT) . "\n");
    chmod($tmp, 0664);
    rename($tmp, $file);
}

function leggi_json(string $file, $predef) {
    if (!is_file($file)) return $predef;
    $d = json_decode((string) file_get_contents($file), true);
    return $d ?? $predef;
}
