import { useEffect, useRef, useState } from 'react';
import type { Color, PieceSymbol, Square } from 'chess.js';
import { MatchClock } from '../features/chess/components/MatchClock';
import { ChessBoard } from '../features/chess/components/ChessBoard';
import { SCACCHI_MATTI_ABILITIES } from '../features/chess/modes/scacchiMatti/abilityRegistry';
import { GAME_MODE_OPTIONS, type GameMode } from '../features/chess/modes/types';
import { PIECE_ICONS, PIECE_NAMES, type BoardPiece, type MatchClock as Clock, type RiggedTurnTimer } from '../features/chess/types';
import './online.css';

type Session = { code: string; token: string };
type Move = { from: Square; to: Square; promotion?: PieceSymbol };
type Action = ({ type: 'move' } & Move) | { type: 'pick'; square: Square } | { type: 'draft'; id: string };
type Room = {
  code: string;
  color: Color;
  connected: boolean;
  joined: boolean;
  serverNow: number;
  version: number;
  game: {
    mode: GameMode;
    clock: Clock;
    riggedTurnTimer: RiggedTurnTimer | null;
    turn: Color;
    board: Record<string, string>;
    check: boolean;
    result: string | null;
    revealUntil: number;
    abilities: Record<Color, string | null>;
    choice: null | { id: string; targets: Square[]; selected: Square[]; options?: string[] };
    legal: Move[];
    notice: string;
    extra: number;
    shielded: Square[];
    golden: Square[];
  };
};

const storageKey = 'scacchimatti.room';
const side = (color: Color) => color === 'w' ? 'Bianco' : 'Nero';
const ability = (id: string | null) => SCACCHI_MATTI_ABILITIES.find(item => item.id === id);

function restore(): Session | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
    if (typeof saved?.code === 'string' && typeof saved.token === 'string') {
      return { code: saved.code, token: saved.token };
    }
  } catch { /* Storage can be disabled in private windows. */ }
  return null;
}

class RoomError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function post(path: string, data: object, signal?: AbortSignal) {
  const response = await fetch('/api/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data), signal, redirect: 'error', mode: 'same-origin'
  });
  const body = response.status === 204 ? {} : await response.json();
  if (!response.ok || body.error) throw new RoomError(body.error || 'Stanza non disponibile.', response.status);
  return body;
}

