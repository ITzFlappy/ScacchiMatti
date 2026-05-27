import { Home, RefreshCw, RotateCcw, Undo2 } from 'lucide-react';

interface GameControlsProps {
  canUndo: boolean;
  isThinking: boolean;
  onFlipBoard: () => void;
  onMenu: () => void;
  onNewGame: () => void;
  onUndo: () => void;
}

export function GameControls({
  canUndo,
  isThinking,
  onFlipBoard,
  onMenu,
  onNewGame,
  onUndo
}: GameControlsProps) {
  return (
    <section className="panel-section controls-section" aria-label="Controlli partita">
      <button className="control-button primary" onClick={onNewGame} type="button">
        <RefreshCw aria-hidden="true" size={18} />
        Nuova
      </button>
      <button
        aria-label="Annulla ultimo turno"
        className="control-button"
        disabled={!canUndo}
        onClick={onUndo}
        type="button"
      >
        <Undo2 aria-hidden="true" size={18} />
        Annulla
      </button>
      <button
        aria-label="Ruota scacchiera"
        className="control-button"
        disabled={isThinking}
        onClick={onFlipBoard}
        type="button"
      >
        <RotateCcw aria-hidden="true" size={18} />
        Ruota
      </button>
      <button
        aria-label="Torna al menu"
        className="control-button"
        disabled={isThinking}
        onClick={onMenu}
        type="button"
      >
        <Home aria-hidden="true" size={18} />
        Menu
      </button>
    </section>
  );
}
