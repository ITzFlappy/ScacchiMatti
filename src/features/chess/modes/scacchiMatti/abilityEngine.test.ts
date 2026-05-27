import { describe, expect, it, vi } from 'vitest';
import {
  createAbilityCycle,
  createInitialAbilityState,
  getTurnsUntilNextRoll,
  shouldRollAbilityCycle
} from './abilityEngine';

describe('ScacchiMatti ability engine', () => {
  it('starts dormant before the first three full turns', () => {
    const state = createInitialAbilityState();

    expect(state.active.w).toBeNull();
    expect(state.active.b).toBeNull();
    expect(state.revealDelaySecondsLeft).toBe(0);
    expect(state.revealSecondsLeft).toBe(0);
  });

  it('rolls only after each third completed black move', () => {
    expect(shouldRollAbilityCycle(0, 0)).toBe(false);
    expect(shouldRollAbilityCycle(5, 0)).toBe(false);
    expect(shouldRollAbilityCycle(6, 0)).toBe(true);
    expect(shouldRollAbilityCycle(6, 1)).toBe(false);
    expect(shouldRollAbilityCycle(12, 1)).toBe(true);
  });

  it('counts down full turns until the next roll', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(getTurnsUntilNextRoll)).toEqual([3, 3, 2, 2, 1, 1, 3]);
  });

  it('creates a delayed reveal cycle with active abilities for both colors', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);

    const state = createAbilityCycle(1, 3);

    expect(state.revealDelaySecondsLeft).toBe(3);
    expect(state.revealSecondsLeft).toBe(0);
    expect(state.active.w).not.toBeNull();
    expect(state.active.b).not.toBeNull();
    expect(state.goldenPawns).toEqual([]);
    expect(state.shieldedSquares).toEqual([]);

    vi.restoreAllMocks();
  });
});
