# Partita privata in locale

Usare Node 24 e le dipendenze del lockfile già disponibili. Avviare con `npm run online` e aprire `http://127.0.0.1:4175/online` in due browser sullo stesso computer. Il comando compila client e server. La radice resta il menu della partita singola. Il solo server di sviluppo Vite non offre le API.

1. Nel primo browser scegliere Standard oppure ScacchiMatti e premere Crea stanza. Chi crea gioca con il Bianco.
2. Nel secondo inserire il codice di otto caratteri e premere Entra. Il Nero vede la scacchiera ruotata.
3. Selezionare partenza e arrivo. Dopo ogni terza mossa nera nella variante attendere la presentazione. Le scelte vengono inviate al server, che decide legalità ed esito.
4. Dopo un'interruzione ricaricare la stessa scheda. Il codice da solo non recupera un posto occupato. Lascia stanza chiude la partita per entrambi e invalida le credenziali. Si può creare una nuova stanza per la rivincita.

Il server ascolta esclusivamente su loopback. Lo stato è in memoria e si perde al riavvio. Il client interroga il server ogni secondo. Dopo 15 secondi di silenzio la partita attende il rientro. Le stanze scadono dopo 30 minuti di inattività di entrambi. Il server conteggia fino al timeout del primo giocatore assente. Poi sospende anche le pause fino al rientro. Una richiesta con una versione precedente alla disconnessione viene respinta. La vista è specifica per posto, senza posizione FEN, token altrui o scelte private altrui. La Nebbia oscura le identità avversarie, senza cancellare ciò che si poteva dedurre dalle posizioni precedenti.

I cronometri mostrano i totali del server, aggiornati a ogni risposta. Due schede possono differire temporaneamente di un intervallo di polling. Il tempo decorre dal collegamento di entrambi, si ferma durante presentazioni e dadi e termina a fine partita. Il bonus assorbe i secondi ordinari. Tempo Truccato mostra anche il tempo effettivo del turno e addebita 1 secondo sotto i 180 secondi o 600 secondi alla soglia e oltre. Nessun conto alla rovescia per la partita.

Non esporre pubblicamente il listener. Per Internet servono hosting autorizzato, HTTPS, configurazione delle origini, limiti per client, una strategia di persistenza o affinità delle stanze e collaudo su reti distinte. Il codice è un invito per il primo ospite, senza verifica di identità. La credenziale di rientro resta nella sessione della scheda.
