# Verifica delle note originali di ScacchiMatti

Il riferimento è [`fix.txt`](../fix.txt) del branch `main`. I numeri indicano le righe del file originale. Lo stato si riferisce al checkout Cloud.

| Riga | Richiesta originale | Stato e riscontro |
|---|---|---|
| 2, 36 | Dado Reale: mosse extra pari alla differenza oppure turno saltato | Chi perde sotto scacco risponde normalmente. Dare scacco elimina le mosse extra residue. Il cambio ciclo conserva il bonus. Annulla ripristina la sequenza senza rilancio. |
| 3 | Diagonale Vorace: doppia cattura dell’alfiere | Disponibile per Bianco e Nero. I test verificano la destinazione sulla seconda vittima, le due catture registrate e l’annullamento. Scudo Reale annulla l’intera mossa quando protegge una delle due vittime. |
| 4 | Linea d’Assedio: doppia cattura della torre | Disponibile per Bianco e Nero. I test coprono scelta dell’AI, ostacoli, re esposto e la situazione con una vittima protetta. Scudo Reale annulla l’intera mossa quando protegge una delle due vittime. |
| 5, 20, 37 | Pedone Dorato: selezione, movimento e catture da regina | Disponibile per giocatore e AI. Sono ammessi i percorsi orizzontali, verticali e diagonali liberi, con cattura del primo pezzo avversario indipendentemente dal suo tipo e con verifica della sicurezza del proprio re. I test coprono catture, promozione e annullamento. Il controllo da regina vale anche nel turno avversario, inclusi scacco, matto, stallo e arrocco. |
| 6 | Nebbia Nera: pezzi avversari censurati con `?` per il ciclo | La vista umana censura i pezzi del Nero dal termine del reveal fino al cambio ciclo. Se l’abilità è del Bianco, l’AI usa ancora la posizione completa. Far giocare l’AI con informazione incompleta richiederebbe un sistema aggiuntivo. |
| 7, 18 | Tempo Truccato: cronometro effettivo lampeggiante da 0 e addebito | Parte da `0:00` al termine del reveal e rimane accanto al cronometro principale. La regressione conferma 1 secondo a `2:59` e 10 minuti a `3:00`, aggiunti al totale. Il lampeggio rispetta la preferenza di movimento ridotto. |
| 8, 25 | Rinforzi: tre pedoni nella propria metà senza cattura immediata | Disponibile per entrambi i colori. Il bersaglio deve essere libero e il nuovo pedone non deve attaccare un pezzo avversario. Coperto da test di regole e di partita. |
| 9 | Draft Arcano: scelta fra due abilità | Il Bianco sceglie tra due opzioni. Il Nero seleziona e applica un’opzione automaticamente, verificato con Rinforzi. |
| 10, 21, 38 | Scudo Reale: una sola cattura annullata, esclusi re e regina | La scelta esclude re e regina. Anche fuori scacco, chi attacca mantiene il turno dopo la prima cattura annullata. Giocatore e bot possono riprovare subito. Una doppia cattura viene annullata per intero. Se la cattura è l’unica difesa dallo scacco, lo scudo si consuma a pezzi fermi e la cattura si può ripetere nello stesso turno. |
| 11, 22, 28 | Scambio d’Ombra: funziona con i pedoni, senza scacco o presa immediata della regina | Coperti scambi cavallo–pedone, rifiuto delle coppie che danno scacco e rifiuto della presa immediata anche contro una seconda regina promossa. Il motore conserva la posizione precedente per l’annullamento. |
| 13 | Bozza del cavallo dorato con doppia mossa e catture | Non implementata. Restano da definire attivazione e condizioni della seconda mossa. |
| 14 | Bozza del consumo doppio del tempo avversario | Non implementata. Restano da definire attivazione, durata e interazioni con gli altri effetti sul cronometro. |
| 17 | Cronometri fuori dalla scacchiera | Verificati fuori dalla griglia su desktop e mobile. |
| 19 | Dado bianco e nero con animazione di caduta | Entrambi i dadi sono visibili nel lancio della partita locale. Verificati i colori, i valori e l’animazione; il movimento ridotto mostra comunque il risultato. |
| 23 | Reveal tre secondi dopo la terza mossa del Nero | L’estrazione scatta a ogni terza mossa effettiva del Nero. Le mosse extra del Bianco e i passaggi interni del motore non anticipano il ciclo. Durante l’attesa la mossa del Nero rimane visibile e la scacchiera non accetta una mossa trascinata. |
| 24 | Frecce per consultare le posizioni precedenti e successive | I controlli sono sotto la scacchiera. I test coprono ritorno all’ultima posizione e navigazione; lo storico non accetta mosse. |
| 26 | Dado Reale passivo a ogni turno | Verificato a ogni nuovo turno ordinario del titolare mentre l’abilità è attiva. Le mosse extra assegnate da quel lancio fanno parte della stessa sequenza. |
| 27 | Alfieri e torri potenziati dorati | La grafica usa l’indicatore dorato sulle torri con Linea d’Assedio e sugli alfieri con Diagonale Vorace, dopo il reveal. |
| 30 | Scheda laterale dell’abilità e frecce esterne | Le abilità attive sono nel pannello partita. La scheda si apre con puntatore, tastiera o tocco. Le frecce sono fuori dalla griglia. |
| 31 | I tre rinforzi devono restare dopo la mossa successiva | Riprodotto prima della correzione. La regressione conferma tutti e tre i pedoni dopo la mossa e la risposta dell’AI, oltre all’annullamento prima e dopo il rinforzo. |
| 32 | Dopo lo scambio, l’AI deve muovere il cavallo dalla nuova casella | Verificato con più posizioni e con il motore dell’AI. La mossa dalla casella originale non si è ripresentata nei casi provati. |
| 35 | Scudo Reale contro Diagonale Vorace e Linea d’Assedio | La decisione confermata copre il primo e il secondo bersaglio. Entrambi i bersagli e l’attaccante restano fermi, lo scudo si esaurisce e il turno resta in corso. I test coprono il nuovo tentativo, l’annullamento e la verifica di scacco e matto. |

