import { Chess, type Color, type Move, type Piece, type Square } from 'chess.js';
import type { SpecialMove } from '../../types';
import type { AbilityCycleState } from './scacchiMattiTypes';

const DIAGONALS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const LINES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const QUEEN_DIRECTIONS = [...DIAGONALS, ...LINES];

export function moveMarkerSquares(markers: Square[], from: Square, to: Square, captures: Square[]): Square[] {
  return markers.filter((square) => square !== to && !captures.includes(square))
    .map((square) => square === from ? to : square);
}

// Project only attackers. The live board keeps pawn identity, promotion and undo.
export function attackBoard(game: Chess, golden: Square[], color: Color): Chess {
  let board = game;
  for (const square of golden) {
    const piece = game.get(square);
    if (piece?.type !== 'p' || piece.color !== color) continue;
    if (board === game) board = new Chess(game.fen(), { skipValidation: true });
    board.put({ type: 'q', color }, square);
  }
  return board;
}

export function inCheck(game: Chess, state: AbilityCycleState | null): boolean {
  return attackBoard(game, state?.goldenPawns ?? [], game.turn() === 'w' ? 'b' : 'w').isCheck();
}

export function legalBoardMoves(game: Chess, state: AbilityCycleState | null, square?: Square): Move[] {
  const moves = game.moves({ verbose: true, square });
  const enemy = game.turn() === 'w' ? 'b' : 'w';
  if (!state?.goldenPawns.length) return moves;
  const board = attackBoard(game, state.goldenPawns, enemy);
  if (board === game) return moves;

  // chess.js checks the entire castling path as well as pins and discovered attacks.
  const allowed = new Set(board.moves({ verbose: true, square }).map(move => move.lan));
  return moves.filter(move => {
    if (!move.isEnPassant()) return allowed.has(move.lan);
    // Replacing a double-stepping pawn can clear the projection's en passant field.
    const after = new Chess(move.after, { skipValidation: true });
    const king = after.findPiece({ type: 'k', color: move.color })[0];
    return !attackBoard(after, state.goldenPawns, enemy).isAttacked(king, enemy);
  });
}

export function getAbilityMoves(game: Chess, state: AbilityCycleState | null, source?: Square): SpecialMove[] {
  if (!state) return [];

  const color = game.turn();
  const ability = state.active[color]?.definition.id;
  const doubleCapturePiece = ability === 'hungry_diagonal' ? 'b' : ability === 'siege_line' ? 'r' : null;
  const sources = source ? [source] : [
    ...state.goldenPawns,
    ...(doubleCapturePiece ? game.findPiece({ color, type: doubleCapturePiece }) : [])
  ];

  return sources.flatMap((from) => {
    const piece = game.get(from);
    if (!piece || piece.color !== color) return [];

    if (piece.type === 'p' && state.goldenPawns.includes(from)) {
      const standardTargets = new Set(game.moves({ square: from, verbose: true }).map(({ to }) => to));
      return goldenMoves(game, from, piece, state).filter(({ to }) => !standardTargets.has(to));
    }

    if (piece.type === 'b' && ability === 'hungry_diagonal') {
      return doubleCaptures(game, from, piece, DIAGONALS, state);
    }

    if (piece.type === 'r' && ability === 'siege_line') {
      return doubleCaptures(game, from, piece, LINES, state);
    }

    return [];
  });
}

export function positionStatus(game: Chess, state: AbilityCycleState | null) {
  const check = inCheck(game, state);
  const noMoves = (state?.goldenPawns.length
    ? legalBoardMoves(game, state).length === 0
    : game.isCheckmate() || game.isStalemate()) && getAbilityMoves(game, state).length === 0;
  return {
    check,
    mate: noMoves && check,
    stalemate: noMoves && !check,
    over: noMoves || game.isDrawByFiftyMoves() || game.isInsufficientMaterial() || game.isThreefoldRepetition()
  };
}

export function isAbilityGameOver(game: Chess, state: AbilityCycleState | null): boolean {
  return positionStatus(game, state).over;
}

function goldenMoves(game: Chess, from: Square, piece: Piece, state: AbilityCycleState): SpecialMove[] {
  return QUEEN_DIRECTIONS.flatMap(([fileStep, rankStep]) => {
    const moves: SpecialMove[] = [];
    for (const to of ray(from, fileStep, rankStep)) {
      const target = game.get(to);
      if (target?.color === piece.color || target?.type === 'k') break;
      const move = buildMove(game, from, to, piece, target ? [to] : [], state);
      if (move) moves.push(move);
      if (target) break;
    }
    return moves;
  });
}

function doubleCaptures(
  game: Chess, from: Square, piece: Piece, directions: number[][], state: AbilityCycleState
): SpecialMove[] {
  return directions.flatMap(([fileStep, rankStep]) => {
    const captures: Square[] = [];
    for (const to of ray(from, fileStep, rankStep)) {
      const target = game.get(to);
      if (!target) continue;
      if (target.color === piece.color || target.type === 'k') break;
      captures.push(to);
      if (captures.length === 2) {
        const move = buildMove(game, from, to, piece, captures, state);
        if (!move) return [];

        const blockedByShield = captures.find((square) => state.shieldedSquares.includes(square));
        return [blockedByShield ? { ...move, blockedByShield } : move];
      }
    }
    return [];
  });
}

function* ray(from: Square, fileStep: number, rankStep: number): Generator<Square> {
  let file = from.charCodeAt(0) + fileStep;
  let rank = Number(from[1]) + rankStep;
  while (file >= 97 && file <= 104 && rank >= 1 && rank <= 8) {
    yield `${String.fromCharCode(file)}${rank}` as Square;
    file += fileStep;
    rank += rankStep;
  }
}

function buildMove(game: Chess, from: Square, to: Square, piece: Piece, captureSquares: Square[], state: AbilityCycleState): SpecialMove | null {
  const draft = new Chess(game.fen(), { skipValidation: true });
  const promotion = piece.type === 'p' && to[1] === (piece.color === 'w' ? '8' : '1') ? 'q' : undefined;
  const captures = captureSquares.flatMap((square) => {
    const target = draft.remove(square);
    return target ? [target.type] : [];
  });
  draft.remove(from);
  draft.put({ type: promotion ?? piece.type, color: piece.color }, to);

  // Passing the side to move is only bookkeeping after validating the completed move.
  const king = draft.findPiece({ type: 'k', color: piece.color })[0];
  const opponent: Color = piece.color === 'w' ? 'b' : 'w';
  if (!king || attackBoard(draft, state.goldenPawns, opponent).isAttacked(king, opponent)) return null;
  draft.setTurn(opponent);

  const golden = moveMarkerSquares(state.goldenPawns, from, to, captureSquares);
  const fen = draft.fen().split(' ');
  fen[4] = '0';
  const notation = [from, ...(captureSquares.length ? captureSquares : [to])].join(captureSquares.length ? '×' : '–');
  return {
    from, to, color: piece.color, after: fen.join(' '), captures, captureSquares,
    san: notation + (promotion ? '=Q' : '') + (attackBoard(draft, golden, piece.color).isCheck() ? '+' : '')
  };
}
