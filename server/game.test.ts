// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Color } from 'chess.js';
import { SCACCHI_MATTI_ABILITIES } from '../src/features/chess/modes/scacchiMatti/abilityRegistry';
import type { AbilityId } from '../src/features/chess/modes/scacchiMatti/scacchiMattiTypes';
import { OnlineGame } from './game';

afterEach(() => { vi.restoreAllMocks(); });

function move(game: OnlineGame, color: Color, lan: string, now = 0) {
  game.act(color, { type: 'move', from: lan.slice(0, 2), to: lan.slice(2, 4), promotion: lan[4] }, now);
}

function opening(game: OnlineGame, moves: string) {
  moves.split(' ').forEach((lan, i) => move(game, i % 2 ? 'b' : 'w', lan));
}

function draw(w: AbilityId, b: AbilityId) {
  const random = vi.spyOn(Math, 'random');
  for (const id of [w, b]) {
    const index = SCACCHI_MATTI_ABILITIES.findIndex(item => item.id === id);
    random.mockReturnValueOnce((index + 0.5) / SCACCHI_MATTI_ABILITIES.length);
  }
  return random;
}

function variant(w: AbilityId, b: AbilityId, moves = 'a2a4 e7e5 b2b4 h7h6 c2c4 g7g6') {
  draw(w, b);
  const game = new OnlineGame('scacchiMatti');
  opening(game, moves);
  return game;
}

