# Partita privata in locale

Usare Node 24 e le dipendenze del lockfile già disponibili. Avviare con `npm run online` e aprire `http://127.0.0.1:4175/online` in due browser sullo stesso computer. Il comando compila client e server. La radice resta il menu della partita singola. Il solo server di sviluppo Vite non offre le API.

1. Nel primo browser scegliere Standard oppure ScacchiMatti e premere Crea stanza. Chi crea gioca con il Bianco.
2. Nel secondo inserire il codice di otto caratteri e premere Entra. Il Nero vede la scacchiera ruotata.
3. Selezionare partenza e arrivo. Dopo ogni terza mossa nera nella variante attendere la presentazione. Le scelte vengono inviate al server, che decide legalità ed esito.
4. Dopo un'interruzione ricaricare la stessa scheda. Il codice da solo non recupera un posto occupato. Lascia stanza cancella la credenziale della scheda. Si può creare una nuova stanza per la rivincita.

Il server ascolta esclusivamente su loopback. Lo stato è in memoria e si perde al riavvio. Il client interroga il server ogni secondo. Dopo 15 secondi di silenzio la partita attende il rientro. Le stanze scadono dopo 30 minuti di inattività di entrambi. Le pause usano il tempo del server e possono terminare durante l'assenza. La vista è specifica per posto, senza posizione FEN, token altrui o scelte private altrui. La Nebbia oscura le identità avversarie, senza cancellare ciò che si poteva dedurre dalle posizioni precedenti.

Tempo Truccato segnala il costo per mossa. Il prototipo non sincronizza ancora totali cronometrici. Nessun conto alla rovescia per la partita. Non esporre pubblicamente il listener. Prima di un servizio Internet servono una decisione sulla gestione delle interruzioni, infrastruttura autorizzata, trasporto sicuro, protezioni per l'accesso pubblico e verifica su reti distinte.
