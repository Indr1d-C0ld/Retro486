<?php
// GET: tutto ciò che il portale deve sapere all'avvio.
require __DIR__ . '/_comune.php';
metodo('GET');

$dischi = [];
foreach (glob(DATI . '/dischi/*.img.gz') ?: [] as $f) {
    $nome = basename($f, '.img.gz');
    $info = leggi_json(DATI . "/dischi/$nome.json", []);
    $dischi[] = [
        'nome' => $nome, 'file' => basename($f), 'byte_gz' => filesize($f), 'mtime' => filemtime($f),
        'byte' => $info['byte'] ?? null, 'cilindri' => $info['cilindri'] ?? null, 'giochi' => $info['giochi'] ?? [],
    ];
}

$media = [];
$etichette = leggi_json(DATI . '/media/etichette.json', []);
foreach (glob(DATI . '/media/*') ?: [] as $f) {
    if (!is_file($f)) continue;
    $b = basename($f);
    if ($b === 'etichette.json') continue;
    $ext = strtolower(pathinfo($b, PATHINFO_EXTENSION));
    $tipo = in_array($ext, ['iso', 'cue', 'bin', 'mds', 'chd'], true) ? 'cdrom'
        : (in_array($ext, ['img', 'ima', 'vfd', 'dsk', 'flp', '86f', 'td0', 'imd', 'fdi'], true) ? 'floppy' : 'altro');
    $media[] = ['file' => $b, 'nome' => $etichette[$b] ?? $b, 'tipo' => $tipo, 'byte' => filesize($f)];
}
usort($media, fn($a, $b) => strcmp($a['nome'], $b['nome']));

// pacchetti installabili dal portale (Windows 3.11) e copia di fabbrica dell'hard disk
$pacchetti = [];
foreach (glob(DATI . '/pacchetti/*.zip') ?: [] as $f) $pacchetti[basename($f, '.zip')] = filesize($f);
$fabbrica = is_file(DATI . '/dischi/fabbrica/c.img.gz') ? ['file' => 'fabbrica/c.img.gz', 'byte_gz' => filesize(DATI . '/dischi/fabbrica/c.img.gz'), 'mtime' => filemtime(DATI . '/dischi/fabbrica/c.img.gz')] : null;

$nvr = array_map(fn($f) => basename($f, '.nvr'), glob(DATI . '/nvr/*.nvr') ?: []);
$versione = leggi_json(__DIR__ . '/../version.json', []);
$utente = leggi_json(DATI . '/libreria-utente.json', []);
$serie = leggi_json(DATI . '/libreria.json', ['voci' => []])['voci'] ?? [];

// documenti aperti a tutti; l'elenco di quelli riservati sta accanto ai file, dove Apache chiede la password
$manuali = array_merge(leggi_json(DATI . '/manuali/indice.json', []), leggi_json(DATI . '/manuali/indice-utente.json', []));

rispondi([
    'versione' => isset($versione['version']) ? "v{$versione['version']} ({$versione['commit']})" : '',
    'dischi' => $dischi,
    'libreria' => array_merge(is_array($serie) ? array_values($serie) : [], array_values($utente)),
    'profili' => leggi_json(DATI . '/profili.json', []),
    'media' => $media,
    'manuali' => array_values($manuali),
    'nvr' => $nvr,
    'sviluppo' => PHP_SAPI === 'cli-server',
    'pacchetti' => (object) $pacchetti,
    'fabbrica' => $fabbrica,
    // per X-Versione: l'mtime dei file che il portale potrebbe riscrivere
    'versioni' => ['profili' => versione(DATI . '/profili.json'), 'libreria' => versione(DATI . '/libreria-utente.json')],
]);
