import { Chess, type Color, type Piece, type Square } from 'chess.js';
import type { BoardPiece } from '../types';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const WHITE_RANKS = [8, 7, 6, 5, 4, 3, 2, 1] as const;
const BLACK_RANKS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export function buildBoardSquares(orientation: Color): Square[] {
  const files = orientation === 'w' ? FILES : [...FILES].reverse();
  const ranks = orientation === 'w' ? WHITE_RANKS : BLACK_RANKS;

  return ranks.flatMap((rank) => files.map((file) => `${file}${rank}` as Square));
}

export function getPieceMap(game: Chess): Map<Square, BoardPiece> {
  const pieces = new Map<Square, BoardPiece>();

  for (const row of game.board()) {
    for (const piece of row) {
      if (piece) {
        pieces.set(piece.square, piece);
      }
    }
  }

  return pieces;
}

export function isLightSquare(square: Square): boolean {
  const fileIndex = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rank = Number(square[1]);

  return (fileIndex + rank) % 2 === 0;
}

export function isPromotionAttempt(piece: Piece | undefined, to: Square): boolean {
  if (!piece || piece.type !== 'p') {
    return false;
  }

  const targetRank = Number(to[1]);

  return (piece.color === 'w' && targetRank === 8) || (piece.color === 'b' && targetRank === 1);
}

export function findKingSquare(game: Chess, color: Color): Square | null {
  return game.findPiece({ type: 'k', color })[0] ?? null;
}
