import type { MatchClock as MatchClockState } from '../types';

interface MatchClockProps {
  clock: MatchClockState;
  activeColor: 'w' | 'b';
}

export function MatchClock({ activeColor, clock }: MatchClockProps) {
  return (
    <div className="game-clocks" aria-label="Cronometri partita">
      <ClockCard active={activeColor === 'b'} color="b" clock={clock} label="Nero" />
      <ClockCard active={activeColor === 'w'} color="w" clock={clock} label="Bianco" />
    </div>
  );
}

function ClockCard({
  active,
  clock,
  color,
  label
}: {
  active: boolean;
  clock: MatchClockState;
  color: 'w' | 'b';
  label: string;
}) {
  return (
    <section
      className={[
        'game-clock',
        color === 'w' ? 'game-clock-white' : 'game-clock-black',
        active ? 'is-active' : ''
      ]
        .filter(Boolean)
        .join(' ')}
      aria-current={active ? 'true' : undefined}
      aria-label={`Cronometro ${label}`}
    >
      <span className="clock-label">{label}</span>
      <strong>{formatTime(clock.elapsed[color])}</strong>
      {clock.bonus[color] > 0 ? <span className="clock-bonus">+{clock.bonus[color]}s bonus</span> : null}
    </section>
  );
}

function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}
