# ScacchiMatti · revisione integrata e verifica delle correzioni

Sessione del 25 dicembre 2026, orologio UTC dell’ambiente Cloud. Il leader ha consolidato otto difetti confermati (sei P2 e due P3), con esito positivo dopo la correzione. Il Game Designer ha inoltre chiarito due istruzioni. Il checkout comprende il lavoro precedente a questa revisione. I riferimenti puntano alla versione corretta, con prefisso `src/features/chess/` per i file del gioco e `src/app/` per App.

## Riscontri deduplicati e prove di accettazione

| Priorità e problema | Riproduzione e risultato dopo la patch | Implementazione e regressione |
|---|---|---|
| P2 · Scudo fermo sulla casella vuota dopo arrocco | 1.e4 a6 2.Cf3 b6 3.Ac4 h6, scudo h1, O-O. Ora la torre è protetta in f1 e Annulla riporta la protezione in h1. Il leader ha controllato i quattro arrocchi in memoria con chess.js. | `hooks/useChessGame.ts:385–403`, `App.test.tsx:1063` |
| P2 · Scambio lasciava il re in scacco dorato | 1.f4 d5 2.g3 h6 3.h3 g6, pedone f4 dorato in a4+. Lo scambio nero a8/b8 è escluso. Test speculare e controllo alla scadenza del potenziamento. | `hooks/useChessGame.ts:1348–1351,1483–1489`, `hooks/useChessGame.rules.test.ts:180–199` |
| P2 · Pro scambiava una cattura schermata per matto | FEN `r6r/8/8/8/8/1b6/P1k5/K6B b - - 0 1`, scudo a2, Tempo nero, casualità 0,5. Pro ora sceglie h8×h1# invece di a8×a2. Controllata anche la vittima d4 di exd3 en passant. La valutazione evita il guadagno fittizio. | `ai/chessEngine.ts:89–99`, `ai/chessEngine.test.ts:26–43` |
| P2 · La partita proseguiva nel menu | 1.a4 h6 2.b4 g6 3.c4 f6, uscita prima del reveal, Dado 1–6 e Tempo. Prima partiva una quarta chiamata AI dopo 10,12 s. Ora la sessione si smonta e le chiamate restano tre dopo 12 s simulati. Ripartenza con preferenze conservate. | `App.tsx:30–61`, `App.session.test.tsx:9–62` |
| P2 · Storico incoerente | 1.a4 a6 2.b4 b5 3.c4 d5, scudo e2, e4 e risposta, due passi indietro. Lo scudo torna su e2. Scegliendo invece Rinforzi a2, sei passi indietro mostrano solo il pedone iniziale. Live ripristina la scelta. | `hooks/useChessGame.ts:114–116,157–158,290–305,1289`, `App.test.tsx:1104–1155` |
| P2 · Rinforzo provvisorio annunciato come casella vuota | Selezionare a2 fra i rinforzi. Ora il nome identifica il pedone provvisorio, lo stato premuto indica la scelta e una seconda attivazione la rimuove. | `components/ChessBoard.tsx:116–131`, `App.test.tsx:1129` |
| P3 · Notazione del matto | FEN `n6k/8/6K1/8/8/8/p7/R7 w - - 0 1`, Linea d’Assedio. Il candidato grezzo usa +, il risultato finale nello storico è a1×a2×a8#. Confermato anche c5×e3×f2# con Diagonale Vorace. | `hooks/useChessGame.ts:322–331`, `App.test.tsx:1083` |
| P3 · Timer attivo nel menu | Prima il Profiler registrava tre aggiornamenti in tre secondi. Dopo lo smontaggio della sessione, zero timer nel menu all’avvio e al rientro in StrictMode. | `App.tsx:30–61`, `App.session.test.tsx:9–62` |

**Game design.** Le istruzioni di Rinforzi ora specificano le traverse ammesse e l’assenza di catture immediate. Scambio d’Ombra spiega l’esclusione del re, la sicurezza di entrambi i re e il vincolo sulle regine. Questi chiarimenti spiegano le caselle escluse già dal motore. Il registro condiviso alimenta reveal, scelta e scheda (`modes/scacchiMatti/abilityRegistry.ts:81,117`). I tre punti sono stati controllati nel browser su entrambi i formati.

## Registro delle esecuzioni

Tutti e sette gli agenti sono stati avviati con modello `gpt-6.3-astra` ed effort esplicito tramite delega Cloud. Le durate dichiarate dai delegati sono secondi di attività per fase, non tempi da sommare perché le attività si sovrappongono. Il thread principale ha integrato le regressioni App e serializzato le scritture su useChessGame.ts e i test condivisi. L’inventario è stato svolto direttamente dal thread principale, senza un delegato Low.

