import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction
} from 'react';
import { Chess, SQUARES, type Color, type PieceSymbol, type Square } from 'chess.js';
import { chooseAiMove } from '../ai/chessEngine';
import type { GameMode } from '../modes/types';
import { getAbilityDefinition } from '../modes/scacchiMatti/abilityRegistry';
import {
  createAbilityCycle,
  createInitialAbilityState,
  getTurnsUntilNextRoll,
  rollDraftOptions,
  shouldRollAbilityCycle
} from '../modes/scacchiMatti/abilityEngine';
import type {
  AbilityChoiceState,
  AbilityCycleState,
  AbilityId,
  ActiveAbility,
  RoyalDiceRoll
} from '../modes/scacchiMatti/scacchiMattiTypes';
import {
  AI_COLOR,
  DEFAULT_DIFFICULTY,
  DIFFICULTY_OPTIONS,
  PLAYER_COLOR,
  type BoardOrientation,
  type CapturedPieces,
  type Difficulty,
  type EngineMove,
  type GameStatus,
  type LastMove,
  type MatchClock,
  type MoveHistory,
  type PendingPromotion,
  type RiggedTurnTimer
} from '../types';
import { findKingSquare, getPieceMap } from '../utils/board';

const AI_DELAY_MS: Record<Difficulty, number> = {
  noob: 320,
  medium: 620,
  pro: 780
};

const RIGGED_TIME_THRESHOLD_SECONDS = 180;
const RIGGED_TIME_PENALTY_SECONDS = 600;
const ROYAL_DICE_ANIMATION_MS = 1500;

interface UseChessGameOptions {
  mode?: GameMode;
}

