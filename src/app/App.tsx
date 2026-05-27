import { useState } from 'react';
import { BoardCaptureStrip } from '../features/chess/components/BoardCaptureStrip';
import { BoardHistoryControls } from '../features/chess/components/BoardHistoryControls';
import { ChessBoard } from '../features/chess/components/ChessBoard';
import { DifficultySelector } from '../features/chess/components/DifficultySelector';
import { GameControls } from '../features/chess/components/GameControls';
import { GameMenu } from '../features/chess/components/GameMenu';
import { MatchClock } from '../features/chess/components/MatchClock';
import { MoveHistoryPanel } from '../features/chess/components/MoveHistoryPanel';
import { PromotionDialog } from '../features/chess/components/PromotionDialog';
import { ScacchiMattiPanel } from '../features/chess/components/ScacchiMattiPanel';
import { StatusPanel } from '../features/chess/components/StatusPanel';
import { useChessGame } from '../features/chess/hooks/useChessGame';
import type { GameMode } from '../features/chess/modes/types';

export function App() {
  const [mode, setMode] = useState<GameMode>('standard');
  const game = useChessGame({ mode });
  const [phase, setPhase] = useState<'menu' | 'playing'>('menu');

  function startGame() {
    game.newGame();
    setPhase('playing');
  }

  if (phase === 'menu') {
    return (
      <GameMenu
        difficulty={game.difficulty}
        mode={mode}
        onDifficultyChange={game.setDifficulty}
        onModeChange={setMode}
        onStart={startGame}
      />
    );
  }

  return (
    <>
      <main className="app-shell playing-shell" aria-hidden={game.pendingPromotion ? true : undefined}>
        <section className="board-section" aria-label="Scacchiera">
          <div className="board-stage">
            <div className="board-play-area">
              <MatchClock activeColor={game.turn} clock={game.clock} riggedTurnTimer={game.riggedTurnTimer} />

              <div className="board-column">
                <BoardCaptureStrip
                  color="w"
                  label="Catture avversario"
                  pieces={game.capturedPieces.black}
                  position="top"
                />

                <div className="board-frame">
                  <ChessBoard
                    canInteract={game.canPlayerInteract}
                    censoredSquares={game.censoredSquares}
                    checkSquare={game.checkSquare}
                    goldenSquares={game.upgradedSquares}
                    invalidSquare={game.invalidSquare}
                    lastMove={game.lastMove}
                    legalTargets={game.legalTargets}
                    onClearSelection={game.clearSelection}
                    onMove={game.requestMove}
                    onSquareClick={game.handleSquareClick}
                    orientation={game.orientation}
                    pendingReinforcementSquares={game.pendingReinforcementSquares}
                    pieces={game.pieces}
                    selectedSquare={game.selectedSquare}
                    shieldedSquares={game.scacchiMatti?.shieldedSquares}
                  />
                  <BoardHistoryControls
                    canGoNext={game.canGoToNextPosition}
                    canGoPrevious={game.canGoToPreviousPosition}
                    isViewingHistory={game.isViewingHistory}
                    onGoNext={game.goToNextPosition}
                    onGoPrevious={game.goToPreviousPosition}
                  />
                </div>

                <ScacchiMattiPanel state={game.scacchiMatti} onDraftSelect={game.selectDraftAbility} />

                <BoardCaptureStrip
                  color="b"
                  label="Le tue catture"
                  pieces={game.capturedPieces.white}
                  position="bottom"
                />
              </div>
            </div>
          </div>
        </section>

        <aside className="game-panel" aria-label="Pannello partita">
          <header className="game-header">
            <p className="eyebrow">Partita locale</p>
            <h1>{mode === 'scacchiMatti' ? 'ScacchiMatti' : 'Scacchi'}</h1>
          </header>

          <StatusPanel status={game.status} />

          <DifficultySelector value={game.difficulty} onChange={game.setDifficulty} />

          <GameControls
            canUndo={game.moveHistory.length > 0 && !game.isThinking}
            isThinking={game.isThinking}
            onFlipBoard={game.flipBoard}
            onMenu={() => setPhase('menu')}
            onNewGame={game.newGame}
            onUndo={game.undoLastTurn}
          />

          <MoveHistoryPanel moves={game.moveHistory} />
        </aside>
      </main>

      <PromotionDialog
        pendingPromotion={game.pendingPromotion}
        onCancel={game.cancelPromotion}
        onPromote={game.promotePendingPawn}
      />
    </>
  );
}
