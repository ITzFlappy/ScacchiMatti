import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { buildBoardSquares, getPieceMap, isLightSquare } from './board';

describe('board utilities', () => {
  it('builds board squares from white perspective', () => {
    const squares = buildBoardSquares('w');

    expect(squares[0]).toBe('a8');
    expect(squares[63]).toBe('h1');
  });

  it('builds board squares from black perspective', () => {
    const squares = buildBoardSquares('b');

    expect(squares[0]).toBe('h1');
    expect(squares[63]).toBe('a8');
  });

  it('identifies light and dark squares', () => {
    expect(isLightSquare('a8')).toBe(true);
    expect(isLightSquare('a1')).toBe(false);
  });

  it('maps pieces by square', () => {
    const pieces = getPieceMap(new Chess());

    expect(pieces.get('e1')).toMatchObject({ color: 'w', type: 'k' });
    expect(pieces.get('e8')).toMatchObject({ color: 'b', type: 'k' });
  });
});
