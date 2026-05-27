import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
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

  it('starts ScacchiMatti from the menu and shows ability cards', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('radio', { name: /ScacchiMatti/i }));
    await user.click(screen.getByRole('button', { name: /Inizia partita/i }));

    expect(screen.getByRole('heading', { level: 1, name: 'ScacchiMatti' })).toBeTruthy();
    expect(screen.getAllByText(/Nuove abilita/i).length).toBeGreaterThan(0);
  });
});