export function useChessGame({ mode = 'standard' }: UseChessGameOptions = {}) {
  const gameRef = useRef(new Chess());
  const invalidTimerRef = useRef<number | null>(null);
  const diceTimerRef = useRef<number | null>(null);
  const diceRollKeyRef = useRef<string | null>(null);
  const [fen, setFen] = useState(gameRef.current.fen());
  const [positionSnapshots, setPositionSnapshots] = useState<string[]>(() => [gameRef.current.fen()]);
  const [viewedSnapshotIndex, setViewedSnapshotIndex] = useState<number | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>(DEFAULT_DIFFICULTY);
  const [orientation, setOrientation] = useState<BoardOrientation>(PLAYER_COLOR);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [lastMove, setLastMove] = useState<LastMove | null>(null);
  const [invalidSquare, setInvalidSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [isThinking, setIsThinking] = useState(false);
  const [customCapturedPieces, setCustomCapturedPieces] = useState<CapturedPieces>({ white: [], black: [] });
  const [clock, setClock] = useState<MatchClock>({
    elapsed: { w: 0, b: 0 },
    bonus: { w: 0, b: 0 }
  });
  const [abilityState, setAbilityState] = useState<AbilityCycleState | null>(() =>
    mode === 'scacchiMatti' ? createInitialAbilityState() : null
  );
  const [diceExtraTurns, setDiceExtraTurns] = useState<Record<Color, number>>({ w: 0, b: 0 });
  const [turnElapsedSeconds, setTurnElapsedSeconds] = useState(0);
  const turnStartedAtRef = useRef(Date.now());

  const currentSnapshotIndex = positionSnapshots.length - 1;
  const resolvedViewedSnapshotIndex = viewedSnapshotIndex ?? currentSnapshotIndex;
  const isViewingHistory = resolvedViewedSnapshotIndex < currentSnapshotIndex;
  const displayFen = isViewingHistory ? positionSnapshots[resolvedViewedSnapshotIndex] : fen;
  const game = useMemo(() => new Chess(displayFen, { skipValidation: true }), [displayFen]);
  const pieces = useMemo(() => getPieceMap(game), [game]);
  const moveHistory = useMemo(() => gameRef.current.history({ verbose: true }) as MoveHistory, [fen]);
  const isScacchiMatti = mode === 'scacchiMatti';
  const isAbilityRevealActive = isScacchiMatti && Boolean(abilityState?.revealSecondsLeft);
  const isAbilityRevealPending = isScacchiMatti && Boolean(abilityState?.revealDelaySecondsLeft);
  const pendingAbilityChoice = abilityState?.pendingChoice ?? null;
  const activeTurn = gameRef.current.turn();
  const activeTurnAbility = abilityState?.active[activeTurn] ?? null;
  const riggedTurnTimer: RiggedTurnTimer | null =
    activeTurnAbility?.definition.id === 'rigged_time'
      ? {
          color: activeTurn,
          seconds: turnElapsedSeconds,
          penaltyThresholdSeconds: RIGGED_TIME_THRESHOLD_SECONDS,
          penaltySeconds: RIGGED_TIME_PENALTY_SECONDS
        }
      : null;

  const canPlayerInteract =
    !isViewingHistory &&
    !isThinking &&
    !pendingPromotion &&
    !isAbilityRevealActive &&
    !isAbilityRevealPending &&
    !pendingAbilityChoice &&
    !abilityState?.diceRoll &&
    !game.isGameOver() &&
    gameRef.current.turn() === PLAYER_COLOR;

  const abilityChoiceTargets = useMemo(() => {
    if (!pendingAbilityChoice || pendingAbilityChoice.color !== PLAYER_COLOR) {
      return [];
    }

    return getAbilityChoiceTargets(game, pendingAbilityChoice);
  }, [game, pendingAbilityChoice]);

  const pendingReinforcementSquares =
    pendingAbilityChoice?.abilityId === 'reinforcements' ? pendingAbilityChoice.selectedSquares : [];

  const legalTargets = useMemo(() => {
    if (pendingAbilityChoice?.color === PLAYER_COLOR) {
      return abilityChoiceTargets;
    }

    if (!selectedSquare || !canPlayerInteract) {
      return [];
    }

    const selectedPiece = game.get(selectedSquare);

    if (selectedPiece?.color !== PLAYER_COLOR) {
      return [];
    }

    const standardTargets = game.moves({ square: selectedSquare, verbose: true }).map((move) => move.to);

    if (abilityState?.goldenPawns.includes(selectedSquare)) {
      return [...new Set([...standardTargets, ...getGoldenPawnTargets(game, selectedSquare)])];
    }

    return standardTargets;
  }, [abilityChoiceTargets, abilityState?.goldenPawns, canPlayerInteract, game, pendingAbilityChoice, selectedSquare]);

  const censoredSquares = useMemo(() => {
    if (!isScacchiMatti || abilityState?.active.b?.definition.id !== 'black_fog') {
      return [];
    }

    return [...pieces.values()]
      .filter((piece) => piece.color === AI_COLOR)
      .map((piece) => piece.square);
  }, [abilityState?.active.b, isScacchiMatti, pieces]);

  const upgradedSquares = useMemo(() => {
    if (!isScacchiMatti || !abilityState) {
      return abilityState?.goldenPawns ?? [];
    }

    const upgraded = new Set<Square>(abilityState.goldenPawns);

    for (const activeAbility of Object.values(abilityState.active)) {
      if (!activeAbility) {
        continue;
      }

      if (activeAbility.definition.id !== 'hungry_diagonal' && activeAbility.definition.id !== 'siege_line') {
        continue;
      }

      const upgradedPieceType = activeAbility.definition.id === 'hungry_diagonal' ? 'b' : 'r';

      for (const piece of pieces.values()) {
        if (piece.color === activeAbility.color && piece.type === upgradedPieceType) {
          upgraded.add(piece.square);
        }
      }
    }

    return [...upgraded];
  }, [abilityState, isScacchiMatti, pieces]);

  const capturedPieces = useMemo<CapturedPieces>(() => {
    const captured: CapturedPieces = {
      white: [...customCapturedPieces.white],
      black: [...customCapturedPieces.black]
    };

    for (const move of moveHistory) {
      if (!move.captured) {
        continue;
      }

      if (move.color === PLAYER_COLOR) {
        captured.white.push(move.captured);
      } else {
        captured.black.push(move.captured);
      }
    }

    return captured;
  }, [customCapturedPieces, moveHistory]);

  const checkSquare = useMemo(() => {
    if (!game.isCheck()) {
      return null;
    }

    return findKingSquare(game, game.turn());
  }, [game]);

  const status = useMemo<GameStatus>(() => {
    const difficultyLabel =
      DIFFICULTY_OPTIONS.find((option) => option.value === difficulty)?.label ?? 'Media';

    if (game.isCheckmate()) {
      const playerWon = game.turn() === AI_COLOR;

      return {
        tone: playerWon ? 'success' : 'danger',
        label: playerWon ? 'Scacco matto' : 'Hai perso',
        detail: playerWon ? 'Il bianco vince la partita.' : 'Il nero ha chiuso la partita.'
      };
    }

    if (game.isStalemate()) {
      return {
        tone: 'draw',
        label: 'Stallo',
        detail: 'Il giocatore al turno non ha mosse legali.'
      };
    }

    if (game.isDraw()) {
      return {
        tone: 'draw',
        label: 'Patta',
        detail: 'La partita e terminata senza vincitore.'
      };
    }

    if (isThinking) {
      return {
        tone: 'thinking',
        label: 'Sta pensando',
        detail: `Difficolta ${difficultyLabel}.`
      };
    }

    if (game.isCheck()) {
      return {
        tone: 'warning',
        label: 'Scacco',
        detail: game.turn() === PLAYER_COLOR ? 'Il tuo re e sotto attacco.' : 'Il re nero e sotto attacco.'
      };
    }

    return {
      tone: 'ready',
      label: game.turn() === PLAYER_COLOR ? 'Tocca a te' : 'Turno AI',
      detail: `Difficolta ${difficultyLabel} attiva.`
    };
  }, [difficulty, game, isThinking]);

  const recordPositionSnapshot = useCallback((nextFen: string) => {
    setPositionSnapshots((current) => {
      if (current[current.length - 1] === nextFen) {
        return current;
      }

      return [...current, nextFen];
    });
    setViewedSnapshotIndex(null);
  }, []);

  const syncFromGame = useCallback(
    ({ recordSnapshot = true }: { recordSnapshot?: boolean } = {}) => {
    const currentGame = gameRef.current;
    const history = currentGame.history({ verbose: true }) as MoveHistory;
    const latestMove = history[history.length - 1];
    const nextFen = currentGame.fen();

    setFen(nextFen);
    if (recordSnapshot) {
      recordPositionSnapshot(nextFen);
    } else {
      setViewedSnapshotIndex(null);
    }
    setLastMove(latestMove ? { from: latestMove.from, to: latestMove.to } : null);

    if (
      mode === 'scacchiMatti' &&
      latestMove?.color === AI_COLOR &&
      shouldRollAbilityCycle(history.length, abilityState?.cycle ?? 0)
    ) {
      const nextCycle = history.length / 6;
      setAbilityState(createAbilityCycle(nextCycle, Math.floor(history.length / 2)));
    }
    },
    [abilityState?.cycle, mode, recordPositionSnapshot]
  );

  const markInvalidMove = useCallback((square: Square) => {
    setInvalidSquare(square);

    if (invalidTimerRef.current) {
      window.clearTimeout(invalidTimerRef.current);
    }

    invalidTimerRef.current = window.setTimeout(() => {
      setInvalidSquare((currentSquare) => (currentSquare === square ? null : currentSquare));
    }, 260);
  }, []);

  const commitMove = useCallback(
    (move: EngineMove) => {
      try {
        const moverColor = gameRef.current.turn();

        if (isShieldedCapture(gameRef.current, move, abilityState, moverColor)) {
          consumeShield(move.to, setAbilityState);
          markInvalidMove(move.to);
          return false;
        }

        gameRef.current.move(move);
        moveAttachedMarkers(move.from, move.to, setAbilityState);
        if (consumeDiceExtraTurnIfNeeded(gameRef.current, moverColor, diceExtraTurns, setDiceExtraTurns)) {
          diceRollKeyRef.current = createRoyalDiceRollKey(abilityState?.cycle ?? 0, gameRef.current.fen(), moverColor);
        }
        chargeRiggedTimeIfNeeded(moverColor, abilityState, turnStartedAtRef, setClock);
        turnStartedAtRef.current = Date.now();
        setTurnElapsedSeconds(0);
        setSelectedSquare(null);
        setPendingPromotion(null);
        syncFromGame();
        return true;
      } catch {
        markInvalidMove(move.to);
        return false;
      }
    },
    [abilityState, diceExtraTurns, markInvalidMove, syncFromGame]
  );

  const completeAbilityChoice = useCallback((color: Color, notice: string) => {
    setAbilityState((current) => {
      if (!current) {
        return current;
      }

      return {
        ...current,
        active: markAbilityActivated(current.active, color),
        pendingChoice: null,
        notice
      };
    });
  }, []);

  const applyAbilityChoice = useCallback(
    (choice: AbilityChoiceState) => {
      const currentGame = gameRef.current;
      const color = choice.color;
      const abilityId = choice.abilityId;

      if (
        abilityId === 'reinforcements' &&
        choice.selectedSquares.length === 3 &&
        choice.selectedSquares.every((square) => isSafeReinforcementSquare(currentGame, square, color))
      ) {
        for (const square of choice.selectedSquares) {
          if (!currentGame.get(square)) {
            currentGame.put({ type: 'p', color }, square);
          }
        }

        const nextFen = currentGame.fen();
        setFen(nextFen);
        recordPositionSnapshot(nextFen);
        completeAbilityChoice(color, `${formatColorLabel(color)} schiera 3 pedoni di rinforzo.`);
        return true;
      }

      if (abilityId === 'golden_pawn' && choice.selectedSquares.length === 1) {
        const square = choice.selectedSquares[0];
        setAbilityState((current) =>
          current
            ? {
                ...current,
                goldenPawns: [...new Set([...current.goldenPawns, square])],
                active: markAbilityActivated(current.active, color),
                pendingChoice: null,
                notice: `${formatColorLabel(color)} sceglie un pedone dorato.`
              }
            : current
        );
        return true;
      }

      if (abilityId === 'royal_shield' && choice.selectedSquares.length === 1) {
        const square = choice.selectedSquares[0];
        setAbilityState((current) =>
          current
            ? {
                ...current,
                shieldedSquares: [...new Set([...current.shieldedSquares, square])],
                active: markAbilityActivated(current.active, color),
                pendingChoice: null,
                notice: `${formatColorLabel(color)} protegge un pezzo con Scudo Reale.`
              }
            : current
        );
        return true;
      }

      if (abilityId === 'shadow_swap' && choice.selectedSquares.length === 2) {
        const [first, second] = choice.selectedSquares;

        if (swapPiecesIfSafe(currentGame, first, second, color)) {
          const nextFen = currentGame.fen();
          setFen(nextFen);
          recordPositionSnapshot(nextFen);
          completeAbilityChoice(color, `${formatColorLabel(color)} esegue uno Scambio d'Ombra.`);
          return true;
        }
      }

      return false;
    },
    [completeAbilityChoice, recordPositionSnapshot]
  );

  const openAbilityChoice = useCallback((activeAbility: ActiveAbility) => {
    const draftOptions =
      activeAbility.definition.id === 'arcane_draft'
        ? rollDraftOptions(activeAbility.definition.id)
        : undefined;

    setAbilityState((current) =>
      current
        ? {
            ...current,
            pendingChoice: {
              color: activeAbility.color,
              abilityId: activeAbility.definition.id,
              cycle: activeAbility.cycle,
              selectedSquares: [],
              draftOptions
            },
            notice: `${formatColorLabel(activeAbility.color)} deve risolvere ${activeAbility.definition.title}. Bonus scelta +5s.`
          }
        : current
    );
  }, []);

  const selectDraftAbility = useCallback(
    (abilityId: AbilityId) => {
      if (!abilityState?.pendingChoice || abilityState.pendingChoice.abilityId !== 'arcane_draft') {
        return;
      }

      const color = abilityState.pendingChoice.color;
      const definition = getAbilityDefinition(abilityId);

      setAbilityState((current) => {
        if (!current) {
          return current;
        }

        const nextActive = {
          ...current.active,
          [color]: {
            definition,
            color,
            cycle: current.cycle,
            activated: false
          }
        };

        return {
          ...current,
          active: nextActive,
          pendingChoice: definition.requiresChoice
            ? {
                color,
                abilityId,
                cycle: current.cycle,
                selectedSquares: []
              }
            : null,
          notice: definition.requiresChoice
            ? `${formatColorLabel(color)} sceglie ${definition.title}. Bonus scelta +5s.`
            : `${formatColorLabel(color)} sceglie ${definition.title}.`
        };
      });
    },
    [abilityState?.pendingChoice]
  );

  const handleAbilitySquareClick = useCallback(
    (square: Square) => {
      const choice = abilityState?.pendingChoice;

      if (!choice || choice.color !== PLAYER_COLOR || !abilityChoiceTargets.includes(square)) {
        return;
      }

      const nextSelected = toggleChoiceSquare(choice, square);
      const nextChoice = { ...choice, selectedSquares: nextSelected };

      if (shouldResolveChoice(nextChoice)) {
        applyAbilityChoice(nextChoice);
        return;
      }

      setAbilityState((current) => (current ? { ...current, pendingChoice: nextChoice } : current));
    },
    [abilityChoiceTargets, abilityState?.pendingChoice, applyAbilityChoice]
  );

  const requestMove = useCallback(
    (from: Square, to: Square, promotion?: PieceSymbol) => {
      const currentGame = gameRef.current;

      if (
        isThinking ||
        currentGame.isGameOver() ||
        currentGame.turn() !== PLAYER_COLOR ||
        (pendingPromotion && !promotion)
      ) {
        return false;
      }

      const piece = currentGame.get(from);

      if (piece?.color !== PLAYER_COLOR) {
        markInvalidMove(from);
        return false;
      }

      const legalMove = currentGame
        .moves({ square: from, verbose: true })
        .find((move) => move.to === to && (!promotion || move.promotion === promotion));

      if (!legalMove) {
        if (abilityState?.goldenPawns.includes(from) && getGoldenPawnTargets(currentGame, from).includes(to)) {
          const moverColor = currentGame.turn();
          if (isShieldedCapture(currentGame, { from, to }, abilityState, moverColor)) {
            consumeShield(to, setAbilityState);
            markInvalidMove(to);
            return false;
          }
          const capturedPiece = currentGame.get(to);
          moveGoldenPawn(currentGame, from, to);
          if (capturedPiece) {
            setCustomCapturedPieces((current) => ({
              ...current,
              [moverColor === PLAYER_COLOR ? 'white' : 'black']: [
                ...current[moverColor === PLAYER_COLOR ? 'white' : 'black'],
                capturedPiece.type
              ]
            }));
          }
          moveAttachedMarkers(from, to, setAbilityState);
          if (consumeDiceExtraTurnIfNeeded(currentGame, moverColor, diceExtraTurns, setDiceExtraTurns)) {
            diceRollKeyRef.current = createRoyalDiceRollKey(abilityState?.cycle ?? 0, currentGame.fen(), moverColor);
          }
          setSelectedSquare(null);
          setPendingPromotion(null);
          chargeRiggedTimeIfNeeded(moverColor, abilityState, turnStartedAtRef, setClock);
          turnStartedAtRef.current = Date.now();
          setTurnElapsedSeconds(0);
          syncFromGame();
          return true;
        }

        markInvalidMove(to);
        return false;
      }

      if (legalMove.promotion && !promotion) {
        setPendingPromotion({ from, to, color: piece.color });
        return true;
      }

      return commitMove({
        from,
        to,
        promotion: promotion ?? legalMove.promotion
      });
    },
    [abilityState, commitMove, diceExtraTurns, isThinking, markInvalidMove, pendingPromotion, syncFromGame]
  );

  const handleSquareClick = useCallback(
    (square: Square) => {
      const currentGame = gameRef.current;

      if (pendingAbilityChoice?.color === PLAYER_COLOR) {
        handleAbilitySquareClick(square);
        return;
      }

      if (!canPlayerInteract) {
        return;
      }

      const piece = currentGame.get(square);

      if (!selectedSquare) {
        if (piece?.color === PLAYER_COLOR) {
          setSelectedSquare(square);
        }

        return;
      }

      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }

      const isLegalTarget = legalTargets.includes(square);

      if (isLegalTarget) {
        requestMove(selectedSquare, square);
        return;
      }

      if (piece?.color === PLAYER_COLOR) {
        setSelectedSquare(square);
        return;
      }

      setSelectedSquare(null);
      markInvalidMove(square);
    },
    [
      canPlayerInteract,
      handleAbilitySquareClick,
      legalTargets,
      markInvalidMove,
      pendingAbilityChoice,
      requestMove,
      selectedSquare
    ]
  );

  const promotePendingPawn = useCallback(
    (promotion: PieceSymbol) => {
      if (!pendingPromotion) {
        return;
      }

      requestMove(pendingPromotion.from, pendingPromotion.to, promotion);
    },
    [pendingPromotion, requestMove]
  );

  const cancelPromotion = useCallback(() => {
    setPendingPromotion(null);
  }, []);

  const newGame = useCallback(() => {
    if (diceTimerRef.current) {
      window.clearTimeout(diceTimerRef.current);
      diceTimerRef.current = null;
    }
    diceRollKeyRef.current = null;
    gameRef.current = new Chess();
    const initialFen = gameRef.current.fen();
    setFen(initialFen);
    setPositionSnapshots([initialFen]);
    setViewedSnapshotIndex(null);
    setSelectedSquare(null);
    setLastMove(null);
    setInvalidSquare(null);
    setPendingPromotion(null);
    setIsThinking(false);
    setCustomCapturedPieces({ white: [], black: [] });
    setClock({ elapsed: { w: 0, b: 0 }, bonus: { w: 0, b: 0 } });
    setDiceExtraTurns({ w: 0, b: 0 });
    setTurnElapsedSeconds(0);
    turnStartedAtRef.current = Date.now();
    setAbilityState(mode === 'scacchiMatti' ? createInitialAbilityState() : null);
  }, [mode]);

  const undoLastTurn = useCallback(() => {
    const currentGame = gameRef.current;

    if (isThinking || currentGame.history().length === 0) {
      return;
    }

    currentGame.undo();

    if (currentGame.turn() === AI_COLOR && currentGame.history().length > 0) {
      currentGame.undo();
    }

    setSelectedSquare(null);
    setPendingPromotion(null);
    syncFromGame();
  }, [isThinking, syncFromGame]);

  const goToPreviousPosition = useCallback(() => {
    setSelectedSquare(null);
    setViewedSnapshotIndex((current) => Math.max(0, (current ?? currentSnapshotIndex) - 1));
  }, [currentSnapshotIndex]);

  const goToNextPosition = useCallback(() => {
    setSelectedSquare(null);
    setViewedSnapshotIndex((current) => {
      const nextIndex = Math.min(currentSnapshotIndex, (current ?? currentSnapshotIndex) + 1);
      return nextIndex === currentSnapshotIndex ? null : nextIndex;
    });
  }, [currentSnapshotIndex]);

  const flipBoard = useCallback(() => {
    setOrientation((current) => (current === 'w' ? 'b' : 'w'));
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedSquare(null);
  }, []);

  useEffect(() => {
    const currentGame = gameRef.current;

    if (
      currentGame.turn() !== AI_COLOR ||
      currentGame.isGameOver() ||
      pendingPromotion ||
      isAbilityRevealActive ||
      isAbilityRevealPending ||
      pendingAbilityChoice ||
      abilityState?.diceRoll
    ) {
      setIsThinking(false);
      return;
    }

    let cancelled = false;
    setIsThinking(true);

    const timerId = window.setTimeout(() => {
      if (cancelled) {
        return;
      }

      const activeGame = gameRef.current;

      if (activeGame.turn() !== AI_COLOR || activeGame.isGameOver()) {
        setIsThinking(false);
        return;
      }

      const aiMove = chooseAiMove(activeGame.fen(), difficulty);

      if (aiMove) {
        const moverColor = activeGame.turn();
        if (isShieldedCapture(activeGame, aiMove, abilityState, AI_COLOR)) {
          consumeShield(aiMove.to, setAbilityState);
          activeGame.setTurn(PLAYER_COLOR);
          chargeRiggedTimeIfNeeded(moverColor, abilityState, turnStartedAtRef, setClock);
        } else {
          activeGame.move(aiMove);
          moveAttachedMarkers(aiMove.from, aiMove.to, setAbilityState);
          if (consumeDiceExtraTurnIfNeeded(activeGame, moverColor, diceExtraTurns, setDiceExtraTurns)) {
            diceRollKeyRef.current = createRoyalDiceRollKey(abilityState?.cycle ?? 0, activeGame.fen(), moverColor);
          }
          chargeRiggedTimeIfNeeded(moverColor, abilityState, turnStartedAtRef, setClock);
        }
      }

      turnStartedAtRef.current = Date.now();
      setTurnElapsedSeconds(0);
      syncFromGame();
      setIsThinking(false);
    }, AI_DELAY_MS[difficulty]);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [
    abilityState,
    diceExtraTurns,
    difficulty,
    fen,
    isAbilityRevealActive,
    isAbilityRevealPending,
    pendingAbilityChoice,
    pendingPromotion,
    syncFromGame
  ]);

  useEffect(() => {
    setAbilityState(mode === 'scacchiMatti' ? createInitialAbilityState() : null);
  }, [mode]);

  useEffect(() => {
    if (!abilityState?.revealDelaySecondsLeft) {
      return;
    }

    const timerId = window.setTimeout(() => {
      setAbilityState((current) => {
        if (!current) {
          return current;
        }

        const nextDelay = Math.max(0, current.revealDelaySecondsLeft - 1);

        return {
          ...current,
          revealDelaySecondsLeft: nextDelay,
          revealSecondsLeft: nextDelay === 0 ? 5 : current.revealSecondsLeft,
          notice:
            nextDelay === 0
              ? 'Nuove abilita svelate: pausa tattica di 5 secondi.'
              : current.notice
        };
      });
    }, 1000);

    return () => window.clearTimeout(timerId);
  }, [abilityState?.revealDelaySecondsLeft]);

  useEffect(() => {
    if (!abilityState?.revealSecondsLeft) {
      return;
    }

    const timerId = window.setTimeout(() => {
      setAbilityState((current) =>
        current
          ? {
              ...current,
              revealSecondsLeft: Math.max(0, current.revealSecondsLeft - 1),
              notice:
                current.revealSecondsLeft - 1 === 0
                  ? 'Pausa finita: il Bianco ha +5s bonus lettura.'
                  : current.notice
            }
          : current
      );
      if (abilityState.revealSecondsLeft - 1 === 0) {
        setClock((current) => ({
          ...current,
          bonus: { ...current.bonus, w: current.bonus.w + 5 }
        }));
        turnStartedAtRef.current = Date.now();
        setTurnElapsedSeconds(0);
      }
    }, 1000);

    return () => window.clearTimeout(timerId);
  }, [abilityState?.revealSecondsLeft]);

  useEffect(() => {
    if (
      mode !== 'scacchiMatti' ||
      !abilityState ||
      abilityState.revealSecondsLeft > 0 ||
      abilityState.revealDelaySecondsLeft > 0 ||
      abilityState.pendingChoice ||
      abilityState.diceRoll ||
      pendingPromotion ||
      gameRef.current.isGameOver()
    ) {
      return;
    }

    const color = gameRef.current.turn();
    const activeAbility = abilityState.active[color];

    if (!activeAbility || activeAbility.activated) {
      return;
    }

    if (activeAbility.definition.requiresChoice) {
      if (color === PLAYER_COLOR) {
        setClock((current) => ({
          ...current,
          bonus: {
            ...current.bonus,
            [color]: current.bonus[color] + 5
          }
        }));
        openAbilityChoice(activeAbility);
      } else {
        if (activeAbility.definition.id === 'arcane_draft') {
          const [draftedAbilityId] = rollDraftOptions('arcane_draft');
          const definition = getAbilityDefinition(draftedAbilityId);
          setAbilityState((current) =>
            current
              ? {
                  ...current,
                  active: {
                    ...current.active,
                    b: {
                      definition,
                      color: AI_COLOR,
                      cycle: current.cycle,
                      activated: true
                    }
                  },
                  notice: `Nero sceglie ${definition.title} dal Draft Arcano.`
                }
              : current
          );
          return;
        }

        const autoChoice = createAutomaticChoice(gameRef.current, activeAbility);

        if (autoChoice) {
          applyAbilityChoice(autoChoice);
        } else {
          completeAbilityChoice(color, `${formatColorLabel(color)} non ha bersagli validi per ${activeAbility.definition.title}.`);
        }
      }

      return;
    }

    if (!activeAbility.definition.passive) {
      completeAbilityChoice(color, `${activeAbility.definition.title} e pronta per ${formatColorLabel(color)}.`);
    }
  }, [
    abilityState,
    applyAbilityChoice,
    completeAbilityChoice,
    mode,
    openAbilityChoice,
    pendingPromotion
  ]);

  useEffect(() => {
    if (
      mode !== 'scacchiMatti' ||
      !abilityState ||
      abilityState.revealSecondsLeft > 0 ||
      abilityState.revealDelaySecondsLeft > 0 ||
      abilityState.pendingChoice ||
      abilityState.diceRoll ||
      pendingPromotion ||
      gameRef.current.isGameOver()
    ) {
      return;
    }

    const color = gameRef.current.turn();
    const activeAbility = abilityState.active[color];

    if (activeAbility?.definition.id !== 'royal_dice' || diceExtraTurns[color] > 0) {
      return;
    }

    const rollKey = createRoyalDiceRollKey(abilityState.cycle, fen, color);
    if (diceRollKeyRef.current === rollKey) {
      return;
    }
    diceRollKeyRef.current = rollKey;

    const diceRoll = createRoyalDiceRoll(color);
    setAbilityState((current) =>
      current
        ? {
            ...current,
            diceRoll,
            notice: diceRoll.message
          }
        : current
    );

    if (diceTimerRef.current) {
      window.clearTimeout(diceTimerRef.current);
    }

    diceTimerRef.current = window.setTimeout(() => {
      setAbilityState((current) =>
        current
          ? {
              ...current,
              diceRoll: null,
              notice: diceRoll.message
            }
          : current
      );

      if (diceRoll.outcome === 'skip') {
        gameRef.current.setTurn(oppositeColor(color));
        turnStartedAtRef.current = Date.now();
        setTurnElapsedSeconds(0);
        syncFromGame({ recordSnapshot: false });
        return;
      }

      if (diceRoll.outcome === 'extra') {
        setDiceExtraTurns((current) => ({
          ...current,
          [color]: current[color] + diceRoll.difference
        }));
      }
    }, ROYAL_DICE_ANIMATION_MS);

    return undefined;
  }, [abilityState, diceExtraTurns, fen, mode, pendingPromotion, syncFromGame]);

  useEffect(() => {
    if (
      gameRef.current.isGameOver() ||
      pendingPromotion ||
      isAbilityRevealActive ||
      isAbilityRevealPending ||
      abilityState?.diceRoll
    ) {
      return;
    }

    const timerId = window.setInterval(() => {
      const turn = gameRef.current.turn();
      const activeAbility = abilityState?.active[turn];

      if (activeAbility?.definition.id === 'rigged_time') {
        return;
      }

      setClock((current) => {
        if (current.bonus[turn] > 0) {
          return {
            ...current,
            bonus: {
              ...current.bonus,
              [turn]: current.bonus[turn] - 1
            }
          };
        }

        return {
          ...current,
          elapsed: {
            ...current.elapsed,
            [turn]: current.elapsed[turn] + 1
          }
        };
      });
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [abilityState, isAbilityRevealActive, isAbilityRevealPending, pendingPromotion]);

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setTurnElapsedSeconds(Math.floor((Date.now() - turnStartedAtRef.current) / 1000));
    }, 1000);

    setTurnElapsedSeconds(Math.floor((Date.now() - turnStartedAtRef.current) / 1000));

    return () => window.clearInterval(timerId);
  }, [fen]);

  useEffect(() => {
    return () => {
      if (invalidTimerRef.current) {
        window.clearTimeout(invalidTimerRef.current);
      }
      if (diceTimerRef.current) {
        window.clearTimeout(diceTimerRef.current);
      }
    };
  }, []);

  return {
    canPlayerInteract,
    capturedPieces,
    censoredSquares,
    checkSquare,
    clock,
    cancelPromotion,
    canGoToNextPosition: isViewingHistory,
    canGoToPreviousPosition: currentSnapshotIndex > 0 && resolvedViewedSnapshotIndex > 0,
    clearSelection,
    difficulty,
    fen,
    flipBoard,
    goToNextPosition,
    goToPreviousPosition,
    handleSquareClick,
    invalidSquare,
    isViewingHistory,
    isThinking,
    lastMove: isViewingHistory ? null : lastMove,
    legalTargets,
    mode,
    moveHistory,
    newGame,
    orientation,
    pendingPromotion,
    pendingReinforcementSquares,
    pieces,
    promotePendingPawn,
    requestMove,
    riggedTurnTimer,
    selectedSquare,
    setDifficulty,
    scacchiMatti: abilityState
      ? {
          ...abilityState,
          turnsUntilNextRoll: getTurnsUntilNextRoll(moveHistory.length)
        }
      : null,
    selectDraftAbility,
    status,
    turn: gameRef.current.turn(),
    undoLastTurn,
    upgradedSquares
  };
}