## Casi confermati sotto scacco

- Dado Reale. Dopo 1.f3 e5 2.g4 a6 3.d3 Dh4+ il Bianco perde 2–5 e può giocare Rd2. Con un lancio vinto, dopo a4 e Axf7+ il turno passa al Nero per Rxf7 anche se il Bianco aveva ancora mosse extra.
- Pedone Dorato. Da d4 impedisce al re nero di passare da h5 a h4 salvo ostacoli. Dopo 1.e4 a6 2.Ac4 b6 3.f4 h6, il pedone dorato f4×f7 dà matto. Il Nero non lancia il dado e i cronometri si fermano.
- Scudo Reale. Dopo 1.e4 a6 2.Ac4 b6 3.a3 h6, proteggere l’alfiere in c4 e giocare Axf7+. L’unica difesa Rxf7 consuma lo scudo al primo tentativo. Il bot riceve la stessa posizione, ripete la cattura e conclude il turno. Annulla ripristina l’alfiere protetto.

## Verifica

La suite Vitest ha superato 72 test. Le regressioni di Standard coprono arrocco, en passant, sottopromozione, patta per triplice ripetizione, cronometri e storico dopo Annulla.

In Chromium, dal menu della build Vite, ho verificato a 1440×900 e 390×844 la partita Standard fino alla patta e la partita ScacchiMatti con Tempo Truccato fino al matto. In entrambi i flussi ho verificato l’arresto dei cronometri e il riavvio con Nuova. Ho provato anche annullamento e sottopromozione, con tastiera e puntatore su desktop e con tocco emulato a 390×844. Il collaudo precedente sulle doppie catture copre giocatore e AI, primo e secondo bersaglio, consumo e ripristino dello scudo.

