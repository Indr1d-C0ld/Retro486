<?php
// Documenti della sezione MANUALI aggiunti dal portale. Quelli di serie (indice.json, preparati da
// tools/prepara-manuali.py) non si toccano: deploy/pubblica-dati.sh li riscrive.
//   dati/manuali/             aperti a tutti
//   dati/manuali/riservati/   solo per l'admin (Apache, vedi deploy/balthasar/retro486.conf)
// PUT ?gioco=<id>&nome=<file>&titolo=<testo>&riservato=0|1   PDF, immagine o testo UTF-8 (max 100 MB)
// DELETE ?file=<file>&riservato=0|1
// Il tipo si riconosce dal contenuto: l'estensione salvata è quella giusta, mai html o svg.
require __DIR__ . '/_comune.php';
$m = metodo('PUT', 'DELETE');
$riservato = param('riservato') !== '0'; // nel dubbio, riservato
$dir = cartella($riservato ? 'manuali/riservati' : 'manuali');
$indice = "$dir/indice-utente.json";

if ($m === 'DELETE') {
    $file = nome_sicuro(param('file'), '/^u[0-9]{10}-[a-z0-9-]{1,40}\.[a-z]{3,4}$/');
    con_lucchetto(function () use ($dir, $indice, $file) {
        $voci = leggi_json($indice, [], true);
        json_atomico($indice, array_values(array_filter($voci, fn($v) => ($v['file'] ?? '') !== $file)));
        if (is_file("$dir/$file")) unlink("$dir/$file");
    });
    rispondi(['ok' => true]);
}

$gioco = nome_sicuro(param('gioco'), '/^[A-Za-z0-9_-]{1,40}$/');
$titolo = trim(taglia(param('titolo'), 80));
if ($titolo === '') errore('Manca il titolo');
$tmp = ricevi_corpo($dir, 100 << 20);
$inizio = (string) file_get_contents($tmp, false, null, 0, 1024);
$info = @getimagesize($tmp);
$ext = [IMAGETYPE_PNG => 'png', IMAGETYPE_JPEG => 'jpg', IMAGETYPE_WEBP => 'webp', IMAGETYPE_GIF => 'gif'][$info[2] ?? 0] ?? null;
if (!$ext && str_contains($inizio, '%PDF-')) $ext = 'pdf';
if (!$ext && filesize($tmp) <= 4 << 20) {
    $t = (string) file_get_contents($tmp);
    if (!str_contains($t, "\0") && preg_match('//u', $t)) $ext = 'txt';
}
if (!$ext) { unlink($tmp); errore('Documento non riconosciuto: PDF, immagine (png, jpeg, webp, gif) o testo UTF-8 fino a 4 MB'); }
$base = trim((string) preg_replace('/[^a-z0-9]+/', '-', strtolower(pathinfo(param('nome'), PATHINFO_FILENAME))), '-');
$base = trim(substr($base, 0, 40), '-') ?: 'documento';
$voce = con_lucchetto(function () use ($dir, $indice, $gioco, $titolo, $tmp, $base, $ext) {
    $voci = leggi_json($indice, [], true);
    $n = time();
    while (glob("$dir/u$n-*")) $n++;
    $voce = ['gioco' => $gioco, 'file' => "u$n-$base.$ext", 'titolo' => $titolo, 'byte' => filesize($tmp), 'utente' => true];
    if (!rename($tmp, "$dir/{$voce['file']}")) errore('Salvataggio non riuscito', 500);
    $voci[] = $voce;
    json_atomico($indice, $voci);
    return $voce;
});
rispondi(['ok' => true, 'voce' => $voce]);
