import { Chess, type Color, type Move, type Square } from 'chess.js';
import { getAbilityChoiceTargets, swapPiecesIfSafe } from '../src/features/chess/hooks/useChessGame';
import {
  createAbilityCycle, createInitialAbilityState, formatColor, rollDraftOptions, shouldRollAbilityCycle
} from '../src/features/chess/modes/scacchiMatti/abilityEngine';
import { getAbilityDefinition } from '../src/features/chess/modes/scacchiMatti/abilityRegistry';
import type { AbilityChoiceState, AbilityCycleState, AbilityId } from '../src/features/chess/modes/scacchiMatti/scacchiMattiTypes';
import {
  getAbilityMoves, inCheck, legalBoardMoves, moveMarkerSquares, positionStatus
} from '../src/features/chess/modes/scacchiMatti/specialMoves';
import type { GameMode } from '../src/features/chess/modes/types';
import type { MatchClock, RiggedTurnTimer, SpecialMove } from '../src/features/chess/types';

type Pause = { kind: 'delay' | 'reveal' | 'dice'; until: number; skip?: boolean };
type Candidate = Move | SpecialMove;
const RIGGED_THRESHOLD_SECONDS = 180;
const RIGGED_PENALTY_SECONDS = 600;

function opponent(color: Color): Color {
  return color === 'w' ? 'b' : 'w';
}

function requireAction(valid: unknown): asserts valid {
  if (!valid) throw new Error('Azione non valida.');
}

function selectionSize(id: AbilityId): number {
  return id === 'reinforcements' ? 3 : id === 'shadow_swap' ? 2 : 1;
}

// One instance per room. Only tick and act may advance the position, so polling
// either player's view never rolls a die or changes the room's revision.
export class OnlineGame {
  private game = new Chess();
  private state: AbilityCycleState | null;
  private blackMoves = 0;
  private result: string | null = null;
  private pause: Pause | null = null;
  private notice = '';
  private charge = '';
  private clock: MatchClock = { elapsed: { w: 0, b: 0 }, bonus: { w: 0, b: 0 } };
  private remainderMs = { w: 0, b: 0 };
  private startedAt = 0;
  private extra = 0;
  // On the last bonus move extra is already zero, even across a new cycle.
  private continuing = false;

  constructor(readonly mode: GameMode) {
    requireAction(mode === 'standard' || mode === 'scacchiMatti');
    this.state = mode === 'scacchiMatti' ? createInitialAbilityState() : null;
  }

  private candidates(): Candidate[] {
    return [...legalBoardMoves(this.game, this.state), ...getAbilityMoves(this.game, this.state)];
  }

  // Rooms supplies connected game time, starting at zero. Keep each player's
  // fractional seconds between moves. Only commit them on accepted actions.
  private ordinaryTime(color: Color, now: number) {
    const ms = this.remainderMs[color] + Math.max(0, now - this.startedAt);
    const seconds = Math.floor(ms / 1000);
    const used = Math.min(this.clock.bonus[color], seconds);
    return {
      elapsed: this.clock.elapsed[color] + seconds - used,
      bonus: this.clock.bonus[color] - used,
      remainder: ms % 1000
    };
  }

  private settleOrdinary(color: Color, now: number) {
    const time = this.ordinaryTime(color, now);
    this.clock.elapsed[color] = time.elapsed;
    this.clock.bonus[color] = time.bonus;
    this.remainderMs[color] = time.remainder;
    this.startedAt = now;
  }

  private clockView(turn: Color, now: number) {
    const clock: MatchClock = { elapsed: { ...this.clock.elapsed }, bonus: { ...this.clock.bonus } };
    let riggedTurnTimer: RiggedTurnTimer | null = null;
    if (!this.result && !this.pause) {
      if (this.state?.active[turn]?.definition.id === 'rigged_time') {
        riggedTurnTimer = {
          color: turn,
          seconds: Math.floor(Math.max(0, now - this.startedAt) / 1000),
          penaltyThresholdSeconds: RIGGED_THRESHOLD_SECONDS,
          penaltySeconds: RIGGED_PENALTY_SECONDS
        };
      } else {
        const time = this.ordinaryTime(turn, now);
        clock.elapsed[turn] = time.elapsed;
        clock.bonus[turn] = time.bonus;
      }
    }
    return { clock, riggedTurnTimer };
  }