Per le tre decisioni, Chromium ha eseguito dal menu sei percorsi a 1440×900 e gli stessi sei con tocco emulato a 390×844. Sono stati controllati Standard, perdita sotto scacco, interruzione delle mosse extra, scacco dorato con lancio perso dal Nero, matto dorato e risposta obbligata allo scudo. Playwright ha controllato il tempo e i numeri casuali per riprodurre aperture, abilità e dadi, usando il bot Noob della build locale.

## Collaudo dei cicli e delle abilità simultanee

- Ho ricontrollato le dieci abilità elencate nella tabella di `fix.txt`. Le due idee successive, cavallo dorato e consumo doppio del tempo, restano bozze. La Nebbia Nera continua a censurare la scacchiera per il giocatore umano. La specifica non indica come un bot debba scegliere una mossa con informazioni incomplete.
- Dopo 1.a3 e5 2.f3 a6 3.g4 Dh4#, la terza mossa effettiva del Nero chiude la partita senza avviare estrazione o reveal. Prima della correzione il ciclo veniva comunque estratto. Il controllo usa i potenziamenti presenti nella posizione finale prima di sostituire le abilità.
- Annullando durante il primo lancio del Bianco, la posizione torna a prima del terzo turno. Il gioco cancella il timer del lancio e ripristina il diritto di muovere anche dopo che sono trascorsi i suoi 1,5 secondi.
- Con Dado Reale per il Bianco e Rinforzi per il Nero, una mossa extra del Bianco lascia in attesa il bot. Alla cessione del turno il Nero schiera tre pedoni prima di scegliere la mossa. Annulla rimuove lo schieramento e ripristina la posizione precedente all’ultima mossa bianca senza ripetere il lancio.
- Il ciclo cambia puntualmente anche durante la sequenza del Nero. Le mosse residue proseguono dopo la presentazione senza rilancio e terminano se il Nero dà scacco.

Questa passata aggiunge tre regressioni alla suite. I tre casi sono stati riprodotti dal menu con Chromium, su desktop 1440×900 e con tocco emulato 390×844, usando il bot Noob e risultati casuali deterministici.

## Accessibilità e schermo stretto

- La scacchiera ha un solo punto di ingresso con Tab. Le frecce seguono l’orientamento visivo, Invio e Spazio scelgono una casella ed Escape annulla la selezione. Il focus ha un contorno tratteggiato distinto dal bordo doppio della casella selezionata.
- Le caselle legalmente raggiungibili hanno un punto o un anello. L’ultima mossa ha una tacca, lo scacco un punto esclamativo, lo Scudo Reale un simbolo di scudo e i pezzi potenziati una stella. Il cronometro attivo mostra «In turno».
- Nel reveal su schermi stretti il conto alla rovescia resta in alto. Le descrizioni occupano un’area scorrevole se superano lo spazio disponibile. Con la preferenza di movimento ridotto, dadi, reveal e timer restano leggibili senza le rispettive animazioni.
- Collaudo dal menu in Chromium a 320×568 e 1440×900, con simulazione in scala di grigi e movimento ridotto. Verificati sei percorsi per risoluzione con scacchiera e comandi da tastiera, promozione con ripristino del focus, schede e indicatori delle abilità, Dado Reale, Tempo Truccato e scacco matto. I risultati casuali sono stati controllati per riprodurre le aperture. Il tocco era emulato e gli annunci del lettore di schermo non sono stati ascoltati.

La build TypeScript/Vite e tutti i 76 test sono passati, compresa la nuova regressione per la navigazione da tastiera della scacchiera.

## Annulla e posizione delle protezioni

Prima della correzione, dopo e2–e4 e una risposta tranquilla del Nero, Annulla riportava il pedone su e2 lasciando lo scudo sulla casella vuota e4. Dopo una presa en passant bloccata, Annulla perdeva invece la protezione. Entrambe le regressioni sono state riprodotte prima della modifica.

