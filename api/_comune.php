<?php
// Retro486 - funzioni comuni del backend.
// I dati stanno in ../dati (fuori dalla cartella pubblicata con --delete).
// L'accesso al sito è protetto da Basic Auth in Apache; qui si controllano
// metodo, nomi dei file e un'intestazione che un altro sito non può inviare
// senza una richiesta preflight CORS (che il server non autorizza).

declare(strict_types=1);

const DATI = __DIR__ . '/../dati';

const JSON_OPZ = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT | JSON_INVALID_UTF8_SUBSTITUTE;

function rispondi($dati, int $codice = 200): never {
    $testo = json_encode($dati, JSON_OPZ);
    if ($testo === false) { $codice = 500; $testo = '{"errore":"Risposta non codificabile"}'; }
    http_response_code($codice);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo $testo;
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

// Admin: l'utente autenticato da Apache con Basic Auth (vedi deploy/balthasar/retro486.conf).
// Apache chiede la password per ogni scrittura: questo controllo e' una seconda difesa.
// Nel server di sviluppo (php -S) si e' admin, salvo R486_OSPITE=1 nell'ambiente.
function admin(): bool {
    if (PHP_SAPI === 'cli-server') return getenv('R486_OSPITE') !== '1';
    return ($_SERVER['REMOTE_USER'] ?? '') !== '' && strcasecmp($_SERVER['AUTH_TYPE'] ?? '', 'Basic') === 0;
}

// Un parametro della query come stringa ('' se manca o se arriva come array: ?nome[]=...).
function param(string $k): string {
    $v = $_GET[$k] ?? '';
    return is_string($v) ? $v : '';
}

// Nessun carattere di controllo (un "\n" in fondo passerebbe il $ delle espressioni regolari).
function nome_sicuro(string $n, string $re = '/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/'): string {
    if (preg_match('/[\x00-\x1f\x7f]/', $n) || !preg_match($re, $n) || str_contains($n, '..')) errore('Nome non valido: ' . substr(preg_replace('/[^\x20-\x7e]/', '?', $n), 0, 80));
    return $n;
}

// Le cartelle dei dati sono del gruppo www-data e scrivibili dal gruppo (anche per il deploy via rsync),
// qualunque sia la umask di Apache.
function cartella(string $sub): string {
    $d = DATI . '/' . $sub;
    if (!is_dir($d)) {
        if (!mkdir($d, 02775, true)) errore("Impossibile creare $sub", 500);
        @chmod($d, 02775);
    }
    return $d;
}

// Le scritture che leggono e riscrivono un file (rotazione dei dischi, etichette, elenchi JSON)
// passano una alla volta.
function con_lucchetto(callable $f) {
    $h = fopen(cartella('.') . '/.lucchetto', 'c');
    if (!$h || !flock($h, LOCK_EX)) errore('Server occupato, riprova', 503);
    try { return $f(); } finally { flock($h, LOCK_UN); fclose($h); }
}

// Concorrenza fra dispositivi: il portale manda in X-Versione l'mtime del file che ha letto.
// Se nel frattempo il file è cambiato, 409 invece di sovrascrivere le modifiche dell'altro.
// Senza intestazione (o con X-Versione: forza) si scrive comunque.
function controlla_versione(string $file): void {
    $v = $_SERVER['HTTP_X_VERSIONE'] ?? '';
    if ($v === '' || $v === 'forza') return;
    clearstatcache(true, $file);
    $ora = is_file($file) ? filemtime($file) : 0;
    if ((int) $v !== $ora) rispondi(['errore' => 'Nel frattempo un altro dispositivo ha salvato sul server: ricarica la pagina per vedere la versione nuova.', 'conflitto' => true, 'mtime' => $ora], 409);
}

function versione(string $file): int {
    clearstatcache(true, $file);
    return is_file($file) ? filemtime($file) : 0;
}

// Copia il corpo della richiesta in un file temporaneo, con un limite di byte. Un corpo arrivato a
// metà (connessione caduta, disco pieno) non diventa mai un file buono: si confronta con
// Content-Length e si controlla ogni scrittura.
function ricevi_corpo(string $dir, int $max): string {
    // avanzi di invii interrotti più vecchi di un giorno
    foreach (glob("$dir/.ricevo-*") ?: [] as $f) if (filemtime($f) < time() - 86400) @unlink($f);
    $atteso = isset($_SERVER['CONTENT_LENGTH']) ? (int) $_SERVER['CONTENT_LENGTH'] : -1;
    $libero = @disk_free_space($dir);
    if ($atteso > 0 && $libero !== false && $atteso + (64 << 20) > $libero) errore('Spazio insufficiente sul server', 507);
    $tmp = tempnam($dir, '.ricevo-');
    if ($tmp === false || realpath(dirname($tmp)) !== realpath($dir)) { if ($tmp) unlink($tmp); errore('Cartella dei dati non scrivibile', 500); }
    // se la richiesta muore a metà (timeout, client sparito) il file temporaneo non resta
    register_shutdown_function(fn() => is_file($tmp) ? @unlink($tmp) : null);
    $in = fopen('php://input', 'rb');
    $out = fopen($tmp, 'wb');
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

// Scrive un JSON in un file temporaneo e lo mette al posto di quello vecchio solo se è completo:
// con il disco pieno resta il file di prima.
function json_atomico(string $file, $dati): void {
    $testo = json_encode($dati, JSON_OPZ);
    if ($testo === false) errore('Dati non codificabili in JSON', 500);
    $testo .= "\n";
    $tmp = tempnam(dirname($file), '.' . basename($file) . '-');
    if ($tmp === false) errore('Cartella dei dati non scrivibile', 500);
    if (file_put_contents($tmp, $testo) !== strlen($testo)) { @unlink($tmp); errore('Scrittura non riuscita sul server (disco pieno?)', 507); }
    chmod($tmp, 0664);
    if (!rename($tmp, $file)) { @unlink($tmp); errore('Scrittura non riuscita sul server', 500); }
}

// Un file che manca dà il valore predefinito; uno illeggibile no: con $severo (chi poi riscrive il
// file) è un errore, perché sovrascriverlo cancellerebbe quello che c'era. Senza, si registra e si
// usa il predefinito, così il portale resta in piedi.
function leggi_json(string $file, $predef, bool $severo = false) {
    if (!is_file($file)) return $predef;
    $d = json_decode((string) file_get_contents($file), true);
    if ($d === null || gettype($d) !== gettype($predef)) {
        if ($severo) errore(basename($file) . ' sul server è danneggiato: non lo sovrascrivo', 500);
        error_log('[Retro486] JSON illeggibile: ' . $file);
        return $predef;
    }
    return $d;
}
