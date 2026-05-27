# Architettura

La prima versione e una single-page app React con logica locale. Non include backend, database o autenticazione perche la base richiesta e una partita locale contro AI.

## Scelte principali

- `chess.js` e la fonte per mosse legali, scacco, matto, patta e promozione.
- `src/features/chess/hooks/useChessGame.ts` orchestra stato partita, selezione, drag/drop, turno AI e comandi.
- `src/features/chess/ai/chessEngine.ts` contiene la scelta mossa AI e la valutazione posizione.
- `src/features/chess/components/` contiene componenti UI puri e riusabili.
- `src/features/chess/utils/` contiene utility pure testabili.
- `src/app/App.tsx` gestisce le fasi principali: menu iniziale e partita.
- `public/pieces/` contiene le skin PNG opzionali dei pezzi.
- `src/features/chess/modes/` contiene le basi per modalita multiple: Standard e ScacchiMatti.

## ScacchiMatti

La modalita ScacchiMatti mantiene la modalita standard separata. Il primo MVP include registry abilita, ciclo di roll ogni 3 turni completi, pausa reveal di 5 secondi, abilita visibili nel pannello laterale e alcune scelte one-shot. Le regole speciali piu invasive vanno inserite nel ruleset della variante, non nei componenti.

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
