// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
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
    expect(game.act).toHaveBeenCalledWith('b', request.action, 3);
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
    expect(rooms.handle('leave', black, 2)).toMatchObject({ connected: false, joined: true });
    expect(() => join()).toThrow(/occupata/);
    expect(rooms.handle('state', black, 3).connected).toBe(true);
    expect(rooms.handle('state', white, 16_000).connected).toBe(false);
    expect(rooms.handle('state', black, 16_001).connected).toBe(true);
    rooms.cleanup(2_000_000);
    expect(() => rooms.handle('state', white, 2_000_001)).toThrow(/scaduta/);
  });
});
