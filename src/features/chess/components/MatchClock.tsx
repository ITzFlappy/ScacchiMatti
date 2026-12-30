import type { MatchClock as MatchClockState, RiggedTurnTimer } from '../types';

interface MatchClockProps {
  clock: MatchClockState;
  activeColor: 'w' | 'b' | null;
  riggedTurnTimer: RiggedTurnTimer | null;
}

export function MatchClock({ activeColor, clock, riggedTurnTimer }: MatchClockProps) {
  return (
    <div className="game-clocks" aria-label="Cronometri partita">
      <ClockCard active={activeColor === 'b'} color="b" clock={clock} label="Nero" riggedTurnTimer={riggedTurnTimer} />
      <ClockCard active={activeColor === 'w'} color="w" clock={clock} label="Bianco" riggedTurnTimer={riggedTurnTimer} />
    </div>
  );
}

function ClockCard({
  active,
  clock,
  color,
  label,
  riggedTurnTimer
}: {
  active: boolean;
  clock: MatchClockState;
  color: 'w' | 'b';
  label: string;
  riggedTurnTimer: RiggedTurnTimer | null;
}) {
  const activeRiggedTimer = riggedTurnTimer?.color === color ? riggedTurnTimer : null;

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
      <span className="clock-label">{label}{active ? <span className="clock-turn"> · In turno</span> : null}</span>
      <div className="clock-time-row">
        <strong>{formatTime(clock.elapsed[color])}</strong>
        {activeRiggedTimer ? (
          <span
            className="clock-rigged-turn"
            aria-label={`Tempo effettivo turno ${formatTime(activeRiggedTimer.seconds)}`}
          >
            {formatTime(activeRiggedTimer.seconds)}
          </span>
        ) : null}
      </div>
      {clock.bonus[color] > 0 ? <span className="clock-bonus">+{clock.bonus[color]}s bonus</span> : null}
      {activeRiggedTimer && activeRiggedTimer.seconds >= activeRiggedTimer.penaltyThresholdSeconds ? (
        <span className="clock-bonus">Addebito {formatTime(activeRiggedTimer.penaltySeconds)}</span>
      ) : null}
    </section>
  );
}

function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}