export default function Online() {
  const [mode, setMode] = useState<GameMode>('standard');
  const [code, setCode] = useState('');
  const [session, setSession] = useState(restore);
  const [room, setRoom] = useState<Room | null>(null);
  const submitting = useRef(false);
  const [resume, setResume] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const [storageWarning, setStorageWarning] = useState(false);

  function save(next: Session | null) {
    setSession(next);
    setOffline(false);
    if (!next) setRoom(null);
    try {
      if (next) sessionStorage.setItem(storageKey, JSON.stringify(next));
      else sessionStorage.removeItem(storageKey);
      setStorageWarning(false);
    } catch { setStorageWarning(Boolean(next)); }
  }

  useEffect(() => {
    if (!session) return;
    function disconnect() {
      setOffline(true);
      setResume(current => current + 1);
    }
    function resumeTab() {
      if (!document.hidden) disconnect();
    }
    function restorePage(event: PageTransitionEvent) {
      if (event.persisted) disconnect();
    }
    window.addEventListener('offline', disconnect);
    window.addEventListener('online', disconnect);
    window.addEventListener('pageshow', restorePage);
    document.addEventListener('visibilitychange', resumeTab);
    return () => {
      window.removeEventListener('offline', disconnect);
      window.removeEventListener('online', disconnect);
      window.removeEventListener('pageshow', restorePage);
      document.removeEventListener('visibilitychange', resumeTab);
    };
  }, [session]);

  useEffect(() => {
    if (!session || busy || !navigator.onLine) return;
    const controller = new AbortController();
    let timer: number;
    async function poll(credentials: Session) {
      try {
        const next: Room = await post('state', credentials, AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]));
        if (controller.signal.aborted || submitting.current) return;
        setRoom(current => !current || next.version >= current.version ? next : current);
        setOffline(false);
      } catch (err) {
        if (controller.signal.aborted || submitting.current) return;
        if (err instanceof RoomError && [401, 403, 404, 410].includes(err.status)) {
          save(null);
          setError(err.message);
          return;
        }
        setOffline(true);
      }
      timer = window.setTimeout(() => poll(credentials), 1000);
    }
    void poll(session);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [session, busy, resume]);

  async function submit(path: 'create' | 'join' | 'action' | 'leave', payload: object) {
    if (busy || submitting.current) return;
    if (!navigator.onLine) {
      if (session) setOffline(true);
      else setError('Nessuna connessione. Riprova quando torni online.');
      return;
    }
    if (session && (!room || offline || (path === 'action' && !room.connected))) return;
    submitting.current = true;
    setError('');
    setBusy(true);
    try {
      const response = await post(path, payload, AbortSignal.timeout(10000));
      if (path === 'leave') {
        save(null);
        setCode('');
      } else {
        if (path === 'create' || path === 'join') {
          save({ code: response.code, token: response.token });
        }
        setRoom(response);
      }
    } catch (err) {
      if (session) setOffline(true);
      setError(err instanceof RoomError ? err.message : 'Connessione interrotta. Controlla la stanza prima di riprovare.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="online-shell">
      {!session ? (
        <section className="online-card online-lobby">
          <h1>Scacchi online</h1>
          <fieldset disabled={busy}>
            <legend>Modalità</legend>
            {GAME_MODE_OPTIONS.map(option => (
              <label key={option.value}>
                <input type="radio" name="mode" checked={mode === option.value}
                  onChange={() => setMode(option.value)} />
                {option.label}
              </label>
            ))}
          </fieldset>
          <button className="start-button" disabled={busy} onClick={() => submit('create', { mode })}>Crea stanza</button>
          <form onSubmit={event => {
            event.preventDefault();
            if (code.trim()) void submit('join', { code: code.trim().toUpperCase() });
          }}>
            <label htmlFor="room-code">Codice stanza</label>
            <input id="room-code" autoComplete="off" autoCapitalize="characters" spellCheck={false}
              value={code} onChange={event => setCode(event.target.value)} required />
            <button className="control-button" disabled={busy || !code.trim()}>Entra</button>
          </form>
          <a href="/">Torna al menu</a>
        </section>
      ) : (
        <>
          <header className="online-card online-header">
            <h1>Stanza <span data-room-code>{session.code}</span></h1>
            <button className="control-button" disabled={busy || offline || !room}
              aria-describedby="leave-info" onClick={() => submit('leave', session)}>Lascia stanza</button>
            <p id="leave-info">«Lascia stanza» chiude definitivamente la partita per entrambi.
              {!storageWarning && ' Per riconnetterti, ricarica questa scheda senza lasciare la stanza.'}</p>
          </header>
          {storageWarning && <p role="alert">Memoria disabilitata. Non ricaricare questa scheda durante la partita.</p>}
          {offline && <p role="status">Connessione interrotta. Riconnessione in corso…</p>}
          {room ? <Match room={room} busy={busy} offline={offline}
            send={action => submit('action', { ...session, version: room.version, action })} />
            : <p role="status">Rientro nella stanza…</p>}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </main>
  );
}

function Match({ room, busy, offline, send }: {
  room: Room;
  busy: boolean;
  offline: boolean;
  send: (action: Action) => void;
}) {
  const disabled = busy || offline;
  const { game, color, version } = room;
  const { choice, legal } = game;
  const [selection, setSelection] = useState<{ version: number; from: Square; to?: Square } | null>(null);
  const selected = !offline && room.connected && selection?.version === version ? selection : null;
  useEffect(() => {
    if (offline || !room.connected) setSelection(null);
  }, [offline, room.connected]);
  const promotion = useRef<HTMLDialogElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const draftFocus = useRef(false);
  const reveal = game.revealUntil > 0;
  const remaining = Math.ceil((game.revealUntil - room.serverNow) / 1000);
  const activeColor = room.connected && !offline && !reveal && !game.result ? game.turn : null;
  const playing = activeColor === color;
  const promoting = playing && !disabled && Boolean(selected?.to);

  useEffect(() => {
    if (promoting) promotion.current?.showModal();
    else promotion.current?.close();
  }, [promoting]);

  useEffect(() => {
    if (!draftFocus.current || disabled) return;
    draftFocus.current = false;
    if (document.activeElement === document.body) {
      board.current?.querySelector<HTMLButtonElement>('.is-legal')?.focus();
    }
  }, [disabled, version]);

  const pieces = new Map<Square, BoardPiece>();
  const censored: Square[] = [];
  let checkSquare: Square | null = null;
  for (const [key, value] of Object.entries(game.board)) {
    const square = key as Square;
    const hidden = value[1] === '?';
    if (hidden) censored.push(square);
    if (game.check && value === game.turn + 'k') checkSquare = square;
    // The placeholder is never rendered or used to calculate moves.
    pieces.set(square, { square, color: value[0] as Color, type: hidden ? 'p' : value[1] as PieceSymbol });
  }

  function click(square: Square) {
    if (!playing || disabled || promoting) return;
    if (choice) {
      if (choice.targets.includes(square)) send({ type: 'pick', square });
      return;
    }
    const move = legal.find(item => item.from === selected?.from && item.to === square);
    if (move) {
      if (move.promotion) setSelection({ version, from: move.from, to: move.to });
      else {
        setSelection(null);
        send({ type: 'move', from: move.from, to: move.to });
      }
    } else {
      setSelection(selected?.from !== square && legal.some(item => item.from === square)
        ? { version, from: square } : null);
    }
  }

  const status = game.result || (offline ? 'In attesa della sincronizzazione…'
    : !room.joined ? 'Condividi il codice con l’altro giocatore.'
    : !room.connected ? 'Avversario disconnesso. In attesa del rientro…'
    : reveal ? remaining > 0 && remaining <= 8 ? `Pausa · ${remaining} s` : 'Pausa in corso…'
    : playing ? choice ? 'Scegli la tua abilità o il bersaglio' : 'Tocca a te'
    : 'Turno dell’avversario');

  return (
    <section className="online-match">
      <div className="online-card online-status">
        <strong>{game.mode === 'standard' ? 'Standard' : 'ScacchiMatti'} · Sei il {side(color)}</strong>
        <MatchClock activeColor={activeColor} clock={game.clock} riggedTurnTimer={game.riggedTurnTimer} />
        <div role="status">
          <strong>{status}</strong>
          {game.check && !game.result && <p>{side(game.turn)} sotto scacco</p>}
          {game.extra > 0 && <p>Mosse extra: {game.extra}</p>}
          {game.notice && <p>{game.notice}</p>}
        </div>
        {playing && choice && <div className="online-choice">
          <strong>{ability(choice.id)?.title}</strong>
          <p>{ability(choice.id)?.description}</p>
          {choice.options?.map(id => (
            <button key={id} className="draft-option" disabled={disabled}
              aria-label={ability(id)?.title} aria-describedby={'description-' + id}
              onClick={event => {
                draftFocus.current = event.detail === 0;
                send({ type: 'draft', id });
              }}>
              <strong>{ability(id)?.title}</strong>
              <span id={'description-' + id}>{ability(id)?.description}</span>
            </button>
          ))}
        </div>}
        {(['w', 'b'] as const).map(player => {
          const current = ability(game.abilities[player]);
          return current && <details key={player} open={reveal}>
            <summary>{side(player)} · {current.title}</summary>
            <p>{current.description}</p>
          </details>;
        })}
      </div>
      <div ref={board} className="online-board">
        <ChessBoard canInteract={false} orientation={color} onSquareClick={click} onMove={() => false}
          onClearSelection={() => setSelection(null)} pieces={pieces} censoredSquares={censored}
          invalidSquare={null} lastMove={null} checkSquare={checkSquare}
          goldenSquares={game.golden} shieldedSquares={game.shielded}
          pendingReinforcementSquares={choice?.id === 'reinforcements' ? choice.selected : []}
          selectedSquare={choice?.id === 'shadow_swap' ? choice.selected[0] ?? null : selected?.from ?? null}
          legalTargets={playing ? choice?.targets ?? legal.filter(item => item.from === selected?.from).map(item => item.to) : []}
        />
      </div>
      <dialog ref={promotion} className="online-promotion" aria-label="Promozione" onCancel={() => setSelection(null)}>
        <h2>Promozione</h2>
        <div className="promotion-options">
          {selected?.to && legal.filter(item => item.from === selected.from && item.to === selected.to && item.promotion)
            .map(move => move.promotion && (
              <button className="promotion-option" key={move.promotion} aria-label={'Promuovi a ' + PIECE_NAMES[move.promotion]}
                onClick={() => {
                  setSelection(null);
                  send({ type: 'move', from: move.from, to: move.to, promotion: move.promotion });
                }}>{PIECE_ICONS[color][move.promotion]}</button>
            ))}
        </div>
        <button className="control-button" onClick={() => setSelection(null)}>Annulla</button>
      </dialog>
    </section>
  );
}