Ora ogni mossa effettiva conserva lo stato delle abilità precedente allo spostamento, comprese le liste vuote. Tornando a prima della prima attivazione del Pedone Dorato dell’AI si rimuove il potenziamento. Tornando a un turno in cui era già attivo si ripristina la casella corretta. L’annullamento di un tentativo bloccato senza spostamento conserva il proprio punto di ripristino.

La build e i 79 test passano, inclusi cambio di ciclo, scudo consumato, doppia cattura ed en passant. In Chromium dal menu con il bot Noob e sequenze casuali controllate, a 1440×900 e 320×568 con tocco emulato, Annulla ha ripristinato solo e2 dopo e4 e g6, e solo d2 dopo d4 e il tentativo exd3 en passant.

## Collaudo di Dado e Scudo

La build TypeScript/Vite e i 93 test in 7 file sono passati. In App con tempi e bot controllati, la sesta mossa nera apre il secondo ciclo. Con 4–1 e Dado riassegnato, prima compariva un secondo lancio. Ora resta una sola mossa. Con 5–1, delle due mosse residue la seconda decade dopo Dh4+ o dopo lo scacco del nuovo Pedone Dorato c7–c3+. Il Bianco può rispondere con g3 o Cxc3. Senza scacco il Nero completa entrambe le mosse.

Per lo scudo, App copre la torre bianca a5×a8, la presa nera b5×a4 e la presa en passant e4×d3. Al secondo tentativo il bot riceve la stessa posizione senza protezione. Annulla ripristina lo scudo. Restano verdi i casi di scacco e doppia presa.

Chromium locale dal menu, ScacchiMatti con Noob, tempo e casualità controllati. A 1440×900 e 320×568 con tocco emulato sono passati tre percorsi per formato. Con Dado riassegnato il Nero conclude con Th8, con Rinforzi conclude con e6. In entrambi il Bianco può giocare g3. Dopo b5×a4 bloccata, il Nero riprova, poi Annulla ripristina il pedone protetto. Per Rinforzi su mobile è stato sincronizzato l’orologio del test prima dei tocchi.

### Checklist per domattina

1. Avvia ScacchiMatti e controlla sul telefono che le carte dei poteri siano leggibili e che il tocco riprenda dopo la presentazione.
2. Se il Nero ha ancora mosse bonus al cambio ciclo, verifica che completi solo quelle rimaste. Se dà scacco, prova subito la risposta bianca.
3. Tenta una presa singola contro uno scudo. Controlla pezzi fermi, scudo sparito e stesso cronometro attivo. Riprova la presa e verifica Annulla anche quando attacca il bot.
4. A fine partita premi Nuova. Se esce il Dado, controlla con il lettore di schermo che si sentano entrambi i valori e l’esito.

### Rivincita e accessibilità del Dado

Il Game Designer ha confermato il plurale errato «mossae». In Chromium l’albero di accessibilità mostrava soltanto l’esito. Dopo la correzione espone anche il gruppo e i valori dei due dadi. Il leader ha revisionato la patch e le asserzioni. La segnalazione UI sul secondo Invio su Nuova corrisponde al normale comportamento del pulsante, perciò il focus è rimasto invariato.

Build locale e 7 regressioni mirate superate. In Chromium dal menu ScacchiMatti, Noob, a 320×568 con tocco emulato e 1440×900, tempo e casualità controllati, Cc3–d5–e3 e a3 portano al matto c5×e3×f2#. Dopo Nuova, storico vuoto, a4, b4, c4, d3, Dado bianco 1 e nero 4, esito «3 mosse extra» entro lo schermo. Dopo il cambio ciclo il Bianco gioca g3. Nessun errore di pagina. L’albero accessibile non verifica l’audio effettivo di un lettore di schermo.

## Candidato locale CJt-qhvK

