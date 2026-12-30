import { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import * as chessEngine from '../features/chess/ai/chessEngine';
import * as abilityEngine from '../features/chess/modes/scacchiMatti/abilityEngine';
import { getAbilityDefinition } from '../features/chess/modes/scacchiMatti/abilityRegistry';
import { App } from './App';

it('disposes the session before reveal and preserves only preferences across menu and restart', async () => {
  vi.useFakeTimers();
  const button = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const radio = (name: string) => screen.getByRole('radio', { name }) as HTMLInputElement;
  try {
    const ai = vi.spyOn(chessEngine, 'chooseAiMove')
      .mockReturnValueOnce({ from: 'h7', to: 'h6' })
      .mockReturnValueOnce({ from: 'g7', to: 'g6' })
      .mockReturnValueOnce({ from: 'f7', to: 'f6' });
    const createCycle = abilityEngine.createAbilityCycle;
    vi.spyOn(abilityEngine, 'createAbilityCycle').mockImplementation((cycle, turns) => ({
      ...createCycle(cycle, turns),
      active: {
        w: { definition: getAbilityDefinition('royal_dice'), color: 'w', cycle, activated: false },
        b: { definition: getAbilityDefinition('rigged_time'), color: 'b', cycle, activated: false }
      }
    }));

    const view = render(<StrictMode><App /></StrictMode>);
    expect(vi.getTimerCount()).toBe(0);
    fireEvent.click(screen.getByRole('radio', { name: /ScacchiMatti/i }));
    fireEvent.click(radio('Noob'));
    button(/Inizia partita/i);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByText('Noob')).toBeTruthy();
    for (const file of ['a', 'b', 'c']) {
      button(new RegExp(`^Casella ${file}2,`));
      button(new RegExp(`^Casella ${file}4 `));
      await act(async () => { await vi.advanceTimersByTimeAsync(320); });
    }
    expect(ai).toHaveBeenCalledTimes(3);
    expect(ai.mock.calls.map((call) => call[1])).toEqual(['noob', 'noob', 'noob']);
    button(/Ruota scacchiera/i);
    button(/Torna al menu/i);
    expect(vi.getTimerCount()).toBe(0);
    vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.99);
    for (let i = 0; i < 12; i++) {
      await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    }
    expect(ai).toHaveBeenCalledTimes(3);
    expect(radio('Noob').checked).toBe(true);
    fireEvent.click(radio('Pro'));

    for (const action of [/Inizia partita/i, /^Nuova$/i]) {
      button(action);
      expect(screen.getByRole('heading', { name: 'ScacchiMatti' })).toBeTruthy();
      expect(screen.queryByRole('radio')).toBeNull();
      expect(screen.getByText('Pro')).toBeTruthy();
      expect(screen.getByRole('button', { name: /^Casella a2, pedone bianco/ })).toBeTruthy();
      const board = screen.getByLabelText('Scacchiera interattiva');
      expect(board.querySelector('button')?.getAttribute('aria-label')).toMatch(/^Casella h1,/);
    }
    view.unmount();
  } finally {
    vi.restoreAllMocks();
    vi.useRealTimers();
  }
});
