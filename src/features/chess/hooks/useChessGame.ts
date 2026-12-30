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
  countBlackMoves,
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
import { getAbilityMoves, inCheck, isAbilityGameOver, legalBoardMoves, moveMarkerSquares, positionStatus } from '../modes/scacchiMatti/specialMoves';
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
  type RiggedTurnTimer,
  type SpecialMove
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

interface PositionSnapshot {
  readonly fen: string;
  readonly abilities: AbilityCycleState | null;
}

interface UseChessGameOptions {
  mode?: GameMode;
  isPlaying?: boolean;
  initialDifficulty?: Difficulty;
}

export function useChessGame({
  mode = 'standard',
  isPlaying = true,
  initialDifficulty = DEFAULT_DIFFICULTY
}: UseChessGameOptions = {}) {
  const gameRef = useRef(new Chess());
  const previousSegmentsRef = useRef<{
    game: Chess;
    moves: MoveHistory;
    abilities: AbilityCycleState | null;
    specialMove?: SpecialMove;
  }[]>([]);
  const shieldCancellationsRef = useRef<{ moveCount: number; abilities: AbilityCycleState }[]>([]);
  const invalidTimerRef = useRef<number | null>(null);
  const turnEffectsRef = useRef(new Map<number, {
    dice: Record<Color, number>;
    bonusMove: boolean;
    rollKey: string | null;
    abilities: AbilityCycleState;
  }>());
  const diceTimerRef = useRef<number | null>(null);
  const diceRollKeyRef = useRef<string | null>(null);
  const [fen, setFen] = useState(gameRef.current.fen());
  const [positionSnapshots, setPositionSnapshots] = useState<PositionSnapshot[]>(() => [{ fen, abilities: null }]);
  const [viewedSnapshotIndex, setViewedSnapshotIndex] = useState<number | null>(null);
  const [difficulty] = useState(initialDifficulty);
  const [orientation, setOrientation] = useState<BoardOrientation>(PLAYER_COLOR);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [lastMove, setLastMove] = useState<LastMove | null>(null);
  const [moveHistory, setMoveHistory] = useState<MoveHistory>([]);
  const [invalidSquare, setInvalidSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [isThinking, setIsThinking] = useState(false);
  const [clock, setClock] = useState<MatchClock>({
    elapsed: { w: 0, b: 0 },
    bonus: { w: 0, b: 0 }
  });
  const [abilityState, setAbilityState] = useState<AbilityCycleState | null>(() =>
    mode === 'scacchiMatti' ? createInitialAbilityState() : null
  );
  const [bonusMove, setBonusMove] = useState(false);
  const [diceExtraTurns, setDiceExtraTurns] = useState<Record<Color, number>>({ w: 0, b: 0 });
  const [turnElapsedSeconds, setTurnElapsedSeconds] = useState(0);
  const turnStartedAtRef = useRef(Date.now());
  const clockSessionRef = useRef(0);
  const uncountedTimeRef = useRef<Record<Color, number>>({ w: 0, b: 0 });

  const currentSnapshotIndex = positionSnapshots.length - 1;
  const resolvedViewedSnapshotIndex = viewedSnapshotIndex ?? currentSnapshotIndex;
  const isViewingHistory = resolvedViewedSnapshotIndex < currentSnapshotIndex;
  const historicalPosition = isViewingHistory ? positionSnapshots[resolvedViewedSnapshotIndex] : null;
  const displayFen = historicalPosition?.fen ?? fen;
  const displayAbilities = historicalPosition ? historicalPosition.abilities : abilityState;
  const game = useMemo(() => new Chess(displayFen, { skipValidation: true }), [displayFen]);
  const pieces = useMemo(() => getPieceMap(game), [game]);
  const isScacchiMatti = mode === 'scacchiMatti';
  const isAbilityRevealActive = isScacchiMatti && Boolean(abilityState?.revealSecondsLeft);
  const isAbilityRevealPending = isScacchiMatti && Boolean(abilityState?.revealDelaySecondsLeft);
  const abilitiesActive = !isAbilityRevealPending && !isAbilityRevealActive;
  const pendingAbilityChoice = abilityState?.pendingChoice ?? null;
  const activeTurn = gameRef.current.turn();
  const activeTurnAbility = abilityState?.active[activeTurn] ?? null;
  const liveGame = gameRef.current;
  const { over: isGameOver, mate, stalemate, check } = positionStatus(liveGame, abilityState);
  const riggedTurnTimer: RiggedTurnTimer | null =
    !isGameOver && abilitiesActive && activeTurnAbility?.definition.id === 'rigged_time'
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
    !isGameOver &&
    gameRef.current.turn() === PLAYER_COLOR;

  const abilityChoiceTargets = useMemo(() => {
    if (isViewingHistory || !pendingAbilityChoice || pendingAbilityChoice.color !== PLAYER_COLOR) {
      return [];
    }

    return getAbilityChoiceTargets(game, pendingAbilityChoice, abilityState);
  }, [abilityState, game, isViewingHistory, pendingAbilityChoice]);

  const pendingReinforcementSquares =
    !isViewingHistory && pendingAbilityChoice?.abilityId === 'reinforcements' ? pendingAbilityChoice.selectedSquares : [];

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

    const standardTargets = legalBoardMoves(game, abilityState, selectedSquare).map((move) => move.to);

    return [...standardTargets, ...getAbilityMoves(game, abilityState, selectedSquare).map(({ to }) => to)];
  }, [abilityChoiceTargets, abilityState, canPlayerInteract, game, pendingAbilityChoice, selectedSquare]);

  const censoredSquares = useMemo(() => {
    if (!abilitiesActive || !isScacchiMatti || abilityState?.active.b?.definition.id !== 'black_fog') {
      return [];
    }

    return [...pieces.values()]
      .filter((piece) => piece.color === AI_COLOR)
      .map((piece) => piece.square);
  }, [abilitiesActive, abilityState?.active.b, isScacchiMatti, pieces]);

  const upgradedSquares = useMemo(() => {
    if ((!isViewingHistory && !abilitiesActive) || !isScacchiMatti || !displayAbilities) {
      return [];
    }

    const upgraded = new Set<Square>(displayAbilities.goldenPawns);

    for (const activeAbility of Object.values(displayAbilities.active)) {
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
  }, [abilitiesActive, displayAbilities, isScacchiMatti, isViewingHistory, pieces]);

  const capturedPieces = useMemo<CapturedPieces>(() => {
    const captured: CapturedPieces = { white: [], black: [] };

    for (const move of moveHistory) {
      const pieces = 'captureSquares' in move ? move.captures : move.captured ? [move.captured] : [];
      captured[move.color === PLAYER_COLOR ? 'white' : 'black'].push(...pieces);
    }

    return captured;
  }, [moveHistory]);

  const checkSquare = useMemo(() => {
    if (!(isViewingHistory ? inCheck(game, displayAbilities) : check)) {
      return null;
    }

    return findKingSquare(game, game.turn());
  }, [game, check, displayAbilities, isViewingHistory]);

  const difficultyLabel = DIFFICULTY_OPTIONS.find((option) => option.value === difficulty)?.label ?? 'Media';
  const status = useMemo<GameStatus>(() => {
    if (mate) {
      const playerWon = activeTurn === AI_COLOR;

      return {
        tone: playerWon ? 'success' : 'danger',
        label: playerWon ? 'Scacco matto' : 'Hai perso',
        detail: playerWon ? 'Il bianco vince la partita.' : 'Il nero ha chiuso la partita.'
      };
    }

    if (stalemate) {
      return {
        tone: 'draw',
        label: 'Stallo',
        detail: 'Il giocatore al turno non ha mosse legali.'
      };
    }

    if (isGameOver && liveGame.isDraw()) {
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
        detail: 'L’AI sta scegliendo la mossa.'
      };
    }

    if (check) {
      return {
        tone: 'warning',
        label: 'Scacco',
        detail: activeTurn === PLAYER_COLOR ? 'Il tuo re e sotto attacco.' : 'Il re nero e sotto attacco.'
      };
    }

    return {
      tone: 'ready',
      label: activeTurn === PLAYER_COLOR ? 'Tocca a te' : 'Turno AI',
      detail: activeTurn === PLAYER_COLOR ? 'Muove il Bianco.' : 'Muove il Nero.'
    };
  }, [activeTurn, fen, isGameOver, isThinking, liveGame, mate, stalemate, check]);

  const recordPositionSnapshot = useCallback((nextFen: string) => {
    setPositionSnapshots((current) => {
      if (fen === nextFen) {
        return current;
      }

      // Freeze the departing position only now: shield and pawn choices
      // can change its markers without changing the FEN or adding a move.
      return [
        ...current.slice(0, -1),
        { fen, abilities: abilityState },
        { fen: nextFen, abilities: null }
      ];
    });
    setViewedSnapshotIndex(null);
  }, [abilityState, fen]);

  const syncFromGame = useCallback(
    ({ recordSnapshot = true }: { recordSnapshot?: boolean } = {}) => {
      const currentGame = gameRef.current;
      const history = [
        ...previousSegmentsRef.current.flatMap(({ moves, specialMove }) => specialMove ? [...moves, specialMove] : moves),
        ...currentGame.history({ verbose: true })
      ];
      const latestMove = [...history].reverse().find(({ san }) => san !== '--');
      const nextFen = currentGame.fen();
      // chess.js regenerates SAN from the underlying pawns. Keep prior variant
      // annotations and calculate the new suffix against the actual attack map.
      let resultingAbilities = abilityState;
      if (mode === 'scacchiMatti') {
        const priorCount = Math.min(moveHistory.length, history.length);
        for (let index = 0; index < priorCount; index++) history[index] = moveHistory[index];
        if (abilityState && latestMove && history.length > priorCount &&
            history[history.length - 1] === latestMove &&
            (abilityState.goldenPawns.length || 'captureSquares' in latestMove)) {
          const captures: Square[] = 'captureSquares' in latestMove ? latestMove.captureSquares
            : latestMove.isEnPassant() ? [`${latestMove.to[0]}${latestMove.from[1]}` as Square] : [];
          const goldenPawns = moveMarkerSquares(abilityState.goldenPawns, latestMove.from, latestMove.to, captures);
          resultingAbilities = { ...abilityState, goldenPawns };
          const result = positionStatus(currentGame, resultingAbilities);
          const suffix = result.mate ? '#' : result.check ? '+' : '';
          latestMove.san = latestMove.san.replace(/[+#]$/, '') + suffix;
        }
      }
      setMoveHistory(history);

      setFen(nextFen);
      if (recordSnapshot) {
        recordPositionSnapshot(nextFen);
      } else {
        setViewedSnapshotIndex(null);
      }
      setLastMove(latestMove ? { from: latestMove.from, to: latestMove.to } : null);

      const blackMoves = mode === 'scacchiMatti' ? countBlackMoves(history) : 0;
      if (recordSnapshot && shouldRollAbilityCycle(blackMoves, abilityState?.cycle ?? 0) &&
          !isAbilityGameOver(currentGame, resultingAbilities)) {
        const nextCycle = Math.floor(blackMoves / 3);
        setAbilityState(createAbilityCycle(nextCycle, blackMoves));
      }
    },
    [abilityState, mode, moveHistory, recordPositionSnapshot]
  );

  const commitBoardEdit = useCallback((edit: (game: Chess) => boolean, specialMove?: SpecialMove) => {
    const currentGame = gameRef.current;
    const editedGame = new Chess(currentGame.fen(), { skipValidation: true });
    if (!edit(editedGame)) {
      return false;
    }

    // chess.js rebuilds history by undoing and replaying moves on its current board.
    // Start a new segment so earlier moves cannot overwrite pieces placed by an ability.
    previousSegmentsRef.current.push({
      game: currentGame,
      moves: currentGame.history({ verbose: true }),
      abilities: abilityState,
      specialMove
    });
    gameRef.current = new Chess(editedGame.fen(), { skipValidation: true });
    return true;
  }, [abilityState]);

  const applyMove = useCallback((move: EngineMove | SpecialMove, moverColor: Color) => {
    let captures: Square[] = [];
    let markerMove: LastMove = move;
    if ('captureSquares' in move) {
      captures = move.captureSquares;
      commitBoardEdit((game) => {
        game.load(move.after, { skipValidation: true });
        return true;
      }, move);
    } else {
      const played = gameRef.current.move(move);
      if (played.isEnPassant()) captures = [`${move.to[0]}${move.from[1]}` as Square];
      // Only the rook can carry a shield during castling. chess.js reports the king's path.
      if (played.isKingsideCastle() || played.isQueensideCastle()) {
        const rank = played.color === 'w' ? '1' : '8';
        markerMove = played.isKingsideCastle()
          ? { from: `h${rank}`, to: `f${rank}` }
          : { from: `a${rank}`, to: `d${rank}` };
      }
    }

    if (abilityState) {
      // React state is immutable. Keep the entire pre-move state, including empty
      // marker lists and the activation flags that belong to this position.
      turnEffectsRef.current.set(moveHistory.length, {
        dice: diceExtraTurns,
        bonusMove,
        rollKey: diceRollKeyRef.current,
        abilities: abilityState
      });
    }
    const { from, to } = markerMove;
    const afterMove = abilityState && {
      ...abilityState,
      shieldBlock: undefined,
      noChoiceTargets: false,
      shieldedSquares: moveMarkerSquares(abilityState.shieldedSquares, from, to, captures),
      goldenPawns: moveMarkerSquares(abilityState.goldenPawns, from, to, captures)
    };
    if (afterMove) setAbilityState(afterMove);
    const continuing = consumeDiceExtraTurnIfNeeded(gameRef.current, moverColor, diceExtraTurns, setDiceExtraTurns, afterMove);
    setBonusMove(continuing);
    if (continuing) {
      // The full FEN already identifies this turn, even if a reveal changes the cycle.
      diceRollKeyRef.current = gameRef.current.fen();
    }
    chargeRiggedTimeIfNeeded(moverColor, abilityState, turnStartedAtRef, setClock);
  }, [abilityState, bonusMove, commitBoardEdit, diceExtraTurns, moveHistory.length]);

  const markInvalidMove = useCallback((square: Square) => {
    setInvalidSquare(square);

    if (invalidTimerRef.current) {
      window.clearTimeout(invalidTimerRef.current);
    }

    invalidTimerRef.current = window.setTimeout(() => {
      setInvalidSquare((currentSquare) => (currentSquare === square ? null : currentSquare));
    }, 260);
  }, []);

  const cancelShieldedCapture = useCallback((move: EngineMove | SpecialMove) => {
    if (!abilityState) return false;

    const game = gameRef.current;
    const doubleShield = 'captureSquares' in move ? move.blockedByShield : undefined;
    const shield = doubleShield ?? getShieldedVictim(game, move, abilityState, game.turn());
    if (!shield) return false;

    // No move was played. The same side chooses again with the protection removed.
    shieldCancellationsRef.current.push({ moveCount: moveHistory.length, abilities: abilityState });
    setAbilityState({
      ...abilityState,
      shieldedSquares: abilityState.shieldedSquares.filter((square) => square !== shield),
      shieldBlock: doubleShield ? 'double' : check ? 'reply' : 'single'
    });
    return true;
  }, [abilityState, check, moveHistory.length]);

  const commitMove = useCallback(
    (move: EngineMove | SpecialMove) => {
      try {
        const moverColor = gameRef.current.turn();
        if (cancelShieldedCapture(move)) {
          setPendingPromotion(null);
          if ('captureSquares' in move && move.blockedByShield) setSelectedSquare(null);
          else markInvalidMove(move.to);
          return false;
        }

        applyMove(move, moverColor);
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
    [applyMove, cancelShieldedCapture, markInvalidMove, syncFromGame]
  );

  const completeAbilityChoice = useCallback((color: Color, notice: string, noChoiceTargets = false) => {
    setAbilityState((current) => {
      if (!current) {
        return current;
      }

      return {
        ...current,
        active: markAbilityActivated(current.active, color),
        pendingChoice: null,
        noChoiceTargets,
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
        commitBoardEdit((game) => {
          for (const square of choice.selectedSquares) {
            game.put({ type: 'p', color }, square);
          }
          return true;
        });

        const nextFen = gameRef.current.fen();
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

        if (commitBoardEdit((game) => swapPiecesIfSafe(game, first, second, color, abilityState))) {
          const nextFen = gameRef.current.fen();
          setFen(nextFen);
          recordPositionSnapshot(nextFen);
          completeAbilityChoice(color, `${formatColorLabel(color)} esegue uno Scambio d'Ombra.`);
          return true;
        }
      }

      return false;
    },
    [abilityState, commitBoardEdit, completeAbilityChoice, recordPositionSnapshot]
  );

  const openAbilityChoice = useCallback((activeAbility: ActiveAbility, draftOptions?: AbilityId[]) => {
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
      const choice = abilityState?.pendingChoice;
      if (choice?.abilityId !== 'arcane_draft' || !choice.draftOptions?.includes(abilityId)) {
        return;
      }

      const color = choice.color;
      const definition = getAbilityDefinition(abilityId);
      const draftAbility = { definition, color, cycle: choice.cycle, activated: false };
      const canApply = !definition.requiresChoice || Boolean(createAutomaticChoice(gameRef.current, draftAbility, abilityState));

      setAbilityState((current) => {
        if (!current) {
          return current;
        }

        const nextActive = {
          ...current.active,
          [color]: {
            ...draftAbility,
            activated: !canApply
          }
        };

        return {
          ...current,
          active: nextActive,
          pendingChoice: canApply && definition.requiresChoice
            ? {
                color,
                abilityId,
                cycle: current.cycle,
                selectedSquares: []
              }
            : null,
          noChoiceTargets: !canApply,
          notice: !canApply
            ? `${formatColorLabel(color)} non ha bersagli validi per ${definition.title}.`
            : definition.requiresChoice
            ? `${formatColorLabel(color)} sceglie ${definition.title}. Bonus scelta +5s.`
            : `${formatColorLabel(color)} sceglie ${definition.title}.`
        };
      });
    },
    [abilityState]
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
        isViewingHistory ||
        !abilitiesActive ||
        pendingAbilityChoice ||
        abilityState?.diceRoll ||
        isAbilityGameOver(currentGame, abilityState) ||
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

      const legalMove = legalBoardMoves(currentGame, abilityState, from)
        .find((move) => move.to === to && (!promotion || move.promotion === promotion));

      if (!legalMove) {
        const specialMove = getAbilityMoves(currentGame, abilityState, from).find((move) => move.to === to);
        if (specialMove) {
          return commitMove(specialMove);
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
    [abilitiesActive, abilityState, commitMove, isThinking, isViewingHistory, markInvalidMove, pendingAbilityChoice, pendingPromotion]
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
    previousSegmentsRef.current = [];
    shieldCancellationsRef.current = [];
    turnEffectsRef.current.clear();
    const initialFen = gameRef.current.fen();
    setFen(initialFen);
    setPositionSnapshots([{ fen: initialFen, abilities: null }]);
    setViewedSnapshotIndex(null);
    setSelectedSquare(null);
    setLastMove(null);
    setMoveHistory([]);
    setInvalidSquare(null);
    setPendingPromotion(null);
    setIsThinking(false);
    clockSessionRef.current += 1;
    uncountedTimeRef.current = { w: 0, b: 0 };
    setClock({ elapsed: { w: 0, b: 0 }, bonus: { w: 0, b: 0 } });
    setBonusMove(false);
    setDiceExtraTurns({ w: 0, b: 0 });
    setTurnElapsedSeconds(0);
    turnStartedAtRef.current = Date.now();
    setAbilityState(mode === 'scacchiMatti' ? createInitialAbilityState() : null);
  }, [mode]);

  const undoLastTurn = useCallback(() => {
    if (isThinking || moveHistory.length === 0) {
      return;
    }

    const cancellations = shieldCancellationsRef.current;
    const latestCancellation = cancellations[cancellations.length - 1];
    if (latestCancellation?.moveCount === moveHistory.length && gameRef.current.turn() === PLAYER_COLOR) {
      cancellations.pop();
      setAbilityState(latestCancellation.abilities);
      setSelectedSquare(null);
      setViewedSnapshotIndex(null);
      return;
    }

    let restoredAbilities = abilityState;
    let remainingMoves = moveHistory.length;

    function undoMove() {
      let undoneMove = gameRef.current.undo();
      while (!undoneMove) {
        const previousSegment = previousSegmentsRef.current.pop();
        if (!previousSegment) {
          return;
        }
        gameRef.current = previousSegment.game;
        restoredAbilities = previousSegment.abilities;
        if (previousSegment.specialMove) {
          break;
        }
        undoneMove = gameRef.current.undo();
      }
      remainingMoves -= 1;
      while (cancellations.length && cancellations[cancellations.length - 1].moveCount > remainingMoves) {
        cancellations.pop();
      }
    }

    // A dice bonus inserts a technical null move. Undo through the last real white move.
    do {
      const before = remainingMoves;
      undoMove();
      if (remainingMoves === before) break;
    } while (remainingMoves > 0 && (gameRef.current.turn() === AI_COLOR || moveHistory[remainingMoves].san === '--'));

    const effects = turnEffectsRef.current.get(remainingMoves);
    if (diceTimerRef.current !== null) window.clearTimeout(diceTimerRef.current);
    diceTimerRef.current = null;
    diceRollKeyRef.current = effects?.rollKey ?? null;
    setBonusMove(effects?.bonusMove ?? false);
    setDiceExtraTurns(effects?.dice ?? { w: 0, b: 0 });
    if (effects) {
      restoredAbilities = effects.abilities;
    }
    for (const index of turnEffectsRef.current.keys()) {
      if (index >= remainingMoves) turnEffectsRef.current.delete(index);
    }

    if (restoredAbilities !== abilityState) {
      setAbilityState(restoredAbilities);
    }

    setSelectedSquare(null);
    setPendingPromotion(null);
    const restoredFen = gameRef.current.fen();
    setPositionSnapshots((current) => {
      const index = current.map((snapshot) => snapshot.fen).lastIndexOf(restoredFen);
      return index >= 0 ? current.slice(0, index + 1) : [...current, { fen: restoredFen, abilities: null }];
    });
    syncFromGame({ recordSnapshot: false });
  }, [abilityState, isThinking, moveHistory, syncFromGame]);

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
      isAbilityGameOver(currentGame, abilityState) ||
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

      if (activeGame.turn() !== AI_COLOR || isAbilityGameOver(activeGame, abilityState)) {
        setIsThinking(false);
        return;
      }

      const aiMove = chooseAiMove(activeGame.fen(), difficulty, getAbilityMoves(activeGame, abilityState), abilityState);

      if (aiMove) {
        // The changed ability state schedules one fresh AI evaluation on the same FEN.
        if (cancelShieldedCapture(aiMove)) return;
        applyMove(aiMove, activeGame.turn());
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
    applyMove,
    cancelShieldedCapture,
    difficulty,
    fen,
    isAbilityRevealActive,
    isAbilityRevealPending,
    moveHistory.length,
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
      isAbilityGameOver(gameRef.current, abilityState)
    ) {
      return;
    }

    const color = gameRef.current.turn();
    const activeAbility = abilityState.active[color];

    if (!activeAbility || activeAbility.activated) {
      return;
    }

    if (activeAbility.definition.requiresChoice) {
      const autoChoice = createAutomaticChoice(gameRef.current, activeAbility, abilityState);
      if (!autoChoice) {
        completeAbilityChoice(color, `${formatColorLabel(color)} non ha bersagli validi per ${activeAbility.definition.title}.`, true);
        return;
      }

      if (color === PLAYER_COLOR) {
        setClock((current) => ({
          ...current,
          bonus: {
            ...current.bonus,
            [color]: current.bonus[color] + 5
          }
        }));
        openAbilityChoice(activeAbility, autoChoice.draftOptions);
      } else {
        const [draftedAbilityId] = autoChoice.draftOptions ?? [];
        if (draftedAbilityId) {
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
                      activated: false
                    }
                  },
                  notice: `Nero sceglie ${definition.title} dal Draft Arcano.`
                }
              : current
          );
          return;
        }

        applyAbilityChoice(autoChoice);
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
      isAbilityGameOver(gameRef.current, abilityState)
    ) {
      return;
    }

    const color = gameRef.current.turn();
    const activeAbility = abilityState.active[color];

    if (activeAbility?.definition.id !== 'royal_dice' || diceExtraTurns[color] > 0) {
      return;
    }

    const rollKey = fen;
    if (diceRollKeyRef.current === rollKey) {
      return;
    }
    diceRollKeyRef.current = rollKey;

    const diceRoll = createRoyalDiceRoll(color, inCheck(gameRef.current, abilityState));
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

  const ordinaryClockRunning = isPlaying && !isGameOver && !pendingPromotion && abilitiesActive &&
    !abilityState?.diceRoll && activeTurnAbility?.definition.id !== 'rigged_time';
  const clockSession = clockSessionRef.current;

  useEffect(() => {
    if (!ordinaryClockRunning) {
      return;
    }

    let lastTick = Date.now();
    const chargeElapsedTime = () => {
      if (clockSessionRef.current !== clockSession) {
        return;
      }

      const now = Date.now();
      const elapsed = uncountedTimeRef.current[activeTurn] + Math.max(0, now - lastTick);
      lastTick = now;
      const seconds = Math.floor(elapsed / 1000);
      uncountedTimeRef.current[activeTurn] = elapsed % 1000;
      if (!seconds) return;

      setClock((current) => {
        const bonusUsed = Math.min(current.bonus[activeTurn], seconds);
        return {
          bonus: { ...current.bonus, [activeTurn]: current.bonus[activeTurn] - bonusUsed },
          elapsed: {
            ...current.elapsed,
            [activeTurn]: current.elapsed[activeTurn] + seconds - bonusUsed
          }
        };
      });
    };

    function tick() {
      chargeElapsedTime();
      nextTick = window.setTimeout(tick, 1000 - uncountedTimeRef.current[activeTurn]);
    }
    let nextTick = window.setTimeout(tick, 1000 - uncountedTimeRef.current[activeTurn]);

    return () => {
      window.clearTimeout(nextTick);
      chargeElapsedTime();
    };
  }, [activeTurn, clockSession, ordinaryClockRunning]);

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
    // The engine reserves the current bonus move when it hands back the turn.
    remainingExtras: diceExtraTurns[activeTurn] + Number(bonusMove),
    bonusMove,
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
    difficultyLabel,
    fen,
    flipBoard,
    goToNextPosition,
    goToPreviousPosition,
    handleSquareClick,
    invalidSquare,
    isGameOver,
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
    scacchiMatti: abilityState
      ? {
          ...abilityState,
          shieldedSquares: displayAbilities?.shieldedSquares ?? [],
          turnsUntilNextRoll: getTurnsUntilNextRoll(countBlackMoves(moveHistory))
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

export function getAbilityChoiceTargets(
  game: Chess, choice: AbilityChoiceState, state: AbilityCycleState | null = null
): Square[] {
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
    const candidates = SQUARES.filter((square) => {
      const piece = game.get(square);
      return piece?.color === choice.color && piece.type !== 'k';
    });
    const [first] = choice.selectedSquares;
    if (first) {
      return candidates.filter((square) => square === first || canSwapPieces(game, first, square, choice.color, state));
    }

    return candidates.filter((square) => candidates.some((other) => canSwapPieces(game, square, other, choice.color, state)));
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

function createAutomaticChoice(
  game: Chess, activeAbility: ActiveAbility, state: AbilityCycleState | null
): AbilityChoiceState | null {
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
  const targets = getAbilityChoiceTargets(game, choice, state);

  if (activeAbility.definition.id === 'reinforcements') {
    return targets.length >= 3 ? { ...choice, selectedSquares: targets.slice(0, 3) } : null;
  }

  if (activeAbility.definition.id === 'shadow_swap') {
    const [first] = targets;
    if (!first) {
      return null;
    }

    const second = getAbilityChoiceTargets(game, { ...choice, selectedSquares: [first] }, state)
      .find((square) => square !== first);
    return second ? { ...choice, selectedSquares: [first, second] } : null;
  }

  return targets[0] ? { ...choice, selectedSquares: [targets[0]] } : null;
}

export function swapPiecesIfSafe(
  game: Chess, first: Square, second: Square, color: Color, state: AbilityCycleState | null = null
): boolean {
  if (!canSwapPieces(game, first, second, color, state)) {
    return false;
  }

  swapPieces(game, first, second);
  return true;
}

function canSwapPieces(
  game: Chess, first: Square, second: Square, color: Color, state: AbilityCycleState | null
): boolean {
  const firstPiece = game.get(first);
  const secondPiece = game.get(second);

  if (
    first === second ||
    !firstPiece ||
    !secondPiece ||
    firstPiece.color !== color ||
    secondPiece.color !== color ||
    firstPiece.type === 'k' ||
    secondPiece.type === 'k'
  ) {
    return false;
  }

  // A swap has no promotion step. An unpromoted pawn on its final rank
  // makes chess.js generate an off-board move while evaluating the draft.
  const promotionRank = color === 'w' ? '8' : '1';
  if ((firstPiece.type === 'p' && second[1] === promotionRank) ||
      (secondPiece.type === 'p' && first[1] === promotionRank)) {
    return false;
  }

  const draft = new Chess(game.fen(), { skipValidation: true });
  swapPieces(draft, first, second);
  draft.setTurn(color);

  if (inCheck(draft, state)) {
    return false;
  }

  draft.setTurn(oppositeColor(color));
  if (inCheck(draft, state)) {
    return false;
  }

  return !swappedPiecesAttackOpponentQueen(draft, color, [first, second], state);
}

function swapPieces(game: Chess, first: Square, second: Square) {
  const firstPiece = game.get(first)!;
  const secondPiece = game.get(second)!;
  game.remove(first);
  game.remove(second);
  game.put(secondPiece, first);
  game.put(firstPiece, second);
}

function swappedPiecesAttackOpponentQueen(
  game: Chess, color: Color, swappedSquares: Square[], state: AbilityCycleState | null
): boolean {
  const opponentQueens = new Set(game.findPiece({ type: 'q', color: oppositeColor(color) }));

  if (opponentQueens.size === 0) {
    return false;
  }

  game.setTurn(color);
  return swappedSquares.some((square) =>
    legalBoardMoves(game, state, square).some((move) => opponentQueens.has(move.to))
  );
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

function getShieldedVictim(
  game: Chess,
  move: EngineMove | SpecialMove,
  abilityState: AbilityCycleState | null,
  moverColor: Color
): Square | undefined {
  if (!abilityState?.shieldedSquares.length) return undefined;

  let victim = move.to;
  if (!('captureSquares' in move) && !game.get(move.to) &&
      game.get(move.from)?.type === 'p' && move.from[0] !== move.to[0]) {
    // Ordinary moves have already passed legal move generation.
    victim = `${move.to[0]}${move.from[1]}` as Square;
  }

  const target = game.get(victim);
  if (target && target.color !== moverColor && abilityState.shieldedSquares.includes(victim)) {
    return victim;
  }
  return undefined;
}

function consumeDiceExtraTurnIfNeeded(
  game: Chess,
  color: Color,
  diceExtraTurns: Record<Color, number>,
  setDiceExtraTurns: Dispatch<SetStateAction<Record<Color, number>>>,
  afterMove: AbilityCycleState | null
) {
  if (diceExtraTurns[color] <= 0) {
    return false;
  }

  // A new cycle may grant a golden pawn during a bonus sequence.
  if (inCheck(game, afterMove)) {
    setDiceExtraTurns((current) => ({ ...current, [color]: 0 }));
    return false;
  }
  game.setTurn(color);
  setDiceExtraTurns((current) => ({
    ...current,
    [color]: Math.max(0, current[color] - 1)
  }));
  return true;
}

function createRoyalDiceRoll(color: Color, checked: boolean): RoyalDiceRoll {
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
      message: `Dado Reale: ${formatColorLabel(color)} vince e ottiene ${difference} ${difference === 1 ? 'mossa' : 'mosse'} extra.`
    };
  }

  return {
    id: Date.now(),
    color,
    white,
    black,
    outcome: checked ? 'respond' : 'skip',
    difference,
    message: checked
      ? `Dado Reale: ${formatColorLabel(color)} perde ma deve rispondere allo scacco.`
      : `Dado Reale: ${formatColorLabel(color)} perde e salta il turno.`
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