function markAbilityActivated(
  active: AbilityCycleState['active'],
  color: Color
): AbilityCycleState['active'] {
  const ability = active[color];

  if (!ability) {
    return active;
  }

  return {
    ...active,
    [color]: {
      ...ability,
      activated: true
    }
  };
}

export function getAbilityChoiceTargets(game: Chess, choice: AbilityChoiceState): Square[] {
  if (choice.abilityId === 'reinforcements') {
    return SQUARES.filter((square) => isSafeReinforcementSquare(game, square, choice.color));
  }

  if (choice.abilityId === 'golden_pawn') {
    return SQUARES.filter((square) => {
      const piece = game.get(square);
      return piece?.color === choice.color && piece.type === 'p';
    });
  }

  if (choice.abilityId === 'royal_shield') {
    return SQUARES.filter((square) => {
      const piece = game.get(square);
      return piece?.color === choice.color && piece.type !== 'k' && piece.type !== 'q';
    });
  }

  if (choice.abilityId === 'shadow_swap') {
    return SQUARES.filter((square) => {
      const piece = game.get(square);
      return piece?.color === choice.color && piece.type !== 'k';
    });
  }

  return [];
}

function isSpawnHalf(square: Square, color: Color): boolean {
  const rank = Number(square[1]);

  return color === 'w' ? rank >= 2 && rank <= 4 : rank >= 5 && rank <= 7;
}

