import { randomBytes, timingSafeEqual } from 'node:crypto';

type Color = 'w' | 'b';
type Mode = 'standard' | 'scacchiMatti';
interface Game {
  view(color: Color, now: number): { revealUntil?: number; [key: string]: unknown };
  act(color: Color, action: unknown, now: number): void;
  tick(now: number): boolean;
}
interface Seat {
  token: string;
  seen: number;
}
interface Room {
  game: Game;
  w: Seat;
  b?: Seat;
  version: number;
  updated: number;
  elapsed: number;
  connected: boolean;
}

const HEARTBEAT = 15_000;
const EXPIRY = 30 * 60_000;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export class RequestError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function newSeat(now: number): Seat {
  return { token: randomBytes(32).toString('hex'), seen: now };
}

function authenticate(room: Room, token: unknown): Color {
  if (typeof token === 'string' && /^[0-9a-f]{64}$/.test(token)) {
    const supplied = Buffer.from(token);
    for (const color of ['w', 'b'] as const) {
      const seat = room[color];
      if (seat && timingSafeEqual(Buffer.from(seat.token), supplied)) return color;
    }
  }
  throw new RequestError(403, 'Sessione non valida.');
}

export class Rooms {
  private rooms = new Map<string, Room>();
  private makeGame: (mode: Mode) => Game;

  constructor(makeGame: (mode: Mode) => Game) {
    this.makeGame = makeGame;
  }

  cleanup(now: number) {
    for (const [code, room] of this.rooms) {
      if (now - room.updated >= EXPIRY) this.rooms.delete(code);
    }
  }

  handle(route: string, input: unknown, now = Date.now()) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new RequestError(400, 'Richiesta non valida.');
    }
    const body = input as Record<string, unknown>;
    let code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    let room: Room;
    let color: Color;

    if (route === 'create') {
      const mode = body.mode;
      if (mode !== 'standard' && mode !== 'scacchiMatti') throw new RequestError(400, 'Modalità non valida.');
      if (this.rooms.size >= 256) throw new RequestError(503, 'Troppe stanze attive.');
      do {
        code = Array.from(randomBytes(8), byte => ALPHABET[byte % 32]).join('');
      } while (this.rooms.has(code));
      room = { game: this.makeGame(mode), w: newSeat(now), version: 0, updated: now, elapsed: 0, connected: false };
      color = 'w';
      this.rooms.set(code, room);
    } else {
      const found = this.rooms.get(code);
      if (!found || now - found.updated >= EXPIRY) {
        this.rooms.delete(code);
        throw new RequestError(404, 'Stanza assente o scaduta.');
      }
      room = found;
      if (route === 'join') {
        if (room.b) throw new RequestError(409, 'Stanza già occupata.');
        color = 'b';
        room.b = newSeat(now);
        room.version++;
      } else {
        if (!['state', 'leave', 'action'].includes(route)) throw new RequestError(404, 'Percorso sconosciuto.');
        color = authenticate(room, body.token);
      }
    }

    const seat = room[color]!;
    // Account for the previous heartbeat interval BEFORE refreshing a seat.
    // A silent room advances only up to the first expired heartbeat.
    now = Math.max(now, room.updated);
    if (room.connected && room.b) {
      const cutoff = Math.min(room.w.seen, room.b.seen) + HEARTBEAT;
      room.elapsed += Math.min(now, cutoff) - room.updated;
      if (now >= cutoff) {
        room.connected = false;
        room.version++;
      }
      if (room.game.tick(room.elapsed)) room.version++;
    }
    seat.seen = now;
    room.updated = now;
    if (route === 'leave') {
      this.rooms.delete(code);
      room.connected = false;
    } else if (!room.connected && room.b && now - Math.min(room.w.seen, room.b.seen) < HEARTBEAT) {
      room.connected = true;
      room.version++;
    }
    const connected = room.connected;
    if (route === 'action') {
      if (!connected) throw new RequestError(409, 'Avversario non connesso.');
      if (room.version !== body.version) throw new RequestError(409, 'Posizione aggiornata. Riprova.');
      try {
        room.game.act(color, body.action, room.elapsed);
      } catch {
        throw new RequestError(400, 'Azione non valida.');
      }
      room.version++;
    }
    const game = room.game.view(color, room.elapsed);
    if (game.revealUntil) game.revealUntil = now + Math.max(0, game.revealUntil - room.elapsed);
    return {
      serverNow: now, code, color, connected, joined: !!room.b, version: room.version,
      ...(route === 'create' || route === 'join' ? { token: seat.token } : {}),
      game
    };
  }
}
