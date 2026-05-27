import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import {
  getGoldenPawnTargets,
  isSafeReinforcementSquare,
  moveGoldenPawn,
  swapPiecesIfSafe
} from './useChessGame';

describe('ScacchiMatti rule helpers', () => {
  it('lets a golden pawn move and capture like a queen without capturing the king', () => {
    const game = new Chess('7k/3r4/8/8/q2P4/8/8/4K3 w - - 0 1');

    const targets = getGoldenPawnTargets(game, 'd4');

    expect(targets).toContain('a4');
    expect(targets).toContain('d7');
    expect(targets).not.toContain('h8');
  });

  it('promotes a golden pawn that reaches the final rank to keep the FEN valid', () => {
    const game = new Chess('4k3/8/8/8/P7/8/8/4K3 w - - 0 1');

    moveGoldenPawn(game, 'a4', 'a8');

    expect(game.get('a8')).toMatchObject({ color: 'w', type: 'q' });
    expect(() => new Chess(game.fen())).not.toThrow();
  });

  it('filters reinforcement squares where the spawned pawn could immediately capture', () => {
    const game = new Chess('4k3/8/8/3r4/8/8/8/4K3 w - - 0 1');

    expect(isSafeReinforcementSquare(game, 'e4', 'w')).toBe(false);
    expect(isSafeReinforcementSquare(game, 'a4', 'w')).toBe(true);
  });

  it('allows shadow swap with pawns while keeping own and opponent checks constrained', () => {
    const game = new Chess();

    expect(swapPiecesIfSafe(game, 'e2', 'b1', 'w')).toBe(true);
    expect(game.get('b1')).toMatchObject({ color: 'w', type: 'p' });
    expect(game.get('e2')).toMatchObject({ color: 'w', type: 'n' });
  });

  it('rejects shadow swaps that would create an immediate attack on the enemy queen', () => {
    const game = new Chess('q6k/8/8/8/8/8/P7/R3K3 w Q - 0 1');

    expect(swapPiecesIfSafe(game, 'a1', 'a2', 'w')).toBe(false);
  });
});
