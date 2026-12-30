# Scacchi Web Game

App web di scacchi costruita con React, TypeScript e Vite. La base include menu iniziale, modalita Standard e ScacchiMatti, scacchiera responsive, spostamento pezzi con click oppure drag and drop, regole ufficiali tramite `chess.js` e tre difficolta AI: `Noob`, `Media` e `Pro`.

## Comandi

Vite 8 richiede Node.js `^20.19.0 || >=22.12.0`. Per il candidato Cloud sono stati usati Node.js 24.22.3 e npm 11.19.1. Usa una cartella nuova per `npm ci`, che ricrea `node_modules` dal lockfile. Per provare la build esegui `npm run preview` dopo `npm run build`. Il server predefinito è locale.

```bash
npm ci
npm run build

npm run test

npm run dev

```

Su Windows PowerShell con policy restrittiva, usa `npm.cmd` al posto di `npm`.

## Struttura

```text
src/
  app/                    App e composizione della schermata
  features/chess/
    ai/                   Scelta mossa AI e valutazione posizione
    components/           UI della scacchiera e pannelli partita
    hooks/                Stato e orchestrazione della partita
    modes/                Modalita Standard e ScacchiMatti
    utils/                Utility pure della feature
    types.ts              Tipi condivisi della feature
  styles/                 Stili globali dell'app
public/
  pieces/                 PNG opzionali per le skin dei pezzi
```

## Note tecniche

- Le regole di gioco non sono implementate a mano: `chess.js` valida mosse, scacco, matto, stallo, patta e promozione.
- La UI non decide se una mossa e valida: invia una richiesta al livello di gioco, che prova la mossa sulla posizione corrente.
- La difficolta `Media` e il default. `Noob` sceglie mosse casuali, `Media` usa valutazione materiale a una profondita leggera, `Pro` usa minimax con alpha-beta.
- `ScacchiMatti` introduce un primo engine abilita: prima assegnazione alla terza mossa effettiva del Nero, cambio ogni 3 mosse effettive del Nero, pausa reveal da 5 secondi, abilita visibili e scelte one-shot per alcune abilita.
- I PNG in `public/pieces/` sono parcheggiati per skin/evoluzioni future. La scacchiera usa per ora i simboli Unicode base.
- Se parti da immagini doppie con bianco a sinistra e nero a destra, installa Pillow con `python -m pip install pillow` e usa `python scripts/extract_piece_pairs.py` per generare i 12 PNG finali.

## Cosa testare manualmente

- Spostamento con click: seleziona un pezzo bianco e poi una casella legale.
- Spostamento con drag and drop su desktop.
- Evidenziazione mosse legali, ultima mossa e scacco.
- Cambio difficolta durante una partita.
- Nuova partita, annulla e rotazione scacchiera.
