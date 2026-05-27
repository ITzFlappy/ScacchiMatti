import type { PieceSymbol } from 'chess.js';
import { PIECE_ICONS } from '../types';

interface BoardCaptureStripProps {
  color: 'w' | 'b';
  label: string;
  pieces: PieceSymbol[];
  position: 'top' | 'bottom';
}

const PIECE_VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0
};

export function BoardCaptureStrip({ color, label, pieces, position }: BoardCaptureStripProps) {
  const score = pieces.reduce((total, piece) => total + PIECE_VALUE[piece], 0);

  return (
    <section className={`captured-strip captured-strip-${position}`} aria-label={label}>
      <div>
        <span className="captured-label">{label}</span>
        <strong className="captured-score">+{score}</strong>
      </div>
      <span className={pieces.length === 0 ? 'captured-icons captured-strip-empty' : 'captured-icons'}>
        {pieces.length === 0
          ? 'Nessuna cattura'
          : pieces.map((piece, index) => (
              <span className="captured-piece-icon" aria-hidden="true" key={`${piece}-${index}`}>
                {PIECE_ICONS[color][piece]}
              </span>
            ))}
      </span>
    </section>
  );
}
