import type { Color, Square } from 'chess.js';

export type AbilityId =
  | 'royal_dice'
  | 'hungry_diagonal'
  | 'siege_line'
  | 'golden_pawn'
  | 'black_fog'
  | 'rigged_time'
  | 'reinforcements'
  | 'arcane_draft'
  | 'royal_shield'
  | 'shadow_swap';

export type AbilityCategory = 'chance' | 'capture' | 'upgrade' | 'visibility' | 'time' | 'spawn' | 'draft' | 'defense' | 'position';

export interface AbilityDefinition {
  id: AbilityId;
  title: string;
  shortTitle: string;
  description: string;
  category: AbilityCategory;
  passive: boolean;
  requiresChoice: boolean;
  icon: string;
  tone: 'gold' | 'violet' | 'steel' | 'fog' | 'time' | 'ruby' | 'indigo' | 'royal' | 'shadow';
}

export interface ActiveAbility {
  definition: AbilityDefinition;
  color: Color;
  cycle: number;
  activated: boolean;
}

export interface RoyalDiceRoll {
  id: number;
  color: Color;
  white: number;
  black: number;
  outcome: 'extra' | 'skip' | 'tie' | 'respond';
  difference: number;
  message: string;
}

export interface AbilityChoiceState {
  color: Color;
  abilityId: AbilityId;
  cycle: number;
  selectedSquares: Square[];
  draftOptions?: AbilityId[];
}

export interface AbilityCycleState {
  cycle: number;
  blackMovesAtRoll: number;
  revealDelaySecondsLeft: number;
  revealSecondsLeft: number;
  active: Record<Color, ActiveAbility | null>;
  pendingChoice: AbilityChoiceState | null;
  goldenPawns: Square[];
  shieldedSquares: Square[];
  shieldBlock?: 'single' | 'reply' | 'double';
  diceRoll: RoyalDiceRoll | null;
  notice: string | null;
  noChoiceTargets?: boolean;
}
