import { Play } from 'lucide-react';
import { DifficultySelector } from './DifficultySelector';
import type { Difficulty } from '../types';
import { GAME_MODE_OPTIONS, type GameMode } from '../modes/types';

interface GameMenuProps {
  difficulty: Difficulty;
  mode: GameMode;
  onDifficultyChange: (difficulty: Difficulty) => void;
  onModeChange: (mode: GameMode) => void;
  onStart: () => void;
}

export function GameMenu({
  difficulty,
  mode,
  onDifficultyChange,
  onModeChange,
  onStart
}: GameMenuProps) {
  return (
    <main className="menu-shell">
      <section className="menu-panel" aria-labelledby="menu-title">
        <p className="eyebrow">Scacchi locale</p>
        <h1 id="menu-title">Scacchi</h1>
        <p className="menu-copy">
          Scegli la difficolta e inizia una partita contro l'AI.
        </p>

        <fieldset className="panel-section mode-fieldset">
          <legend>Modalita</legend>
          <div className="mode-grid">
            {GAME_MODE_OPTIONS.map((option) => (
              <label className={mode === option.value ? 'mode-option is-active' : 'mode-option'} key={option.value}>
                <input
                  checked={mode === option.value}
                  className="sr-only"
                  name="game-mode"
                  onChange={() => onModeChange(option.value)}
                  type="radio"
                  value={option.value}
                />
                <strong>{option.label}</strong>
                <span>{option.description}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <DifficultySelector value={difficulty} onChange={onDifficultyChange} />

        <button className="start-button" onClick={onStart} type="button">
          <Play aria-hidden="true" size={20} />
          Inizia partita
        </button>
      </section>
    </main>
  );
}
