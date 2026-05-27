# Skin pezzi

Questa cartella conserva i PNG dei pezzi per future skin o evoluzioni. Al momento il gioco usa i simboli Unicode base, quindi questi file restano parcheggiati e non vengono caricati dalla scacchiera.

Quando serviranno di nuovo, usa nomi corti:

```text
wp.png  wn.png  wb.png  wr.png  wq.png  wk.png
bp.png  bn.png  bb.png  br.png  bq.png  bk.png
```

Legenda: `w` bianco, `b` nero; `p` pedone, `n` cavallo, `b` alfiere, `r` torre, `q` regina, `k` re.

I file sorgente originali possono restare con nomi corti `p.png`, `n.png`, `b.png`, `r.png`, `q.png`, `k.png`: ogni sorgente puo contenere il bianco a sinistra e il nero a destra.

Per rigenerare automaticamente i 12 PNG separati:

```bash
python -m pip install pillow
python scripts/extract_piece_pairs.py
```

Se un PNG finale manca, l'app usa automaticamente il simbolo Unicode come fallback.
