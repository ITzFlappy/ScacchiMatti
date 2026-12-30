import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';
import type { Difficulty, EngineMove, SpecialMove } from '../types';
import { attackBoard, getAbilityMoves, legalBoardMoves, moveMarkerSquares } from '../modes/scacchiMatti/specialMoves';
import type { AbilityCycleState } from '../modes/scacchiMatti/scacchiMattiTypes';

const MATERIAL_VALUE: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0
};

const SEARCH_DEPTH: Record<Difficulty, number> = {
  noob: 0,
  medium: 1,
  pro: 2
};

export function chooseAiMove(
  fen: string,
  difficulty: Difficulty,
  specialMoves: SpecialMove[] = [],
  state: AbilityCycleState | null = null
): EngineMove | SpecialMove | null {
  const game = new Chess(fen, { skipValidation: true });
  const legalMoves = [...legalBoardMoves(game, state), ...specialMoves];

  if (legalMoves.length === 0) {
    return null;
  }

  if (difficulty === 'noob') {
    const move = pickRandom(legalMoves);
    return 'captureSquares' in move ? move : toEngineMove(move);
  }

  const depth = SEARCH_DEPTH[difficulty];
  const scoredMoves = legalMoves.map((move) => ({
    move,
    score: scoreMove(game, move, depth, state) + noiseFor(difficulty)
  }));

  const sortedMoves = scoredMoves.sort((a, b) =>
    game.turn() === 'w' ? b.score - a.score : a.score - b.score
  );
  const candidateWindow = difficulty === 'medium' ? sortedMoves.slice(0, 3) : sortedMoves.slice(0, 1);

  const { move } = pickRandom(candidateWindow);
  return 'captureSquares' in move ? move : toEngineMove(move);
}

export function evaluatePosition(game: Chess): number {
  if (game.isCheckmate()) {
    return game.turn() === 'w' ? -100_000 : 100_000;
  }

  if (game.isDraw()) {
    return 0;
  }

  let score = 0;
  const board = game.board();

  for (let row = 0; row < board.length; row += 1) {
    for (let column = 0; column < board[row].length; column += 1) {
      const piece = board[row][column];

      if (!piece) {
        continue;
      }

      const sign = piece.color === 'w' ? 1 : -1;
      const centerDistance = Math.abs(3.5 - row) + Math.abs(3.5 - column);
      const centerBonus = Math.max(0, 7 - centerDistance) * 3;
      const pawnProgress =
        piece.type === 'p' ? (piece.color === 'w' ? 6 - row : row - 1) * 8 : 0;
      const minorBonus = piece.type === 'n' || piece.type === 'b' ? centerBonus : 0;

      score += sign * (MATERIAL_VALUE[piece.type] + pawnProgress + minorBonus);
    }
  }

  return score;
}

function scoreMove(game: Chess, move: Move | SpecialMove, depth: number, state: AbilityCycleState | null): number {
  // A shield prevents the material gain and any check the capture would give.
  if ('blockedByShield' in move && move.blockedByShield) return evaluatePosition(game);
  if (state?.shieldedSquares.length) {
    if ('captureSquares' in move) {
      if (move.captureSquares.some(square => state.shieldedSquares.includes(square))) {
        return evaluatePosition(game);
      }
    } else if (move.captured) {
      const victim = move.isEnPassant() ? `${move.to[0]}${move.from[1]}` as Square : move.to;
      if (state.shieldedSquares.includes(victim)) return evaluatePosition(game);
    }
  }

  // Search the resulting position with queen attacks for the duration of the ability.
  if (state?.goldenPawns.length) {
    const captures = 'captureSquares' in move ? move.captureSquares : [];
    const golden = moveMarkerSquares(state.goldenPawns, move.from, move.to, captures);
    const result = new Chess(move.after, { skipValidation: true });
    const projected = attackBoard(attackBoard(result, golden, 'w'), golden, 'b');
    return scoreResult(projected, depth - 1, state);
  }

  if ('captureSquares' in move) {
    const result = new Chess(move.after, { skipValidation: true });
    return scoreResult(result, depth - 1, state);
  }

  game.move(toEngineMove(move));
  const score = scoreResult(game, depth - 1, state);
  game.undo();

  return score;
}

function scoreResult(game: Chess, depth: number, state: AbilityCycleState | null): number {
  const defense = state?.active[game.turn()]?.definition.id;
  // chess.js can report mate while a bishop or rook can still take two pieces.
  // Only expand these forced replies, even at Medium's evaluation horizon.
  if ((defense === 'hungry_diagonal' || defense === 'siege_line') && game.isCheckmate()) {
    const replies = getAbilityMoves(game, state);
    if (replies.length) {
      const scores = replies.map(reply => evaluatePosition(new Chess(reply.after, { skipValidation: true })));
      return game.turn() === 'w' ? Math.max(...scores) : Math.min(...scores);
    }
  }

  return minimax(game, depth, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY);
}

function minimax(game: Chess, depth: number, alpha: number, beta: number): number {
  if (depth <= 0 || game.isGameOver()) {
    return evaluatePosition(game);
  }

  const moves = orderMoves(game.moves({ verbose: true }));
  const maximizing = game.turn() === 'w';
  let bestScore = maximizing ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;

  for (const move of moves) {
    game.move(toEngineMove(move));
    const score = minimax(game, depth - 1, alpha, beta);
    game.undo();

    if (maximizing) {
      bestScore = Math.max(bestScore, score);
      alpha = Math.max(alpha, score);
    } else {
      bestScore = Math.min(bestScore, score);
      beta = Math.min(beta, score);
    }

    if (beta <= alpha) {
      break;
    }
  }

  return bestScore;
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => movePriority(b) - movePriority(a));
}

function movePriority(move: Move): number {
  const captureValue = move.captured ? MATERIAL_VALUE[move.captured] : 0;
  const promotionValue = move.promotion ? MATERIAL_VALUE[move.promotion] : 0;

  return captureValue + promotionValue + (move.san.includes('+') ? 25 : 0);
}

function toEngineMove(move: Move): EngineMove {
  return {
    from: move.from,
    to: move.to,
    promotion: move.promotion
  };
}

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function noiseFor(difficulty: Difficulty): number {
  if (difficulty === 'medium') {
    return randomBetween(-30, 30);
  }

  if (difficulty === 'pro') {
    return randomBetween(-3, 3);
  }

  return 0;
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}