  view(color: Color, now: number) {
    requireAction(color === 'w' || color === 'b');
    const turn = this.game.turn();
    const active = this.pause?.kind === 'delay' ? null : this.state?.active;
    const abilities = { w: active?.w?.definition.id ?? null, b: active?.b?.definition.id ?? null };
    const board: Record<string, string> = {};
    const golden = new Set(this.state?.goldenPawns);
    for (const piece of this.game.board().flat()) {
      if (!piece) continue;
      const id = abilities[piece.color];
      const hidden = piece.color !== color && id === 'black_fog';
      board[piece.square] = piece.color + (hidden ? '?' : piece.type);
      if ((piece.type === 'b' && id === 'hungry_diagonal') || (piece.type === 'r' && id === 'siege_line')) {
        golden.add(piece.square);
      }
    }
    const visible = (square: Square) => board[square] && !board[square].endsWith('?');
    const pending = this.state?.pendingChoice;
    const choice = pending?.color === color ? {
      id: pending.abilityId,
      targets: getAbilityChoiceTargets(this.game, pending, this.state),
      selected: [...pending.selectedSquares],
      ...(pending.draftOptions && { options: [...pending.draftOptions] })
    } : null;
    const legal = color === turn && !this.result && !this.pause && !pending
      ? this.candidates().map(({ from, to, promotion }) => ({ from, to, ...(promotion && { promotion }) }))
      : [];
    return {
      mode: this.mode, turn, board, check: inCheck(this.game, this.state), result: this.result,
      ...this.clockView(turn, now),
      revealUntil: this.pause?.until ?? 0, abilities, choice, legal,
      notice: [this.charge, this.notice].filter(Boolean).join(' '),
      extra: this.pause?.kind === 'dice' || this.result ? 0 : this.extra + Number(this.continuing),
      shielded: this.state?.shieldedSquares.filter(visible) ?? [],
      golden: [...golden].filter(visible)
    };
  }

  tick(now: number): boolean {
    let changed = false;
    // A late poll can cross both the reveal and a roll. Resume exactly at
    // each deadline, so elapsed time does not depend on polling frequency.
    while (this.pause) {
      const pause = this.pause;
      if (pause.kind === 'delay' && now >= pause.until - 5000) {
        pause.kind = 'reveal';
        this.notice = 'Nuove abilità. Pausa tattica.';
        changed = true;
      }
      if (now < pause.until) break;
      this.pause = null;
      this.startedAt = pause.until;
      changed = true;
      if (pause.kind === 'reveal') {
        this.notice = '';
        this.clock.bonus.w += 5;
        // A double capture that was the only escape may have just expired.
        if (!this.finishIfOver()) this.beginTurn(pause.until);
      } else if (pause.skip) {
        this.game.setTurn(opponent(this.game.turn()));
        if (!this.finishIfOver()) this.beginTurn(pause.until);
      }
    }
    return changed;
  }

  act(color: Color, action: unknown, now: number): void {
    requireAction(color === this.game.turn() && !this.result && !this.pause);
    requireAction(action && typeof action === 'object' && !Array.isArray(action));
    const input = action as Record<string, unknown>;
    const only = (...keys: string[]) => Object.keys(input).every(key => key === 'type' || keys.includes(key));
    const choice = this.state?.pendingChoice;
    if (!choice) {
      requireAction(input.type === 'move' && only('from', 'to', 'promotion'));
      // Never apply a client-supplied capture list, SAN, FEN or ability flag.
      const move = this.candidates().find(candidate =>
        candidate.from === input.from && candidate.to === input.to && candidate.promotion === input.promotion);
      requireAction(move);
      this.move(move, color, now);
      return;
    }

    requireAction(this.state && color === choice.color);
    if (choice.abilityId === 'arcane_draft') {
      requireAction(input.type === 'draft' && only('id'));
      const id = choice.draftOptions?.find(option => option === input.id);
      requireAction(id);
      this.settleOrdinary(color, now);
      this.state.pendingChoice = null;
      this.state.active[color] = {
        color, cycle: this.state.cycle, definition: getAbilityDefinition(id), activated: false
      };
      this.notice = `${formatColor(color)} sceglie ${getAbilityDefinition(id).title}.`;
      this.beginTurn(now, true);
    } else {
      requireAction(input.type === 'pick' && only('square'));
      const square = getAbilityChoiceTargets(this.game, choice, this.state).find(sq => sq === input.square);
      requireAction(square);
      this.pick(choice, square);
      this.settleOrdinary(color, now);
    }
  }

  private beginTurn(now: number, fromDraft = false) {
    const state = this.state;
    const color = this.game.turn();
    const active = state?.active[color];
    if (!state || !active) return;
    const { id, title, requiresChoice } = active.definition;
    if (id === 'royal_dice' && !this.continuing) {
      this.roll(color, now);
    } else if (requiresChoice && !active.activated) {
      const choice: AbilityChoiceState = { color, abilityId: id, cycle: state.cycle, selectedSquares: [] };
      if (id === 'arcane_draft') {
        choice.draftOptions = rollDraftOptions(id);
      } else if (getAbilityChoiceTargets(this.game, choice, state).length < selectionSize(id)) {
        active.activated = true;
        this.notice = `${formatColor(color)} non ha bersagli validi per ${title}.`;
        return;
      }
      state.pendingChoice = choice;
      // A drafted target is still part of the same manual choice.
      if (!fromDraft) this.clock.bonus[color] += 5;
      this.notice = `${formatColor(color)} deve risolvere ${title}.`;
    }
  }

