import type { Color } from 'chess.js';
import { getDraftableAbilities, SCACCHI_MATTI_ABILITIES } from './abilityRegistry';
import type { AbilityCycleState, AbilityId, ActiveAbility } from './scacchiMattiTypes';

const COLORS: Color[] = ['w', 'b'];

export function createInitialAbilityState(): AbilityCycleState {
  return {
    cycle: 0,
    fullTurnsCompleted: 0,
    revealDelaySecondsLeft: 0,
    revealSecondsLeft: 0,
    active: {
      w: null,
      b: null
    },
    pendingChoice: null,
    goldenPawns: [],
    shieldedSquares: [],
    diceRoll: null,
    notice: null
  };
}

export function createAbilityCycle(cycle: number, fullTurnsCompleted: number): AbilityCycleState {
  return {
    cycle,
    fullTurnsCompleted,
    revealDelaySecondsLeft: 3,
    revealSecondsLeft: 0,
    active: {
      w: rollActiveAbility('w', cycle),
      b: rollActiveAbility('b', cycle)
    },
    pendingChoice: null,
    goldenPawns: [],
    shieldedSquares: [],
    diceRoll: null,
    notice: 'Nuove abilita in arrivo: osserva l\'ultima mossa per 3 secondi.'
  };
}

export function shouldRollAbilityCycle(moveCount: number, currentCycle: number): boolean {
  if (moveCount === 0 || moveCount % 6 !== 0) {
    return false;
  }

  return moveCount / 6 > currentCycle;
}

export function getFullTurnsCompleted(moveCount: number): number {
  return Math.floor(moveCount / 2);
}

export function getTurnsUntilNextRoll(moveCount: number): number {
  const fullTurnsIntoCycle = getFullTurnsCompleted(moveCount) % 3;
  return fullTurnsIntoCycle === 0 && moveCount > 0 ? 3 : 3 - fullTurnsIntoCycle;
}

export function rollActiveAbility(color: Color, cycle: number): ActiveAbility {
  return {
    definition: pickRandom(SCACCHI_MATTI_ABILITIES),
    color,
    cycle,
    activated: false
  };
}

export function rollDraftOptions(excludedId: AbilityId): AbilityId[] {
  return shuffle(getDraftableAbilities(excludedId))
    .slice(0, 2)
    .map((ability) => ability.id);
}

export function formatColor(color: Color): string {
  return color === 'w' ? 'Bianco' : 'Nero';
}

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];

  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }

  return copy;
}

export function isColor(value: string): value is Color {
  return COLORS.includes(value as Color);
}
