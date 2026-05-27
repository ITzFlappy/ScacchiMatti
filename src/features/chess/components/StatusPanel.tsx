import type { GameStatus } from '../types';

interface StatusPanelProps {
  status: GameStatus;
}

export function StatusPanel({ status }: StatusPanelProps) {
  return (
    <section className={`status-panel status-${status.tone}`} aria-live="polite">
      <span className="status-dot" aria-hidden="true" />
      <div>
        <h2>{status.label}</h2>
        <p>{status.detail}</p>
      </div>
    </section>
  );
}