export function isSafeReinforcementSquare(game: Chess, square: Square, color: Color): boolean {
  if (game.get(square) || !isSpawnHalf(square, color)) {
    return false;
  }

  return getPawnAttackSquares(square, color).every((targetSquare) => {
    const targetPiece = game.get(targetSquare);
    return !targetPiece || targetPiece.color === color;
  });
}

function getPawnAttackSquares(square: Square, color: Color): Square[] {
  const direction = color === 'w' ? 1 : -1;
  const rank = Number(square[1]) + direction;
  const attacks: Square[] = [];

  for (const fileOffset of [-1, 1]) {
    const file = square.charCodeAt(0) - 97 + fileOffset;

    if (file >= 0 && file < 8 && rank >= 1 && rank <= 8) {
      attacks.push(`${String.fromCharCode(97 + file)}${rank}` as Square);
    }
  }

  return attacks;
}

function toggleChoiceSquare(choice: AbilityChoiceState, square: Square): Square[] {
  if (choice.selectedSquares.includes(square)) {
    return choice.selectedSquares.filter((selectedSquare) => selectedSquare !== square);
  }

  const limit = choice.abilityId === 'reinforcements' ? 3 : choice.abilityId === 'shadow_swap' ? 2 : 1;
  return [...choice.selectedSquares, square].slice(0, limit);
}

