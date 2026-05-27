import { useEffect, useRef, type KeyboardEvent } from 'react';
import type { PieceSymbol } from 'chess.js';
import { PIECE_ICONS, PIECE_NAMES, PLAYER_COLOR, type PendingPromotion } from '../types';

interface PromotionDialogProps {
  pendingPromotion: PendingPromotion | null;
  onCancel: () => void;
  onPromote: (piece: PieceSymbol) => void;
}

const PROMOTION_CHOICES: PieceSymbol[] = ['q', 'r', 'b', 'n'];

export function PromotionDialog({ pendingPromotion, onCancel, onPromote }: PromotionDialogProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!pendingPromotion) {
      return;
    }

    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const firstButton = dialogRef.current?.querySelector<HTMLButtonElement>('button');
    firstButton?.focus();

    return () => {
      previousFocusRef.current?.focus();
    };
  }, [pendingPromotion]);

  if (!pendingPromotion) {
    return null;
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
      return;
    }

    if (event.key !== 'Tab') {
      return;
    }

    const focusableElements = Array.from(
      dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? []
    );
    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];

    if (!firstElement || !lastElement) {
      return;
    }

    if (event.shiftKey && document.activeElement === firstElement) {
      event.preventDefault();
      lastElement.focus();
    }

    if (!event.shiftKey && document.activeElement === lastElement) {
      event.preventDefault();
      firstElement.focus();
    }
  }

  return (
    <div className="dialog-backdrop" role="presentation">
      <div
        aria-labelledby="promotion-title"
        aria-modal="true"
        className="promotion-dialog"
        onKeyDown={handleKeyDown}
        ref={dialogRef}
        role="dialog"
      >
        <h2 id="promotion-title">Promozione</h2>
        <div className="promotion-options">
          {PROMOTION_CHOICES.map((piece) => (
            <button
              aria-label={`Promuovi a ${PIECE_NAMES[piece]}`}
              className="promotion-option"
              key={piece}
              onClick={() => onPromote(piece)}
              type="button"
            >
              {PIECE_ICONS[PLAYER_COLOR][piece]}
            </button>
          ))}
        </div>
        <button className="text-button" onClick={onCancel} type="button">
          Annulla
        </button>
      </div>
    </div>
  );
}