La base Git è 7a69f34 con modifiche locali e file nuovi. Lo ZIP web contiene la build pronta. Estrarlo in una cartella vuota e servire quella cartella come radice HTTP, senza aprire index.html con file://. Per il controllo sullo stesso computer basta `python3 -m http.server 8000 --bind 127.0.0.1`. Questo indirizzo è locale al computer. Per un telefono serve un percorso autorizzato verso la stessa build. Verificare in index.html i riferimenti a `/assets/index-CJt-qhvK.js` e `/assets/index-BlHWvQiI.css`. Il vecchio dist del checkout è rimasto intatto.

Per ricostruire usare lo ZIP sorgenti completo, Node 24.22.3 e npm 11.19.1. Il lockfile è incluso anche se compare in .gitignore. npm ci offline in una cartella temporanea non ha trovato xmlchars 2.2.0. La verifica è avvenuta con copia delle dipendenze locali, Vite 8.0.14, senza scaricare pacchetti.

Il Draft Arcano prima esponeva le descrizioni solo nel tooltip. Ora i pulsanti riportano nome e descrizione prima della scelta. Superati i due test App sul Draft umano e automatico. Con lo ZIP web estratto e servito su loopback in Chromium, ScacchiMatti Noob, a4 b4 c4, tempo e casualità controllati, entrambe le descrizioni di Dado e Scudo entrano senza tagli. Scelta Scudo via tocco emulato a 320×568 e Invio a 1440×900. Dopo e2–e4 e risposta del bot lo scudo segue il pedone.

Sul telefono, quando esce il Draft, scorrere le due opzioni senza selezionarle, ascoltare titolo e descrizione con VoiceOver o TalkBack e confermare solo quella desiderata. Il browser emulato non verifica il gesto fisico, i cambi di altezza dovuti alla barra mobile o l’annuncio vocale del sistema.

## Lotto A · build locale D8B90Nr5

Queste modifiche successive sono nel checkout. La patch CJt-qhvK resta separata e invariata.

- A1. Con FEN `4k3/n7/4p3/2Q5/4P3/8/8/7K b - - 0 1`, dopo lo scambio a7–e6 il cavallo non può prendere la regina c5 se il pedone e4 è dorato, perché esporrebbe il re. Prima lo scambio veniva respinto. Verificati entrambi i colori, con e senza potenziamento. 29 test nel file delle regole.
- A2. Con `r6r/8/4B3/8/1np5/8/P1k5/K6B b - - 0 1` Media e Pro consideravano Ta2 un matto anche contro la difesa e6×c4×a2. Ora riconoscono la difesa e, con casualità fissata a zero, scelgono Th8×h1#. Coperta anche Linea d’Assedio. 10 test del motore AI. La correzione riguarda il matto apparente alla prima risposta, senza estendere tutta la ricerca strategica.
- A3. Nel Draft, Invio su Scudo passa ad a4 se il focus è rimasto sul documento. Le frecce raggiungono e2 e Invio lo protegge. Il puntatore non forza il focus. Dopo 1.f3 e5 2.g4 a6 3.d3 Dh4+ compare il messaggio di assenza di bersagli per Scambio d’Ombra e sparisce dopo Rd2. Quattro test App mirati. Chromium Noob dal menu, 320×568 con tocco emulato e 1440×900, tempo e casualità controllati.

Due ulteriori partite ScacchiMatti dal menu in Chromium 1440×900. Il Bianco è automatizzato con mosse legali. Il Nero usa il bot della build, con orologio simulato e Math.random fissato a 0,55 per rendere ripetibili le scelte e ottenere Tempo Truccato. Media ha concluso con `f3 b5 g4 c5 Kf2 d5 Ke3 a5 Kf4 e5+ Kxe5 Qd6#`, Pro con `f3 a5 g4 b5 Kf2 c5 Ke3 d5 Kf4 Qd6+ Kg5 Qh6#`. Verificati arresto dei cronometri e storico vuoto dopo Nuova. I casi FEN sono prove del motore, non posizioni ottenute in queste partite. Restano il telefono fisico, l’ascolto con lettore di schermo e l’installazione pulita con dipendenze disponibili.
