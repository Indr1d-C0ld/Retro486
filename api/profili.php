<?php
// PUT: l'elenco completo dei profili hardware personali (JSON). X-Versione: vedi _comune.php.
require __DIR__ . '/_comune.php';
metodo('PUT');
$corpo = file_get_contents('php://input', false, null, 0, 1 << 20);
$profili = json_decode((string) $corpo, true);
if (!is_array($profili) || !array_is_list($profili) || count($profili) > 200) errore('Atteso un array JSON di profili');
// Ogni visitatore riceve questi profili: uno storto romperebbe il pannello CONFIGURA di tutti.
$scalare = fn($x) => is_string($x) || is_int($x) || is_float($x) || is_bool($x) || $x === null;
foreach ($profili as $p) {
    if (!is_array($p) || !isset($p['id'], $p['nome'], $p['hw']) || !is_array($p['hw'])) errore('Profilo non valido');
    nome_sicuro((string) $p['id'], '/^[A-Za-z0-9_-]{1,40}$/');
    if (!is_string($p['nome']) || $p['nome'] === '' || strlen($p['nome']) > 200) errore('Nome del profilo non valido');
    foreach ($p['hw'] as $k => $v) if (!is_string($k) || !($scalare($v) || (is_array($v) && count(array_filter($v, fn($y) => !$scalare($y))) === 0))) errore("Campo hardware non valido: $k");
    if (isset($p['extra']) && !is_array($p['extra'])) errore('Impostazioni avanzate non valide');
}
$file = cartella('.') . '/profili.json';
controlla_versione($file);
$v = con_lucchetto(function () use ($file, $profili) {
    controlla_versione($file);
    json_atomico($file, $profili);
    return versione($file);
});
rispondi(['ok' => true, 'profili' => count($profili), 'mtime' => $v]);