function shouldResolveChoice(choice: AbilityChoiceState): boolean {
  if (choice.abilityId === 'reinforcements') {
    return choice.selectedSquares.length === 3;
  }

  if (choice.abilityId === 'shadow_swap') {
    return choice.selectedSquares.length === 2;
  }

  return choice.selectedSquares.length === 1;
}

function createAutomaticChoice(game: Chess, activeAbility: ActiveAbility): AbilityChoiceState | null {
  if (activeAbility.definition.id === 'arcane_draft') {
    return {
      color: activeAbility.color,
      abilityId: 'arcane_draft',
      cycle: activeAbility.cycle,
      selectedSquares: [],
      draftOptions: rollDraftOptions('arcane_draft')
    };
  }

  const choice: AbilityChoiceState = {
    color: activeAbility.color,
    abilityId: activeAbility.definition.id,
    cycle: activeAbility.cycle,
    selectedSquares: []
  };
  const targets = getAbilityChoiceTargets(game, choice);

  if (activeAbility.definition.id === 'reinforcements') {
    return targets.length >= 3 ? { ...choice, selectedSquares: targets.slice(0, 3) } : null;
  }

  if (activeAbility.definition.id === 'shadow_swap') {
    return targets.length >= 2 ? { ...choice, selectedSquares: targets.slice(0, 2) } : null;
  }

  return targets[0] ? { ...choice, selectedSquares: [targets[0]] } : null;
}

