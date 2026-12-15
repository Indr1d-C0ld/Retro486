<?php
// PUT ?nome=c  corpo: l'immagine dell'hard disk compressa con gzip.
// Tiene le ultime tre versioni come <nome>.img.gz.1 .. .3
require __DIR__ . '/_comune.php';
metodo('PUT');
$nome = nome_sicuro($_GET['nome'] ?? '', '/^[a-z0-9_-]{1,32}$/');
$dir = cartella('dischi');
$tmp = ricevi_corpo($dir, 2048 << 20);

$h = fopen($tmp, 'rb'); $magic = fread($h, 2); fseek($h, -4, SEEK_END); $coda = fread($h, 4); fclose($h);
if ($magic !== "\x1f\x8b") { unlink($tmp); errore('Il corpo non è un file gzip'); }
// Gli ultimi 4 byte di un gzip sono la lunghezza dei dati originali (modulo 2^32): se non tornano
// con quella dichiarata dal portale il file è troncato, e il disco buono non va toccato.
$orig = (int) ($_SERVER['HTTP_X_DIMENSIONE_ORIGINALE'] ?? 0);
if ($orig > 0 && unpack('V', $coda)[1] !== ($orig & 0xFFFFFFFF)) { unlink($tmp); errore('Il file gzip è incompleto: il disco sul server resta quello di prima'); }

$dest = "$dir/$nome.img.gz";
if (is_file($dest)) {
    for ($i = 3; $i >= 1; $i--) {
        $da = $i === 1 ? $dest : "$dest." . ($i - 1);
        if (is_file($da)) rename($da, "$dest.$i");
    }
}
rename($tmp, $dest);
clearstatcache();
$info = leggi_json("$dir/$nome.json", []);
if ($orig > 0) $info['byte'] = $orig;
$info['salvato'] = date('c');
json_atomico("$dir/$nome.json", $info);
rispondi(['ok' => true, 'file' => basename($dest), 'byte_gz' => filesize($dest), 'mtime' => filemtime($dest)]);
