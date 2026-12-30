import { DIFFICULTY_OPTIONS, type Difficulty } from '../types';

interface DifficultySelectorProps {
  value: Difficulty;
  onChange: (difficulty: Difficulty) => void;
}

export function DifficultySelector({ value, onChange }: DifficultySelectorProps) {
  return (
    <fieldset className="panel-section difficulty-fieldset">
      <legend id="difficulty-title">Difficoltà del bot</legend>
      <div className="segmented-control" aria-label="Seleziona difficoltà">
        {DIFFICULTY_OPTIONS.map((option) => (
          <label className={value === option.value ? 'segment is-active' : 'segment'} key={option.value}>
            <input
              checked={value === option.value}
              className="sr-only"
              name="difficulty"
              onChange={() => onChange(option.value)}
              type="radio"
              value={option.value}
            />
            <span title={option.description}>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