export function swapPiecesIfSafe(game: Chess, first: Square, second: Square, color: Color): boolean {
  const firstPiece = game.get(first);
  const secondPiece = game.get(second);

  if (
    !firstPiece ||
    !secondPiece ||
    firstPiece.color !== color ||
    secondPiece.color !== color ||
    firstPiece.type === 'k' ||
    secondPiece.type === 'k'
  ) {
    return false;
  }

  const draft = new Chess(game.fen(), { skipValidation: true });
  draft.remove(first);
  draft.remove(second);
  draft.put(secondPiece, first);
  draft.put(firstPiece, second);
  draft.setTurn(color);

  if (draft.isCheck()) {
    return false;
  }

  draft.setTurn(oppositeColor(color));
  if (draft.isCheck()) {
    return false;
  }

  if (swappedPiecesAttackOpponentQueen(draft, color, [first, second])) {
    return false;
  }

  game.remove(first);
  game.remove(second);
  game.put(secondPiece, first);
  game.put(firstPiece, second);
  return true;
}

function swappedPiecesAttackOpponentQueen(game: Chess, color: Color, swappedSquares: Square[]): boolean {
  const opponentQueen = game.findPiece({ type: 'q', color: oppositeColor(color) })[0];

  if (!opponentQueen) {
    return false;
  }

  game.setTurn(color);
  return swappedSquares.some((square) =>
    game.moves({ square, verbose: true }).some((move) => move.to === opponentQueen)
  );
}