| Profilo | Effort | Audit UTC | Seconda fase UTC | Stato |
|---|---|---|---|---|
| sm_legalita | High | 21:29:34–21:30:28, 54 s | 21:32:05–21:32:18, 13 s | Arrocco e notazione corretti |
| sm_perk | High | 21:29:41–21:31:06, 85 s | 21:32:40–21:33:15, 35 s | Scambio corretto |
| sm_bot | Medium | 21:29:47–21:30:16, 29 s | 21:32:12–21:32:46, 34 s | Valutazione corretta |
| sm_ui | Medium | 21:30:36–21:31:26, 50 s | 21:33:09–21:33:38, 29 s e 21:33:47–21:34:23, 36 s | Rinforzi e storico corretti |
| sm_qa | Medium | 21:30:52–21:31:38, 46 s | 21:32:39–21:33:20, 41 s | Sessione e timer corretti |
| sm_design | Medium | 21:33:42–21:33:57, 15 s | 21:34:19–21:34:26, 7 s | Testi aggiornati |
| sm_leader | Medium | 21:31:36–21:31:56, 20 s | 21:34:56–21:35:25, 29 s | Sintesi e verifica indipendente completate |

## Esito e decisioni confermate

- `npm run build -- --outDir /tmp/scacchi-audit-build` superato in una directory separata. `npm test` ha superato 88 test in sette file, 16,69 s. Il leader ha esaminato patch, regressioni e log e ha svolto controlli indipendenti su arrocco e notazione.
- Chromium offline dalla nuova build, menu e bot Noob con tempo e casualità controllati. Otto percorsi a 1440×900 e gli stessi otto con tocco emulato a 320×568. Superati Rinforzi, Scambio, arrocco, storico dello scudo, scacco dorato, doppia cattura con matto, uscita e riavvio, Standard. Pro è stato controllato nei test del motore.
- Il cambio di ciclo conserva le mosse extra del Nero fino allo scacco o all’esaurimento. Una cattura singola annullata fuori scacco consuma lo scudo e lascia il turno all’attaccante, anche al bot.
- La revisione successiva del leader ha controllato il flusso condiviso di annullamento, la chiave del lancio e lo scacco dorato. Prove e checklist in [verifica-fix.md](verifica-fix.md#collaudo-di-dado-e-scudo).

## Confini del progetto e portabilità futura


- **Ingresso e routing.** `src/main.tsx:6` monta React su `#root`. `src/app/App.tsx:18` gestisce menu e partita in memoria. In Chromium con Playwright e richieste intercettate integralmente da file locali, alla radice si entra dal menu ScacchiMatti, compaiono 64 caselle e si torna al menu. Con gli stessi file resi disponibili solo sotto il prefisso di prova `/giochi/scacchimatti/`, il menu manca. Lo script e il CSS richiedono `/assets/` alla radice e ricevono 404. È un vincolo di portabilità della build corrente. Il percorso definitivo è da concordare.
- **Asset e isolamento.** `vite.config.ts:4` usa la base predefinita. `src/styles/global.css:1`, `:31`, `:37`, `:45`, `:350` e `:357` includono stili globali e percorsi di sfondi. Quando sarà autorizzata l’integrazione, preparare una build autonoma con base dedicata e controllare immagini, ricarica diretta e navigazione di ritorno. Verificare anche gli overlay montati su `document.body` in `src/features/chess/components/ScacchiMattiPanel.tsx:47`.
- **Motore.** Le dipendenze di esecuzione sono chess.js, React, React DOM e lucide-react (`package.json:13`). L’AI e le mosse speciali dipendono da chess.js e tipi locali (`ai/chessEngine.ts:1`, `modes/scacchiMatti/specialMoves.ts:1`). Prima di un eventuale riuso autonomo del solo motore, isolare le transizioni ancora nel hook React e verificare lo smontaggio di timer e bot. Una build separata preserva questi confini senza accoppiare il gioco al sito.

## Metodo e limiti

Il thread principale ha confrontato l’inventario con le istruzioni esistenti e ha mantenuto i 14 profili generali. I sette profili dedicati sono in `.codex/agents/sm_*.toml`. La verifica locale usa tomllib con UTF-8-SIG per il BOM del vecchio profilo QA. Il vecchio profilo chess-game-designer usa `instructions`. La validazione sintattica dei profili storici non ne certifica il caricamento.

Cloud espone quattro slot inclusa la radice. L’interfaccia di avvio consente modello e reasoning, senza selettore del TOML o controllo della profondità. La radice ha assegnato i profili per percorso, con lettura esplicita. Profondità operativa uno e massimo tre specialisti contemporanei. Nessuna configurazione globale è necessaria. Il caricamento automatico dei TOML e l’applicazione automatica del sandbox per ruolo restano da verificare su un runtime che li esponga. La modalità di sola lettura è stata richiesta nei singoli incarichi.

La suite da 79 test e le prove precedenti sono documentate in `docs/verifica-fix.md`. Il presente audit privilegia casi nuovi. Restano fuori dalla prova un dispositivo fisico, l’ascolto con screen reader e il sito di destinazione.
