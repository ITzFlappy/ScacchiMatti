import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Chess, type Square } from 'chess.js';
import { describe, expect, it, vi } from 'vitest';
import * as chessEngine from '../features/chess/ai/chessEngine';
import * as abilityEngine from '../features/chess/modes/scacchiMatti/abilityEngine';
import { getAbilityDefinition } from '../features/chess/modes/scacchiMatti/abilityRegistry';
import type { AbilityId } from '../features/chess/modes/scacchiMatti/scacchiMattiTypes';
import { App } from './App';

describe('App', () => {
  it('moves a white piece with click-to-move', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Inizia partita/i }));
    await user.click(screen.getByRole('button', { name: /Casella e2, pedone bianco/i }));
    await user.click(screen.getByRole('button', { name: /Casella e4 vuota, destinazione legale/i }));

    expect(await screen.findByRole('button', { name: /Casella e4, pedone bianco/i })).toBeTruthy();
  });

  it('uses one board tab stop and moves focus with the arrow keys', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Inizia partita/i }));

    const board = screen.getByRole('group', { name: 'Scacchiera interattiva' });
    expect(board.querySelectorAll('button[tabindex="0"]')).toHaveLength(1);
    const pawn = within(board).getByRole('button', { name: 'Casella e2, pedone bianco' });
    pawn.focus();
    await user.keyboard('{Enter}{ArrowUp}{ArrowUp}');

    expect(pawn.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(within(board).getByRole('button', {
      name: 'Casella e4 vuota, destinazione legale'
    }));

    await user.keyboard('{Escape}{Tab}');
    expect(pawn.getAttribute('aria-pressed')).toBeNull();
    expect(board.contains(document.activeElement)).toBe(false);
  });

  it('shows the menu first with medium as default difficulty and allows switching to pro', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole('button', { name: /Inizia partita/i })).toBeTruthy();

    const medium = screen.getByRole('radio', { name: 'Media' }) as HTMLInputElement;
    const pro = screen.getByRole('radio', { name: 'Pro' }) as HTMLInputElement;

    expect(medium.checked).toBe(true);

    await user.click(pro);

    expect(pro.checked).toBe(true);
  });

  it('starts ScacchiMatti from the menu with clocks outside the board', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('radio', { name: /ScacchiMatti/i }));
    await user.click(screen.getByRole('button', { name: /Inizia partita/i }));

    expect(screen.getByRole('heading', { level: 1, name: 'ScacchiMatti' })).toBeTruthy();
    expect(screen.queryByText(/Nuove abilita/i)).toBeNull();

    const clocks = screen.getByLabelText('Cronometri partita');
    const board = screen.getByLabelText('Scacchiera interattiva');
    expect(board.contains(clocks)).toBe(false);
  });

  it('browses previous and next board positions with arrows', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Inizia partita/i }));
    await user.click(screen.getByRole('button', { name: /Casella e2, pedone bianco/i }));
    await user.click(screen.getByRole('button', { name: /Casella e4 vuota, destinazione legale/i }));

    expect(await screen.findByRole('button', { name: /Casella e4, pedone bianco/i })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /Mostra posizione precedente/i }));
    await user.click(screen.getByRole('button', { name: /Mostra posizione precedente/i }));
    expect(screen.getByRole('button', { name: /Casella e2, pedone bianco/i })).toBeTruthy();
    expect(screen.getByText('Storico')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /Mostra posizione successiva/i }));
    await user.click(screen.getByRole('button', { name: /Mostra posizione successiva/i }));
    expect(screen.getByRole('button', { name: /Casella e4, pedone bianco/i })).toBeTruthy();
    expect(screen.getByText('Live')).toBeTruthy();
  });
});

