import { ArrowRight, Users } from 'lucide-react';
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
      <div className="menu-emblem">
        <img src="/pieces/wp.png" alt="Pedone Dorato" />
        <span aria-hidden="true">★</span>
      </div>
      <section className="menu-panel" aria-labelledby="menu-title">
        <header>
          <p><span aria-hidden="true">◆</span> Partita offline · Contro IA</p>
          <h1 id="menu-title">Scacchi<i>Matti</i></h1>
        </header>

        <fieldset className="panel-section mode-fieldset">
          <legend>Modalità</legend>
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
                <img alt="" src={option.value === 'standard' ? '/pieces/wk.png' : '/pieces/wp.png'} />
                <span>
                  <strong>{option.label}</strong>
                  {option.value === 'standard' ? 'Scacchi classici, senza abilità.' : 'Nuove abilità ogni 3 mosse del Nero.'}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <DifficultySelector value={difficulty} onChange={onDifficultyChange} />

        <button className="start-button" onClick={onStart} type="button">
          Inizia partita <ArrowRight aria-hidden="true" size={20} />
        </button>
        <a href="/online"><Users aria-hidden="true" size={19} /> Stanze online</a>
      </section>
    </main>
  );
}
