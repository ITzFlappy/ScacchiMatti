import { afterEach, describe, expect, it, vi } from 'vitest';
import { Chess } from 'chess.js';
import { chooseAiMove, evaluatePosition } from './chessEngine';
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

  it('evaluates the initial position as balanced', () => {
    expect(evaluatePosition(new Chess())).toBe(0);
  });

  it('gives a clear advantage to a side with an extra queen', () => {
    const game = new Chess('4k3/8/8/8/8/8/Q7/4K3 w - - 0 1');

    expect(evaluatePosition(game)).toBeGreaterThan(850);
  });
});
