# Retro486

**Un PC 486 vero, nel browser.** Retro486 è un laboratorio di PC virtuale: **86Box** compilato in
WebAssembly emula la macchina componente per componente (BIOS e chipset reali, CPU al loro clock, schede
S3, Sound Blaster 16, Roland MT-32), con **MS-DOS 6.22 italiano** già installato su un hard disk preparato
da zero, un **portale in stile BIOS/DOS** per configurare l'hardware, esplorare il disco, lanciare i giochi e
regolare un **monitor CRT emulato**, e un piccolo backend PHP su Balthasar, il server di casa, che conserva
dischi, profili e supporti. Il portale parla **italiano e inglese**. Su **tablet e telefono** si usa con un
trackpad e una tastiera a schermo. C'è anche un'**app Android**, che lo apre a schermo intero.

![Il portale: la scheda SISTEMA](docs/img/01-sistema.png)

> Il sito pubblicato è aperto a tutti; scrive sul server solo l'admin. L'indirizzo non è nel repository:
> `deploy/pubblica.sh` lo legge da `deploy/locale.env` (vedi `deploy/locale.env.esempio`).

## Indice

- [In breve](#in-breve)
- [Immagini](#immagini)
- [Il portale, sezione per sezione](#il-portale-sezione-per-sezione)
- [Italiano e inglese](#italiano-e-inglese)
- [App Android](#app-android)
- [La macchina emulata](#la-macchina-emulata)
- [Joystick e pad](#joystick-e-pad)
- [Aggiungere giochi dal portale](#aggiungere-giochi-dal-portale)
- [General MIDI](#general-midi)
- [Manuali e guide](#manuali-e-guide)
- [Giochi arrivati dopo](#giochi-arrivati-dopo)
- [Windows 3.11](#windows-311)
- [Chi può fare cosa](#chi-può-fare-cosa)
- [Durante il gioco](#durante-il-gioco)
- [L'hard disk C:](#lhard-disk-c)
- [Il monitor CRT](#il-monitor-crt)
- [Velocità, onestamente](#velocità-onestamente)
- [Versioni](#versioni)
- [Architettura](#architettura)
- [Struttura del repository](#struttura-del-repository)
- [Preparazione da zero](#preparazione-da-zero)
- [Pubblicazione su Balthasar](#pubblicazione-su-balthasar)
- [Grafica](#grafica)
- [Licenze e materiale protetto](#licenze-e-materiale-protetto)

## In breve

| | |
|---|---|
| **Emulatore** | 86Box 7.0 (core originale) in WebAssembly a 32 bit con thread, dal port [Web86Box](https://github.com/Xeon3D/Web86Box), con il ricompilatore dinamico di 86Box portato a WebAssembly (interprete sempre disponibile) |
| **Macchina di riferimento** | ASUS VL/I-486SV2GX4 (SiS 471, VLB, Award BIOS 4.51G) · Intel i486DX-33 · 8 MB · S3 86c805 VLB · Sound Blaster 16 · Roland MT-32 su MPU-401 (in alternativa General MIDI Yamaha OPL4-ML) |
| **Configurabile** | 64 CPU reali per questa scheda (Intel, AMD, Cyrix: dal 486SX-20 al 5x86-160 e al Pentium OverDrive), ogni scheda madre 486 di 86Box con BIOS disponibile, RAM, video, audio, MIDI, joystick e pad, mouse, floppy, CD-ROM, e il dialogo completo delle impostazioni di 86Box |
| **Sistema** | MS-DOS 6.22 italiano, menu di avvio XMS+EMS / XMS / minimo, CD-ROM su D:, mouse, tastiera italiana o americana (scelta in CONFIGURA), `BLASTER` impostato. Facoltativo: Windows 3.11 già pronto, installabile dalla libreria |
| **Giochi** | Libreria con avvio diretto, giochi aggiunti dal portale da un archivio ZIP; di serie Leisure Suit Larry 3 nella traduzione italiana di [melchior-larry3](https://github.com/Indr1d-C0ld/leisure-suit-larry-3-ita) e Faery Tale Adventure II nel restauro italiano di [melchior-fta2](https://github.com/Indr1d-C0ld/faery-tale-adventure-2-ita), con i dati su un CD che il portale inserisce da sé. Altri otto titoli DOS: It Came from the Desert, Knights of the Sky, Stunts, SimLife, Wolfenstein 3D, DreamWeb in italiano (dal CD), Street Rod e Street Rod 2. Ogni gioco ha la sua locandina |
| **Manuali** | Una guida rapida per ognuno dei dieci giochi, in italiano e in inglese, leggibile anche a macchina accesa; il manuale italiano di DreamWeb; documenti riservati e caricabili dall'admin |
| **Monitor** | CRT in WebGL2 (curvatura, scanline, maschera dei fosfori, bloom, persistenza...) con ripiego su Canvas 2D senza GPU; cornice sempre in 4:3, solo schermo, schermo intero, rumori d'epoca |
| **Server** | Apache + PHP 8.4 su Balthasar: hard disk compresso (6,5 MB), copia di fabbrica, profili, CMOS, floppy e CD; sito aperto, scritture solo per l'admin (Basic Auth) |
| **Browser** | Chrome, Edge, Firefox recenti: servono SharedArrayBuffer (la pagina è isolata con COOP/COEP) e l'Origin Private File System. La build è a 32 bit e non chiede memory64; Safari non è stato provato. Su tablet e telefono lo schermo fa da trackpad e c'è una tastiera a schermo |
| **Lingue** | Portale in italiano e in inglese (pulsante EN/IT), con la tastiera del PC emulato che segue la lingua; MS-DOS, Windows 3.11 e i giochi restano italiani |
| **App** | App Android (Trusted Web Activity, APK nelle release su GitHub) che apre il sito a schermo intero; il sito si installa come app anche da Chrome sul computer |
| **Versione** | 0.10.0 (dicembre 2026): sezione MANUALI con le guide rapide; dalla 0.9.1 app Android (Trusted Web Activity) e sito installabile, dalla 0.9 portale in italiano e in inglese. Vedi [Versioni](#versioni) |

## Immagini

| | |
|---|---|
| ![BIOS](docs/img/07-bios-post.png) | ![MS-DOS 6.22](docs/img/08-ms-dos.png) |
| Accensione: il BIOS video S3 e il POST Award, dentro il monitor | Il menu di avvio di MS-DOS 6.22: UDVD2, MSCDEX, CuteMouse |
| ![Larry 3](docs/img/09-larry3.png) | ![Monitor CRT](docs/img/06-monitor-crt.png) |
| Leisure Suit Larry 3 in italiano, con la musica sulla MT-32 emulata | La sezione MONITOR: preset e 26 regolazioni del CRT |
| ![Configura](docs/img/02-configura.png) | ![Hard disk](docs/img/03-hard-disk.png) |
| CONFIGURA: scheda madre, CPU, RAM, video, audio, MIDI | HARD DISK: l'esplora-disco sul FAT16 del C: |
| ![Libreria](docs/img/04-libreria.png) | ![Media](docs/img/05-media.png) |
| LIBRERIA: avvio diretto dei giochi e Windows 3.11 da installare | MEDIA: i floppy di MS-DOS e il CD di Windows 3.11 |
| ![Windows 3.11](docs/img/11-windows311.png) | ![Solo schermo](docs/img/12-solo-schermo.png) |
| Windows 3.11 a 800x600 in 256 colori, installato dalla libreria | *Solo schermo*: il tubo catodico in 4:3 senza menu né barre |
| ![Faery Tale Adventure II](docs/img/13-fta2.png) | ![Velocità prima e dopo la 0.7](docs/img/14-velocita.png) |
| Faery Tale Adventure II in italiano a 640x480 VESA, con immagini e voci dal CD su D:; con la 0.7 il DX4-100 gira all'80% | Velocità rispetto a un 486 vero, 0.6.1 e 0.7.0: Windows 3.11, FTA2, Larry 3 |
| ![Tablet](docs/img/15-tablet.png) | ![In inglese](docs/img/16-inglese.png) |
| Tablet: `dir /w` scritto con la tastiera a schermo, lo schermo fa da trackpad | La LIBRERIA in inglese, con le schede dei giochi tradotte |
| ![App Android](docs/img/17-app-android.png) | ![Manuali](docs/img/19-manuali.png) |
| L'app Android a schermo intero, senza barra dell'indirizzo | MANUALI: la guida rapida di Knights of the Sky |

## Italiano e inglese

![La LIBRERIA in inglese](docs/img/16-inglese.png)

Il portale parla italiano o inglese. Il pulsante **EN** / **IT** nella barra di stato cambia lingua e
la ricorda nel browser. Alla prima visita si usa l'italiano se il browser è in italiano, altrimenti
l'inglese; nel server di sviluppo sempre l'italiano, perché le prove automatiche cercano i testi
italiani.

- **Come funziona.** I testi restano scritti in italiano nel codice: `t('Accendi')`
  (`app/js/retro/lingua.js`) restituisce l'italiano o la traduzione di `app/js/retro/lingua-en.js`, con
  i segnaposto `{0}`, `{1}` per i valori. Un testo senza traduzione resta in italiano, e nel server di
  sviluppo la console lo segnala.
- **Cosa resta in italiano.**
  - I dati delle schede dei giochi aggiunti dall'admin. Quelle di serie hanno un campo `en` in
    `tools/libreria.json`.
  - I nomi dei supporti.
  - Gli errori che arrivano dalle API.
  - Quello che è italiano per scelta: MS-DOS 6.22, Windows 3.11 e le traduzioni di Larry 3 e FTA2.
  - Menu e finestre di 86Box sono in inglese in tutte e due le lingue.
- **Tastiera del PC.** In CONFIGURA, *Tastiera del PC* sceglie fra la tastiera italiana (`KEYB IT` in
  MS-DOS, `kbdit.dll` in Windows 3.11) e quella americana. Di serie segue la lingua del portale.
  All'accensione il portale riattiva o commenta la riga `KEYB IT` di `AUTOEXEC.BAT` e imposta il
  `[keyboard]` di `SYSTEM.INI`. Una tastiera scelta a mano in quei file resta com'è. La tastiera a
  schermo dei tablet traduce i caratteri nella stessa disposizione.

## App Android

<img src="docs/img/17-app-android.png" alt="L'app Android di Retro486 a schermo intero" width="270">

Retro486 c'è anche come app Android: una **Trusted Web Activity** generata con
[Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap). È un guscio di poco più di 1 MB che apre il sito
in Chrome a schermo intero, senza barra dell'indirizzo, con la sua icona: il chip del portale su ciano VGA. Funziona tutto come nel browser: tablet, inglese, hard disk nel proprio dispositivo. L'app si
aggiorna con il sito, senza ripubblicarla. Servono la connessione e Chrome.

- **Il sito come app.** Il portale ha un manifest web (`app/manifest.webmanifest`, icone in `app/assets/app/`).
  Lo stesso manifest permette di installare il sito anche da Chrome sul computer.
- **Il progetto.** Nel repository c'è solo il modello `android/twa-manifest.modello.json`, con il
  pacchetto `io.github.indr1dc0ld.retro486`. `bash android/prepara.sh` lo completa con l'indirizzo del sito
  preso da `deploy/locale.env` e con la versione di `package.json` (0.9.1 diventa il codice 901). Poi
  genera il progetto Gradle in `android/progetto/`, fuori da git, come l'indirizzo. Con `--debug`
  costruisce anche un APK di prova.
- **La firma.** La build di rilascio si fa con `bash android/rilascia.sh`: rigenera il progetto, compila,
  chiede la password della chiave `~/.android/retro486-firma.keystore` (alias `retro486`) e firma. La chiave
  non è nel repository: senza di lei l'app non si può più aggiornare. Esce
  `android/progetto/Retro486-Android-<versione>.apk`. Se il numero dentro l'APK non è quello di
  `package.json` lo script non firma: la 0.9.1 era uscita dichiarando «0.9.0», perché il progetto non era
  stato rigenerato. Con `--firma` salta la compilazione.
- **Il collegamento con il dominio.** Android apre l'app senza barra solo se il dominio la riconosce in
  `https://<dominio>/.well-known/assetlinks.json`, con l'impronta SHA-256 della chiave. Il file è uno per
  tutto il dominio, con una voce per ogni app (AETHER e Retro486), e lo installa la landing di Balthasar
  dal suo repository. L'impronta si legge senza password:
  `apksigner verify --print-certs android/progetto/Retro486-Android-<versione>.apk`.
- **Prova.** Nell'emulatore Android 16 la verifica del collegamento risponde `true`, e l'app si apre a
  schermo intero e accende il PC.

## Il portale, sezione per sezione

Interfaccia in modo testo VGA: palette a 16 colori, font 8x16 ricavato da un BIOS VGA, riquadri a doppia
linea con l'ombra, tasti funzione come in un programma DOS.

| Tasto | Sezione | Cosa fa |
|---|---|---|
| **F1** | SISTEMA | Scheda tecnica della macchina, case con i MHz sul display a 7 segmenti, stato delle unità, accensione (**F10**) |
| **F2** | CONFIGURA | Profili hardware predefiniti e personali (salvati sul server). Ogni scelta è filtrata sul catalogo di 86Box: solo CPU, schede e periferiche compatibili con la scheda madre. *Impostazioni avanzate 86Box* apre il dialogo completo (wait state, controller, porte, rete, configurazione di ogni dispositivo). Indica quanto è pesante la CPU scelta per il browser. *Tastiera del PC*: italiana o americana, per MS-DOS e Windows 3.11 |
| **F3** | HARD DISK | Esplora-disco del C: a macchina spenta: navigazione, anteprima testo/esadecimale, editor per AUTOEXEC.BAT e CONFIG.SYS (code page 437, lettere accentate comprese), caricamento di file e cartelle dal PC anche per trascinamento (nomi lunghi convertiti in 8.3), download di una cartella come ZIP, rinomina, eliminazione, nuova cartella. Riscrive solo i blocchi da 64 KB cambiati. Per l'admin *Pubblica l'hard disk sul server*; per tutti *Riscarica dal server*, disco di fabbrica, *Scarica l'immagine* e *Carica un'immagine* per rimetterla |
| **F4** | LIBRERIA | Giochi installati con *Avvia*: il portale scrive `C:\RETRO486\AVVIO.BAT`, che AUTOEXEC.BAT esegue, e sceglie il driver audio del gioco in base al profilo (MT-32 o AdLib). *Aggiungi un gioco* da un archivio ZIP. Scheda facoltativa di Windows 3.11 |
| **F5** | MEDIA | Floppy e CD da inserire all'accensione; a macchina accesa si cambiano dal menu Media |
| **F6** | MONITOR | Il CRT emulato: preset, regolazioni, anteprima |
| **F7** | MANUALI | Le guide rapide e i documenti di ogni gioco: testi, mappe e PDF. Le apre anche il pulsante *Manuali* sulle schede della LIBRERIA |

La macchina accesa usa la finestra di Web86Box (menu Action/View/Media/Tools, barra di stato con l'attività
dei dischi) dentro la cornice del monitor pixel art, sempre in 4:3. Sopra il monitor: *Manuali* (la guida del gioco in corso), *Rumori*, *Solo schermo*, *CRT*,
*Schermo intero*, e sui dispositivi touch *Tastiera*. *Torna al portale* spegne il PC.

Nella barra di stato in basso: F10 per accendere, la versione pubblicata, *Accedi* per l'admin, **EN** / **IT**
per la lingua e l'orologio. Le righe dell'esplora-disco e dei profili si usano anche da tastiera (frecce,
Invio, Spazio).

## La macchina emulata

86Box non simula "un PC DOS": simula **quel** PC. La CPU gira al suo clock (un DX-33 fa ciò che faceva un
DX-33), il BIOS è quello vero della scheda madre con il suo SETUP, le schede video e audio sono i chip
originali. Retro486 aggiunge:

- **CMOS già impostata** per la ASUS VL/I-486SV2GX4 (`app/profili/nvr/vli486sv2g.nvr`): parametri
  "User" del disco (500/16/63) scritti nella NVRAM Award con il loro checksum. La prima accensione va
  dritta a MS-DOS. Con altre schede madri si entra nel SETUP (CANC), come su un PC vero.
- **MIDI come nel 1990**: Roland MPU-401 in modalità intelligente a 330h (quella che vogliono i driver
  Sierra), con l'MPU UART della SB16 spento per non sovrapporsi. MT-32 (ROM 1.07), MT-32 nuova (2.04) e
  CM-32L, emulate da Munt dentro 86Box.
- **Controller IDE VLB** a due canali: disco sul primario, CD-ROM ATAPI sul secondario.

Profili predefiniti:

| Profilo | Macchina | Nel browser |
|---|---|---|
| IBM compatibile 1992 | i486DX-33, 8 MB, S3 805, SB16, MT-32 | tempo reale (JIT) |
| Gaming Rig 1994 | i486DX2-66, 16 MB, S3 Trio64, SB16, General MIDI | tempo reale (JIT) |
| Top di gamma 1995 | iDX4-100, 32 MB, S3 Trio64, SB16, General MIDI | tempo reale (JIT) |
| PC economico 1991 | i486SX-25, 4 MB, ET4000, SB Pro 2 | tempo reale (interprete) |
| Postazione Windows 3.11 | i486DX2-66, 16 MB, Tseng ET4000/W32, SB16, General MIDI | 77-81% con Windows (JIT), vedi sotto |

Con i giochi DOS in modalità protetta a 32 bit il JIT non tiene sempre il tempo reale: Faery Tale
Adventure II sul *Top di gamma 1995* gira al 70-83%.

## Joystick e pad

In **CONFIGURA** la voce *Joystick* monta un joystick sulla porta giochi del PC (quella della Sound
Blaster, a 200h): joystick a 2 o 4 pulsanti, Gravis GamePad, CH Flightstick Pro, Thrustmaster FCS,
SideWinder Pad e gli altri tipi di 86Box. Il primo pad che il browser vede diventa il joystick 1; i
browser mostrano un pad solo dopo la pressione di un suo pulsante. Leva sinistra e croce direzionale
muovono entrambe gli assi X e Y, i pulsanti passano nell'ordine della mappatura standard (A, B, X, Y).

`tools/dev/prova-joystick.mjs` lo verifica nella macchina emulata: `JOYTEST.COM` legge la porta 201h
come farebbe un gioco, mentre un pad finto passa da riposo a sinistra + pulsante 1 a destra-basso +
pulsante 2. Senza joystick la porta non risponde; con il joystick i tre stati si leggono distinti.
Non è stato ancora provato con un pad fisico né dentro un gioco commerciale.

## Aggiungere giochi dal portale

In **LIBRERIA**, *Aggiungi un gioco...* prende un archivio ZIP con i file del gioco, lo scompatta nel
browser e lo copia in `C:\GIOCHI\<CARTELLA>` scrivendo direttamente il file system FAT16 del disco
(i nomi lunghi diventano 8.3). Si scelgono titolo, programma da avviare con eventuali argomenti,
anno, editore, genere, profilo consigliato, note e una copertina. Senza ZIP si può creare la scheda
di una cartella già presente in `C:\GIOCHI`, per esempio di un gioco installato da floppy o CD.

Le schede aggiunte così stanno sul server in `dati/libreria-utente.json` (`api/libreria.php`), a parte
da quelle di serie, e si modificano o tolgono dalla loro card. I file del gioco finiscono nella copia
del disco di quel browser: per averli sugli altri dispositivi va salvato il disco sul server da
HARD DISK. Ogni file letto dall'archivio passa il controllo di lunghezza e CRC-32: uno ZIP rovinato
dà un errore invece di file sbagliati sul disco. Le cartelle vuote dell'archivio (SAVE, TEMP...) e le
date dei file restano; `__MACOSX/` e `.DS_Store` degli archivi fatti su Mac si scartano. Limiti: ZIP
senza password, niente ZIP64, solo i metodi "memorizzato" e "deflate" (gli archivi PKZIP 1.x con
Implode o Shrink vengono rifiutati subito), la configurazione audio del gioco (il suo SETUP o INSTALL)
si fa una volta dentro MS-DOS.

## General MIDI

Oltre al Roland MT-32, il campo *Sintetizzatore MIDI* di CONFIGURA offre un sintetizzatore **General
MIDI**: la scheda figlia Yamaha OPL4-ML di 86Box (wavetable, ROM `yrw801.rom`), per i giochi dal 1993
in poi che vogliono un General MIDI sulla MPU-401 a 330h. È il sintetizzatore dei profili «Gaming Rig
1994» e «Top di gamma 1995»; il 486 di riferimento resta con l'MT-32. In 86Box è un dispositivo del
ramo di sviluppo: `tools/86box/patch/0003-opl4ml.patch` lo abilita nella nostra build.

`tools/dev/prova-midi.mjs` lo verifica: `MIDITEST.COM` suona un accordo sulla MPU-401 e la pagina
misura il livello dell'uscita audio. Senza sintetizzatore il livello resta a zero, con l'MT-32 sale a
0,17 e con l'OPL4-ML a 0,05. La misura dice che suona, non come suona: la resa degli strumenti va
giudicata a orecchio. I giochi della libreria con partitura per MT-32 (Larry 3) con un sintetizzatore
General MIDI usano il driver AdLib.

## Manuali e guide

![A macchina accesa: la guida sopra il gioco](docs/img/20-manuali-in-gioco.png)

La sezione **MANUALI** (F7) raccoglie i documenti dei giochi della libreria. Si aprono in tre modi: dalla
sezione, dal pulsante *Manuali* di ogni scheda e da quello sopra il monitor, che mostra la guida del gioco
in corso senza spegnere il PC. Mentre il lettore è aperto i tasti non arrivano alla macchina emulata.

- **Guide rapide**, scritte per Retro486: dieci giochi, in italiano e in inglese (`app/manuali/<id>.it.md` e
  `.en.md`, pubblicati come `.md.txt` perché Apache su Balthasar nega i `.md` a tutti i siti). Domande all'avvio, comandi, primi passi. Quella di Stunts ha la tabella delle parole del manuale.
- **Documenti aperti a tutti**: il manuale italiano e la licenza di DreamWeb, reso gratuito dagli autori.
- **Documenti riservati** all'admin: i manuali, le mappe e le note degli altri giochi, che sono ancora
  protetti. Stanno in `dati/manuali/riservati/`, chiusa da Apache con la password, indice compreso: chi
  visita il sito non ne vede nemmeno i titoli.

I testi e le mappe si leggono nel portale (un clic ingrandisce l'immagine), i PDF si aprono in un'altra
scheda o si scaricano. L'admin aggiunge un documento con *+ Aggiungi*: PDF, immagine o testo UTF-8, fino a
100 MB (4 MB per i testi). Nasce riservato, se non si spunta *Aperto a tutti*. `api/manuali.php` riconosce il
tipo dal contenuto e non dal nome, quindi una pagina HTML diventa testo semplice, e può eliminare solo i
documenti caricati dal portale.

`tools/manuali.json` è il catalogo dei documenti di serie; `tools/prepara-manuali.py` li converte dagli
archivi originali in `data/manuali/` (testi in UTF-8, manuale di DreamWeb in Markdown, `.doc` con
LibreOffice). Come i giochi, i documenti non sono nel repository.

## Giochi arrivati dopo

Il disco di un visitatore è quello che il suo browser ha scaricato la prima volta. Quando nella
libreria arriva un gioco nuovo, la sua scheda dice *NON INSTALLATO su questo disco* e offre
**Installa su C:**: il portale scarica il pacchetto del gioco (`dati/pacchetti/<id>.zip`, i file come
stanno sull'hard disk di serie) e lo copia nella sua cartella, senza toccare il resto del disco né i
salvataggi. I pacchetti si preparano su Melchior con `node tools/pacchetti-giochi.mjs` (lo lancia
anche `tools/prepara-dati.sh`) e partono con `deploy/pubblica-dati.sh`.

## Windows 3.11

Facoltativo. Il PC continua ad accendersi in MS-DOS; Windows è una scheda della LIBRERIA.

- **Installa su C:** copia in `C:\WINDOWS` una installazione già pronta (circa 9 MB), scaricata dal
  server (`dati/pacchetti/windows311.zip`). Non tocca `CONFIG.SYS` né `AUTOEXEC.BAT`.
- **Avvia** accende il PC ed esegue `WIN`. Si può anche scrivere `WIN` dal prompt, da `C:\WINDOWS`.
- **Rimuovi da C:** cancella la cartella.

A ogni accensione il portale adatta `SYSTEM.INI` all'hardware del profilo, usando solo i driver del CD
originale (`app/js/retro/windows.js`):

| Hardware del profilo | Windows usa |
| --- | --- |
| Tseng ET4000 (AX o W32) | Super VGA a 256 colori, di serie 800x600 |
| qualsiasi altra scheda video | VGA 640x480 a 16 colori |
| Sound Blaster (2.0, Pro, 16) | driver "Sound Blaster 1.5": audio a 8 bit mono, sintesi FM Ad Lib |
| sintetizzatore MIDI con MPU-401 | MIDI su MPU-401 a 330h (MT-32 o General MIDI) |

Il profilo *Postazione Windows 3.11* ha la ET4000/W32, la SB16 e il General MIDI. Un driver video
installato a mano dentro Windows (per esempio quello della S3) non viene toccato, e lo stesso vale per
l'audio: se dentro Windows si sceglie un altro driver per `Wave`, `MIDI` o `MIDI1`, il portale lo lascia
com'è anche cambiando profilo. Sul CD manca
`TADA.WAV`: all'avvio suona `CHIMES.WAV`.

Il pacchetto si prepara su Melchior dal CD (non è nel repository):

```bash
node tools/win311/installa.mjs      # SETUP /H: dentro l'emulatore, circa 4 minuti
node tools/win311/pacchetto.mjs     # aggiunge i driver, produce data/pacchetti/windows311.zip
bash deploy/pubblica-dati.sh        # lo manda su Balthasar
```

**Velocità.** Nelle prove (Chromium senza finestra, grafica software, Melchior sotto carico) Windows sul
DX2-66, fermo su Program Manager, gira al 77-81% con il ricompilatore e al 40-45% con l'interprete,
mentre un gioco DOS sullo stesso profilo tiene il 100%. La percentuale dice quanto tempo emulato passa
in un secondo reale. Dalla 0.7.2 è un po' più bassa che nella 0.7.0 e 0.7.1 (85-86%), ma in quel
tempo Windows esegue circa il 22% di istruzioni in più: le operazioni finiscono prima, mentre orologio,
suoni e animazioni a tempo seguono il tempo emulato. Vedi
[Il ricompilatore in modalità protetta](#il-ricompilatore-in-modalità-protetta) (era al 59-61% prima
della 0.7.0) e
[Fra un blocco e l'altro](#fra-un-blocco-e-laltro-collegamento-dei-blocchi-e-cache-di-traduzione). Su un browser con GPU non è stato
misurato. Se va a scatti, in CONFIGURA si può scendere a un DX-33.

Provato con `tools/dev/prova-windows.mjs`: installazione dal portale, avvio con il profilo Windows
(256 colori) e con un profilo S3 (ripiego su VGA), suono di avvio, brano MIDI con Media Player.

## Chi può fare cosa

Il sito è aperto a tutti, senza password. Ognuno gioca con la **sua** copia dell'hard disk: il browser la
scarica alla prima accensione e la tiene nel proprio storage (OPFS). Giochi aggiunti, salvataggi, file
trascinati e Windows installato restano in quel browser e nessun altro li vede; se si cancellano i dati
del sito si perdono (*Scarica l'immagine* ne fa una copia).

| | Ospite (chiunque) | Admin |
|---|---|---|
| Giocare, configurare, installare Windows, usare HARD DISK | sì, nel proprio browser | sì |
| Profili personali | nel proprio browser | sul server, per tutti |
| *Pubblica l'hard disk sul server* | no | sì |
| *Aggiungi un gioco*, modifica e rimozione delle schede | no | sì |
| Guide rapide e manuale di DreamWeb | sì | sì |
| Gli altri manuali; aggiungere ed eliminare documenti | no | sì |
| Supporti, CMOS sul server | no | sì |

L'admin entra con *Accedi* nella barra di stato: `api/accedi.php` chiede l'account (Basic Auth di Apache,
`/etc/apache2/.htpasswd-retro486`) e da lì il browser lo manda con ogni scrittura. Apache rifiuta in
`api/` ogni metodo diverso da GET senza password (`deploy/balthasar/retro486.conf`), e le API lo
ricontrollano (`admin()` in `api/_comune.php`). *ADMIN · Esci* riporta il portale in modalità ospite.
Prova: `node tools/dev/prova-ospite.mjs`.

**Due dispositivi admin.** Ogni scrittura manda l'`mtime` del file che il portale aveva letto
(`X-Versione`). Se nel frattempo un altro dispositivo ha salvato hard disk, libreria o profili, il
server risponde 409 invece di cancellare quelle modifiche: per l'hard disk il portale chiede se
sostituirle comunque (la versione dell'altro resta fra le copie di sicurezza), per libreria e profili
chiede di ricaricare la pagina. Le scritture che rileggono un file (rotazione delle copie, etichette,
elenchi JSON) passano una alla volta, e un JSON del server danneggiato non viene mai sovrascritto.

## Durante il gioco

Nella barra sopra il monitor: **Rumori** (accensione, ventola, testine dell'hard disk, floppy e CD,
sintetizzati nel browser e guidati dall'attività reale delle unità), **Solo schermo** (nasconde menu e
barre di 86Box, lo schermo resta 4:3), **CRT** e **Schermo intero** (si esce con Esc o Ctrl+Alt+PagGiù;
dove il browser blocca la tastiera per il PC emulato, tenendo premuto Esc). Su uno schermo piccolo la barra
va a capo e la macchina parte già in *Solo schermo*, senza cambiare la preferenza salvata.

Un tasto premuto per il PC emulato viene sempre rilasciato, anche se nel frattempo si apre un dialogo
o si libera il mouse con Ctrl+Fine. I pad vanno ai joystick 1-4 del PC nell'ordine in cui sono collegati;
uno staccato torna al centro, e una piccola zona morta ferma le leve che non tornano a zero. Se il
browser sospende l'audio (scheda in secondo piano, cuffie staccate) riparte al primo tocco o tasto, e
se la GPU perde il contesto WebGL il monitor torna all'immagine di 86Box finché il CRT non riparte.
*Torna al portale* ricarica la pagina dopo 8 secondi anche se 86Box non risponde più.

![Tablet: la tastiera a schermo sopra il monitor](docs/img/15-tablet.png)

**Tablet e telefoni.** Lo schermo emulato fa da trackpad:
- un dito che scorre muove il mouse;
- un tocco è il clic sinistro, un tocco con due dita il destro;
- tenendo premuto mezzo secondo si trascina.

Con un mouse "tablet" in CONFIGURA il puntatore va dove si tocca. Il pulsante **Tastiera** apre i tasti
che al tablet mancano: Esc, F1-F10, frecce, Tab, Invio, Canc, Ctrl, Alt e Maiusc, che restano agganciati
fino al tasto dopo. **ABC** apre la tastiera del sistema: lettere, cifre e simboli arrivano al PC come
tasti della tastiera scelta in CONFIGURA (italiana, con le accentate, o americana)
(`app/js/retro/tocco.js`). Nel portale i pulsanti diventano alti 44 px, e SISTEMA spiega tutto questo.

**Da tastiera.** Le righe dell'esplora-disco e i profili si scorrono con le frecce, Invio apre e Spazio
seleziona, e il contorno del focus si vede. I dialoghi tengono Tab al loro interno, restituiscono il
focus alla chiusura e mentre lavorano (copia di un gioco, invio al server) non accettano un secondo clic
né Esc. Anche le barre di avanzamento sono dialoghi, quindi F1-F10 e Invio non passano al portale sotto.

In HARD DISK si possono trascinare file e cartelle dal computer sull'elenco per copiarli su C:, e
*Scarica ZIP* scarica una cartella intera, per esempio i salvataggi di un gioco. *Carica un'immagine
(.img)* rimette un hard disk scaricato prima con *Scarica l'immagine*. Deve avere la misura del disco di
Retro486 e un volume FAT leggibile, e sostituisce quello del browser solo a copia finita.

Il portale non perde lavoro:
- *Annulla modifiche* chiede conferma;
- accendendo con modifiche non scritte si sceglie fra Scrivi, Scarta e Annulla;
- chiudendo la pagina con modifiche aperte il browser chiede conferma;
- l'editor non si chiude con Esc se il testo è cambiato.

Altri comportamenti:
- un errore in un pannello si legge in parole, con *Riprova*;
- un pannello lento non sostituisce quello chiesto dopo;
- senza server la libreria e i supporti già scaricati restano usabili;
- un gioco con il CD su un profilo senza lettore propone il profilo giusto;
- l'admin che esce viene avvisato che il browser ricorda la password fino alla chiusura.

## I giochi DOS della libreria

![Gli otto giochi DOS in esecuzione](docs/img/18-giochi-dos.png)

| Gioco | Anno | Note |
|---|---|---|
| It Came from the Desert | 1990 | tastierino numerico e barra spaziatrice; musica MT-32 o AdLib scelta dal profilo (`HUGE.INI`) |
| Knights of the Sky | 1990 | quattro domande all'avvio: mouse Y, joystick N, VGA 1, AdLib 4 o MT-32 5 |
| Stunts | 1990 | la parola del manuale che chiede sta in `CODICI.TXT`, nella cartella del gioco |
| SimLife | 1992 | 800x600 SVGA, col mouse |
| Wolfenstein 3D | 1992 | i sei episodi |
| DreamWeb | 1994 | versione CD in italiano, reso gratuito dagli autori; il CD si inserisce da sé |
| Street Rod | 1989 | 3 per la VGA |
| Street Rod 2 | 1991 | 3 per la VGA, 1 per l'AdLib |

Tutti partono con il profilo *IBM compatibile 1992*. Chi ha già un hard disk nel browser li aggiunge
uno per uno con *Installa su C:*, senza perdere niente.

I giochi non sono nel repository. `tools/prepara-giochi.sh` li prende dagli archivi originali, scarta
quello che non serve, li mette in `media/giochi/dos` con nomi 8.3 e crea il CD di DreamWeb con
`tools/crea-iso.py`. DreamWeb vuole nella sua cartella `INSTALL.DAT`, un file di un byte che scriveva il
suo installatore, con la lettera dell'unità dei dati (`D`): se manca, il gioco resta fermo a schermo nero.

Le locandine (256x320) le compone `tools/copertine.py` dalle schermate dei giochi stessi, prese con
`tools/dev/pilota.mjs`, che avvia un gioco in Chromium headless e accetta tasti, mouse e foto via HTTP.
Quella di DreamWeb viene dal manuale italiano distribuito con il gioco.

## L'hard disk C:

`tools/crea-disco.mjs` fa quello che farebbero FDISK, FORMAT C: /S e SETUP, **senza emulatore**, in modo
riproducibile:

1. **MBR** scritto qui (`tools/mbr/mbr.S`, 227 byte, messaggi in italiano): il codice MBR di MS-DOS è
   compresso dentro FDISK.EXE.
2. **Partizione FAT16** attiva da 246 MB, geometria 500 cilindri × 16 testine × 63 settori.
3. **Settore di avvio di MS-DOS** preso dal disco 1, con il BPB del disco fisso.
4. **IO.SYS e MSDOS.SYS** come prime voci della directory e contigui, come vuole il loader.
5. **Tutti i file dei quattro dischi** espansi in `C:\DOS`: MS-DOS 6 li comprime nel formato KWAJ
   (LZ + Huffman), decompresso da `app/js/expand.js`; i nomi originali vengono da PACKING.LST.
6. `CONFIG.SYS` con menu di avvio (HIMEM, EMM386, UDVD2) e `AUTOEXEC.BAT` (SMARTDRV, MSCDEX, CuteMouse,
   `KEYB IT`, `BLASTER=A220 I5 D1 H5 P330 T6`, avvio dei giochi).
7. **Driver liberi** in `C:\DRIVERS`: CuteMouse e UDVD2 da FreeDOS (`tools/disco/driver`).
8. **Giochi** di `tools/libreria.json` in `C:\GIOCHI`.

**Giochi con un CD.** Una voce di `tools/libreria.json` può avere un campo `cd` con il nome di
un'immagine in `dati/media`. All'avvio dalla libreria il portale la mette nel lettore da sé, se il
profilo ha il CD-ROM. Così sul C: resta solo la parte piccola del gioco. È il caso di Faery Tale
Adventure II:
- in `C:\GIOCHI\FTA2` ci sono l'eseguibile, i driver audio e gli archivi tradotti (4 MB);
- immagini, suoni e voci (288 MB) stanno su `fta2-dati.iso`, letto da `D:\FTA2`.

Il gioco va avviato con il profilo *Top di gamma 1995*, che ha CD-ROM, 32 MB e VESA. Gli strumenti
`tools/crea_dos.sh` e `tools/crea_iso.py` del progetto melchior-fta2 preparano sia la cartella sia
l'ISO dalla copia originale. `prepara-dati.sh` copia poi l'ISO in `data/media`.

Il risultato pesa 247 MB e, compresso, 15 MB: il browser lo scarica alla prima accensione e lo tiene
nell'Origin Private File System. `app/js/fat.js` (FAT12/16, lettura e scrittura) è lo stesso modulo in Node
e nel browser. Segna i blocchi da 64 KB che modifica, e il portale riscrive solo quelli
(`app/js/retro/disco.js`), senza tenere in memoria una seconda copia del disco. Prima di scrivere
controlla che nessun'altra scheda (un altro portale aperto, o la macchina accesa) abbia cambiato il
disco nel frattempo: in quel caso non scrive nulla e chiede di ricaricare la pagina.

Il FAT legge e cancella anche i nomi che il DOS ammette ma che non si possono digitare come 8.3
(minuscole accentate, spazi, caratteri grafici della code page 437), rifiuta come nomi `.`, `..` e
i dispositivi (CON, NUL, COM1...), mantiene sola lettura, nascosto e sistema quando sovrascrive un
file, e tratta una directory danneggiata (cluster 0, o che contiene sé stessa) come vuota invece di
scambiarla per la radice.

**Tornare indietro.** Tre reti di sicurezza, tutte nel pannello HARD DISK:

- *Riscarica dal server* butta le modifiche fatte in questo browser e riprende l'ultimo disco salvato.
- A ogni *Pubblica l'hard disk sul server* il server tiene le tre versioni precedenti
  (`dati/dischi/c.img.gz.1` … `.3`). Queste copie, come quelle `*.prima-di-*`, si scaricano solo con
  l'account admin: chi visita il sito riceve 401.
- *Ripristina il disco di fabbrica* riporta il disco di questo browser a com'era appena preparato (solo
  MS-DOS e i giochi di serie), da una copia che il server non sovrascrive mai
  (`dati/dischi/fabbrica/c.img.gz`). Sul server resta l'ultimo disco salvato finché non si salva di nuovo.

Il disco è uno solo per tutti i profili.

## Il monitor CRT

![Grafica e CRT](docs/img/06-monitor-crt.png)

Lo shader WebGL2 (`app/js/retro/crt.js`) prende ogni fotogramma di 86Box e lo ridisegna con: curvatura,
angoli arrotondati, allungamento e posizione dell'immagine, overscan, scanline gaussiane con larghezza che
dipende dalla luminosità, maschera dei fosfori (griglia di apertura, punti, fessure), bloom, persistenza dei
fosfori, fosfori monocromatici (verde, ambra, bianco), luminosità, contrasto, saturazione, nitidezza, gamma,
vignettatura, convergenza RGB, rumore, sfarfallio, instabilità orizzontale e riflesso del vetro.

Preset: *VGA 14" 1992*, *Trinitron 15"*, *SVGA 17"*, *Monitor economico usurato*, *Monocromatico fosfori
verdi*, *Monocromatico ambra*, *Spento*. Dove manca WebGL (per esempio nel pannello browser dell'app Claude,
che non ha GPU) entra in gioco un secondo motore su Canvas 2D con le stesse regolazioni e la curvatura
approssimata a fasce.

## Velocità, onestamente

I ricompilatori dinamici di 86Box generano codice macchina x86-64 o ARM64, che WebAssembly non può
eseguire. Retro486 aggiunge al "nuovo ricompilatore" di 86Box un **backend WebAssembly**: ogni blocco di
codice x86 caldo diventa un piccolo modulo wasm generato a tempo di esecuzione, compilato dal browser e
chiamato dal ciclo della CPU come una normale funzione C. Il codice freddo resta all'interprete; le
istruzioni che il ricompilatore non traduce (I/O, istruzioni di sistema, trasferimenti far) chiamano dal
blocco compilato il gestore dell'interprete.

Misure su Melchior con `tools/dev/misura.mjs` (Chromium headless, intro di Leisure Suit Larry 3 con la
MT-32, media su 30 secondi dopo 60 di avvio), stessa build, ricompilatore spento o acceso. Durante le
misure l'host era occupato anche da altri lavori (carico medio fra 26 e 42 su 24 thread): i valori
dell'interprete sono quindi più bassi di quelli a macchina libera, e conta il confronto.

| CPU emulata | Interprete | Ricompilatore (JIT) |
|---|---|---|
| i486DX-33 | 60% (min 50%) | 100% (min 99%) |
| i486DX2-66 | 36% (min 31%) | 100% (min 99%) |
| iDX4-100 | 25% (min 23%) | 100% (min 93%) |
| Am5x86-133 (build di sviluppo, senza LTO) | 19% (min 17%) | 98% (min 72%) |

Il clock resta fedele finché l'host ce la fa; oltre, la macchina rallenta in modo uniforme (non accelera
mai). Nella sessione di Larry 3 si compilano circa 4.150 blocchi (5,1 MB di moduli wasm, 1,0-1,2 secondi di
compilazione in tutto), circa 480 dei quali chiamano per qualche istruzione il gestore dell'interprete.

### Il ricompilatore in modalità protetta

Il codice a 32 bit in modalità protetta andava a circa metà velocità anche con il ricompilatore. La causa,
misurata con la build di profilo (`-DWJIT_PROFILE`, sotto), era una regola del backend: un blocco con anche
una sola istruzione lasciata al gestore dell'interprete non si compilava, e tutto il blocco veniva
interpretato. In modalità reale e V86 capita di rado; nel codice protetto di continuo.

Quanta parte delle istruzioni eseguite passava dall'interprete (finestra di 30-50 secondi):

| Caso | Modo della CPU | Interpretate | Istruzioni che facevano scartare il blocco |
|---|---|---|---|
| Larry 3, intro (DX-33) | V86 (EMM386) | 5,4% | OUT, REP MOVSW, REP SCASW, IN |
| Faery Tale Adventure II in gioco (DOS/4GW, DX4-100) | protetto a 32 bit | 19% | SHL/SHR per CL come prima istruzione, REP MOVSD, DIV, IN, REP CMPSB, FLDCW, MOV Sreg, LAR |
| Windows 3.11 su Program Manager (DX2-66) | VMM a 32 bit, V86, protetto a 16 bit | 27% | POPFD, gruppo 0F 01 (INVLPG, LGDT, SMSW...), IRETD, PUSHF in V86, OUT, REP MOVSD, REP SCASD, CALL/RETF far |

Le invalidazioni per scrittura sul codice e le ricompilazioni non contano: in Windows, 1 invalidazione
in 50 secondi; in FTA2, un centinaio. Nessun blocco veniva scartato per altri motivi (uop non tradotti,
blocchi troppo corti, emissione fallita).

La correzione è quella dei backend nativi di 86Box: si compilano anche i blocchi con chiamate ai gestori
dell'interprete (`wjit_max_callouts`, `codegen_backend_wasm.c`). Così nessuna istruzione resta
all'interprete per un blocco scartato; quelle eseguite tramite gestore sono lo 0,7% in Larry 3, l'1,3% in
FTA2 e il 4% in Windows. Con la correzione è venuto fuori un difetto: POP SS e MOV SS, eseguiti dal
gestore, lasciavano `cpu_end_block_after_ins` a 2 dopo il blocco compilato e accorciavano il blocco
registrato subito dopo. Ora il valore si azzera all'uscita dal blocco, come fa l'interprete.

Misure prima e dopo con la build di rilascio, alternate nella stessa finestra di tempo (base, nuova, base,
nuova) su Melchior con un carico medio fra 16 e 31 su 24 thread dovuto ad altri lavori (fino a 40 nelle
prove aggiuntive su Larry 3).
`tools/dev/prova-windows.mjs` dà la media degli ultimi 10 campioni; `tools/dev/misura.mjs` la media su
30 secondi:

| Caso | Prima | Dopo |
|---|---|---|
| Windows 3.11, Program Manager (DX2-66, ET4000/W32 800x600x256) | 61%, 59% | 80%, 69% |
| Faery Tale Adventure II in gioco (DX4-100) | 58%, 55%, 31% | 81%, 70%, 83%, 79%, 22% |
| Larry 3, intro (DX-33, DX2-66, DX4-100) | 100% in 6 misure su 8, 85-97% nelle altre | 100% in 6 misure su 8, 89-97% nelle altre |

La seconda coppia è stata misurata con il carico in salita (fino a 31; 37-40 durante le prove su Larry
3). I cali sotto il 100% di Larry 3 compaiono con il carico alto in tutte e due le build, quindi Larry 3
non è peggiorato. FTA2 oscilla molto con entrambe le build, anche dentro la stessa misura (la vecchia
dal 19% al 47%). Le ultime misure sono state prese sul portale v0.6.1 alternando nuova, vecchia e
nuova: 83%, 31%, 79%. Il 22% della nuova build è una misura isolata, cominciata con il carico a 38.

Controllo sulla build pubblicata come 0.7.0, con Melchior meno carico (carico medio fra 7 e 17): Windows
3.11 su Program Manager all'85%, FTA2 in gioco al 79% (minimo 71%), Larry 3 sul DX2-66 al 100% (minimo
96%).

**Dove andava il tempo dopo la correzione.** Un profilo della CPU di FTA2 in gioco (`tools/dev/profila.mjs`,
build con i nomi delle funzioni; il profiler rallenta molto, le proporzioni sono indicative) dà:
- 31% al codice compilato;
- 22% al ciclo `exec386_dynarec`, che a ogni blocco cerca quello successivo, lo controlla e conta i cicli;
- 5% alla traduzione degli indirizzi paginati (`mmutranslate`, quando la pagina non è nella cache di
  traduzione di 86Box da 256 voci);
- 6,5% alla grafica SVGA;
- 3% a REP MOVSD e REPE CMPSB nei gestori dell'interprete.

In modalità protetta un blocco dura 4-8 istruzioni. Le tre strade che restavano (collegare i blocchi,
allargare la cache di traduzione, alzare il tetto dei moduli vivi) sono provate e misurate nella sezione
seguente.

### Fra un blocco e l'altro: collegamento dei blocchi e cache di traduzione

**Diagnosi.** Due strumenti nuovi:
- un profilo più fine: la build con `-DWJIT_PROF_NOINLINE` separa `exec386_dynarec_dyn()` dal ciclo;
- dei contatori in più nella build di profilo (`-DWJIT_PROFILE`): passaggi fra blocchi compilati e
  andamento della cache di traduzione.

Il profilo di FTA2 in gioco (carico 5-12) dà:

| Parte | Tempo di CPU del thread della CPU emulata |
|---|---|
| codice compilato | 27-29% |
| `exec386_dynarec_dyn()`: trova il blocco successivo, lo controlla e lo chiama | 19-21% |
| ciclo `exec386_dynarec()`: cicli, interrupt, timer | 8-9% |
| traduzione degli indirizzi paginati (`mmutranslate`) | 6-7% |

I contatori:

| | Larry 3 (30 s) | FTA2 (30 s) | Windows 3.11 (50 s) |
|---|---|---|---|
| passaggi da un blocco compilato a un altro | 9,9 milioni | 112 milioni | 88 milioni |
| ... verso lo stesso blocco della volta prima | 93% | 87% | 87% |
| riempimenti della cache di traduzione | 0,14 milioni | 3,1 milioni | 60 milioni |
| ... che hanno dovuto scartare una voce valida | 0 | 7.670 | 0 |
| svuotamenti della cache | 5.148 | 101.172 | 1,84 milioni |

La cache di traduzione di 86Box (`readlookup2`/`writelookup2`, 256 voci per le letture e 256 per le
scritture) non si riempie mai: allargarla non serve. Si svuota invece di continuo. In Windows quasi
tutti gli svuotamenti avvengono quando la CPU entra in ring 3: il VMM, in ring 0, passa alla macchina
virtuale DOS in V86 o al codice di Windows decine di migliaia di volte al secondo. Dopo ogni svuotamento
le pagine si ritraducono una per una attraverso le tabelle delle pagine.

**La cache di traduzione attraverso i cambi di anello.** Le voci della cache non ricordano per quale
anello sono state controllate. Per questo 86Box le buttava tutte quando la CPU entra in ring 3
(`flushmmucache_nopc()` nei caricamenti di CS, `x86seg.c`): una voce riempita in ring 0 per una pagina
riservata al supervisore avrebbe lasciato passare il ring 3. Ora ogni riempimento annota, dalla page walk
appena fatta, se il ring 3 potrebbe usare quella traduzione allo stesso modo: bit U/S, e per le scritture
anche R/W, sia nella directory sia nella tabella delle pagine. `flushmmucache_ring3()` (in `mem.c`) toglie
solo le voci che il ring 3 non può usare. Le voci riempite in ring 3 restano valide anche in ring 0, che
può leggere e scrivere tutto quello che può il ring 3. Senza informazioni sulla pagina, la voce è
trattata come riservata al supervisore. Un vero 486 non svuota il TLB quando cambia anello: lo
svuotamento era il modo semplice di 86Box per non sbagliare i permessi.

In Windows i riempimenti scendono da 60 milioni a 1.130 in 50 secondi. Ogni riempimento costava anche 9
cicli alla CPU emulata (`addreadlookup()`/`addwritelookup()`): senza quei cicli la CPU emulata esegue
più istruzioni in ogni secondo emulato. Per questo la velocità in percentuale (tempo emulato su tempo
reale) non basta a misurare la differenza. Conta il numero di istruzioni dell'ospite eseguite in un
secondo reale: Windows ne fa il 22% in più (tabella sotto).

**Il collegamento dei blocchi.** Implementato e verificato, ma spento in modo predefinito: in V8 non
rende. Un blocco che finisce normalmente chiama `codegen_wasm_link()` (in `386_dynarec.c`) e poi salta,
con una chiamata in coda (`return_call_indirect`), al blocco che la funzione gli restituisce: il
successivo, oppure una funzione vuota che torna al ciclo in C. La funzione rifà, nello stesso ordine, i
controlli che il ciclo farebbe fra i due blocchi:
- interrupt, NMI, SMI, errori;
- il TSC e i timer (se uno è scaduto, chiama lei `timer_process()`);
- la fine della fetta di 5 µs;
- la traduzione dell'indirizzo, cercata nel hash e poi nell'albero delle pagine;
- le pagine scritte, la seconda pagina del blocco, il TOP della x87.

Collega solo quando il ciclo non farebbe altro che eseguire il blocco successivo. Non ci sono slot da
invalidare come nei backend nativi: il blocco si cerca ogni volta. Con il collegamento acceso si
collegano il 96% dei passaggi in Larry 3, l'89% in FTA2 e il 93% in Windows. L'oracolo, diviso in inizio
e fine, verifica uno per uno anche i blocchi di una catena (tabella più sotto).

Misurato nella stessa sessione, però, il collegamento non porta niente. Il profilo spiega perché:
- i controlli fra due blocchi restano gli stessi, ovunque si facciano: costano il 28% del tempo di FTA2
  nel ciclo in C e il 18% in `codegen_wasm_link()`;
- il blocco chiama una funzione del modulo principale, cioè di un'altra istanza WebAssembly, e una
  chiamata fra istanze costa in V8 circa 5,6 ns, contro 0,8-2 ns dentro la stessa istanza (prova con
  Node 26); i blocchi ci mettono il 6% in più.

La ricerca del blocco successivo pesa poco: separata in funzioni a sé, l'aggiornamento dello stato fa
l'1,9% e la traduzione l'1%, il resto meno dello 0,5%. Un collegamento fatto dentro il modulo del blocco,
con uno slot per uscita come nei backend nativi, risparmierebbe al più la chiamata e la ricerca: stimato
un 5-8%. Si può accendere per le misure con `Module._wjit_set_mode(1, 1)` nella console della pagina (i
blocchi si ricompilano), nei browser con le chiamate in coda (Chrome 112, Firefox 121, Safari 18.2).

**Il tetto dei moduli vivi** resta a 8.192. Per il tetto finiscono all'interprete lo 0,08-0,12% delle
istruzioni di Windows e lo 0,56% di quelle di FTA2: non vale la memoria in più dei moduli.

**Misure nella stessa sessione.** `Module._wjit_set_mode(collegamento, cache)` cambia il modo del
ricompilatore mentre la macchina gira. `tools/dev/misura.mjs` e `tools/dev/prova-windows.mjs`, con
`ALTERNA=12 MODI=00,01,10,11`, alternano finestre di 12 secondi nella stessa partita. Ogni cambio butta i
blocchi compilati, quindi prima di misurare aspettano 10 secondi. Con la build di profilo contano anche
le istruzioni dell'ospite (milioni al secondo reale, MIPS). Medie di 3 finestre per modo, carico 2-16:

| Modo | Windows 3.11, Program Manager | | FTA2 in gioco | |
|---|---|---|---|---|
| | velocità | MIPS | velocità | MIPS |
| come la 0.7 (senza collegamento, cache svuotata in ring 3) | 93,2% | 11,9 | 63,5% | 23,2 |
| cache tenuta in ring 3 (**predefinito**) | 88,1% | **14,5** | 62,9% | 23,0 |
| collegamento | 84,4% | 10,8 | 62,7% | 22,9 |
| collegamento e cache | 79,4% | 13,2 | 61,4% | 21,8 |

Le velocità sono più basse che con la build di rilascio, per i contatori della build di profilo. FTA2
entra di rado in ring 3 (35 mila svuotamenti in 30 secondi, contro gli 1,84 milioni in 50 di Windows) e
lì la cache non cambia niente. Le differenze fra i modi di FTA2 stanno dentro la variabilità del gioco.

**Misure con la build di rilascio**, alternate nella stessa finestra di tempo (0.7.0, nuova, 0.7.0, nuova)
con un carico medio fra 2 e 15 su 24 thread. Si confronta la velocità in percentuale; per FTA2 e Windows,
dove il thread della CPU emulata lavora al massimo, anche il suo tempo di CPU per secondo emulato:

| Caso | 0.7.0 | Nuova |
|---|---|---|
| Larry 3, intro, su DX-33, DX2-66, DX4-100 e Am5x86-133 | 100% in tutte le 8 misure | 100% in tutte le 8 misure |
| Faery Tale Adventure II in gioco (DX4-100) | 74%, 70% (1.344 e 1.421 ms/s) | 84%, 67% (1.190 e 1.487 ms/s) |
| Windows 3.11, Program Manager (DX2-66) | 86%, 85% (1.135 e 1.151 ms/s) | 77%, 78% (1.274 e 1.258 ms/s) |

Larry 3 tiene il 100% anche sull'Am5x86-133 con tutte e due le build. FTA2 non cambia: le due build
oscillano allo stesso modo, come nelle misure nella stessa sessione. In Windows la velocità mostrata
nella barra di stato scende di 8 punti, eppure Windows lavora di più: la CPU emulata non spende più 9
cicli per ogni ritraduzione e fa più istruzioni in ogni secondo emulato. Per questo il thread lavora
anche di più per ogni secondo emulato (1.258-1.274 ms invece di 1.135-1.151). Le istruzioni eseguite per
secondo reale crescono del 22%: è la misura nella stessa sessione della tabella sopra. Le operazioni di
Windows finiscono prima; quello che segue il tempo emulato (orologio, suoni, animazioni a tempo) scorre
invece al 77-78% del tempo reale, non più all'85-86%.

**Che cosa vuol dire per chi usa Windows.** La percentuale nella barra di stato dice quanto tempo
emulato passa in un secondo vero. Prima la CPU emulata perdeva molto di quel tempo a ritradurre gli
indirizzi della memoria dopo ogni passaggio fra Windows e le macchine DOS: un lavoro inutile, che un 486
vero non fa. Adesso quel tempo va in istruzioni utili. Il browser riesce a emulare un po' meno tempo al
secondo (77-78% invece di 85-86%), ma in quel tempo Windows fa molto di più: aprire una finestra,
copiare un file o ridisegnare lo schermo richiede meno secondi veri. Rallentano un po' solo le cose
legate all'orologio emulato, come i suoni e le animazioni a tempo, che seguono la percentuale.

**Come si spegne.** Per una prova, nella console del browser (F12) mentre la macchina è accesa:
`web86box.module._wjit_set_mode(0, 0)`. Il primo numero è il collegamento dei blocchi, il secondo la
cache: `0, 0` è il comportamento della 0.7, `0, 1` quello predefinito. I blocchi compilati si buttano e
si ricompilano in pochi secondi. Per spegnerla in modo permanente: `mmu_ring3_keep = 0` in
`vendor/Web86Box/86Box/src/mem/mem.c` (cioè nella patch `tools/86box/patch/0002-wasm-jit.patch`), poi si
ricompila 86Box.

**Prove d'uso.** L'oracolo non vede gli errori della cache, quindi la build di rilascio è stata provata
anche a mano, con i passi guidati di `tools/dev/passi.mjs` e le foto di ogni passo:
- Windows 3.11, File Manager:
  - si aprono `C:\WINDOWS` e `C:\DRIVERS`;
  - si copia `UDVD2.SYS` in `COPIA.TXT`: la cartella passa da 4 a 5 file, da 11.003 a 14.990 byte.
- Windows 3.11, Prompt di MS-DOS (dentro Windows):
  - `DIR` elenca la copia;
  - `FC UDVD2.SYS COPIA.TXT` risponde "non sono state riscontrate differenze";
  - `EXIT` torna a File Manager.
- Windows 3.11, Solitario: carte pescate dal mazzo, fante di fiori sulla donna di quadri, una carta
  coperta girata, 6 di fiori sul 7 di quadri (punteggio da 0 a 8).
- Windows 3.11, Lettore multimediale: `CANYON.MID` si apre dal menu File e suona (livello audio 0,036);
  il suono di avvio di Windows si sente (0,047-0,059) in tutte le sessioni.
- Faery Tale Adventure II: diversi minuti in gioco. Il gruppo cammina con il mouse da una zona all'altra
  del villaggio, la visuale scorre, i passanti si muovono, i comandi della barra rispondono ("Center
  On"). Un dialogo non si è riusciti ad aprirlo: senza il manuale non si è trovato il comando, e i
  passanti cliccati si allontanano.
- Larry 3: dall'accensione all'intro (BIOS, menu di MS-DOS, Sierra, isola con i testi) al 99%.

La stessa sequenza di File Manager e del Prompt di MS-DOS, rifatta con la 0.7.1, dà schermate identiche
pixel per pixel, a parte il cursore lampeggiante di MS-DOS, e gli stessi file. Il comando di avvio
`MPLAYER.EXE /PLAY CANYON.MID` dice di non trovare il file, ma lo fa anche la 0.7.1: non c'entra la cache, e
aperto dal menu lo stesso file suona.

### Il ricompilatore dinamico (JIT)

- **Come è fatto.** `tools/86box/jit/` contiene il backend: `wasm-emit.c` (emettitore di bytecode e
  installazione del modulo nella tabella delle funzioni, preso da
  [PCem-WebAssembly](https://github.com/va3jfl/PCem-WebAssembly), che ha un backend analogo per PCem), `codegen_backend_wasm.c`
  (ciclo di vita dei blocchi, salti in avanti resi con `block`/`br`, lista degli slot liberi),
  `codegen_backend_wasm_uops.c` (i gestori degli uop, con la semantica del backend ARM64 di 86Box),
  `wasm-jit-oracle.c` (l'oracolo) e `wasm-jit-profile.c` (il profilo). `tools/86box/patch/0002-wasm-jit.patch`
  aggancia il tutto a 86Box. La patch contiene anche il collegamento dei blocchi (`codegen_wasm_link()` in
  `386_dynarec.c`), la cache di traduzione attraverso i cambi di anello (`flushmmucache_ring3()` in
  `mem.c`, chiamata da `x86seg.c`) e l'interruttore per le misure (`Module._wjit_set_mode`).
- **Quando compila.** Un blocco viene interpretato finché non è stato eseguito 16 volte (compilare un
  `WebAssembly.Module` costa molto più che emettere codice nativo). Si compilano anche i blocchi che
  chiamano i gestori dell'interprete per le istruzioni non tradotte, come nei backend nativi (vedi
  sopra). Soglie misurate, non ereditate: sono nel sorgente con i numeri.
- **Accessi alla memoria.** In linea attraverso `readlookup2`/`writelookup2` come nei backend nativi,
  con ripiego su `readmemXl`/`writememXl`.
- **Thread.** Si compila e si esegue solo sul thread della CPU: una funzione installata nella tabella
  di un thread non è chiamabile dagli altri.
- **Misure.** `tools/dev/misura.mjs` e `tools/dev/prova-windows.mjs` stampano, oltre alla velocità, il
  tempo di CPU del thread della CPU emulata letto da `/proc` (`tools/dev/cputempo.mjs`): "cpu" in
  percentuale di un core e "costo" in millisecondi per secondo emulato. È affidabile quando la CPU
  emulata è il thread più occupato del browser, cioè quando va al massimo (FTA2, Windows). Quando la CPU
  ha margine il thread più occupato è un altro, per esempio il sintetizzatore OPL4-ML. Il totale di tutti
  i thread non aiuta: la grafica software di Chromium senza finestra (swiftshader) ne occupa 9-15 da
  sola. `PORTA` sceglie le porte di debug di Chromium, così più prove possono girare insieme;
  `ALTERNA`/`MODI` confrontano i modi del ricompilatore nella stessa sessione (sopra).
- **Prove d'uso.** `tools/dev/passi.mjs`, usato da `misura.mjs` e `prova-windows.mjs`, esegue una lista di
  passi: tasti, testo, mouse, attese, foto, livello audio, espressioni nella pagina. I passi si danno in
  una variante (`"passi"`) oppure si scrivono in un file mentre la macchina gira (`COMANDI=file`): così chi
  guida guarda le foto e decide la mossa successiva. In FTA2 il mouse arriva all'ospite solo con il
  puntatore catturato: `["pagina", "web86box.command('mouse_capture 1')"]`.
- **Interruttore.** `jit` nel profilo (`cpu_use_dynarec` in 86box.cfg) e la casella *Ricompilatore
  dinamico (JIT)* in CONFIGURA. Acceso in tutti i profili tranne il 486SX-25, dove
  non è stato verificato (CPU senza coprocessore).

**Verifica.** La build con `-DWJIT_ORACLE` rifà con l'interprete ogni esecuzione di un blocco compilato
e confronta registri, flag, segmenti, x87 e ogni byte scritto in RAM (`wasm-jit-oracle.c`, dall'oracolo di
PCem-WebAssembly). Per i blocchi che chiamano i gestori dell'interprete confronta anche CR2-CR4, DR0-7,
GDTR, IDTR, LDTR e TR. Un accesso a una periferica, in memoria o su una porta di I/O, rende
l'esecuzione non ripetibile: quell'esecuzione viene saltata. Risultati su i486DX-33, prima della
correzione per la modalità protetta (solo blocchi senza chiamate):

| Prova | Blocchi verificati | Saltati (accesso a periferiche) | Divergenze |
|---|---|---|---|
| POST del BIOS, avvio di MS-DOS 6.22 con EMM386, intro di Larry 3 (tre esecuzioni) | 20,6 + 20,5 + 10,9 milioni | 1.575 per esecuzione | 0 |
| `PROVAJIT.COM` (`tools/dev/provajit`): interi a 8/16/32 bit, scorrimenti, MUL/DIV, bit, SETcc, salti, stringhe, pila, x87 | 12,4 milioni | 1.596 | 0 |

Dopo la correzione, con anche i blocchi con chiamate (esecuzioni di blocchi; tra parentesi quelle di
blocchi con chiamate):

| Prova | Verificati | Saltati (periferiche) | Divergenze |
|---|---|---|---|
| `PROVAJIT.COM` (DX-33) | 15,7 milioni (3,6) | 2,1 milioni | 0 |
| Avvio di MS-DOS 6.22 e intro di Larry 3 (DX-33) | 48,2 milioni (2,4) | 5,0 milioni | 0 |
| Faery Tale Adventure II con DOS/4GW, dall'avvio al gioco (DX4-100) | 90,7 milioni (14,5) | 21,8 milioni | 0 |
| Windows 3.11 in modalità 386 avanzata fino a Program Manager, con il suono di avvio (DX2-66) | 33,7 milioni (6,0) | 6,4 milioni | 0 |

Con il collegamento dei blocchi acceso, l'oracolo verifica ogni blocco anche dentro una catena:
`codegen_wasm_link()` chiude la verifica del blocco appena finito prima di ogni altra cosa e apre quella
del successivo dopo le sue scritture. Risultati, con anche la cache di traduzione attraverso i cambi di
anello:

| Prova | Verificati (con chiamate) | Saltati (periferiche) | Passaggi collegati | Divergenze |
|---|---|---|---|---|
| `PROVAJIT.COM` (DX-33), somma `5D8F9657` | 52,1 milioni (12,2) | 2,1 milioni | 51,8 milioni | 0 |
| Avvio di MS-DOS 6.22 e intro di Larry 3 (DX-33) | 33,7 milioni (2,1) | 4,7 milioni | 36,7 milioni | 0 |
| FTA2 con DOS/4GW, dall'avvio al gioco (DX4-100) | 114,1 milioni (16,9) | 22,2 milioni | 125,8 milioni | 0 |
| Windows 3.11 fino a Program Manager (DX2-66) | 37,1 milioni (6,5) | 6,4 milioni | 39,4 milioni | 0 |

Con la versione predefinita (collegamento spento, cache tenuta in ring 3):

| Prova | Verificati (con chiamate) | Saltati (periferiche) | Divergenze |
|---|---|---|---|
| `PROVAJIT.COM` (DX-33), somma `5D8F9657` | 52,7 milioni (12,4) | 2,1 milioni | 0 |
| Avvio di MS-DOS 6.22 e intro di Larry 3 (DX-33) | 28,5 milioni (2,0) | 4,7 milioni | 0 |
| FTA2 con DOS/4GW, dall'avvio al gioco (DX4-100) | 110,9 milioni (17,0) | 22,1 milioni | 0 |
| Windows 3.11 fino a Program Manager (DX2-66) | 33,3 milioni (5,9) | 6,4 milioni | 0 |

`tools/dev/prova-jit.mjs` mette `PROVAJIT.COM` al posto di Larry 3 (`GIOCO`), cercandolo per titolo: la
libreria ha cambiato ordine e il primo "Avvia" non è più Larry 3. Le prove con l'oracolo girano in
parallelo, ma `PROVAJIT.COM` va lanciato da solo: due macchine con lo stesso profilo che si avviano
insieme si contendono la CMOS salvata sul server, e il BIOS si ferma su "CMOS checksum error".

L'oracolo confronta il blocco compilato con l'interprete, che usano la stessa cache di traduzione: non
può vedere un errore nella cache stessa. Per quella valgono il ragionamento sopra e le prove d'uso:
Windows fino a Program Manager con il suono di avvio, FTA2 in gioco, Larry 3, `PROVAJIT.COM`.

Rispetto alla prima versione l'oracolo non segnala più due falsi allarmi. Il primo è `pc` dopo
un'eccezione, che `x86_doabrt()` riprende da `oldpc`: per esempio la paginazione su richiesta di Windows
e di DOS/4GW. Il secondo è `cpu_end_block_after_ins`, che fra un blocco e l'altro vale sempre 0.

`PROVAJIT.COM` stampa la stessa somma di controllo (`5D8F9657`) con l'interprete e con il ricompilatore.
Un errore messo apposta in un gestore (SAR reso logico) produce subito migliaia di divergenze: l'oracolo
vede.

| | | |
|---|---|---|
| ![POST con il JIT](docs/img/jit-01-bios-post.png) | ![MS-DOS con il JIT](docs/img/jit-02-ms-dos.png) | ![Larry 3 con il JIT](docs/img/jit-03-larry3.png) |

**Limiti noti.**

- Il collegamento dei blocchi c'è ma è spento, perché in V8 costa quanto fa risparmiare (vedi
  [Fra un blocco e l'altro](#fra-un-blocco-e-laltro-collegamento-dei-blocchi-e-cache-di-traduzione)):
  fra un blocco e l'altro si torna al ciclo in C. I controlli che il ciclo fa fra due blocchi restano il
  costo principale (circa un quarto del tempo in FTA2). Ridurli vorrebbe dire blocchi più lunghi o meno
  controlli per blocco: è il margine che resta.
- Gli uop MMX e 3DNow! non sono implementati: i blocchi che li usano restano all'interprete (un 486
  non li esegue mai). REP MOVS/STOS e le istruzioni di I/O passano per i gestori dell'interprete.
- Non sono stati verificati con l'oracolo: CPU senza FPU, Pentium, Windows oltre Program Manager. Le
  esecuzioni che toccano periferiche non si possono ripetere e non sono verificate (il 9-19% nelle prove sopra). Windows
  3.11 in modalità 386 avanzata è stato provato anche a mano: avvio, Program Manager, suono di avvio e
  Media Player danno gli stessi risultati con l'interprete e con il ricompilatore
  (`tools/dev/prova-windows.mjs`).
- I puntatori dell'ultima istruzione x87 (FSTENV/FSAVE) sono aggiornati dal codice compilato solo con
  `cpu_dyn_accurate_fpu_env = 1`, come in 86Box nativo.
- Ogni blocco compilato è un modulo wasm nel browser: al massimo 8.192 vivi insieme, oltre si
  interpreta (FTA2 e Windows ci arrivano). Serve una tabella di funzioni espandibile
  (`-sALLOW_TABLE_GROWTH=1`).

## Versioni

Ogni versione pubblicata ha il suo tag su GitHub (`v0.X.Y`). Dalla 0.7.0 ha anche una release con le note, dalla 0.9.1 con l'APK dell'app Android. Le versioni principali hanno un post nel diario di Balthasar.

| Versione | Data | Novità |
|---|---|---|
| **0.10.0** | 22/12/2026 | Sezione MANUALI (F7) e pulsante *Manuali* sulle schede dei giochi e sopra il monitor: venti guide rapide (dieci giochi, italiano e inglese), manuale di DreamWeb aperto a tutti, altri documenti riservati all'admin, caricamento ed eliminazione dal portale (`api/manuali.php`). Otto giochi DOS nella libreria e una locandina per ogni titolo |
| 0.10.0 | 22/12/2026 | Sezione MANUALI: guide rapide e documenti dei giochi. App Android 0.10.0 (codice 1000), che dichiara la versione giusta: l'APK della 0.9.1 si presentava come 0.9.0. La build passa da `android/rilascia.sh` |
| 0.9.1 | 16/12/2026 | App Android: Trusted Web Activity con Bubblewrap (`android/`), firmata e collegata al dominio con `assetlinks.json`; manifest web e icone, così il sito si installa anche come app. Corretto un errore all'accensione in inglese sugli schermi piccoli |
| 0.9.0 | 16/12/2026 | Portale in inglese oltre che in italiano: pulsante EN/IT nella barra di stato, scelta iniziale dalla lingua del browser, circa 370 testi tradotti (`app/js/retro/lingua.js`, `lingua-en.js`), schede dei giochi di serie in inglese, errori del file system tradotti. *Tastiera del PC* in CONFIGURA: italiana o americana, di serie come la lingua, applicata a MS-DOS (`KEYB IT`), a Windows 3.11 (`kbdit.dll`) e alla tastiera a schermo. Se 86Box tarda ad avviarsi (scheda in secondo piano, macchina carica) il portale avvisa e aspetta, invece dell'errore dopo 30 secondi introdotto nella 0.8 |
| 0.8.0 | 16/12/2026 | Esperienza d'uso. Su tablet e telefoni lo schermo fa da trackpad e c'è una tastiera a schermo (Esc, F1-F10, frecce, modificatori; ABC per la tastiera del sistema, tradotta in tasti italiani); pulsanti da 44 px; solo schermo sugli schermi piccoli. Righe e profili da tastiera, focus visibile, dialoghi in italiano con Tab trattenuto, focus restituito e niente doppi clic; barre di avanzamento che bloccano la tastiera. Conferme prima di perdere modifiche, *Carica un'immagine (.img)*, errori in parole con *Riprova*, pannelli lenti che non sovrascrivono quelli nuovi, libreria e supporti anche senza server, profilo con CD proposto ai giochi su CD. Alla macchina: tasti mai bloccati, pad nell'ordine di collegamento, audio che riparte, CRT che regge la perdita del contesto WebGL, uscita sicura |
| 0.7.2 | 16/12/2026 | Ricompilatore: la cache di traduzione degli indirizzi resta valida quando la CPU passa al ring 3, invece di svuotarsi quasi 2 milioni di volte in 50 secondi. Windows 3.11 esegue circa il 22% di istruzioni in più per secondo reale, mentre la percentuale nella barra di stato scende dall'86% al 77-78% perché la CPU emulata non paga più quelle ricerche (vedi [Fra un blocco e l'altro](#fra-un-blocco-e-laltro-collegamento-dei-blocchi-e-cache-di-traduzione)). Il collegamento diretto fra blocchi è scritto ma spento, perché nel browser non conviene. Oracolo: 0 divergenze; prove d'uso in Windows, FTA2 e Larry 3 |
| 0.7.1 | 16/12/2026 | Correzioni minori dall'audit, dati e server: ZIP con controllo di CRC e lunghezze, cartelle vuote e date; driver audio scelti dentro Windows rispettati; FAT con nomi non digitabili, `.`/`..` e dispositivi rifiutati, attributi conservati, directory danneggiate innocue; il disco nel browser senza seconda copia in memoria e protetto da altre schede; 409 quando un altro dispositivo admin ha salvato; scritture del server una alla volta e mai su JSON danneggiati; solo immagini di floppy e CD fra i supporti; cache di Apache e impronta anche su `86Box.mjs`; pubblicazione con controlli e verifica che non scrive |
| 0.7.0 | 16/12/2026 | Il ricompilatore compila anche i blocchi con chiamate all'interprete: Windows 3.11 dal 59-61% al 69-85%, FTA2 dal 55-58% al 70-83%, Larry 3 sempre al 100%; oracolo esteso e build di profilo (`-DWJIT_PROFILE`). Le copie di sicurezza dell'hard disk sul server si scaricano solo con l'account admin |
| 0.6.1 | 15/12/2026 | Faery Tale Adventure II in italiano nella Libreria, con i dati su CD; repository pubblico. Correzioni dall'audit: il FAT non perde file se il disco si riempie, nomi con accenti e nomi riservati, download dei CD a flusso con controllo dello spazio, accensione protetta da errori e doppi avvii, la libreria scorre su schermi piccoli, pacchetti dei giochi di serie installabili dalla Libreria, upload del disco controllato sul server |
| 0.6.0 | 27/11/2026 | Sito aperto a tutti: ognuno gioca con il suo hard disk nel browser; scrive sul server solo l'admin (*Accedi*) |
| 0.5.1 | 25/11/2026 | Impronta della build nell'indirizzo di `86Box.wasm`: niente più blocchi all'avvio per un emulatore vecchio nella cache |
| 0.5.0 | 25/11/2026 | Windows 3.11 pronto all'uso dalla Libreria, disco di fabbrica per ripartire da zero |
| 0.4.1 | 25/11/2026 | HARD DISK: niente "null" fra i pulsanti quando un'azione non è disponibile |
| 0.4.0 | 25/11/2026 | General MIDI, *Solo schermo*, rumori d'epoca, file trascinati dal computer e cartelle scaricate in ZIP |
| 0.3.0 | 24/11/2026 | Joystick e pad, giochi aggiunti da un archivio ZIP |
| 0.2.1 | 24/11/2026 | Monitor CRT e schermo sempre in 4:3 |
| 0.2.0 | 24/11/2026 | Ricompilatore dinamico (JIT) in WebAssembly, build wasm32 |
| 0.1.1 | 19/11/2026 | Cattura del mouse affidabile |
| 0.1.0 | 19/11/2026 | Prima versione pubblicata su Balthasar |

## Architettura

```
 browser                                                         Balthasar (Apache + PHP)
┌───────────────────────────────────────────────┐               ┌──────────────────────────┐
│ portale Retro486 (app/js/retro)               │  api/*.php    │ api/stato.php            │
│  SISTEMA CONFIGURA HARD DISK LIBRERIA ...     │ ◀───────────▶ │ api/disco.php (PUT gzip) │
│  profili → 86box.cfg   fat.js su C:           │               │ api/profili.php nvr.php  │
│                                               │  dati/...     │ api/media.php            │
│ Web86Box: finestra, input, audio              │ ◀──────────── │ dati/dischi/c.img.gz     │
│  canvas ──▶ CRT WebGL2 / Canvas 2D            │               │ dati/media, nvr, json    │
├───────────────────────────────────────────────┤  roms/...     │ roms/ (BIOS, MT-32)      │
│ 86Box.wasm (wasm32, thread, JIT → wasm)       │ ◀──────────── │ 86Box.wasm, portale      │
│  CPU, chipset, S3, SB16, MPU-401, Munt        │               └──────────────────────────┘
│  /opfs: vms/retro486/{86box.cfg, c.img, nvr}  │                 Basic Auth, COOP/COEP
└───────────────────────────────────────────────┘
```

L'emulazione gira tutta nel browser: il server consegna file e conserva le copie di riferimento. La copia
di lavoro (disco, CMOS, configurazione) sta nello storage del browser; *Pubblica l'hard disk sul server* la
comprime e la invia (il server tiene le tre versioni precedenti, che solo l'admin può scaricare).

L'app Android non porta con sé l'emulatore: apre lo stesso sito in Chrome a schermo intero. Il dominio la
riconosce con `/.well-known/assetlinks.json`, installato dalla landing di Balthasar (vedi [App Android](#app-android)).

## Struttura del repository

```
app/                   portale (sito statico)
  index.html, manifest.webmanifest   pagina e manifest web (il sito si installa come app)
  js/retro/            portale.js, profili.js, crt.js, disco.js, server.js, windows.js, rumori.js,
                       tocco.js (tablet: trackpad e tastiera a schermo), lingua.js e lingua-en.js (inglese)
  js/fat.js            FAT12/16 su immagini disco (browser e Node)
  js/expand.js         decompressione SZDD/KWAJ dei dischi Microsoft
  js/*.js              frontend di Web86Box (GPL-2.0), con piccole modifiche
  css/                 86box.css (Web86Box) e retro486.css (tema BIOS/DOS)
  fonts/vga8x16.woff   font VGA 8x16 dal VGABIOS LGPL (tools/font/crea-font.py)
  assets/pixel/        grafica PixelLab + manifest.json
  assets/app/          icone dell'app (192, 512 e "maskable")
  profili/nvr/         CMOS predefinite per scheda madre
  manuali/             le guide rapide dei giochi, in italiano e in inglese
api/                   backend PHP
tools/
  crea-disco.mjs       hard disk C: con MS-DOS 6.22, driver e giochi
  libreria.json        i giochi da installare
  prepara-giochi.sh    dagli archivi originali a media/giochi/dos, e il CD di DreamWeb
  crea-iso.py          immagini CD ISO 9660 da una cartella
  copertine.py         le locandine della libreria dalle schermate dei giochi
  prepara-dati.sh      data/: disco compresso, libreria, supporti, manuali
  manuali.json         il catalogo dei documenti dei giochi
  prepara-manuali.py   dagli archivi originali a data/manuali (aperti e riservati)
  costruisci.sh        dist/: 86Box + ROM + portale + api
  86box/               build di 86Box: build-wasm32-jit.sh, patch/, jit/ (backend WebAssembly del ricompilatore)
  win311/              installa.mjs (SETUP senza intervento dentro l'emulatore), pacchetto.mjs, AUTO.SHH
  pacchetti-giochi.mjs un pacchetto ZIP per gioco, dall'hard disk di serie
  dev/                 router.php (server di sviluppo), misura.mjs, profila.mjs, cputempo.mjs, passi.mjs (prove
                       d'uso guidate), prova-*.mjs (ospite, libreria, scambio, fabbrica, Windows, JIT, MIDI,
                       joystick), provajit/ (PROVAJIT.COM), screenshot.mjs, pilota.mjs (un gioco
                       alla volta, comandato via HTTP)
  mbr/  disco/driver/  font/  pixellab/
deploy/                pubblica.sh, pubblica-dati.sh, balthasar/ (Apache + installatore)
android/               app Android: twa-manifest.modello.json e prepara.sh (il progetto generato resta fuori da git)
docs/img/              immagini del README (tools/dev/screenshot.mjs)
vendor/  (ignorata)    Web86Box con 86Box come sottomodulo, set di ROM di 86Box
media/   (ignorata)    immagini di MS-DOS 6.22 e Windows 3.11
data/    (ignorata)    hard disk e supporti preparati; sul server diventa dati/
```

## Preparazione da zero

Toolchain in spazio utente: Emscripten SDK 6.0.12 in `~/.local/opt/emsdk`, cmake e ninja ufficiali in
`~/.local/opt` e `~/.local/bin`.

```bash
mkdir -p vendor && cd vendor
git clone --recursive https://github.com/Xeon3D/Web86Box.git
git init -q roms && git -C roms remote add origin https://github.com/86Box/roms.git
git -C roms fetch -q --depth 1 origin c69660478eeab51a1ad32e586841bca878f292d0 && git -C roms checkout -q FETCH_HEAD
cd ..
source ~/.local/opt/emsdk/emsdk_env.sh
CMAKE_POLICY_VERSION_MINIMUM=3.5 ROMS_DIR=$PWD/vendor/roms bash tools/86box/build-wasm32-jit.sh
```

`build-wasm32-jit.sh` applica `tools/86box/patch/*.patch` al sottomodulo 86Box, copia i sorgenti di
`tools/86box/jit/` in `src/codegen` e compila a 32 bit con `-DDYNAREC=ON` (`BUILD_DIR`, `DIST_DIR`,
`OPT_FLAGS`, `LINK_FLAGS` come variabili d'ambiente). La build di verifica con l'oracolo:
`OPT_FLAGS="-O2 -msimd128 -DWJIT_ORACLE"`. Quella di profilo: `OPT_FLAGS="-O2 -msimd128 -DWJIT_PROFILE"`
(`wasm-jit-profile.c`: istruzioni per modo della CPU e per via, compilata o interpretata e perché, motivi
di scarto per opcode, invalidazioni, blocchi caldi; `PROFILO=1 node tools/dev/misura.mjs`,
`PROFILO=60 node tools/dev/prova-windows.mjs`). Dopo una modifica a 86Box, `tools/86box/rigenera-patch-jit.sh`
riscrive la patch. Prove: `node tools/dev/misura.mjs` (velocità, `VARIANTI`, `FOTO`, `JITPARAM`) e
`node tools/dev/prova-jit.mjs` (esegue `PROVAJIT.COM` nella macchina emulata).

Hard disk, dati e sito (le immagini di MS-DOS 6.22 in `media/os/msdos-6.22-ita/Disk01..04.img`, le ROM
MT-32 in `~/.local/share/melchior688/mt32/rom/mt32pi`):

```bash
bash tools/prepara-giochi.sh                  # i giochi DOS, dagli archivi originali
python3 tools/copertine.py                    # le locandine, dalle schermate in media/giochi/schermate
node tools/crea-disco.mjs
bash tools/prepara-dati.sh
bash tools/costruisci.sh
```

In locale (configurazione `retro486` di `.claude/launch.json`):

```bash
ln -sfn ../data dist/dati
php -S 127.0.0.1:8486 -t dist tools/dev/router.php
```

`tools/dev/router.php` aggiunge COOP/COEP e imita le regole di Apache: risponde solo a `localhost`,
serve solo file dentro `dist/` e `dati/`, esegue PHP solo in `api/` (mai `_comune.php`) e non serve i
file nascosti o temporanei di `dati/`. In locale si è admin senza password (`R486_OSPITE=1` per
provare da ospite): non va esposto sulla rete.

Screenshot del README: `node tools/dev/screenshot.mjs` (Chromium headless con WebGL software). Prove: `prova-joystick`,
`prova-libreria`, `prova-midi`, `prova-scambio`, `prova-windows`, `prova-fabbrica`, `prova-ospite` in `tools/dev/`.

## Pubblicazione su Balthasar

Le impostazioni locali stanno in `deploy/locale.env`, escluso da git: si copia `deploy/locale.env.esempio` e si
scrivono l'indirizzo pubblico del sito (`R486_URL`, serve alla verifica dopo la pubblicazione) ed eventualmente
host ssh e cartella del server.

Prima volta (il passo con sudo chiede password, quindi lo lanci tu):

```bash
bash deploy/pubblica.sh --installatore
ssh -t balthasar sudo bash ~/Claude/balthasar-retro486/installa.sh
bash deploy/pubblica-dati.sh
bash deploy/pubblica.sh
```

Poi, a ogni modifica: `bash deploy/pubblica.sh`. La cartella `dati/` sul server non viene mai toccata dalla
pubblicazione del sito; `pubblica-dati.sh` non sovrascrive l'hard disk del server se non con `--forza`,
né la copia di fabbrica se non con `--fabbrica` (prima ne lascia una copia `*.prima-di-forza-<data>`),
manda i manuali riservati solo se il server risponde 401 a chi li chiede senza password, aggiunge le etichette dei supporti che sul server mancano senza cancellare le altre e avvisa se
l'hard disk del server non contiene un gioco della libreria.

`pubblica.sh` si ferma se la cartella di destinazione non è quella di Retro486 (il `--delete` di rsync
non può cancellare un altro sito) o se mancano le ROM della MT-32 (`--senza-mt32` per pubblicare lo
stesso). Pubblica il codice scrivibile solo dal proprietario (il gruppo `www-data` scrive solo in
`dati/`) e alla fine verifica senza scrivere nulla:
- la pagina risponde 200;
- il commit in `version.json` letto dal sito è quello appena pubblicato;
- una scrittura senza password riceve 401, come le copie di sicurezza dell'hard disk;
- una guida rapida si apre e i manuali riservati rispondono 401;
- c'è l'isolamento COOP/COEP;
- la configurazione di Apache sul server è quella del repository.

Stampa `PUBBLICATO` oppure l'elenco di ciò che non torna. L'installatore controlla la configurazione
con `apache2ctl configtest` e, se non passa, rimette quella di prima. Utenti:
`sudo htpasswd -B /etc/apache2/.htpasswd-retro486 <utente>` su Balthasar (bcrypt).

## Grafica

![Grafica PixelLab](docs/img/10-grafica-pixellab.png)

Icone, case, monitor, banner, logo, modulo MT-32 e copertina predefinita sono di PixelLab
(`create_image_pixen`), in `app/assets/pixel/` con `manifest.json`. Le descrizioni sono in
`tools/pixellab/set.json`; `genera.py` le genera (8 lavori alla volta), `rifinisci.py` toglie gli sfondi,
apre lo schermo del monitor e misura le zone utili (l'apertura del monitor per la cornice 9-slice, il
display dei MHz del case). Il connettore PixelLab dell'app parte senza token: `tools/pixellab/pixellab.py`
legge quello della voce `pixellab` di `~/.claude.json` senza stamparlo né copiarlo.

## Licenze e materiale protetto

Il codice è **GPL-2.0 o successiva**, come 86Box e Web86Box (`LICENSE`).

Fanno eccezione `tools/86box/jit/wasm-emit.c` e `wasm-emit.h`, che vengono da
[PCem-WebAssembly](https://github.com/va3jfl/PCem-WebAssembly) e sono **GPL-2.0 soltanto**, come PCem. Il
resto del backend del ricompilatore segue lo stesso progetto come modello. Per questo `86Box.wasm`, che li
contiene, si distribuisce con la GPL versione 2.

Le altre parti:
- il frontend di Web86Box (`app/js/*.js`, `app/coi-serviceworker.js`) è GPL-2.0 o successiva;
- il font è ricavato dal VGABIOS LGPL-2.1;
- CuteMouse e UDVD2 vengono da FreeDOS (GPL / liberi con sorgenti), sono programmi a parte copiati sul disco.

**Non sono nel repository**: MS-DOS 6.22 e Windows 3.11, i giochi, le ROM dei BIOS (set di 86Box) e quelle
della Roland MT-32. Dalla 0.6 il sito è aperto a chiunque per scelta del proprietario, quindi li serve a chi lo visita: è
una scelta che resta sua.
