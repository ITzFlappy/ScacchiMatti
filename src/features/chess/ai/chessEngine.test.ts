import { afterEach, describe, expect, it, vi } from 'vitest';
import { Chess } from 'chess.js';
import { chooseAiMove, evaluatePosition } from './chessEngine';
import { createInitialAbilityState } from '../modes/scacchiMatti/abilityEngine';
import { getAbilityDefinition } from '../modes/scacchiMatti/abilityRegistry';
import { getAbilityMoves, positionStatus } from '../modes/scacchiMatti/specialMoves';
import type { Difficulty } from '../types';

const DIFFICULTIES: Difficulty[] = ['noob', 'medium', 'pro'];

describe('chessEngine', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(DIFFICULTIES)('returns a legal move for %s difficulty', (difficulty) => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const game = new Chess();
    game.move('e4');

    const move = chooseAiMove(game.fen(), difficulty);

    expect(move).not.toBeNull();
    expect(() => game.move(move!)).not.toThrow();
    expect(game.history()).toHaveLength(2);
  });

  it.each(['medium', 'pro'] as const)('recognizes the only double-capture defense on %s', (difficulty) => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const fen = 'r6r/8/4B3/8/1np5/8/P1k5/K6B b - - 0 1';
    const state = createInitialAbilityState();
    state.active.w = {
      definition: getAbilityDefinition('hungry_diagonal'), color: 'w', cycle: 1, activated: true
    };
    const game = new Chess(fen);
    game.move('Rxa2');
    expect(game.isCheckmate()).toBe(true);
    expect(getAbilityMoves(game, state)).toMatchObject([{ from: 'e6', captureSquares: ['c4', 'a2'] }]);
    expect(positionStatus(game, state).mate).toBe(false);
    game.undo();
    game.move('Rxh1');
    expect(positionStatus(game, state).mate).toBe(true);

    expect(chooseAiMove(fen, difficulty, [], state)).toMatchObject({ from: 'h8', to: 'h1' });
  });

  it('recognizes a rook defense and chooses a mating promotion on Pro', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const fen = 'r6r/8/8/8/8/1bk5/P1p1R3/K6B b - - 0 1';
    const state = createInitialAbilityState();
    state.active.w = {
      definition: getAbilityDefinition('siege_line'), color: 'w', cycle: 1, activated: true
    };
    const game = new Chess(fen);
    game.move('Rxa2');
    expect(game.isCheckmate()).toBe(true);
    expect(getAbilityMoves(game, state)).toMatchObject([{ from: 'e2', captureSquares: ['c2', 'a2'] }]);
    game.undo();
    const chosen = chooseAiMove(fen, 'pro', [], state);
    expect(chosen).toMatchObject({ from: 'c2', to: 'c1' });
    game.move(chosen!);
    expect(positionStatus(game, state).mate).toBe(true);
  });

  it('prefers a real mate over a shielded capture that only looks like mate', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const fen = 'r6r/8/8/8/8/1b6/P1k5/K6B b - - 0 1';
    const state = createInitialAbilityState();
    state.shieldedSquares = ['a2'];

    expect(chooseAiMove(fen, 'pro', [], state)).toMatchObject({ from: 'h8', to: 'h1' });
  });

  it('checks the victim on d4 when scoring en passant to d3', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const fen = '7k/8/5n2/8/3Pp1P1/8/8/K7 b - d3 0 1';
    const state = createInitialAbilityState();
    expect(chooseAiMove(fen, 'pro', [], state)).toMatchObject({ from: 'e4', to: 'd3' });

    state.shieldedSquares = ['d4'];
    expect(chooseAiMove(fen, 'pro', [], state)).toMatchObject({ from: 'f6', to: 'g4' });
  });

  it('evaluates the initial position as balanced', () => {
    expect(evaluatePosition(new Chess())).toBe(0);
  });

  it('gives a clear advantage to a side with an extra queen', () => {
    const game = new Chess('4k3/8/8/8/8/8/Q7/4K3 w - - 0 1');

    expect(evaluatePosition(game)).toBeGreaterThan(850);
  });
});