export function getGoldenPawnTargets(game: Chess, from: Square): Square[] {
  const piece = game.get(from);

  if (!piece || piece.type !== 'p') {
    return [];
  }

  const directions = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1]
  ];
  const targets: Square[] = [];

  for (const [fileStep, rankStep] of directions) {
    let file = from.charCodeAt(0) - 97 + fileStep;
    let rank = Number(from[1]) + rankStep;

    while (file >= 0 && file < 8 && rank >= 1 && rank <= 8) {
      const target = `${String.fromCharCode(97 + file)}${rank}` as Square;
      const targetPiece = game.get(target);

      if (targetPiece?.color === piece.color) {
        break;
      }

      if (targetPiece?.type === 'k') {
        break;
      }

      if (isGoldenMoveSafe(game, from, target, piece.color)) {
        targets.push(target);
      }

      if (targetPiece) {
        break;
      }

      file += fileStep;
      rank += rankStep;
    }
  }

  return targets;
}

function isGoldenMoveSafe(game: Chess, from: Square, to: Square, color: Color): boolean {
  const piece = game.get(from);

  if (!piece) {
    return false;
  }

  const draft = new Chess(game.fen(), { skipValidation: true });
  draft.remove(from);
  draft.remove(to);
  draft.put(getGoldenPawnMovePiece(piece, to), to);
  draft.setTurn(color);

  return !draft.isCheck();
}