describe('OnlineGame authority', () => {
  it('accepts only legal own moves and stops on mate without any standard powers', () => {
    const game = new OnlineGame('standard');
    const before = game.view('w', 0);
    expect(before.legal).toHaveLength(20);
    expect(game.view('b', 0).legal).toEqual([]);
    expect(() => move(game, 'b', 'e7e5')).toThrow();
    for (const action of [null, [], { type: 'pick', square: 'a2' }, { type: 'move', from: 'e2', to: 'e5' },
      { type: 'move', from: 'e2', to: 'e4', after: 'forged' }, { type: 'move', from: 'e2', to: 'e4', promotion: 'q' }]) {
      expect(() => game.act('w', action, 0)).toThrow();
    }
    expect(game.view('w', 0)).toEqual(before);
    opening(game, 'a2a3 e7e5 f2f3 a7a6 g2g4 d8h4');
    expect(game.view('w', 0)).toMatchObject({
      result: 'Scacco matto. Vince il Nero.', legal: [], abilities: { w: null, b: null }, revealUntil: 0
    });
    expect(() => move(game, 'w', 'e2e3')).toThrow();
  });

  it('preserves chess.js repetition history and requires an explicit promotion', () => {
    const game = new OnlineGame('standard');
    opening(game, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8');
    expect(game.view('w', 0).result).toMatch(/triplice/);
    const promotion = new OnlineGame('standard');
    opening(promotion, 'a2a4 h7h5 a4a5 h5h4 a5a6 h4h3 a6b7 h3g2');
    expect(() => move(promotion, 'w', 'b7a8')).toThrow();
    move(promotion, 'w', 'b7a8n');
    expect(promotion.view('b', 0).board.a8).toBe('wn');
  });

  it('enforces the 3+5 second reveal and redacts fog for both seats, including move metadata', () => {
    const game = variant('black_fog', 'black_fog');
    expect(game.tick(2999)).toBe(false);
    expect(game.view('w', 0).abilities.w).toBeNull();
    expect(game.tick(3000)).toBe(true);
    expect(game.view('w', 3000)).toMatchObject({ abilities: { b: 'black_fog' }, revealUntil: 8000, legal: [] });
    expect(game.tick(7999)).toBe(false);
    expect(() => move(game, 'w', 'e2e4', 7999)).toThrow();
    expect(game.tick(8000)).toBe(true);
    expect(game.tick(8000)).toBe(false);
    for (const side of ['w', 'b'] as const) {
      const view = game.view(side, 8000);
      const enemy = side === 'w' ? 'b' : 'w';
      expect(Object.values(view.board).filter(code => code.startsWith(enemy))).toEqual(Array(16).fill(enemy + '?'));
      expect(JSON.stringify(view)).not.toMatch(/"(fen|san|after|before|piece|captured)"/);
      expect(view.golden).toEqual([]);
      expect(view.shielded).toEqual([]);
    }
    move(game, 'w', 'a4a5', 8000);
    expect(game.view('b', 8000).board.a5).toBe('w?');
  });

  it('keeps draft options private and only accepts an offered ability', () => {
    const game = variant('arcane_draft', 'rigged_time');
    game.tick(8000);
    const options = game.view('w', 8000).choice!.options!;
    expect(new Set(options).size).toBe(2);
    expect(game.view('b', 8000).choice).toBeNull();
    expect(() => game.act('w', { type: 'draft', id: 'arcane_draft' }, 8000)).toThrow();
    expect(() => move(game, 'w', 'a4a5', 8000)).toThrow();
    game.act('w', { type: 'draft', id: options[0] }, 8000);
    expect(game.view('b', 8000).abilities.w).toBe(options[0]);
  });

  it('places exactly three safe reinforcements and lets the black player swap two pieces', () => {
    const game = variant('reinforcements', 'shadow_swap');
    game.tick(8000);
    const pick = (color: Color, square: string) => game.act(color, { type: 'pick', square }, 8000);
    expect(() => pick('w', 'd4')).toThrow(); // would attack e5
    pick('w', 'a2');
    pick('w', 'a2');
    expect(game.view('w', 8000).choice!.selected).toEqual([]);
    for (const sq of ['a2', 'b2', 'c2']) pick('w', sq);
    move(game, 'w', 'e2e4', 8000);
    expect(game.view('b', 8000).board).toMatchObject({ a2: 'wp', b2: 'wp', c2: 'wp' });
    expect(() => pick('b', 'e8')).toThrow();
    pick('b', 'b8');
    pick('b', 'a7');
    move(game, 'b', 'a7b5', 8000);
    expect(game.view('w', 8000).board).toMatchObject({ b5: 'bn', b8: 'bp' });
  });

  it.each(['c4', 'b4'])('consumes a shield on %s without spending the double capture turn', square => {
    const game = variant('royal_shield', 'hungry_diagonal');
    game.tick(8000);
    game.act('w', { type: 'pick', square }, 8000);
    move(game, 'w', 'c4c5', 8000);
    const before = game.view('b', 8000);
    expect(before.golden).toContain('f8');
    move(game, 'b', 'f8b4', 8000);
    expect(game.view('b', 8000)).toMatchObject({ turn: 'b', board: before.board, shielded: [] });
    move(game, 'b', 'f8b4', 8000);
    const after = game.view('w', 8000);
    expect(after.board.b4).toBe('bb');
    expect(after.board.c5).toBeUndefined();
  });

  it('blocks en passant once and retains the right to retry it', () => {
    const game = variant('royal_shield', 'siege_line', 'a2a4 e7e5 b2b4 e5e4 c2c4 h7h6');
    game.tick(8000);
    game.act('w', { type: 'pick', square: 'd2' }, 8000);
    move(game, 'w', 'd2d4', 8000);
    move(game, 'b', 'e4d3', 8000);
    expect(game.view('b', 8000).board.d4).toBe('wp');
    move(game, 'b', 'e4d3', 8000);
    expect(game.view('w', 8000).board.d4).toBeUndefined();
  });

  it('preserves a shield on the rook through castling', () => {
    const game = variant('royal_shield', 'rigged_time', 'e2e4 a7a6 g1f3 b7b6 f1c4 h7h6');
    game.tick(8000);
    game.act('w', { type: 'pick', square: 'h1' }, 8000);
    move(game, 'w', 'e1g1', 8000);
    expect(game.view('b', 8000)).toMatchObject({ board: { f1: 'wr', g1: 'wk' }, shielded: ['f1'] });
  });

  it('lets the king retry its only legal escape against a protected bishop', () => {
    const game = variant('royal_shield', 'rigged_time', 'e2e4 a7a6 f1c4 b7b6 a2a3 h7h6');
    game.tick(8000);
    game.act('w', { type: 'pick', square: 'c4' }, 8000);
    move(game, 'w', 'c4f7', 8000);
    move(game, 'b', 'e8f7', 8000);
    expect(game.view('b', 8000)).toMatchObject({
      check: true, result: null, turn: 'b', legal: [{ from: 'e8', to: 'f7' }], shielded: []
    });
    move(game, 'b', 'e8f7', 8000);
    expect(game.view('w', 8000).board.f7).toBe('bk');
  });

  it('keeps both targets of a shielded siege until a second attempt', () => {
    const game = variant('siege_line', 'royal_shield', 'a2a4 b7b5 a4b5 a7a5 h2h3 h7h6');
    game.tick(8000);
    move(game, 'w', 'h3h4', 8000);
    game.act('b', { type: 'pick', square: 'a8' }, 8000);
    move(game, 'b', 'g7g6', 8000);
    move(game, 'w', 'a1a8', 8000);
    expect(game.view('w', 8000).board).toMatchObject({ a1: 'wr', a5: 'bp', a8: 'br' });
    move(game, 'w', 'a1a8', 8000);
    const board = game.view('b', 8000).board;
    expect(board.a5).toBeUndefined();
    expect(board.a8).toBe('wr');
  });

  it('finishes on the third black move before the first reveal', () => {
    const game = variant('royal_dice', 'rigged_time', 'a2a3 e7e5 f2f3 a7a6 g2g4 d8h4');
    expect(game.view('w', 0)).toMatchObject({ result: 'Scacco matto. Vince il Nero.', revealUntil: 0 });
    expect(game.tick(8000)).toBe(false);
  });

  it('skips a safe lost roll and rolls again on the next ordinary turn', () => {
    const game = variant('royal_dice', 'rigged_time');
    vi.mocked(Math.random).mockReturnValueOnce(0).mockReturnValueOnce(0.7).mockReturnValue(0.25);
    game.tick(8000);
    expect(game.tick(9499)).toBe(false);
    expect(game.tick(9500)).toBe(true);
    move(game, 'b', 'a7a6', 9500);
    expect(game.view('w', 9500)).toMatchObject({ turn: 'w', revealUntil: 11000, extra: 0 });
    game.tick(11000);
    move(game, 'w', 'a4a5', 11000);
  });

  it.each([179999, 180000])('reports the established time charge after %d ms of thinking', elapsed => {
    const game = variant('rigged_time', 'royal_shield');
    game.tick(8000);
    move(game, 'w', 'a4a5', 8000 + elapsed);
    expect(game.view('b', 8000 + elapsed).notice).toContain(elapsed < 180000 ? '1 secondo' : '10 minuti');
  });

  it('keeps a legal reply available after losing a roll in check', () => {
    const game = variant('royal_dice', 'rigged_time', 'f2f3 e7e5 g2g4 a7a6 d2d3 d8h4');
    vi.mocked(Math.random).mockReturnValueOnce(0).mockReturnValueOnce(0.7);
    game.tick(8000);
    expect(game.view('w', 8000).notice).toContain('Bianco 1, Nero 5');
    game.tick(9500);
    move(game, 'w', 'e1d2', 9500);
  });

  it.each(['royal_dice', 'golden_pawn'] as const)('carries bonus turns into %s without rerolling', next => {
    const game = variant('rigged_time', 'royal_dice', 'a2a4 e7e5 b2b4 a7a6 d2d4 b7b6');
    game.tick(8000);
    vi.mocked(Math.random).mockReturnValueOnce(0).mockReturnValueOnce(next === 'royal_dice' ? 0.55 : 0.7);
    move(game, 'w', 'f2f3', 8000);
    expect(game.view('b', 8000)).toMatchObject({ extra: 0, revealUntil: 9500, legal: [] });
    game.tick(9500);
    draw('rigged_time', next);
    for (const lan of ['h7h6', 'g7g6', 'h6h5']) move(game, 'b', lan, 9500);
    expect(game.view('b', 9500).revealUntil).toBe(17500);
    game.tick(17500);
    const golden = next === 'golden_pawn';
    expect(game.view('b', 17500)).toMatchObject({ revealUntil: 0, extra: golden ? 2 : 1, turn: 'b' });
    if (golden) game.act('b', { type: 'pick', square: 'c7' }, 17500);
    move(game, 'b', golden ? 'c7c3' : 'd7d6', 17500);
    expect(game.view('w', 17500)).toMatchObject({ turn: 'w', check: golden, extra: 0 });
    if (golden) move(game, 'w', 'b1c3', 17500);
  });
});
