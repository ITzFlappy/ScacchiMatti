// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { OnlineGame } from "./game";
import { SCACCHI_MATTI_ABILITIES } from "../src/features/chess/modes/scacchiMatti/abilityRegistry";
import { Rooms } from './rooms.ts';

function setup() {
  const game = {
    tick: vi.fn(() => false),
    view: (color: string) => ({ color }),
    act: vi.fn()
  };
  const rooms = new Rooms(() => game);
  const white = rooms.handle('create', { mode: 'scacchiMatti' }, 0);
  const join = () => rooms.handle('join', { code: white.code.toLowerCase() }, 1);
  return { rooms, game, white, join };
}

describe('Stanze locali', () => {
  it('assegna due posti distinti e non divulga i token nel polling', () => {
    const { white, rooms, join } = setup();
    expect(white).toMatchObject({ connected: false, joined: false, color: 'w' });
    expect(white.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(() => rooms.handle('action', white, 0)).toThrow(/non connesso/);
    const black = join();
    expect(black).toMatchObject({ connected: true, joined: true, color: 'b', game: { color: 'b' } });
    expect(black.token).not.toEqual(white.token);
    expect(() => join()).toThrow(/occupata/);
    expect(() => rooms.handle('state', { code: white.code, token: '0'.repeat(64) }, 2)).toThrow(/Sessione/);
    const state = rooms.handle('state', { ...white, color: 'b' }, 3);
    expect(state).not.toHaveProperty('token');
    expect(state.game).toEqual({ color: 'w' });
  });

  it('lega le azioni al token e rifiuta replay e versioni superate dal timer', () => {
    const { game, rooms, join } = setup();
    const black = join();
    const request = { ...black, color: 'w', action: { type: 'move' } };
    const response = rooms.handle('action', request, 3);
    expect(game.act).toHaveBeenCalledWith('b', request.action, 2);
    expect(response).not.toHaveProperty('token');
    expect(() => rooms.handle('action', request, 4)).toThrow(/aggiornata/);
    game.tick.mockReturnValueOnce(true);
    expect(() => rooms.handle('action', { ...request, version: response.version }, 5)).toThrow(/aggiornata/);
    expect(game.act).toHaveBeenCalledTimes(1);
  });

  it('non espone eccezioni del motore e conserva la versione se la mossa è illegale', () => {
    const { rooms, game, join } = setup();
    const black = join();
    game.act.mockImplementationOnce(() => { throw new Error('internal detail'); });
    expect(() => rooms.handle('action', black, 3)).toThrow(/^Azione non valida\.$/);
    expect(rooms.handle('state', black, 4).version).toBe(black.version);
  });

  it('mantiene il posto alla disconnessione e dopo il timeout, fino alla scadenza', () => {
    const { rooms, join, white } = setup();
    const black = join();
    expect(rooms.handle('state', black, 2).connected).toBe(true);
    expect(() => join()).toThrow(/occupata/);
    expect(rooms.handle('state', black, 3).connected).toBe(true);
    expect(rooms.handle('state', white, 16_000).connected).toBe(false);
    expect(rooms.handle('state', black, 16_001).connected).toBe(true);
    rooms.cleanup(2_000_000);
    expect(() => rooms.handle('state', white, 2_000_001)).toThrow(/scaduta/);
  });
});

describe('Connected game time', () => {
  it('excludes lobby and gaps even without polling, rejecting pre-gap commands', () => {
    const rooms = new Rooms(mode => new OnlineGame(mode));
    const w = rooms.handle('create', { mode: 'standard' }, 0);
    const b = rooms.handle('join', w, 9000);
    rooms.handle("state", w, 9000);
    expect(b.game.clock).toMatchObject({ elapsed: { w: 0, b: 0 } });
    const action = { type: 'move', from: 'e2', to: 'e4' };
    const stale = { ...w, version: b.version, action };
    expect(rooms.handle('state', w, 90000).game.clock).toMatchObject({ elapsed: { w: 15 } });
    const resumed = rooms.handle('state', b, 95000);
    expect(() => rooms.handle('action', stale, 95001)).toThrow(/aggiornata/);
    const sent = { ...stale, version: resumed.version };
    rooms.handle('action', sent, 96500);
    expect(() => rooms.handle('action', sent, 96500)).toThrow(/aggiornata/);
    expect(rooms.handle('state', b, 99000).game.clock).toMatchObject({ elapsed: { w: 16, b: 2 } });
  });

  it('freezes the reveal during silence and accepts only one simultaneous target selection', () => {
    const rooms = new Rooms(mode => new OnlineGame(mode));
    const w = rooms.handle('create', { mode: 'scacchiMatti' }, 0);
    const b = rooms.handle('join', w, 0);
    const index = SCACCHI_MATTI_ABILITIES.findIndex(item => item.id === 'shadow_swap');
    const random = vi.spyOn(Math, 'random').mockReturnValue((index + 0.5) / SCACCHI_MATTI_ABILITIES.length);
    let version = b.version;
    try {
      for (const [i, lan] of 'a2a4 e7e5 b2b4 h7h6 c2c4 g7g6'.split(' ').entries()) {
        const action = { type: 'move', from: lan.slice(0, 2), to: lan.slice(2) };
        version = rooms.handle('action', { ...(i % 2 ? b : w), version, action }, i === 5 ? 11000 : 0).version;
      }
    } finally { random.mockRestore(); }
    const frozen = rooms.handle('state', b, 25000);
    expect(frozen.game.revealUntil).toBe(29000);
    expect(rooms.handle('state', w, 30000).game.revealUntil).toBe(34000);
    const ready = rooms.handle('state', w, 34000);
    expect(rooms.handle('state', b, 34000).game.choice).toBeNull();
    const pick = { ...w, version: ready.version, action: { type: 'pick', square: 'b1' } };
    expect(rooms.handle('action', pick, 34001).game.choice).toMatchObject({ selected: ['b1'] });
    expect(() => rooms.handle('action', pick, 34001)).toThrow(/aggiornata/);
  });

  it('rejects cross-room reads, actions and cancellation, revokes both seats on leave', () => {
    const { rooms, white, join } = setup();
    const black = join();
    const other = rooms.handle('create', { mode: 'standard' }, 1);
    for (const route of ['leave', 'action', 'state']) {
      expect(() => rooms.handle(route, { ...white, token: other.token }, 2)).toThrow(/Sessione/);
    }
    rooms.handle('leave', black, 3);
    for (const seat of [white, black]) expect(() => rooms.handle('state', seat, 4)).toThrow(/scaduta/);
    expect(rooms.handle('state', other, 4).joined).toBe(false);
  });
});