  private roll(color: Color, now: number) {
    const white = 1 + Math.floor(Math.random() * 6);
    const black = 1 + Math.floor(Math.random() * 6);
    const difference = color === 'w' ? white - black : black - white;
    const skip = difference < 0 && !inCheck(this.game, this.state);
    this.extra = Math.max(0, difference);
    const outcome = difference === 0 ? 'Pareggio, turno normale.'
      : difference > 0 ? `${formatColor(color)} ottiene ${difference} ${difference === 1 ? 'mossa' : 'mosse'} extra.`
      : skip ? `${formatColor(color)} salta il turno.` : `${formatColor(color)} deve rispondere allo scacco.`;
    this.notice = `Dado Reale. Bianco ${white}, Nero ${black}. ${outcome}`;
    this.pause = { kind: 'dice', until: now + 1500, skip };
  }

  private pick(choice: AbilityChoiceState, square: Square) {
    const state = this.state!;
    const { color, abilityId, selectedSquares } = choice;
    const selected = selectedSquares.includes(square)
      ? selectedSquares.filter(sq => sq !== square) : [...selectedSquares, square];
    if (selected.length < selectionSize(abilityId)) {
      choice.selectedSquares = selected;
      return;
    }

    if (abilityId === 'golden_pawn') state.goldenPawns.push(square);
    else if (abilityId === 'royal_shield') state.shieldedSquares.push(square);
    else {
      // Isolate board edits from chess.js history, just as in the local game.
      const draft = new Chess(this.game.fen(), { skipValidation: true });
      if (abilityId === 'reinforcements') {
        for (const target of selected) requireAction(draft.put({ type: 'p', color }, target));
      } else {
        requireAction(abilityId === 'shadow_swap' && swapPiecesIfSafe(draft, selected[0], selected[1], color, state));
      }
      this.game = new Chess(draft.fen(), { skipValidation: true });
    }
    state.active[color]!.activated = true;
    state.pendingChoice = null;
    this.notice = `${formatColor(color)} attiva ${getAbilityDefinition(abilityId).title}.`;
    this.finishIfOver();
  }

  private move(move: Candidate, color: Color, now: number) {
    const state = this.state;
    const { from, to } = move;
    const special = 'captureSquares' in move;
    const captures: Square[] = special ? move.captureSquares
      : move.isEnPassant() ? [`${to[0]}${from[1]}` as Square] : move.isCapture() ? [to] : [];
    const shield = captures.find(square => state?.shieldedSquares.includes(square));
    if (state && shield) {
      state.shieldedSquares = state.shieldedSquares.filter(square => square !== shield);
      this.notice = 'Scudo Reale esaurito. Cattura annullata, il turno continua.';
      return;
    }

    if (special) this.game = new Chess(move.after, { skipValidation: true });
    else this.game.move(move);

    this.notice = '';
    this.charge = '';
    if (state?.active[color]?.definition.id === 'rigged_time') {
      const penalty = now - this.startedAt >= RIGGED_THRESHOLD_SECONDS * 1000;
      this.clock.elapsed[color] += penalty ? RIGGED_PENALTY_SECONDS : 1;
      this.charge = `Tempo Truccato. ${formatColor(color)} registra ${penalty ? '10 minuti' : '1 secondo'}.`;
      this.startedAt = now;
    } else {
      this.settleOrdinary(color, now);
    }
    if (!state) {
      this.finishIfOver();
      return;
    }
    state.goldenPawns = moveMarkerSquares(state.goldenPawns, from, to, captures);
    if (!special && (move.isKingsideCastle() || move.isQueensideCastle())) {
      const rank = color === 'w' ? '1' : '8';
      const short = move.isKingsideCastle();
      state.shieldedSquares = moveMarkerSquares(state.shieldedSquares,
        short ? `h${rank}` : `a${rank}`, short ? `f${rank}` : `d${rank}`, []);
    } else {
      state.shieldedSquares = moveMarkerSquares(state.shieldedSquares, from, to, captures);
    }

    if (color === 'b') this.blackMoves++;
    this.continuing = this.extra > 0 && !inCheck(this.game, state);
    if (this.continuing) {
      this.game.setTurn(color);
      this.extra--;
    } else {
      this.extra = 0;
    }
    if (this.finishIfOver()) return;
    if (shouldRollAbilityCycle(this.blackMoves, state.cycle)) {
      this.state = createAbilityCycle(state.cycle + 1, this.blackMoves);
      this.pause = { kind: 'delay', until: now + 8000 };
      this.notice = 'Nuove abilità tra 3 secondi.';
    } else {
      this.beginTurn(now);
    }
  }

  private finishIfOver(): boolean {
    const { over, mate, stalemate } = positionStatus(this.game, this.state);
    if (!over) return false;
    this.result = mate ? `Scacco matto. Vince il ${formatColor(opponent(this.game.turn()))}.`
      : stalemate ? 'Patta per stallo.'
      : this.game.isThreefoldRepetition() ? 'Patta per triplice ripetizione.'
      : this.game.isInsufficientMaterial() ? 'Patta per materiale insufficiente.'
      : 'Patta per la regola delle cinquanta mosse.';
    this.extra = 0;
    return true;
  }
}
