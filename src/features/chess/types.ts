import type { Color, Move, Piece, PieceSymbol, Square } from 'chess.js';

export type Difficulty = 'noob' | 'medium' | 'pro';
export type BoardOrientation = Color;

export interface DifficultyOption {
  value: Difficulty;
  label: string;
  description: string;
}

export interface EngineMove {
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
}

export interface BoardPiece extends Piece {
  square: Square;
}

export interface PendingPromotion {
  from: Square;
  to: Square;
  color: Color;
}

export interface LastMove {
  from: Square;
  to: Square;
}

export interface CapturedPieces {
  white: PieceSymbol[];
  black: PieceSymbol[];
}

export interface MatchClock {
  elapsed: Record<Color, number>;
  bonus: Record<Color, number>;
}

export interface RiggedTurnTimer {
  color: Color;
  seconds: number;
  penaltyThresholdSeconds: number;
  penaltySeconds: number;
}

export interface GameStatus {
  tone: 'ready' | 'thinking' | 'warning' | 'success' | 'danger' | 'draw';
  label: string;
  detail: string;
}

export interface SpecialMove extends EngineMove {
  color: Color;
  after: string;
  san: string;
  captures: PieceSymbol[];
  captureSquares: Square[];
  blockedByShield?: Square;
}

export type MoveHistory = (Move | SpecialMove)[];

export const PLAYER_COLOR: Color = 'w';
export const AI_COLOR: Color = 'b';
export const DEFAULT_DIFFICULTY: Difficulty = 'medium';

export const DIFFICULTY_OPTIONS: DifficultyOption[] = [
  {
    value: 'noob',
    label: 'Noob',
    description: 'Mosse rapide e casuali.'
  },
  {
    value: 'medium',
    label: 'Media',
    description: 'Equilibrata, valuta materiale e posizione.'
  },
  {
    value: 'pro',
    label: 'Pro',
    description: 'Minimax leggero con alpha-beta.'
  }
];

export const PIECE_ICONS: Record<Color, Record<PieceSymbol, string>> = {
  w: {
    k: '♔',
    q: '♕',
    r: '♖',
    b: '♗',
    n: '♘',
    p: '♙'
  },
  b: {
    k: '♚',
    q: '♛',
    r: '♜',
    b: '♝',
    n: '♞',
    p: '♟'
  }
};

export const PIECE_NAMES: Record<PieceSymbol, string> = {
  k: 're',
  q: 'regina',
  r: 'torre',
  b: 'alfiere',
  n: 'cavallo',
  p: 'pedone'
};
