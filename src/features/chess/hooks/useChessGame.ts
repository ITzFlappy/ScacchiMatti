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
  ActiveAbility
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
  type PendingPromotion
} from '../types';
import { findKingSquare, getPieceMap } from '../utils/board';

const AI_DELAY_MS: Record<Difficulty, number> = {
  noob: 320,
  medium: 620,
  pro: 780
};

interface UseChessGameOptions {
  mode?: GameMode;
}

export function useChessGame({ mode = 'standard' }: UseChessGameOptions = {}) {
  const gameRef = useRef(new Chess());
  const invalidTimerRef = useRef<number | null>(null);
  const [fen, setFen] = useState(gameRef.current.fen());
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
  const turnStartedAtRef = useRef(Date.now());

  const game = useMemo(() => new Chess(fen), [fen]);
  const pieces = useMemo(() => getPieceMap(game), [game]);
  const moveHistory = useMemo(() => game.history({ verbose: true }) as MoveHistory, [game]);
  const isScacchiMatti = mode === 'scacchiMatti';
  const isAbilityRevealActive = isScacchiMatti && Boolean(abilityState?.revealSecondsLeft);
  const pendingAbilityChoice = abilityState?.pendingChoice ?? null;

  const canPlayerInteract =
    !isThinking &&
    !pendingPromotion &&
    !isAbilityRevealActive &&
    !pendingAbilityChoice &&
    !game.isGameOver() &&
    game.turn() === PLAYER_COLOR;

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

  const syncFromGame = useCallback(() => {
    const currentGame = gameRef.current;
    const history = currentGame.history({ verbose: true }) as MoveHistory;
    const latestMove = history[history.length - 1];

    setFen(currentGame.fen());
    setLastMove(latestMove ? { from: latestMove.from, to: latestMove.to } : null);

    if (
      mode === 'scacchiMatti' &&
      latestMove?.color === AI_COLOR &&
      shouldRollAbilityCycle(history.length, abilityState?.cycle ?? 0)
    ) {
      const nextCycle = history.length / 6;
      setAbilityState(createAbilityCycle(nextCycle, Math.floor(history.length / 2)));
    }
  }, [abilityState?.cycle, mode]);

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
        moveAttachedShield(move.from, move.to, setAbilityState);
        chargeRiggedTimeIfNeeded(moverColor, abilityState, turnStartedAtRef, setClock);
        turnStartedAtRef.current = Date.now();
        setSelectedSquare(null);
        setPendingPromotion(null);
        syncFromGame();
        return true;
      } catch {
        markInvalidMove(move.to);
        return false;
      }
    },
    [abilityState, markInvalidMove, syncFromGame]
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

      if (abilityId === 'reinforcements' && choice.selectedSquares.length === 3) {
        for (const square of choice.selectedSquares) {
          if (!currentGame.get(square)) {
            currentGame.put({ type: 'p', color }, square);
          }
        }

        setFen(currentGame.fen());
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
          setFen(currentGame.fen());
          completeAbilityChoice(color, `${formatColorLabel(color)} esegue uno Scambio d'Ombra.`);
          return true;
        }
      }

      return false;
    },
    [completeAbilityChoice]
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
          moveAttachedShield(from, to, setAbilityState);
          setSelectedSquare(null);
          setPendingPromotion(null);
          chargeRiggedTimeIfNeeded(moverColor, abilityState, turnStartedAtRef, setClock);
          turnStartedAtRef.current = Date.now();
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
    [commitMove, isThinking, markInvalidMove, pendingPromotion]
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
    gameRef.current = new Chess();
    setFen(gameRef.current.fen());
    setSelectedSquare(null);
    setLastMove(null);
    setInvalidSquare(null);
    setPendingPromotion(null);
    setIsThinking(false);
    setCustomCapturedPieces({ white: [], black: [] });
    setClock({ elapsed: { w: 0, b: 0 }, bonus: { w: 0, b: 0 } });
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
      pendingAbilityChoice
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
          const fallbackMove = activeGame
            .moves({ verbose: true })
            .find((move) => !isShieldedCapture(activeGame, move, abilityState, AI_COLOR));

          if (fallbackMove) {
            activeGame.move({
              from: fallbackMove.from,
              to: fallbackMove.to,
              promotion: fallbackMove.promotion
            });
            chargeRiggedTimeIfNeeded(moverColor, abilityState, turnStartedAtRef, setClock);
          } else {
            consumeShield(aiMove.to, setAbilityState);
          }
        } else {
          activeGame.move(aiMove);
          chargeRiggedTimeIfNeeded(moverColor, abilityState, turnStartedAtRef, setClock);
        }
      }

      turnStartedAtRef.current = Date.now();
      syncFromGame();
      setIsThinking(false);
    }, AI_DELAY_MS[difficulty]);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [
    abilityState,
    difficulty,
    fen,
    isAbilityRevealActive,
    pendingAbilityChoice,
    pendingPromotion,
    syncFromGame
  ]);

  useEffect(() => {
    setAbilityState(mode === 'scacchiMatti' ? createInitialAbilityState() : null);
  }, [mode]);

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
      }
    }, 1000);

    return () => window.clearTimeout(timerId);
  }, [abilityState?.revealSecondsLeft]);

  useEffect(() => {
    if (
      mode !== 'scacchiMatti' ||
      !abilityState ||
      abilityState.revealSecondsLeft > 0 ||
      abilityState.pendingChoice ||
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
    if (gameRef.current.isGameOver() || pendingPromotion || isAbilityRevealActive) {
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
  }, [abilityState, isAbilityRevealActive, pendingPromotion]);

  useEffect(() => {
    return () => {
      if (invalidTimerRef.current) {
        window.clearTimeout(invalidTimerRef.current);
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
    clearSelection,
    difficulty,
    fen,
    flipBoard,
    handleSquareClick,
    invalidSquare,
    isThinking,
    lastMove,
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
    turn: game.turn(),
    undoLastTurn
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

function getAbilityChoiceTargets(game: Chess, choice: AbilityChoiceState): Square[] {
  if (choice.abilityId === 'reinforcements') {
    return SQUARES.filter((square) => !game.get(square) && isSpawnHalf(square, choice.color));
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

function swapPiecesIfSafe(game: Chess, first: Square, second: Square, color: Color): boolean {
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

  if (wouldPutPawnOnEdge(firstPiece.type, second) || wouldPutPawnOnEdge(secondPiece.type, first)) {
    return false;
  }

  const draft = new Chess(game.fen());
  draft.remove(first);
  draft.remove(second);
  draft.put(secondPiece, first);
  draft.put(firstPiece, second);
  draft.setTurn(color);

  if (draft.isCheck()) {
    return false;
  }

  game.remove(first);
  game.remove(second);
  game.put(secondPiece, first);
  game.put(firstPiece, second);
  return true;
}

function getGoldenPawnTargets(game: Chess, from: Square): Square[] {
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

      if ((piece.color === 'w' && rank === 8) || (piece.color === 'b' && rank === 1)) {
        break;
      }

      if (targetPiece?.color === piece.color) {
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

function wouldPutPawnOnEdge(pieceType: PieceSymbol, target: Square): boolean {
  return pieceType === 'p' && (target[1] === '1' || target[1] === '8');
}

function isGoldenMoveSafe(game: Chess, from: Square, to: Square, color: Color): boolean {
  const piece = game.get(from);

  if (!piece) {
    return false;
  }

  const draft = new Chess(game.fen());
  draft.remove(from);
  draft.remove(to);
  draft.put(piece, to);
  draft.setTurn(color);

  return !draft.isCheck();
}

function moveGoldenPawn(game: Chess, from: Square, to: Square): void {
  const piece = game.get(from);

  if (!piece) {
    return;
  }

  game.remove(from);
  game.remove(to);
  game.put(piece, to);
  game.setTurn(piece.color === 'w' ? 'b' : 'w');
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
  const chargedSeconds = realSeconds >= 180 ? 600 : 1;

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

function moveAttachedShield(
  from: Square,
  to: Square,
  setAbilityState: Dispatch<SetStateAction<AbilityCycleState | null>>
) {
  setAbilityState((current) =>
    current
      ? {
          ...current,
          shieldedSquares: current.shieldedSquares.map((square) => (square === from ? to : square)),
          goldenPawns: current.goldenPawns.map((square) => (square === from ? to : square))
        }
      : current
  );
}

function formatColorLabel(color: Color): string {
  return color === 'w' ? 'Bianco' : 'Nero';
}
