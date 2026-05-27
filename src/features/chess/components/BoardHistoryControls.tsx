import { ChevronLeft, ChevronRight } from 'lucide-react';

interface BoardHistoryControlsProps {
  canGoNext: boolean;
  canGoPrevious: boolean;
  isViewingHistory: boolean;
  onGoNext: () => void;
  onGoPrevious: () => void;
}

export function BoardHistoryControls({
  canGoNext,
  canGoPrevious,
  isViewingHistory,
  onGoNext,
  onGoPrevious
}: BoardHistoryControlsProps) {
  return (
    <div className="board-history-controls" aria-label="Navigazione posizioni">
      <button
        aria-label="Mostra posizione precedente"
        className="history-arrow-button"
        disabled={!canGoPrevious}
        onClick={onGoPrevious}
        type="button"
      >
        <ChevronLeft aria-hidden="true" size={28} />
      </button>
      <span className={isViewingHistory ? 'history-preview-label is-active' : 'history-preview-label'}>
        {isViewingHistory ? 'Storico' : 'Live'}
      </span>
      <button
        aria-label="Mostra posizione successiva"
        className="history-arrow-button"
        disabled={!canGoNext}
        onClick={onGoNext}
        type="button"
      >
        <ChevronRight aria-hidden="true" size={28} />
      </button>
    </div>
  );
}
