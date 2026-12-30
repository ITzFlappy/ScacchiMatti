import { Chess, type Square } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { chooseAiMove } from '../ai/chessEngine';
import { createInitialAbilityState } from '../modes/scacchiMatti/abilityEngine';
import { getAbilityDefinition } from '../modes/scacchiMatti/abilityRegistry';
import type { AbilityId } from '../modes/scacchiMatti/scacchiMattiTypes';
import { getAbilityMoves, isAbilityGameOver, legalBoardMoves, moveMarkerSquares, positionStatus } from '../modes/scacchiMatti/specialMoves';
import {
  getAbilityChoiceTargets,
  isSafeReinforcementSquare,
  swapPiecesIfSafe
} from './useChessGame';

function activeAbility(game: Chess, id: AbilityId) {
  const state = createInitialAbilityState();
  const color = game.turn();
  state.active[color] = { definition: getAbilityDefinition(id), color, cycle: 1, activated: true };
  return state;
}

describe('ScacchiMatti rule helpers', () => {
  it.each([
    ['rnbqkNnr/5pp1/pppp3p/4p3/8/PP6/2PPPPPP/RNBQKB1R w KQkq - 0 7', 'f8', 'a3'],
    ['rnbqkb1r/2pppppp/pp6/8/4P3/PPPP3P/5PP1/RNBQKnNR b KQkq - 0 7', 'f1', 'a6']
  ] as const)('keeps Shadow Swap safe when a piece reaches the promotion rank on %s', (fen, knight, pawn) => {
    const game = new Chess(fen);
    const color = game.turn();
    const choice = { color, abilityId: 'shadow_swap' as const, cycle: 2, selectedSquares: [] };
    expect(getAbilityChoiceTargets(game, choice)).toContain(knight);
    for (const [first, second] of [[knight, pawn], [pawn, knight]] as const) {
      expect(getAbilityChoiceTargets(game, { ...choice, selectedSquares: [first] })).not.toContain(second);
      expect(swapPiecesIfSafe(game, first, second, color)).toBe(false);
      expect(game.fen()).toBe(fen);
    }
  });

  it('keeps pre-move markers intact when a shielded pawn advances and the engine rewinds', () => {
    const game = new Chess();
    const before: Square[] = ['e2'];
    const move = game.move('e4');
    const after = moveMarkerSquares(before, move.from, move.to, []);
    expect(after).toEqual(['e4']);
    game.move('g6');
    game.undo();
    game.undo();
    expect(before).toEqual(['e2']);
    expect(game.get(before[0])).toEqual({ color: 'w', type: 'p' });
    expect(game.get(after[0])).toBeUndefined();
    expect(moveMarkerSquares([], move.from, move.to, [])).toEqual([]);
  });

  it('lets a golden pawn move and capture like a queen without capturing the king', () => {
    const game = new Chess('7k/3r4/8/8/q2P4/8/8/4K3 w - - 0 1');

    const state = activeAbility(game, 'golden_pawn');
    state.goldenPawns = ['d4'];
    const targets = getAbilityMoves(game, state, 'd4').map(({ to }) => to);

    expect(targets).toContain('a4');
    expect(targets).toContain('d7');
    expect(targets).not.toContain('h8');
  });

  it.each(['p', 'n', 'b', 'r', 'q'])('lets a golden pawn capture an unprotected %s on a clear ray', (piece) => {
    const game = new Chess(`7k/8/8/8/3P2${piece}1/8/8/4K3 w - - 0 1`);
    const state = activeAbility(game, 'golden_pawn');
    state.goldenPawns = ['d4'];

    expect(getAbilityMoves(game, state, 'd4')).toContainEqual(expect.objectContaining({
      to: 'g4', captures: [piece]
    }));
  });

  it('promotes a golden pawn that reaches the final rank to keep the FEN valid', () => {
    const game = new Chess('4k3/8/8/8/P7/8/8/4K3 w - - 0 1');

    const state = activeAbility(game, 'golden_pawn');
    state.goldenPawns = ['a4'];
    const move = getAbilityMoves(game, state, 'a4').find(({ to }) => to === 'a8');
    expect(move).toBeDefined();
    const result = new Chess(move!.after);

    expect(result.get('a8')).toMatchObject({ color: 'w', type: 'q' });
    expect(result.turn()).toBe('b');
  });

  it.each([
    ['hungry_diagonal', '5b1k/8/8/2N5/1R6/8/8/7K b - - 0 1', 'f8', 'b4', 'c5'],
    ['siege_line', 'r6k/8/8/N7/8/8/R7/4K3 b - - 0 1', 'a8', 'a2', 'a5']
  ] as const)('lets Pro evaluate and choose %s', (id, fen, from, to, first) => {
    const game = new Chess(fen);
    const abilityMoves = getAbilityMoves(game, activeAbility(game, id));
    const move = chooseAiMove(fen, 'pro', abilityMoves);
    expect(move).toMatchObject({ from, to, captureSquares: [first, to] });
    const result = new Chess(abilityMoves.find((candidate) => candidate.to === to)!.after);
    expect(result.get(first)).toBeUndefined();
    expect(result.get(to)?.color).toBe('b');
    expect(result.turn()).toBe('w');
    expect(game.fen()).toBe(fen);
    expect(chooseAiMove(fen, 'pro')).not.toMatchObject({ from, to });
  });

  it('rejects double captures across an ally or an exposed king', () => {
    const pinned = new Chess('4r2k/8/8/8/8/8/n1n1R3/4K3 w - - 0 1');
    expect(getAbilityMoves(pinned, activeAbility(pinned, 'siege_line'), 'e2')).toEqual([]);

    const blocked = new Chess('r6k/8/8/N7/p7/8/R7/4K3 b - - 0 1');
    const state = activeAbility(blocked, 'siege_line');
    expect(getAbilityMoves(blocked, state, 'a8')).toEqual([]);
  });

  it.each(['d8', 'e8'] as const)('finds a double capture against %s as a shielded escape from check', (shield) => {
    const game = new Chess('1R1rrr2/8/8/8/8/7k/8/4K3 w - - 0 1');
    const state = activeAbility(game, 'siege_line');
    state.shieldedSquares = [shield];

    expect(game.isCheckmate()).toBe(true);
    expect(isAbilityGameOver(game, null)).toBe(true);
    expect(isAbilityGameOver(game, state)).toBe(false);
    const [move] = getAbilityMoves(game, state, 'b8');
    expect(move).toMatchObject({ to: 'e8', captureSquares: ['d8', 'e8'], blockedByShield: shield });
    expect(game.isCheck()).toBe(true);
    expect(new Chess(move.after).isAttacked('e1', 'b')).toBe(false);
    expect(game.get('b8')?.type).toBe('r');
  });

  it('does not score pieces behind a shield as captured for the AI', () => {
    const game = new Chess('r6k/8/8/N7/8/8/B7/4K3 b - - 0 1');
    const state = activeAbility(game, 'siege_line');
    state.shieldedSquares = ['a2'];
    const moves = getAbilityMoves(game, state);
    expect(moves).toContainEqual(expect.objectContaining({ to: 'a2', blockedByShield: 'a2' }));
    expect(chooseAiMove(game.fen(), 'pro', moves)).toMatchObject({ from: 'a8', to: 'a5' });
  });

  it('lets Pro choose a golden pawn capture without converting the pawn off the final rank', () => {
    const game = new Chess('7k/8/8/1p4R1/ppp5/8/8/7K b - - 0 1');
    const state = activeAbility(game, 'golden_pawn');
    state.goldenPawns = ['b5'];
    const moves = getAbilityMoves(game, state);
    expect(chooseAiMove(game.fen(), 'pro', moves)).toMatchObject({ from: 'b5', to: 'g5', captures: ['r'] });
    expect(new Chess(moves.find(({ to }) => to === 'g5')!.after).get('g5')).toEqual({ type: 'p', color: 'b' });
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

  it('rejects a shadow swap that would attack a second queen after promotion', () => {
    const game = new Chess('q6k/8/8/8/q7/8/P7/R3K3 w Q - 0 1');
    expect(swapPiecesIfSafe(game, 'a1', 'a2', 'w')).toBe(false);
  });

  it.each([
    ['4k3/n7/4p3/2Q5/4P3/8/8/7K b - - 0 1', 'a7', 'e6', 'e4', 'c5'],
    ['7k/8/8/4p3/2q5/4P3/N7/4K3 w - - 0 1', 'a2', 'e3', 'e5', 'c4']
  ] as const)('allows Shadow Swap when a golden pin prevents the queen capture in %s', (fen, from, to, pawn, queen) => {
    const game = new Chess(fen);
    const state = activeAbility(game, 'shadow_swap');
    const color = game.turn();
    const choice = { color, abilityId: 'shadow_swap' as const, cycle: 1, selectedSquares: [from] };

    expect(getAbilityChoiceTargets(game, choice, state)).not.toContain(to);
    expect(swapPiecesIfSafe(game, from, to, color, state)).toBe(false);
    expect(game.fen()).toBe(fen);

    state.goldenPawns = [pawn];
    expect(getAbilityChoiceTargets(game, choice, state)).toContain(to);
    expect(swapPiecesIfSafe(game, from, to, color, state)).toBe(true);
    expect(legalBoardMoves(game, state, to).map(move => move.to)).not.toContain(queen);
    expect(legalBoardMoves(game, null, to).map(move => move.to)).toContain(queen);
  });

  it('lets the black AI capture with the knight from its swapped square', () => {
    const game = new Chess('4k3/8/2n5/8/p7/8/1R6/4K3 b - - 0 1');

    expect(swapPiecesIfSafe(game, 'c6', 'a4', 'b')).toBe(true);
    expect(game.get('c6')).toEqual({ type: 'p', color: 'b' });
    expect(chooseAiMove(game.fen(), 'pro')).toMatchObject({ from: 'a4', to: 'b2' });
  });

  it('offers a safe partner when another knight–pawn pair would give check', () => {
    const game = new Chess('4k3/8/2n5/8/p6p/8/1K6/8 b - - 0 1');
    const originalFen = game.fen();

    expect(getAbilityChoiceTargets(game, {
      color: 'b', abilityId: 'shadow_swap', cycle: 1, selectedSquares: ['c6']
    })).toEqual(['c6', 'h4']);
    expect(swapPiecesIfSafe(game, 'c6', 'a4', 'b')).toBe(false);
    expect(swapPiecesIfSafe(game, 'c6', 'c6', 'b')).toBe(false);
    expect(game.fen()).toBe(originalFen);
    expect(swapPiecesIfSafe(game, 'c6', 'h4', 'b')).toBe(true);
    expect(game.moves({ square: 'h4', verbose: true }).some((move) => move.to === 'f3')).toBe(true);
  });
});

describe('Confirmed rules under check', () => {
  it.each([
    ['rn2k3/8/8/8/P7/8/8/4K3 b - - 0 1', 'a4', 'a8', 'b8'],
    ['4k3/8/8/p7/8/8/8/RN2K3 w - - 0 1', 'a5', 'a1', 'b1']
  ] as const)('rejects Shadow Swap while a golden pawn checks the king in %s', (fen, pawn, rook, knight) => {
    const game = new Chess(fen);
    const state = activeAbility(game, 'shadow_swap');
    state.goldenPawns = [pawn];
    const choice = { color: game.turn(), abilityId: 'shadow_swap' as const, cycle: 1, selectedSquares: [] };

    expect(game.isCheck()).toBe(false);
    expect(positionStatus(game, state).check).toBe(true);
    expect(getAbilityChoiceTargets(game, choice, state)).toEqual([]);
    expect(getAbilityChoiceTargets(game, { ...choice, selectedSquares: [rook] }, state)).not.toContain(knight);
    expect(swapPiecesIfSafe(game, rook, knight, game.turn(), state)).toBe(false);
    expect(game.fen()).toBe(fen);

    state.goldenPawns = [];
    expect(getAbilityChoiceTargets(game, choice, state)).toContain(rook);
    expect(swapPiecesIfSafe(game, rook, knight, game.turn(), state)).toBe(true);
  });

  it('guards h4 from d4 only while golden, and respects intervening pieces', () => {
    const game = new Chess('8/8/8/7k/3P4/8/8/K7 b - - 0 1');
    const state = createInitialAbilityState();
    state.goldenPawns = ['d4'];
    const targets = () => legalBoardMoves(game, state).map(move => move.to);
    expect(targets()).not.toContain('h4');
    expect(legalBoardMoves(game, null).map(move => move.to)).toContain('h4');
    game.put({ type: 'n', color: 'b' }, 'f4');
    expect(targets()).toContain('h4');
    expect(game.get('d4')?.type).toBe('p');
  });

  it('blocks castling through a golden ray and prevents a special move exposing the king', () => {
    const game = new Chess('4k2r/8/8/8/5P2/8/8/K7 b k - 0 1');
    const state = activeAbility(game, 'siege_line');
    state.goldenPawns = ['f4'];
    expect(game.moves()).toContain('O-O');
    expect(legalBoardMoves(game, state).map(move => move.san)).not.toContain('O-O');
    const pinned = new Chess('5k2/8/1P1P1r2/8/5P2/8/8/K7 b - - 0 1');
    expect(getAbilityMoves(pinned, state)).toHaveLength(0);
    state.goldenPawns = [];
    expect(getAbilityMoves(pinned, state)).toHaveLength(1);
  });

  it('detects golden mate and stalemate without changing Standard', () => {
    const game = new Chess('7k/6P1/5K2/8/8/8/8/8 b - - 0 1');
    const state = createInitialAbilityState();
    state.goldenPawns = ['g7'];
    expect(positionStatus(game, state)).toMatchObject({ check: true, mate: true, over: true });
    expect(positionStatus(game, null).over).toBe(false);
    expect(chooseAiMove(game.fen(), 'pro', [], state)).toBeNull();
    const stale = new Chess('7k/5P2/5K2/8/8/8/8/8 b - - 0 1');
    state.goldenPawns = ['f7'];
    expect(positionStatus(stale, state)).toMatchObject({ check: false, stalemate: true, over: true });
  });

  it('keeps Kxe2 available as the only escape against the shielded rook', () => {
    const game = new Chess('k7/8/8/8/8/8/4r3/3RKR2 w - - 0 1');
    const state = createInitialAbilityState();
    state.shieldedSquares = ['e2'];
    expect(positionStatus(game, state)).toMatchObject({ check: true, over: false });
    expect(legalBoardMoves(game, state).map(move => move.san)).toEqual(['Kxe2']);
  });
});