export function moveGoldenPawn(game: Chess, from: Square, to: Square): void {
  const piece = game.get(from);

  if (!piece) {
    return;
  }

  game.remove(from);
  game.remove(to);
  game.put(getGoldenPawnMovePiece(piece, to), to);
  game.setTurn(piece.color === 'w' ? 'b' : 'w');
}

function getGoldenPawnMovePiece(piece: { type: PieceSymbol; color: Color }, target: Square) {
  if (piece.type === 'p' && ((piece.color === 'w' && target[1] === '8') || (piece.color === 'b' && target[1] === '1'))) {
    return { type: 'q' as PieceSymbol, color: piece.color };
  }

  return piece;
}

function chargeRiggedTimeIfNeeded(
  color: Color,
  abilityState: AbilityCycleState | null,
  turnStartedAtRef: MutableRefObject<number>,
  setClock: Dispatch<SetStateAction<MatchClock>>
) {
  if (abilityState?.active[color]?.definition.id !== 'rigged_time') {
    return;
  }

  const realSeconds = Math.floor((Date.now() - turnStartedAtRef.current) / 1000);
  const chargedSeconds = realSeconds >= RIGGED_TIME_THRESHOLD_SECONDS ? RIGGED_TIME_PENALTY_SECONDS : 1;

  setClock((current) => ({
    ...current,
    elapsed: {
      ...current.elapsed,
      [color]: current.elapsed[color] + chargedSeconds
    }
  }));
}

function isShieldedCapture(
  game: Chess,
  move: EngineMove,
  abilityState: AbilityCycleState | null,
  moverColor: Color
): boolean {
  if (!abilityState?.shieldedSquares.includes(move.to)) {
    return false;
  }

  const target = game.get(move.to);
  return Boolean(target && target.color !== moverColor);
}

function consumeShield(
  square: Square,
  setAbilityState: Dispatch<SetStateAction<AbilityCycleState | null>>
) {
  setAbilityState((current) =>
    current
      ? {
          ...current,
          shieldedSquares: current.shieldedSquares.filter((shieldedSquare) => shieldedSquare !== square),
          notice: 'Scudo Reale annulla la cattura e si consuma.'
        }
      : current
  );
}

function moveAttachedMarkers(
  from: Square,
  to: Square,
  setAbilityState: Dispatch<SetStateAction<AbilityCycleState | null>>
) {
  setAbilityState((current) =>
    current
      ? {
          ...current,
          shieldedSquares: moveMarkerSquares(current.shieldedSquares, from, to),
          goldenPawns: moveMarkerSquares(current.goldenPawns, from, to)
        }
      : current
  );
}

function moveMarkerSquares(markers: Square[], from: Square, to: Square): Square[] {
  return [...new Set(markers.filter((square) => square !== to).map((square) => (square === from ? to : square)))];
}

function consumeDiceExtraTurnIfNeeded(
  game: Chess,
  color: Color,
  diceExtraTurns: Record<Color, number>,
  setDiceExtraTurns: Dispatch<SetStateAction<Record<Color, number>>>
) {
  if (diceExtraTurns[color] <= 0) {
    return false;
  }

  game.setTurn(color);
  setDiceExtraTurns((current) => ({
    ...current,
    [color]: Math.max(0, current[color] - 1)
  }));
  return true;
}

function createRoyalDiceRollKey(cycle: number, fen: string, color: Color): string {
  return `${cycle}:${fen}:${color}`;
}

function createRoyalDiceRoll(color: Color): RoyalDiceRoll {
  const white = rollDie();
  const black = rollDie();
  const colorRoll = color === 'w' ? white : black;
  const opponentRoll = color === 'w' ? black : white;
  const difference = Math.abs(white - black);

  if (white === black) {
    return {
      id: Date.now(),
      color,
      white,
      black,
      outcome: 'tie',
      difference: 0,
      message: 'Dado Reale: pareggio, il turno resta normale.'
    };
  }

  if (colorRoll > opponentRoll) {
    return {
      id: Date.now(),
      color,
      white,
      black,
      outcome: 'extra',
      difference,
      message: `Dado Reale: ${formatColorLabel(color)} vince e ottiene ${difference} mossa${difference === 1 ? '' : 'e'} extra.`
    };
  }

  return {
    id: Date.now(),
    color,
    white,
    black,
    outcome: 'skip',
    difference,
    message: `Dado Reale: ${formatColorLabel(color)} perde e salta il turno.`
  };
}

function rollDie(): number {
  return Math.floor(Math.random() * 6) + 1;
}

function oppositeColor(color: Color): Color {
  return color === 'w' ? 'b' : 'w';
}

function formatColorLabel(color: Color): string {
  return color === 'w' ? 'Bianco' : 'Nero';
}
