<?php
// PUT ?nome=c  corpo: l'immagine dell'hard disk compressa con gzip.
// Tiene le ultime tre versioni come <nome>.img.gz.1 .. .3 (solo l'admin le scarica, vedi retro486.conf).
// X-Versione: l'mtime del disco che il portale aveva scaricato o salvato (409 se nel frattempo un altro
// dispositivo ha salvato); X-Dimensione-Originale: la lunghezza dell'immagine non compressa.
require __DIR__ . '/_comune.php';
metodo('PUT');
$nome = nome_sicuro(param('nome'), '/^[a-z0-9_-]{1,32}$/');
$dir = cartella('dischi');
$dest = "$dir/$nome.img.gz";
controlla_versione($dest); // subito, per non far aspettare l'invio di un disco che verrà rifiutato
$tmp = ricevi_corpo($dir, 2048 << 20);

$h = fopen($tmp, 'rb'); $magic = fread($h, 2); fseek($h, -4, SEEK_END); $coda = fread($h, 4); fclose($h);
if ($magic !== "\x1f\x8b") { unlink($tmp); errore('Il corpo non è un file gzip'); }
// Gli ultimi 4 byte di un gzip sono la lunghezza dei dati originali (modulo 2^32): se non tornano
// con quella dichiarata dal portale il file è troncato, e il disco buono non va toccato.
$orig = (int) ($_SERVER['HTTP_X_DIMENSIONE_ORIGINALE'] ?? 0);
if ($orig > 0 && unpack('V', $coda)[1] !== ($orig & 0xFFFFFFFF)) { unlink($tmp); errore('Il file gzip è incompleto: il disco sul server resta quello di prima'); }

$mtime = con_lucchetto(function () use ($dest, $tmp, $dir, $nome, $orig) {
    controlla_versione($dest); // di nuovo, sotto il lucchetto: un altro salvataggio può essere arrivato durante l'invio
    if (is_file($dest)) {
        // .2 -> .3, .1 -> .2, poi il disco attuale diventa anche .1 con un collegamento: l'indirizzo del
        // disco esiste sempre, e il rename finale lo sostituisce in un colpo solo.
        for ($i = 3; $i >= 2; $i--) if (is_file("$dest." . ($i - 1)) && !rename("$dest." . ($i - 1), "$dest.$i")) errore('Rotazione delle copie non riuscita', 500);
        @unlink("$dest.1");
        if (!link($dest, "$dest.1") && !copy($dest, "$dest.1")) errore('Copia di sicurezza non riuscita: il disco sul server resta quello di prima', 507);
    }
    if (!rename($tmp, $dest)) errore('Sostituzione del disco non riuscita', 500);
    $info = leggi_json("$dir/$nome.json", []);
    if ($orig > 0) $info['byte'] = $orig;
    $info['salvato'] = date('c');
    json_atomico("$dir/$nome.json", $info);
    return versione($dest);
});
rispondi(['ok' => true, 'file' => basename($dest), 'byte_gz' => filesize($dest), 'mtime' => $mtime]);
