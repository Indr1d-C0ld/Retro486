<?php
// PUT ?macchina=<nome interno 86Box>  corpo: la CMOS (file .nvr di 86Box).
require __DIR__ . '/_comune.php';
metodo('PUT');
$m = nome_sicuro(param('macchina'), '/^[a-z0-9_]{1,40}$/');
$dir = cartella('nvr');
$tmp = ricevi_corpo($dir, 64 << 10);
if (!rename($tmp, "$dir/$m.nvr")) errore('Salvataggio non riuscito', 500);
rispondi(['ok' => true, 'macchina' => $m]);
