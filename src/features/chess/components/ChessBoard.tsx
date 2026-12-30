import { useState, type DragEvent, type KeyboardEvent } from 'react';
import { Shield } from 'lucide-react';
import { SQUARES, type Square } from 'chess.js';
import {
  PIECE_ICONS,
  PIECE_NAMES,
  PLAYER_COLOR,
  type BoardOrientation,
  type BoardPiece,
  type LastMove
} from '../types';
import { buildBoardSquares, isLightSquare } from '../utils/board';

interface ChessBoardProps {
  canInteract: boolean;
  checkSquare: Square | null;
  invalidSquare: Square | null;
  lastMove: LastMove | null;
  legalTargets: Square[];
  censoredSquares?: Square[];
  goldenSquares?: Square[];
  shieldedSquares?: Square[];
  onClearSelection: () => void;
  onMove: (from: Square, to: Square) => boolean;
  onSquareClick: (square: Square) => void;
  orientation: BoardOrientation;
  pendingReinforcementSquares?: Square[];
  pieces: ReadonlyMap<Square, BoardPiece>;
  selectedSquare: Square | null;
}

const DRAG_DATA_TYPE = 'application/x-chess-square';
const ARROW_STEPS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1]
};
const VALID_SQUARES = new Set<Square>(SQUARES);

export function ChessBoard({
  canInteract,
  checkSquare,
  censoredSquares = [],
  goldenSquares = [],
  invalidSquare,
  lastMove,
  legalTargets,
  onClearSelection,
  onMove,
  onSquareClick,
  orientation,
  pendingReinforcementSquares = [],
  pieces,
  selectedSquare,
  shieldedSquares = []
}: ChessBoardProps) {
  const squares = buildBoardSquares(orientation);
  const [focusedSquare, setFocusedSquare] = useState<Square | null>(null);
  const legalTargetSet = new Set(legalTargets);
  const censoredSet = new Set(censoredSquares);
  const goldenSet = new Set(goldenSquares);
  const pendingReinforcementSet = new Set(pendingReinforcementSquares);
  const shieldedSet = new Set(shieldedSquares);

  function handleDragStart(event: DragEvent<HTMLSpanElement>, square: Square, piece?: BoardPiece) {
    if (!canInteract || piece?.color !== PLAYER_COLOR) {
      event.preventDefault();
      return;
    }

    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(DRAG_DATA_TYPE, square);
    event.dataTransfer.setData('text/plain', square);
    onSquareClick(square);
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>, target: Square) {
    event.preventDefault();
    const source = event.dataTransfer.getData(DRAG_DATA_TYPE) || event.dataTransfer.getData('text/plain');

    if (isSquare(source)) {
      onMove(source, target);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, square: Square) {
    const step = ARROW_STEPS[event.key];
    if (step) {
      event.preventDefault();
      const index = squares.indexOf(square);
      const row = Math.floor(index / 8) + step[0];
      const column = (index % 8) + step[1];
      if (row >= 0 && row < 8 && column >= 0 && column < 8) {
        const target = squares[row * 8 + column];
        event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-square="${target}"]`)?.focus();
      }
    }

    if (event.key === 'Escape') {
      onClearSelection();
    }
  }

  return (
    <div className="chess-board" role="group" aria-label="Scacchiera interattiva" aria-description="Usa le frecce per spostarti, Invio o Spazio per scegliere una casella, Escape per deselezionare.">
      {squares.map((square, index) => {
        const piece = pieces.get(square);
        const isSelected = selectedSquare === square;
        const isLegalTarget = legalTargetSet.has(square);
        const isLastMove = lastMove?.from === square || lastMove?.to === square;
        const isCheck = checkSquare === square;
        const isInvalid = invalidSquare === square;
        const isCensored = censoredSet.has(square);
        const isGolden = goldenSet.has(square);
        const isPendingReinforcement = pendingReinforcementSet.has(square);
        const isShielded = shieldedSet.has(square);
        const description = [
          isPendingReinforcement ? 'Seleziona di nuovo la casella per rimuovere il rinforzo' : '',
          isCheck ? 'Re sotto scacco' : '',
          isLastMove ? 'Ultima mossa' : '',
          isShielded ? 'Protetto da Scudo Reale' : ''
        ].filter(Boolean).join('. ');
        const squareTone = isLightSquare(square) ? 'light' : 'dark';
        const showRank = index % 8 === 0;
        const showFile = index >= 56;

        return (
          <button
            aria-description={description || undefined}
            aria-label={isPendingReinforcement
              ? `Casella ${square}, pedone di rinforzo provvisorio`
              : buildSquareLabel(square, piece, isLegalTarget, isCensored, isGolden)}
            aria-pressed={isSelected || isPendingReinforcement ? true : undefined}
            className={[
              'board-square',
              `board-square-${squareTone}`,
              isSelected ? 'is-selected' : '',
              isLegalTarget ? 'is-legal' : '',
              isLastMove ? 'is-last-move' : '',
              isCheck ? 'is-check' : '',
              isPendingReinforcement ? 'is-reinforcement-preview' : '',
              isShielded ? 'is-shielded' : '',
              isInvalid ? 'is-invalid' : ''
            ]
              .filter(Boolean)
              .join(' ')}
            data-square={square}
            key={square}
            onClick={() => onSquareClick(square)}
            onFocus={() => setFocusedSquare(square)}
            tabIndex={square === (focusedSquare ?? squares[0]) ? 0 : -1}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => handleDrop(event, square)}
            onKeyDown={(event) => handleKeyDown(event, square)}
            type="button"
          >
            {showRank ? <span className="coord coord-rank">{square[1]}</span> : null}
            {showFile ? <span className="coord coord-file">{square[0]}</span> : null}
            {isLegalTarget ? <span className={piece ? 'target-ring' : 'target-dot'} aria-hidden="true" /> : null}
            {isPendingReinforcement ? <span className="reinforcement-ghost" aria-hidden="true">♙</span> : null}
            {isLastMove ? <span className="square-last-marker" aria-hidden="true" /> : null}
            {isCheck || isInvalid ? <span className="square-alert" aria-hidden="true">{isCheck ? '!' : '×'}</span> : null}
            {isShielded ? <span className="square-perk square-shield" aria-hidden="true"><Shield size="1em" /></span> : null}
            {isGolden && !isCensored ? <span className="square-perk square-upgrade" aria-hidden="true">★</span> : null}
            {piece ? (
              <span
                className={['piece', `piece-${piece.color}`, isGolden ? 'piece-golden' : '']
                  .filter(Boolean)
                  .join(' ')}
                draggable={canInteract && piece.color === PLAYER_COLOR}
                onDragStart={(event) => handleDragStart(event, square, piece)}
              >
                {isCensored ? '?' : PIECE_ICONS[piece.color][piece.type]}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function isSquare(value: string): value is Square {
  return VALID_SQUARES.has(value as Square);
}

function buildSquareLabel(
  square: Square,
  piece: BoardPiece | undefined,
  isLegalTarget: boolean,
  isCensored: boolean,
  isGolden: boolean
): string {
  const targetText = isLegalTarget ? ', destinazione legale' : '';
  const goldenText = isGolden ? ', pezzo potenziato' : '';

  if (!piece) {
    return `Casella ${square} vuota${targetText}`;
  }

  if (isCensored) {
    return `Casella ${square}, pezzo censurato${goldenText}${targetText}`;
  }

  const color = piece.color === 'w' ? 'bianco' : 'nero';

  return `Casella ${square}, ${PIECE_NAMES[piece.type]} ${color}${goldenText}${targetText}`;
}
