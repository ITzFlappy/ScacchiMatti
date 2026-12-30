import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it } from 'vitest';
import { App } from './App';

afterEach(cleanup);

it('identifies the golden pawn and provides a direct entrance to online rooms', () => {
  render(<App />);
  expect(screen.getByRole('img', { name: /Pedone Dorato/i })).toBeTruthy();
  expect(screen.getByRole('link', { name: /online/i }).getAttribute('href')).toBe('/online');
});

it('keeps mode and bot difficulty independent when starting an offline game', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('radio', { name: /Standard/i }));
  await user.click(screen.getByRole('radio', { name: /ScacchiMatti/i }));
  expect(screen.getByRole('radio', { name: /Standard/i, checked: false })).toBeTruthy();
  await user.click(screen.getByRole('radio', { name: 'Pro' }));
  expect(screen.getByRole('radio', { name: /ScacchiMatti/i, checked: true })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: /Inizia partita/i }));
  expect(screen.getByRole('heading', { name: 'ScacchiMatti' })).toBeTruthy();
  expect(screen.getByText('Pro')).toBeTruthy();
  expect(screen.queryByRole('radio')).toBeNull();
});
