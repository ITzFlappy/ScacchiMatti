import { useLayoutEffect, useRef, useState } from 'react';
import { BoardCaptureStrip } from '../features/chess/components/BoardCaptureStrip';
import { BoardHistoryControls } from '../features/chess/components/BoardHistoryControls';
import { ChessBoard } from '../features/chess/components/ChessBoard';
import { GameControls } from '../features/chess/components/GameControls';
import { GameMenu } from '../features/chess/components/GameMenu';
import { MatchClock } from '../features/chess/components/MatchClock';
import { MoveHistoryPanel } from '../features/chess/components/MoveHistoryPanel';
import { PromotionDialog } from '../features/chess/components/PromotionDialog';
import { RoyalDiceRoll, ScacchiMattiPanel } from '../features/chess/components/ScacchiMattiPanel';
import { StatusPanel } from '../features/chess/components/StatusPanel';
import { useChessGame } from '../features/chess/hooks/useChessGame';
import type { GameMode } from '../features/chess/modes/types';
import { DEFAULT_DIFFICULTY, PLAYER_COLOR, type BoardOrientation, type Difficulty } from '../features/chess/types';

interface GameSettings {
  difficulty: Difficulty;
  orientation: BoardOrientation;
}

export function App() {
  const [mode, setMode] = useState<GameMode>('standard');
  const [phase, setPhase] = useState<'menu' | 'playing'>('menu');
  const [settings, setSettings] = useState<GameSettings>({
    difficulty: DEFAULT_DIFFICULTY,
    orientation: PLAYER_COLOR
  });

  if (phase === 'menu') {
    return (
      <GameMenu
        difficulty={settings.difficulty}
        mode={mode}
        onDifficultyChange={(difficulty) => setSettings({ ...settings, difficulty })}
        onModeChange={setMode}
        onStart={() => setPhase('playing')}
      />
    );
  }

  return (
    <GameSession
      mode={mode}
      initialSettings={settings}
      onMenu={(current) => {
        setSettings(current);
        setPhase('menu');
      }}
    />
  );
}

interface GameSessionProps {
  mode: GameMode;
  initialSettings: GameSettings;
  onMenu: (settings: GameSettings) => void;
}

function GameSession({ mode, initialSettings, onMenu }: GameSessionProps) {
  const game = useChessGame({ mode, initialDifficulty: initialSettings.difficulty });
  const initialized = useRef(false);
  const boardFrame = useRef<HTMLDivElement>(null);
  const focusDraftTarget = useRef(false);
  const pendingChoice = game.scacchiMatti?.pendingChoice;

  useLayoutEffect(() => {
    if (!focusDraftTarget.current) return;
    focusDraftTarget.current = false;
    if (pendingChoice?.color === PLAYER_COLOR && document.activeElement === document.body) {
      boardFrame.current?.querySelector<HTMLButtonElement>('button[data-square].is-legal')?.focus();
    }
  }, [pendingChoice]);

  // Apply preferences once before paint, including under StrictMode's effect replay.
  useLayoutEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    if (game.orientation !== initialSettings.orientation) game.flipBoard();
  }, [game.orientation, game.flipBoard, initialSettings]);

  const perks = game.scacchiMatti;
  const showDice = perks && !game.isGameOver && !game.isViewingHistory &&
    !perks.revealDelaySecondsLeft && !perks.revealSecondsLeft &&
    (game.remainingExtras > 0 || Object.values(perks.active).some(a => a?.definition.id === 'royal_dice'));

  return (
    <>
      <main className="app-shell playing-shell" aria-hidden={game.pendingPromotion ? true : undefined}>
        <section className="board-section" aria-label="Scacchiera">
          <div className="board-stage">
            {showDice && (
              <div className="dice-summary" role="status">
                {perks.diceRoll ? <RoyalDiceRoll roll={perks.diceRoll} /> :
                  game.remainingExtras > 0 ? (
                    <strong>
                      {game.turn === 'w' ? 'Bianco' : 'Nero'} · Mosse extra rimaste: {game.remainingExtras}
                      {game.bonusMove ? ' (inclusa questa)' : ' (dopo questa)'}
                    </strong>
                  ) : (
                    <span>Dado Reale · {Object.values(perks.active).filter(a => a?.definition.id === 'royal_dice')
                      .map(a => a?.color === 'w' ? 'Bianco' : 'Nero').join(' e ')} · Vittoria: 1–5 mosse extra, pari alla differenza dei dadi.</span>
                  )}
              </div>
            )}
            <div className="board-play-area">
              <MatchClock activeColor={game.isGameOver ? null : game.turn} clock={game.clock} riggedTurnTimer={game.riggedTurnTimer} />

              <div className="board-column">
                <BoardCaptureStrip
                  color="w"
                  label="Catture avversario"
                  pieces={game.capturedPieces.black}
                  position="top"
                />

                <div className="board-frame" ref={boardFrame}>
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
                </div>
                <BoardHistoryControls
                  canGoNext={game.canGoToNextPosition}
                  canGoPrevious={game.canGoToPreviousPosition}
                  isViewingHistory={game.isViewingHistory}
                  onGoNext={game.goToNextPosition}
                  onGoPrevious={game.goToPreviousPosition}
                />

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

          <ScacchiMattiPanel
            key={game.scacchiMatti?.cycle}
            state={game.scacchiMatti}
            onDraftSelect={(abilityId, keyboard) => {
              focusDraftTarget.current = keyboard;
              game.selectDraftAbility(abilityId);
            }}
          />

          <div>Difficoltà <strong>{game.difficultyLabel}</strong></div>

          <GameControls
            canUndo={game.moveHistory.length > 0 && !game.isThinking}
            isThinking={game.isThinking}
            onFlipBoard={game.flipBoard}
            onMenu={() => onMenu({ difficulty: game.difficulty, orientation: game.orientation })}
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
