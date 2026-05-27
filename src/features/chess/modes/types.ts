export type GameMode = 'standard' | 'scacchiMatti';

export interface GameModeOption {
  value: GameMode;
  label: string;
  description: string;
}

export const GAME_MODE_OPTIONS: GameModeOption[] = [
  {
    value: 'standard',
    label: 'Standard',
    description: 'Scacchi classici contro AI.'
  },
  {
    value: 'scacchiMatti',
    label: 'ScacchiMatti',
    description: 'Abilita casuali ogni 3 turni completi.'
  }
];
