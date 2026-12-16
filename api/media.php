<?php
// PUT ?nome=<file>[&etichetta=...]  carica un'immagine di floppy o CD.
// DELETE ?nome=<file>               la elimina.
// Solo estensioni di immagini di floppy e CD: in dati/ Apache serve file, e un .html o un .svg
// caricato qui diventerebbe una pagina dello stesso sito.
require __DIR__ . '/_comune.php';
$m = metodo('PUT', 'DELETE');
$nome = nome_sicuro(param('nome'));
$ext = strtolower(pathinfo($nome, PATHINFO_EXTENSION));
if (!in_array($ext, ['iso', 'cue', 'bin', 'mds', 'chd', 'img', 'ima', 'vfd', 'dsk', 'flp', '86f', 'td0', 'imd', 'fdi'], true)) errore('Estensione non ammessa: solo immagini di floppy o CD');
$dir = cartella('media');
if ($m === 'DELETE') {
    con_lucchetto(function () use ($dir, $nome) {
        if (is_file("$dir/$nome")) unlink("$dir/$nome");
        $etichette = leggi_json("$dir/etichette.json", [], true);
        unset($etichette[$nome]);
        json_atomico("$dir/etichette.json", $etichette);
    });
    rispondi(['ok' => true]);
}
$tmp = ricevi_corpo($dir, 900 << 20);
$etichetta = param('etichetta');
con_lucchetto(function () use ($dir, $nome, $tmp, $etichetta) {
    // le etichette si rileggono qui, sotto il lucchetto: due invii insieme non si cancellano a vicenda;
    // e prima del file, così un elenco danneggiato ferma tutto senza lasciare mezzo lavoro
    $etichette = leggi_json("$dir/etichette.json", [], true);
    if (!rename($tmp, "$dir/$nome")) errore('Salvataggio non riuscito', 500);
    if ($etichetta !== '') $etichette[$nome] = taglia($etichetta, 80);
    json_atomico("$dir/etichette.json", $etichette);
});
rispondi(['ok' => true, 'file' => $nome]);
