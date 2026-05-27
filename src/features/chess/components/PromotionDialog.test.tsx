import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PromotionDialog } from './PromotionDialog';

describe('PromotionDialog', () => {
  const pendingPromotion = {
    from: 'e7',
    to: 'e8',
    color: 'w'
  } as const;

  it('focuses the first promotion option when opened', () => {
    render(
      <PromotionDialog pendingPromotion={pendingPromotion} onCancel={vi.fn()} onPromote={vi.fn()} />
    );

    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Promuovi a regina/i }));
  });

  it('traps tab focus inside the dialog and closes with Escape', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();

    render(
      <PromotionDialog pendingPromotion={pendingPromotion} onCancel={onCancel} onPromote={vi.fn()} />
    );

    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Annulla/i }));

    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
