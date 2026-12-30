# Architettura

La prima versione e una single-page app React con logica locale. Non include backend, database o autenticazione perche la base richiesta e una partita locale contro AI.

## Scelte principali

- `chess.js` e la fonte per mosse legali, scacco, matto, patta e promozione.
- `src/features/chess/hooks/useChessGame.ts` orchestra stato partita, selezione, drag/drop, turno AI e comandi.
- `src/features/chess/ai/chessEngine.ts` contiene la scelta mossa AI e la valutazione posizione.
- `src/features/chess/components/` contiene componenti UI puri e riusabili.
- `src/features/chess/utils/` contiene utility pure testabili.
- `src/app/App.tsx` gestisce le fasi principali: menu iniziale e partita.
- L’esito e i cronometri seguono la partita attiva. Per la patta per ripetizione si usa lo storico del motore. La vista di una posizione precedente usa la relativa FEN e Annulla elimina le posizioni successive dal percorso consultabile.
- Il cronometro ordinario conserva le frazioni di secondo per colore e chiude il conteggio a partita conclusa. Nuova riparte con entrambi i cronometri a zero.
- `public/pieces/` contiene le skin PNG opzionali dei pezzi.
- `src/features/chess/modes/` contiene le basi per modalita multiple: Standard e ScacchiMatti.

## ScacchiMatti

La modalità ScacchiMatti mantiene la modalità Standard separata. Le abilità vengono estratte ogni tre mosse effettive del Nero, anche se il Dado Reale altera l’alternanza. Seguono tre secondi per vedere l’ultima mossa e una pausa di cinque secondi per leggere le nuove abilità. Le regole speciali risiedono nel ruleset della variante.

Rinforzi, Scambio d’Ombra e le mosse speciali modificano la posizione fuori dalla normale sequenza di mosse di `chess.js`. Il gioco conserva i segmenti precedenti per lo storico e l’annullamento. Scambio d’Ombra propone soltanto coppie valide, anche per il Nero. Se una scelta non ha bersagli validi, la partita prosegue. Il Nero applica anche le abilità ottenute dal Draft Arcano.

Giocatore e AI usano gli stessi candidati per Pedone Dorato, Diagonale Vorace e Linea d’Assedio. Una doppia cattura segue la stessa direzione, rimuove i primi due avversari sul percorso e termina sulla seconda casella. Alleati e re interrompono il percorso. La posizione finale deve lasciare al sicuro il re di chi muove. La mossa speciale e le sue catture costituiscono una sola voce nello storico. L’AI valuta queste mosse al turno corrente con la stessa valutazione usata per le mosse standard.

Le descrizioni delle abilità attive sono nel pannello partita e si aprono con puntatore, tastiera o tocco. La navigazione dello storico è sotto la scacchiera. La [matrice di verifica](verifica-fix.md) confronta il checkout con le note originali.

Scudo Reale annulla la singola cattura anche fuori scacco e lascia il turno all’attaccante, umano o bot. Annulla l’intera doppia cattura se protegge la prima o la seconda vittima. L’attaccante e le vittime restano fermi, lo scudo si esaurisce e il giocatore di turno sceglie una mossa. L’AI valuta il tentativo sulla posizione attuale, senza contare catture, e dopo l’annullamento ricalcola la mossa. L’azione annullata lascia intatti posizione e storico delle mosse. Annulla ripristina anche lo scudo se si torna a prima del tentativo.

### Scacco e abilità

Il Pedone Dorato resta un pedone nella FEN. Per verificare le minacce, `specialMoves.ts` crea una copia temporanea con una regina al suo posto. Il giocatore e il bot condividono il controllo di legalità, incluse le caselle attraversate in arrocco. Scacco, matto e stallo tengono conto anche delle risposte speciali.

Il Dado Reale consente una risposta normale dopo un lancio perso sotto scacco. Il cambio di ciclo conserva il bonus del Nero. La FEN completa identifica la continuazione del turno anche se il nuovo ciclo assegna ancora il Dado. Dare scacco azzera il bonus residuo, anche con un Pedone Dorato appena assegnato. Annulla risale oltre i passaggi tecnici di turno e ripristina bonus e lancio. Se lo Scudo Reale blocca l’unica difesa, il turno prosegue nella stessa posizione senza la protezione appena consumata.

## Estensioni future

- Multiplayer: aggiungere un adapter di trasporto e spostare la sorgente della posizione da locale a server.
- Salvataggi: serializzare FEN, cronologia PGN, difficolta e orientamento.
- Timer: aggiungere un hook dedicato e mostrare i clock nel pannello partita.
- Engine forte: sostituire o affiancare `chessEngine.ts` con Stockfish WASM tramite la stessa interfaccia `EngineMove`.
- Training: riusare evidenziazioni e storico mosse per hint, puzzle e analisi.
- Skin e animazioni: sostituire i PNG in `public/pieces/` o aggiungere varianti mantenendo separata la scelta asset dalla logica scacchi.

## Rischi da evitare

- Spostare regole scacchistiche nei componenti.
- Far dipendere l'AI dal DOM o dalla UI.
- Aggiungere backend prima che servano account, ranking, salvataggi remoti o multiplayer.
- Rendere drag/drop l'unico input: il click-to-move resta essenziale per touch e accessibilita.