describe('Standard game rules', () => {
  const select = (square: Square) => fireEvent.click(screen.getByRole('button', {
    name: new RegExp(`^Casella ${square}[ ,]`)
  }));
  const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

  function start() {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Inizia partita/i }));
  }

  function scriptReplies(replies: readonly (readonly [Square, Square])[]) {
    const ai = vi.spyOn(chessEngine, 'chooseAiMove');
    for (const [from, to] of replies) {
      ai.mockReturnValueOnce({ from, to });
    }
    return ai;
  }

  async function play(moves: readonly (readonly [Square, Square])[]) {
    for (const [from, to] of moves) {
      select(from);
      select(to);
      await advance(620);
    }
  }

  it('castles both pieces and removes the undone turn from the browsable history', async () => {
    vi.useFakeTimers();
    try {
      scriptReplies([['e7', 'e5'], ['b8', 'c6'], ['g8', 'f6'], ['a7', 'a6']]);
      start();
      await play([['e2', 'e4'], ['g1', 'f3'], ['f1', 'c4'], ['e1', 'g1']]);
      expect(screen.getByRole('button', { name: 'Casella g1, re bianco' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella f1, torre bianco' })).toBeTruthy();
      expect(screen.getByText('O-O')).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Annulla ultimo turno' }));
      expect(screen.getByRole('button', { name: 'Casella e1, re bianco' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella h1, torre bianco' })).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Mostra posizione precedente' }));
      expect(screen.getByRole('button', { name: 'Casella g8, cavallo nero' })).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Mostra posizione successiva' }));
      expect(screen.getByRole('button', { name: 'Casella f6, cavallo nero' })).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('captures en passant, records the victim and restores both pawns on undo', async () => {
    vi.useFakeTimers();
    try {
      scriptReplies([['a7', 'a6'], ['d7', 'd5'], ['c7', 'd6']]);
      start();
      await play([['e2', 'e4'], ['e4', 'e5']]);
      select('e5');
      expect(screen.getByRole('button', { name: 'Casella d6 vuota, destinazione legale' })).toBeTruthy();
      select('d6');
      expect(screen.getByRole('button', { name: 'Casella d5 vuota' })).toBeTruthy();
      expect(within(screen.getByRole('region', { name: 'Le tue catture' })).getByText('+1')).toBeTruthy();
      await advance(620);

      fireEvent.click(screen.getByRole('button', { name: 'Annulla ultimo turno' }));
      expect(screen.getByRole('button', { name: 'Casella e5, pedone bianco' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella d5, pedone nero' })).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('cancels and then completes underpromotion through the modal without committing an extra move', async () => {
    vi.useFakeTimers();
    try {
      const ai = scriptReplies([['h7', 'h5'], ['h5', 'h4'], ['h4', 'h3'], ['h3', 'g2']]);
      start();
      await play([['a2', 'a4'], ['a4', 'a5'], ['a5', 'a6'], ['a6', 'b7']]);
      select('b7');
      select('a8');
      const dialog = screen.getByRole('dialog', { name: 'Promozione' });
      expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Promuovi a regina' }));
      fireEvent.keyDown(dialog, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByRole('button', { name: /Casella b7, pedone bianco/ })).toBeTruthy();
      expect(ai).toHaveBeenCalledTimes(4);

      select('a8');
      fireEvent.click(screen.getByRole('button', { name: 'Promuovi a cavallo' }));
      expect(screen.getByRole('button', { name: 'Casella a8, cavallo bianco' })).toBeTruthy();
      expect(screen.getByText('bxa8=N')).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('declares a threefold draw, stops both clocks and restarts the game from Nuova', async () => {
    vi.useFakeTimers();
    try {
      scriptReplies([['g8', 'f6'], ['f6', 'g8'], ['g8', 'f6'], ['f6', 'g8']]);
      start();
      await play([['g1', 'f3'], ['f3', 'g1'], ['g1', 'f3'], ['f3', 'g1']]);
      expect(screen.getByRole('heading', { name: 'Patta' })).toBeTruthy();
      const clocks = screen.getByLabelText('Cronometri partita');
      expect(clocks.querySelector('[aria-current]')).toBeNull();
      const finished = clocks.textContent;
      await advance(3000);
      expect(clocks.textContent).toBe(finished);

      fireEvent.click(screen.getByRole('button', { name: 'Nuova' }));
      expect(screen.getByRole('heading', { name: 'Tocca a te' })).toBeTruthy();
      expect(screen.getByText('Nessuna mossa')).toBeTruthy();
      expect(within(clocks).getAllByText('0:00')).toHaveLength(2);
      await advance(1000);
      expect(within(screen.getByRole('region', { name: 'Cronometro Bianco' })).getByText('0:01')).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('credits partial seconds to the side that was actually thinking', async () => {
    vi.useFakeTimers();
    try {
      scriptReplies([['h7', 'h6'], ['g7', 'g6']]);
      start();
      const white = within(screen.getByRole('region', { name: 'Cronometro Bianco' }));
      const black = within(screen.getByRole('region', { name: 'Cronometro Nero' }));
      await advance(700);
      await play([['e2', 'e4']]);
      expect(black.getByText('0:00')).toBeTruthy();
      await advance(300);
      expect(white.getByText('0:01')).toBeTruthy();
      await play([['d2', 'd4']]);
      expect(black.getByText('0:01')).toBeTruthy();
      expect(white.getByText('0:01')).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });
});

describe('ScacchiMatti board edits', () => {
  function setFirstAbilities(white: AbilityId, black: AbilityId) {
    const createAbilityCycle = abilityEngine.createAbilityCycle;
    vi.spyOn(abilityEngine, 'createAbilityCycle').mockImplementationOnce((cycle, turns) => ({
      ...createAbilityCycle(cycle, turns),
      active: {
        w: { definition: getAbilityDefinition(white), color: 'w', cycle, activated: false },
        b: { definition: getAbilityDefinition(black), color: 'b', cycle, activated: false }
      }
    }));
  }

  const clickSquare = (square: Square) => {
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Casella ${square}[ ,]`) }));
  };

  async function advanceTime(ms: number) {
    await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  }

  const opening = [['a2', 'a4'], ['b2', 'b4'], ['c2', 'c4']] as const;

  async function playOpening(moves: readonly (readonly [Square, Square])[] = opening) {
    render(<App />);
    fireEvent.click(screen.getByRole('radio', { name: /ScacchiMatti/i }));
    fireEvent.click(screen.getByRole('button', { name: /Inizia partita/i }));

    for (const [from, to] of moves) {
      clickSquare(from);
      clickSquare(to);
      await advanceTime(620);
    }

  }

  async function finishReveal() {
    for (let second = 0; second < 8; second += 1) {
      await advanceTime(1000);
    }
  }

  async function reachFirstAbility(moves: readonly (readonly [Square, Square])[] = opening) {
    await playOpening(moves);
    await finishReveal();
  }

  it('ends a variant game after the reveal and resets its abilities on Nuova', async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'e7', to: 'e5' })
        .mockReturnValueOnce({ from: 'b8', to: 'c6' })
        .mockReturnValueOnce({ from: 'g8', to: 'f6' });
      setFirstAbilities('rigged_time', 'rigged_time');
      await reachFirstAbility([['e2', 'e4'], ['d1', 'h5'], ['f1', 'c4']]);
      expect(screen.getByLabelText('Tempo effettivo turno 0:00')).toBeTruthy();
      clickSquare('h5');
      clickSquare('f7');
      expect(screen.getByRole('heading', { name: 'Scacco matto' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella e8, re nero' }).getAttribute('aria-description')).toBe('Re sotto scacco');
      expect(screen.queryByLabelText(/Tempo effettivo turno/)).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'Nuova' }));
      expect(screen.getByRole('heading', { name: 'Tocca a te' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: /Tu Tempo/ })).toBeNull();
      expect(screen.getByRole('button', { name: 'Casella f7, pedone nero' })).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it.each([[179, 1], [180, 600]])('charges Tempo Truccato at %ss and starts its timer after the reveal', async (seconds, charge) => {
    vi.useFakeTimers();
    try {
      vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockReturnValueOnce({ from: 'g7', to: 'g6' })
        .mockReturnValueOnce({ from: 'f7', to: 'f6' });
      setFirstAbilities('rigged_time', 'black_fog');
      await playOpening();

      expect(screen.queryByLabelText(/Tempo effettivo turno/)).toBeNull();
      expect(screen.getByRole('button', { name: 'Casella f6, pedone nero' })).toBeTruthy();
      const dropTarget = screen.getByRole('button', { name: 'Casella d3 vuota' });
      fireEvent.drop(dropTarget, { dataTransfer: { getData: () => 'd2' } });
      expect(screen.getByRole('button', { name: 'Casella d2, pedone bianco' })).toBeTruthy();

      await finishReveal();
      const clock = within(screen.getByRole('region', { name: 'Cronometro Bianco' }));
      const startingTime = Number(clock.getByText(/^0:\d{2}$/, { selector: 'strong' }).textContent!.slice(2));
      expect(clock.getByLabelText('Tempo effettivo turno 0:00')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella f6, pezzo censurato' })).toBeTruthy();
      await advanceTime(seconds * 1000);
      expect(Boolean(clock.queryByText('Addebito 10:00'))).toBe(seconds >= 180);

      clickSquare('d2');
      clickSquare('d3');
      const total = startingTime + charge;
      expect(clock.getByText(`${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`, { selector: 'strong' })).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('rolls both dice on each regular turn and waits for three actual black moves after bonus moves', async () => {
    vi.useFakeTimers();
    try {
      const ai = vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockReturnValueOnce({ from: 'g7', to: 'g6' })
        .mockReturnValueOnce({ from: 'f7', to: 'f6' })
        .mockReturnValueOnce({ from: 'e7', to: 'e6' })
        .mockReturnValueOnce({ from: 'd7', to: 'd6' })
        .mockReturnValueOnce({ from: 'c7', to: 'c6' });
      setFirstAbilities('royal_dice', 'rigged_time');
      await playOpening();
      vi.spyOn(Math, 'random').mockReturnValueOnce(0.4).mockReturnValueOnce(0.2).mockReturnValue(0.2);
      await finishReveal();

      expect(screen.getByRole('group', { name: 'Lancio Dado Reale' })).toBeTruthy();
      expect(screen.getByRole('img', { name: 'Dado bianco: 3' })).toBeTruthy();
      expect(screen.getByRole('img', { name: 'Dado nero: 2' })).toBeTruthy();
      expect(screen.getByText(/Bianco vince e ottiene 1 mossa extra/)).toBeTruthy();
      await advanceTime(1500);
      expect(screen.getByText(/Mosse extra rimaste: 1 .*dopo questa/)).toBeTruthy();

      clickSquare('d2');
      clickSquare('d3');
      expect(ai).toHaveBeenCalledTimes(3);
      expect(screen.queryByLabelText('Lancio Dado Reale')).toBeNull();
      expect(screen.getByText(/Mosse extra rimaste: 1 .*inclusa questa/)).toBeTruthy();
      clickSquare('e2');
      clickSquare('e3');
      await advanceTime(620);

      for (const [from, to] of [['f2', 'f3'], ['g2', 'g3']] as const) {
        expect(screen.getByLabelText('Lancio Dado Reale')).toBeTruthy();
        await advanceTime(1500);
        clickSquare(from);
        clickSquare(to);
        await advanceTime(620);
      }

      expect(ai).toHaveBeenCalledTimes(6);
      expect(screen.getByRole('button', { name: 'Casella c6, pedone nero' })).toBeTruthy();
      expect(screen.queryByLabelText('Nuove abilita ScacchiMatti')).toBeNull();
      await advanceTime(1000);
      await advanceTime(1000);
      await advanceTime(999);
      expect(screen.queryByLabelText('Nuove abilita ScacchiMatti')).toBeNull();
      await advanceTime(1);
      expect(screen.getByLabelText('Nuove abilita ScacchiMatti')).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('passes a lost roll to the AI when the king is safe and rolls again on the next turn', async () => {
    vi.useFakeTimers();
    try {
      const ai = vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockReturnValueOnce({ from: 'g7', to: 'g6' })
        .mockReturnValueOnce({ from: 'f7', to: 'f6' })
        .mockReturnValueOnce({ from: 'e7', to: 'e6' });
      setFirstAbilities('royal_dice', 'rigged_time');
      await playOpening();
      vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.95).mockReturnValue(0.2);
      await finishReveal();

      expect(screen.getByText(/Bianco perde e salta il turno/)).toBeTruthy();
      await advanceTime(1500);
      await advanceTime(620);
      expect(ai).toHaveBeenCalledTimes(4);
      expect(screen.getByRole('button', { name: 'Casella d2, pedone bianco' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella e6, pedone nero' })).toBeTruthy();
      expect(screen.getByText(/pareggio, il turno resta normale/)).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('keeps three reinforcement pawns after the next move and AI reply', async () => {
    vi.useFakeTimers();
    try {
      const ai = vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockReturnValueOnce({ from: 'g7', to: 'g6' })
        .mockReturnValueOnce({ from: 'f7', to: 'f6' })
        .mockReturnValueOnce({ from: 'e7', to: 'e6' });
      setFirstAbilities('reinforcements', 'rigged_time');
      await reachFirstAbility();

      for (const square of ['a2', 'b2', 'c2'] as const) {
        fireEvent.click(screen.getByRole('button', { name: `Casella ${square} vuota, destinazione legale` }));
      }
      for (const square of ['a2', 'b2', 'c2'] as const) {
        expect(screen.getByRole('button', { name: `Casella ${square}, pedone bianco` })).toBeTruthy();
      }
      clickSquare('d2');
      clickSquare('d3');
      await advanceTime(620);

      const aiPosition = new Chess(ai.mock.calls[3][0]);
      for (const square of ['a2', 'b2', 'c2'] as const) {
        expect(aiPosition.get(square)).toEqual({ type: 'p', color: 'w' });
        expect(screen.getByRole('button', { name: `Casella ${square}, pedone bianco` })).toBeTruthy();
      }

      const undo = screen.getByRole('button', { name: 'Annulla ultimo turno' });
      fireEvent.click(undo);
      expect(screen.getByRole('button', { name: 'Casella a2, pedone bianco' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella d2, pedone bianco' })).toBeTruthy();

      fireEvent.click(undo);
      expect(screen.getByRole('button', { name: 'Casella a2 vuota' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella c2, pedone bianco' })).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('lets the AI move its knight from the square reached by Shadow Swap', async () => {
    vi.useFakeTimers();
    try {
      const ai = vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'b8', to: 'c6' })
        .mockReturnValueOnce({ from: 'c6', to: 'b8' })
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockImplementation((fen) => {
          const position = new Chess(fen);
          return position.get('a8')?.type === 'n'
            ? { from: 'a8', to: 'b6' }
            : { from: 'b8', to: 'c6' };
        });
      setFirstAbilities('rigged_time', 'shadow_swap');
      await reachFirstAbility();

      clickSquare('d2');
      clickSquare('d3');
      await advanceTime(620);

      expect(new Chess(ai.mock.calls[3][0]).get('a8')).toEqual({ type: 'n', color: 'b' });
      expect(screen.getByRole('button', { name: 'Casella b6, cavallo nero' })).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it.each([
    { knight: 'b1', pawn: 'a4', destination: 'b6' },
    { knight: 'g1', pawn: 'd2', destination: 'f3' }
  ] as const)('keeps a $knight–$pawn swap through the AI reply and undo', async ({ knight, pawn, destination }) => {
    vi.useFakeTimers();
    try {
      const ai = vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockReturnValueOnce({ from: 'g7', to: 'g6' })
        .mockReturnValueOnce({ from: 'f7', to: 'f6' });
      setFirstAbilities('shadow_swap', 'reinforcements');
      await reachFirstAbility();

      clickSquare(knight);
      clickSquare('e1');
      expect(screen.getByRole('button', { name: new RegExp(`^Casella ${knight}, cavallo bianco`) })).toBeTruthy();
      clickSquare(pawn);
      expect(screen.getByRole('button', { name: `Casella ${knight}, pedone bianco` })).toBeTruthy();
      clickSquare(pawn);
      clickSquare(destination);
      await advanceTime(620);

      const aiPosition = new Chess(ai.mock.calls[3][0], { skipValidation: true });
      expect(aiPosition.get(knight)).toEqual({ type: 'p', color: 'w' });
      expect(aiPosition.get(destination)).toEqual({ type: 'n', color: 'w' });
      expect(aiPosition.findPiece({ type: 'p', color: 'b' })).toHaveLength(11);

      const undo = screen.getByRole('button', { name: 'Annulla ultimo turno' });
      fireEvent.click(undo);
      expect(screen.getByRole('button', { name: `Casella ${pawn}, cavallo bianco` })).toBeTruthy();
      expect(screen.getByRole('button', { name: `Casella f7 vuota` })).toBeTruthy();
      fireEvent.click(undo);
      expect(screen.getByRole('button', { name: `Casella ${knight}, cavallo bianco` })).toBeTruthy();
      expect(screen.queryByLabelText('Abilita attive')?.textContent).toBe('');
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it.each(['keyboard', 'pointer'] as const)('explains both Arcane Draft options and lets the player shield a pawn by %s', async (input) => {
    vi.useFakeTimers();
    try {
      vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockReturnValueOnce({ from: 'g7', to: 'g6' })
        .mockReturnValueOnce({ from: 'f7', to: 'f6' })
        .mockReturnValueOnce({ from: 'e7', to: 'e6' });
      vi.spyOn(abilityEngine, 'rollDraftOptions').mockReturnValue(['royal_dice', 'royal_shield']);
      setFirstAbilities('arcane_draft', 'rigged_time');
      await reachFirstAbility();

      for (const id of ['royal_dice', 'royal_shield'] as const) {
        const ability = getAbilityDefinition(id);
        const option = screen.getByRole('button', { name: ability.title, description: ability.description });
        expect(option.textContent).toContain(ability.description);
      }
      vi.useRealTimers();
      const user = userEvent.setup({ delay: null });
      const shield = screen.getByRole('button', { name: 'Scudo Reale' });
      if (input === 'keyboard') {
        shield.focus();
        await user.keyboard('{Enter}');
        expect(document.activeElement?.getAttribute('aria-label')).toBe('Casella a4, pedone bianco, destinazione legale');
        await user.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}');
        expect(document.activeElement?.getAttribute('data-square')).toBe('e2');
        await user.keyboard('{Enter}');
      } else {
        await user.click(shield);
        expect(document.activeElement?.hasAttribute('data-square')).toBe(false);
        clickSquare('e2');
      }
      vi.useFakeTimers();
      expect(screen.queryByRole('button', { name: 'Dado Reale' })).toBeNull();
      clickSquare('e2');
      clickSquare('e4');
      await advanceTime(620);
      expect(screen.getByLabelText('Casella e4, pedone bianco').classList.contains('is-shielded')).toBe(true);
      expect(screen.getByLabelText('Casella e6, pedone nero')).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('applies the ability selected by the AI through Arcane Draft', async () => {
    vi.useFakeTimers();
    try {
      const ai = vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockReturnValueOnce({ from: 'g7', to: 'g6' })
        .mockReturnValueOnce({ from: 'f7', to: 'f6' });
      vi.spyOn(abilityEngine, 'rollDraftOptions').mockReturnValue(['reinforcements', 'shadow_swap']);
      setFirstAbilities('rigged_time', 'arcane_draft');
      await reachFirstAbility();

      clickSquare('d2');
      clickSquare('d3');
      await advanceTime(620);

      expect(new Chess(ai.mock.calls[3][0]).findPiece({ type: 'p', color: 'b' })).toHaveLength(11);
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('lets the player answer check when there is no legal Shadow Swap', async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'e7', to: 'e5' })
        .mockReturnValueOnce({ from: 'a7', to: 'a6' })
        .mockReturnValueOnce({ from: 'd8', to: 'h4' });
      setFirstAbilities('shadow_swap', 'rigged_time');
      await reachFirstAbility([['f2', 'f3'], ['g2', 'g4'], ['d2', 'd3']]);

      expect(screen.queryByText('Bianco deve scegliere')).toBeNull();
      expect(screen.getByText(/Bianco non ha bersagli validi per Scambio/)).toBeTruthy();
      clickSquare('e1');
      expect(screen.getByRole('button', { name: 'Casella d2 vuota, destinazione legale' })).toBeTruthy();
      clickSquare('d2');
      expect(screen.getByRole('button', { name: 'Casella d2, re bianco' })).toBeTruthy();
      expect(screen.queryByText(/Bianco non ha bersagli validi/)).toBeNull();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('consumes Royal Shield on the first AI capture attempt only', async () => {
    vi.useFakeTimers();
    try {
      const ai = vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockReturnValueOnce({ from: 'b7', to: 'b5' })
        .mockReturnValueOnce({ from: 'f7', to: 'f6' })
        .mockReturnValue({ from: 'b5', to: 'a4' });
      setFirstAbilities('royal_shield', 'rigged_time');
      await reachFirstAbility();

      clickSquare('a4');
      clickSquare('d2');
      clickSquare('d3');
      await advanceTime(620);
      expect(screen.getByRole('button', { name: 'Casella a4, pedone bianco' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella b5, pedone nero' })).toBeTruthy();

      expect(screen.getByText(/chi attacca può riprovare/)).toBeTruthy();
      expect(screen.getByLabelText('Cronometro Nero').getAttribute('aria-current')).toBe('true');
      expect(ai).toHaveBeenCalledTimes(4);
      expect(document.querySelectorAll('.board-square.is-shielded')).toHaveLength(0);
      await advanceTime(620);
      expect(ai).toHaveBeenCalledTimes(5);
      expect(ai.mock.calls[4][0]).toBe(ai.mock.calls[3][0]);
      expect(screen.getByLabelText('Casella a4, pedone nero')).toBeTruthy();
      expect(screen.getByLabelText('Cronometro Bianco').getAttribute('aria-current')).toBe('true');
      expect(screen.queryByText('--')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Annulla ultimo turno' }));
      expect(screen.getByLabelText('Casella a4, pedone bianco').classList.contains('is-shielded')).toBe(true);
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('lets the player retry a single capture after Royal Shield outside check', async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'b7', to: 'b5' })
        .mockReturnValueOnce({ from: 'a7', to: 'a5' })
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockReturnValueOnce({ from: 'g7', to: 'g6' });
      setFirstAbilities('rigged_time', 'royal_shield');
      await reachFirstAbility([['a2', 'a4'], ['a4', 'b5'], ['h2', 'h3']]);
      clickSquare('a1');
      clickSquare('a5');
      await advanceTime(620);
      clickSquare('a5');
      clickSquare('a8');
      expect(screen.getByText(/chi attacca può riprovare/)).toBeTruthy();
      expect(screen.getByLabelText('Cronometro Bianco').getAttribute('aria-current')).toBe('true');
      expect(screen.getByLabelText(/Casella a5, torre bianco/)).toBeTruthy();
      expect(screen.getByLabelText(/Casella a8, torre nero/).classList.contains('is-shielded')).toBe(false);
      clickSquare('a8');
      expect(screen.getByLabelText(/Casella a8, torre bianco/)).toBeTruthy();
      expect(screen.queryByText(/chi attacca può riprovare/)).toBeNull();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('plays an AI double capture and undoes the move with both captures', async () => {
    vi.useFakeTimers();
    try {
      const chooseAiMove = chessEngine.chooseAiMove;
      vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'e7', to: 'e5' })
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockReturnValueOnce({ from: 'g7', to: 'g6' })
        .mockImplementation((fen, _difficulty, moves) => chooseAiMove(fen, 'pro', moves));
      setFirstAbilities('rigged_time', 'hungry_diagonal');
      await reachFirstAbility();

      clickSquare('c4');
      clickSquare('c5');
      await advanceTime(620);

      expect(screen.getByRole('button', { name: /Casella b4, alfiere nero/ })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella c5 vuota' })).toBeTruthy();
      expect(screen.getByText('f8×c5×b4')).toBeTruthy();
      const captures = within(screen.getByRole('region', { name: 'Catture avversario' }));
      expect(captures.getByText('+2')).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Annulla ultimo turno' }));
      expect(screen.getByRole('button', { name: /Casella f8, alfiere nero/ })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella c4, pedone bianco' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella b4, pedone bianco' })).toBeTruthy();
      expect(captures.getByText('+0')).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it.each(['c4', 'b4'] as const)('blocks an AI double capture when %s is shielded then restores the shield on undo', async (protectedSquare) => {
    vi.useFakeTimers();
    try {
      const chooseAiMove = chessEngine.chooseAiMove;
      const ai = vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'e7', to: 'e5' })
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockReturnValueOnce({ from: 'g7', to: 'g6' })
        .mockImplementation((fen, _difficulty, moves) => chooseAiMove(fen, 'noob', moves));
      setFirstAbilities('royal_shield', 'hungry_diagonal');
      await reachFirstAbility();
      vi.spyOn(Math, 'random').mockReturnValue(0.9999);

      clickSquare(protectedSquare);
      clickSquare('c4');
      clickSquare('c5');
      await advanceTime(620);

      const message = /Scudo Reale esaurito\. Doppia cattura annullata/;
      expect(screen.getByText(message)).toBeTruthy();
      expect(screen.getByRole('button', { name: /Casella f8, alfiere nero/ })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella c5, pedone bianco' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella b4, pedone bianco' })).toBeTruthy();
      expect(screen.queryByText('f8×c5×b4')).toBeNull();
      expect(ai.mock.results[3].value).toMatchObject({ blockedByShield: protectedSquare === 'c4' ? 'c5' : 'b4' });

      await advanceTime(620);
      expect(screen.getByText('f8×c5×b4')).toBeTruthy();
      expect(screen.getByRole('button', { name: /Casella b4, alfiere nero/ })).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Annulla ultimo turno' }));
      expect(screen.queryByText(message)).toBeNull();
      expect(screen.getByRole('button', { name: `Casella ${protectedSquare}, pedone bianco` }).classList.contains('is-shielded')).toBe(true);
      expect(screen.getByRole('button', { name: /Casella f8, alfiere nero/ })).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('cancels a player double capture with no board move and can undo just the shield use', async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'b7', to: 'b5' })
        .mockReturnValueOnce({ from: 'a7', to: 'a5' })
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockReturnValueOnce({ from: 'g7', to: 'g6' });
      setFirstAbilities('siege_line', 'royal_shield');
      await reachFirstAbility([['a2', 'a4'], ['a4', 'b5'], ['h2', 'h3']]);
      clickSquare('h3');
      clickSquare('h4');
      await advanceTime(620);

      clickSquare('a1');
      expect(screen.getByRole('button', { name: 'Casella a8, torre nero, destinazione legale' })).toBeTruthy();
      clickSquare('a8');
      expect(screen.getByText(/Doppia cattura annullata/)).toBeTruthy();
      expect(screen.getByRole('button', { name: /Casella a1, torre bianco/ })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella a5, pedone nero' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella a8, torre nero' }).classList.contains('is-shielded')).toBe(false);
      expect(screen.queryByText('a1×a5×a8')).toBeNull();

      const undo = screen.getByRole('button', { name: 'Annulla ultimo turno' });
      fireEvent.click(undo);
      expect(screen.getByRole('button', { name: 'Casella a8, torre nero' }).classList.contains('is-shielded')).toBe(true);
      expect(screen.getByRole('button', { name: 'Casella h4, pedone bianco' })).toBeTruthy();
      for (let attempt = 0; attempt < 2; attempt += 1) {
        clickSquare('a1');
        clickSquare('a8');
      }
      expect(screen.getByText('a1×a5×a8')).toBeTruthy();
      expect(screen.getByRole('button', { name: /Casella a8, torre bianco/ })).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('highlights the second diagonal target and applies both captures for the player', async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'b7', to: 'b5' })
        .mockReturnValueOnce({ from: 'a7', to: 'a6' })
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockReturnValueOnce({ from: 'f7', to: 'f6' });
      setFirstAbilities('hungry_diagonal', 'rigged_time');
      await reachFirstAbility([['e2', 'e4'], ['g2', 'g3'], ['h2', 'h3']]);

      clickSquare('f1');
      expect(screen.getByRole('button', { name: 'Casella a6, pedone nero, destinazione legale' })).toBeTruthy();
      clickSquare('a6');
      await advanceTime(620);
      expect(screen.getByRole('button', { name: /Casella a6, alfiere bianco/ })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella b5 vuota' })).toBeTruthy();
      expect(within(screen.getByRole('region', { name: 'Le tue catture' })).getByText('+2')).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('offers the AI golden-pawn moves and restores its marker after undo', async () => {
    vi.useFakeTimers();
    try {
      const chooseAiMove = chessEngine.chooseAiMove;
      const ai = vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockReturnValueOnce({ from: 'g7', to: 'g6' })
        .mockReturnValueOnce({ from: 'f7', to: 'f6' })
        .mockReturnValueOnce({ from: 'h6', to: 'h5' })
        .mockImplementation((fen, _difficulty, moves) => chooseAiMove(fen, 'pro', moves));
      setFirstAbilities('rigged_time', 'golden_pawn');
      await reachFirstAbility();

      clickSquare('d2');
      clickSquare('d3');
      await advanceTime(620);

      const candidates = ai.mock.calls[3][2];
      expect(candidates).toContainEqual(expect.objectContaining({ from: 'a7', to: 'a4' }));
      clickSquare('e2');
      clickSquare('e3');
      await advanceTime(620);
      const move = ai.mock.results[4].value;
      expect(move).toMatchObject({ from: 'a7', captureSquares: expect.any(Array) });
      expect(screen.getByRole('button', { name: new RegExp(`^Casella ${move.to}, pedone nero, pezzo potenziato`) })).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Annulla ultimo turno' }));
      expect(screen.getByRole('button', { name: 'Casella a7, pedone nero, pezzo potenziato' })).toBeTruthy();
      expect(screen.getByLabelText('Casella e2, pedone bianco')).toBeTruthy();
      // Before Black first activated the perk there was no marker on a7.
      fireEvent.click(screen.getByRole('button', { name: 'Annulla ultimo turno' }));
      expect(screen.getByLabelText('Casella a7, pedone nero')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Casella d2, pedone bianco' })).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  const bishopOpening = [['e2', 'e4'], ['f1', 'c4'], ['a2', 'a3']] as const;

  function bishopReplies() {
    return vi.spyOn(chessEngine, 'chooseAiMove')
      .mockReturnValueOnce({ from: 'a7', to: 'a6' })
      .mockReturnValueOnce({ from: 'b7', to: 'b6' })
      .mockReturnValueOnce({ from: 'h7', to: 'h6' });
  }

  it('keeps the checked player on move after losing 2–5, then resumes the white clock', async () => {
    vi.useFakeTimers();
    try {
      const ai = vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'e7', to: 'e5' })
        .mockReturnValueOnce({ from: 'a7', to: 'a6' })
        .mockReturnValueOnce({ from: 'd8', to: 'h4' });
      setFirstAbilities('royal_dice', 'rigged_time');
      await playOpening([['f2', 'f3'], ['g2', 'g4'], ['d2', 'd3']]);
      vi.spyOn(Math, 'random').mockReturnValueOnce(0.2).mockReturnValue(0.7);
      await finishReveal();
      expect(screen.getByText(/Bianco perde ma deve rispondere allo scacco/)).toBeTruthy();
      const clock = screen.getByLabelText('Cronometro Bianco');
      const before = clock.textContent;
      await advanceTime(1500);
      expect(clock.textContent).toBe(before);
      expect(screen.queryByText(/Mosse extra rimaste/)).toBeNull();
      await advanceTime(1100);
      expect(clock.textContent).not.toBe(before);
      expect(ai).toHaveBeenCalledTimes(3);
      clickSquare('e1');
      clickSquare('d2');
      expect(screen.getByLabelText('Casella d2, re bianco')).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('stops the extra sequence on check and restores its unused moves on undo', async () => {
    vi.useFakeTimers();
    try {
      const ai = bishopReplies();
      setFirstAbilities('royal_dice', 'rigged_time');
      await playOpening(bishopOpening);
      vi.spyOn(Math, 'random').mockReturnValueOnce(0.9).mockReturnValue(0);
      await finishReveal();
      await advanceTime(1500);
      clickSquare('a3');
      clickSquare('a4');
      expect(screen.getByText(/Mosse extra rimaste: 5 .*inclusa questa/)).toBeTruthy();
      clickSquare('c4');
      clickSquare('f7');
      await advanceTime(620);
      expect(screen.queryByText(/Mosse extra rimaste/)).toBeNull();
      expect(ai.mock.results[3].value).toMatchObject({ from: 'e8', to: 'f7' });
      expect(screen.getByText(/pareggio, il turno resta normale/)).toBeTruthy();
      await advanceTime(1500);
      fireEvent.click(screen.getByRole('button', { name: 'Annulla ultimo turno' }));
      expect(screen.queryByLabelText('Lancio Dado Reale')).toBeNull();
      clickSquare('a4');
      clickSquare('a5');
      await advanceTime(620);
      expect(ai).toHaveBeenCalledTimes(4);
      fireEvent.click(screen.getByRole('button', { name: 'Annulla ultimo turno' }));
      expect(screen.getByLabelText('Casella a4, pedone bianco')).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('lets the bot retry its sole escape Kxf7 after a shielded Bxf7+', async () => {
    vi.useFakeTimers();
    try {
      const ai = bishopReplies();
      setFirstAbilities('royal_shield', 'rigged_time');
      await reachFirstAbility(bishopOpening);
      clickSquare('c4');
      clickSquare('c4');
      clickSquare('f7');
      await advanceTime(620);
      expect(screen.getByText(/Lo scacco resta/)).toBeTruthy();
      expect(screen.getByLabelText(/Casella e8, re nero/).classList.contains('is-check')).toBe(true);
      expect(screen.getByLabelText(/Casella f7, alfiere bianco/).classList.contains('is-shielded')).toBe(false);
      expect(screen.getByLabelText('Cronometro Nero').getAttribute('aria-current')).toBe('true');
      await advanceTime(620);
      expect(ai.mock.calls[3][0]).toBe(ai.mock.calls[4][0]);
      expect(screen.getByLabelText('Casella f7, re nero')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Annulla ultimo turno' }));
      expect(screen.getByLabelText(/Casella c4, alfiere bianco/).classList.contains('is-shielded')).toBe(true);
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('checks along the e-file with a golden pawn and restricts the real bot replies', async () => {
    vi.useFakeTimers();
    try {
      const ai = bishopReplies();
      setFirstAbilities('golden_pawn', 'royal_dice');
      await reachFirstAbility(bishopOpening);
      vi.spyOn(Math, 'random').mockReturnValueOnce(0.9).mockReturnValue(0.1);
      clickSquare('e4');
      clickSquare('e4');
      clickSquare('e7');
      expect(screen.getByLabelText(/Casella e8, re nero/).classList.contains('is-check')).toBe(true);
      expect(screen.getByText(/Nero perde ma deve rispondere allo scacco/)).toBeTruthy();
      await advanceTime(1500);
      await advanceTime(620);
      expect(ai.mock.results[3].value).toMatchObject({ to: 'e7' });
      fireEvent.click(screen.getByRole('button', { name: 'Annulla ultimo turno' }));
      expect(screen.getByLabelText(/Casella e4, pedone bianco, pezzo potenziato/)).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('ends the game on golden mate before rolling dice and restores play on undo', async () => {
    vi.useFakeTimers();
    try {
      const ai = bishopReplies();
      setFirstAbilities('golden_pawn', 'royal_dice');
      await reachFirstAbility([['e2', 'e4'], ['f1', 'c4'], ['f2', 'f4']]);
      clickSquare('f4');
      clickSquare('f4');
      clickSquare('f7');
      expect(screen.getByText('Scacco matto')).toBeTruthy();
      expect(screen.getByText('f4×f7#')).toBeTruthy();
      expect(screen.queryByLabelText('Lancio Dado Reale')).toBeNull();
      const clocks = screen.getByLabelText('Cronometri partita');
      const ended = clocks.textContent;
      await advanceTime(9000);
      expect(clocks.textContent).toBe(ended);
      expect(ai).toHaveBeenCalledTimes(3);
      fireEvent.click(screen.getByRole('button', { name: 'Annulla ultimo turno' }));
      expect(screen.queryByText('Scacco matto')).toBeNull();
      expect(screen.getByLabelText(/Casella f4, pedone bianco, pezzo potenziato/)).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('does not reveal new abilities when the third black move delivers mate', async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'e7', to: 'e5' })
        .mockReturnValueOnce({ from: 'a7', to: 'a6' })
        .mockReturnValueOnce({ from: 'd8', to: 'h4' });
      const roll = vi.spyOn(abilityEngine, 'createAbilityCycle');
      await playOpening([['a2', 'a3'], ['f2', 'f3'], ['g2', 'g4']]);
      expect(screen.getByRole('heading', { name: 'Hai perso' })).toBeTruthy();
      await finishReveal();
      expect(roll).not.toHaveBeenCalled();
      expect(screen.queryByLabelText('Nuove abilita ScacchiMatti')).toBeNull();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('undoes during the first dice roll without letting the old timer skip the restored turn', async () => {
    vi.useFakeTimers();
    try {
      const ai = bishopReplies();
      setFirstAbilities('royal_dice', 'rigged_time');
      await playOpening(bishopOpening);
      vi.spyOn(Math, 'random').mockReturnValueOnce(0.2).mockReturnValue(0.7);
      await finishReveal();
      expect(screen.getByText(/Bianco perde e salta il turno/)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Annulla ultimo turno' }));
      expect(screen.getByLabelText('Casella a2, pedone bianco')).toBeTruthy();
      await advanceTime(2300);
      expect(ai).toHaveBeenCalledTimes(3);
      expect(screen.getByRole('heading', { name: 'Tocca a te' })).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('keeps black reinforcements through a white dice turn and removes them when undoing their activation', async () => {
    vi.useFakeTimers();
    try {
      const ai = bishopReplies();
      setFirstAbilities('royal_dice', 'reinforcements');
      await playOpening(bishopOpening);
      vi.spyOn(Math, 'random').mockReturnValueOnce(0.4).mockReturnValue(0.2);
      await finishReveal();
      await advanceTime(1500);
      clickSquare('a3');
      clickSquare('a4');
      await advanceTime(620);
      expect(ai).toHaveBeenCalledTimes(3);
      clickSquare('d2');
      clickSquare('d3');
      await advanceTime(620);
      expect(new Chess(ai.mock.calls[3][0]).findPiece({ color: 'b', type: 'p' })).toHaveLength(11);
      expect(screen.getAllByRole('button', { name: /Casella .+, pedone nero/ })).toHaveLength(11);

      fireEvent.click(screen.getByRole('button', { name: 'Annulla ultimo turno' }));
      expect(screen.getAllByRole('button', { name: /Casella .+, pedone nero/ })).toHaveLength(8);
      expect(screen.getByLabelText('Casella a4, pedone bianco')).toBeTruthy();
      expect(screen.getByLabelText('Casella d2, pedone bianco')).toBeTruthy();
      expect(screen.queryByLabelText('Lancio Dado Reale')).toBeNull();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('consumes the victim shield on an AI en passant attempt', async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'e7', to: 'e5' })
        .mockReturnValueOnce({ from: 'e5', to: 'e4' })
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockReturnValue({ from: 'e4', to: 'd3' });
      setFirstAbilities('royal_shield', 'rigged_time');
      await reachFirstAbility([['a2', 'a3'], ['b2', 'b3'], ['c2', 'c3']]);
      clickSquare('d2');
      clickSquare('d2');
      clickSquare('d4');
      await advanceTime(620);
      expect(screen.getByLabelText('Casella d4, pedone bianco').classList.contains('is-shielded')).toBe(false);
      expect(screen.getByLabelText('Casella e4, pedone nero')).toBeTruthy();
      expect(screen.getByLabelText('Casella d3 vuota')).toBeTruthy();
      await advanceTime(620);
      expect(screen.getByLabelText('Casella d3, pedone nero')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Annulla ultimo turno' }));
      expect(screen.getByLabelText('Casella d2, pedone bianco').classList.contains('is-shielded')).toBe(true);
      expect(screen.getByLabelText('Casella d4 vuota').classList.contains('is-shielded')).toBe(false);
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('restores the shield to e2 on undo, including across a new cycle', async () => {
    vi.useFakeTimers();
    try {
      const ai = vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'a7', to: 'a6' })
        .mockReturnValueOnce({ from: 'b7', to: 'b6' })
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockReturnValueOnce({ from: 'g7', to: 'g6' })
        .mockReturnValueOnce({ from: 'g7', to: 'g6' })
        .mockReturnValueOnce({ from: 'd7', to: 'd6' })
        .mockReturnValueOnce({ from: 'c7', to: 'c6' });
      setFirstAbilities('royal_shield', 'rigged_time');
      await reachFirstAbility();
      const undo = () => fireEvent.click(screen.getByRole('button', { name: 'Annulla ultimo turno' }));
      const markers = () => Array.from(document.querySelectorAll('.board-square.is-shielded'),
        square => square.getAttribute('data-square'));
      clickSquare('e2');
      expect(markers()).toEqual(['e2']);
      clickSquare('e2');
      clickSquare('e4');
      await advanceTime(620);
      expect(ai.mock.calls[3][3]?.shieldedSquares).toEqual(['e4']);
      expect(markers()).toEqual(['e4']);
      undo();
      expect(screen.getByLabelText('Casella e2, pedone bianco')).toBeTruthy();
      expect(screen.getByLabelText('Casella e4 vuota')).toBeTruthy();
      expect(markers()).toEqual(['e2']);
      for (const [from, to] of [['g2', 'g3'], ['h2', 'h3'], ['e2', 'e4']] as const) {
        clickSquare(from);
        clickSquare(to);
        await advanceTime(620);
      }
      expect(markers()).toEqual([]);
      undo();
      expect(markers()).toEqual(['e2']);
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('moves the royal shield with the rook during castling and restores it on undo', async () => {
    vi.useFakeTimers();
    try {
      const ai = bishopReplies().mockReturnValueOnce({ from: 'g7', to: 'g6' });
      setFirstAbilities('royal_shield', 'rigged_time');
      await reachFirstAbility([['e2', 'e4'], ['g1', 'f3'], ['f1', 'c4']]);
      clickSquare('h1');
      clickSquare('e1');
      clickSquare('g1');
      await advanceTime(620);
      expect(ai.mock.calls[3][3]?.shieldedSquares).toEqual(['f1']);
      expect(screen.getByLabelText('Casella f1, torre bianco').classList.contains('is-shielded')).toBe(true);
      fireEvent.click(screen.getByRole('button', { name: 'Annulla ultimo turno' }));
      expect(screen.getByLabelText('Casella h1, torre bianco').classList.contains('is-shielded')).toBe(true);
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('records a mating bishop double capture with the mate suffix', async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'e7', to: 'e5' })
        .mockReturnValueOnce({ from: 'f8', to: 'c5' })
        .mockReturnValueOnce({ from: 'd8', to: 'h4' })
        .mockImplementationOnce((_fen, _difficulty, moves) => moves?.find(move => move.to === 'f2') ?? null);
      setFirstAbilities('rigged_time', 'hungry_diagonal');
      await reachFirstAbility([['b1', 'c3'], ['c3', 'd5'], ['d5', 'e3']]);
      clickSquare('a2');
      clickSquare('a3');
      await advanceTime(620);
      expect(screen.getByRole('heading', { name: 'Hai perso' })).toBeTruthy();
      expect(screen.getByText('c5×e3×f2#')).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('shows the shield at its historical square and restores Live', async () => {
    vi.useFakeTimers();
    try {
      bishopReplies().mockReturnValueOnce({ from: 'g7', to: 'g6' });
      setFirstAbilities('royal_shield', 'rigged_time');
      await reachFirstAbility();
      clickSquare('e2');
      clickSquare('e2');
      clickSquare('e4');
      await advanceTime(620);
      const previous = screen.getByLabelText('Mostra posizione precedente');
      const next = screen.getByLabelText('Mostra posizione successiva');
      fireEvent.click(previous);
      fireEvent.click(previous);
      expect(screen.getByLabelText('Casella e2, pedone bianco').classList.contains('is-shielded')).toBe(true);
      expect(screen.getByLabelText('Casella e4 vuota').classList.contains('is-shielded')).toBe(false);
      fireEvent.click(next);
      fireEvent.click(next);
      expect(screen.getByLabelText('Casella e4, pedone bianco').classList.contains('is-shielded')).toBe(true);
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('announces reinforcement selection only in Live and retains it across history', async () => {
    vi.useFakeTimers();
    try {
      bishopReplies();
      setFirstAbilities('reinforcements', 'rigged_time');
      await reachFirstAbility();
      clickSquare('a2');
      const preview = 'Casella a2, pedone di rinforzo provvisorio';
      expect(screen.getByLabelText(preview).getAttribute('aria-pressed')).toBe('true');
      for (let i = 0; i < 6; i++) fireEvent.click(screen.getByLabelText('Mostra posizione precedente'));
      expect(screen.getByLabelText('Casella a2, pedone bianco')).toBeTruthy();
      expect(document.querySelector('.reinforcement-ghost')).toBeNull();
      for (let i = 0; i < 6; i++) fireEvent.click(screen.getByLabelText('Mostra posizione successiva'));
      expect(screen.getByLabelText(preview)).toBeTruthy();
      clickSquare('a2');
      expect(screen.queryByLabelText(preview)).toBeNull();
      expect(screen.getByLabelText('Casella a2 vuota, destinazione legale')).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it.each(['normal', 'check', 'reroll', 'golden'])('reveals cycle two on the sixth black move and respects remaining dice moves (%s)', async (scenario) => {
    const golden = scenario === 'golden';
    const reroll = scenario === 'reroll';
    const givesCheck = scenario === 'check';
    vi.useFakeTimers();
    try {
      const ai = vi.spyOn(chessEngine, 'chooseAiMove')
        .mockReturnValueOnce({ from: 'e7', to: 'e5' })
        .mockReturnValueOnce({ from: 'a7', to: 'a6' })
        .mockReturnValueOnce({ from: 'b7', to: 'b6' })
        .mockReturnValueOnce({ from: 'h7', to: 'h6' })
        .mockReturnValueOnce({ from: 'g7', to: 'g6' })
        .mockReturnValueOnce(golden ? { from: 'h6', to: 'h5' } : { from: 'c7', to: 'c6' })
        .mockImplementationOnce((_, _difficulty, moves) => {
          if (golden) return moves?.find(move => move.from === 'c7' && move.to === 'c3') ?? null;
          return givesCheck ? { from: 'd8', to: 'h4' } : { from: 'd7', to: 'd6' };
        })
        .mockReturnValueOnce(golden ? { from: 'd7', to: 'd6' } : { from: 'h6', to: 'h5' });
      setFirstAbilities('rigged_time', 'royal_dice');
      await reachFirstAbility(golden ? [['a2', 'a4'], ['b2', 'b4'], ['d2', 'd4']] : opening);
      vi.mocked(abilityEngine.createAbilityCycle).mockRestore();
      setFirstAbilities('rigged_time', golden ? 'golden_pawn' : reroll ? 'royal_dice' : 'rigged_time');
      vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(reroll ? 0.55 : 0.7);
      clickSquare('f2');
      clickSquare('f3');
      expect(screen.getByLabelText(reroll ? 'Dado nero: 4' : 'Dado nero: 5')).toBeTruthy();
      expect(screen.getByLabelText('Dado bianco: 1')).toBeTruthy();
      expect(screen.getByText(`Dado Reale: Nero vince e ottiene ${reroll ? 3 : 4} mosse extra.`)).toBeTruthy();
      await advanceTime(1500);
      for (let move = 4; move <= 6; move++) {
        await advanceTime(620);
        expect(ai).toHaveBeenCalledTimes(move);
      }
      expect(abilityEngine.createAbilityCycle).toHaveBeenCalledWith(2, 6);
      await finishReveal();
      expect(ai).toHaveBeenCalledTimes(6);
      expect(screen.queryByLabelText('Lancio Dado Reale')).toBeNull();

      // A check on the fourth move forfeits the fifth. A 4–1 roll has only four moves.
      await advanceTime(620);
      expect(ai).toHaveBeenCalledTimes(7);
      await advanceTime(620);
      await advanceTime(620);
      expect(ai).toHaveBeenCalledTimes(scenario === 'normal' ? 8 : 7);
      if (golden) {
        expect(screen.getByLabelText(/Casella c3, pedone nero/)).toBeTruthy();
        clickSquare('b1');
        clickSquare('c3');
        expect(screen.getByLabelText(/Casella c3, cavallo bianco/)).toBeTruthy();
      } else {
        expect(screen.getByLabelText(givesCheck ? /^Casella h4, regina/ : reroll ? /Casella d6, pedone/ : /Casella h5, pedone/)).toBeTruthy();
        clickSquare('g2');
        clickSquare('g3');
        expect(screen.getByLabelText('Casella g3, pedone bianco')).toBeTruthy();
      }
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });
});
