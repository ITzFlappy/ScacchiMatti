import type { AbilityDefinition, AbilityId } from './scacchiMattiTypes';

export const SCACCHI_MATTI_ABILITIES: AbilityDefinition[] = [
  {
    id: 'royal_dice',
    title: 'Dado Reale',
    shortTitle: 'Dado',
    description:
      'Tu e l’avversario lanciate un dado. Se vinci, ottieni mosse consecutive pari alla differenza, con limite consigliato a 3.',
    category: 'chance',
    passive: false,
    requiresChoice: false,
    icon: 'dice-5',
    tone: 'gold'
  },
  {
    id: 'hungry_diagonal',
    title: 'Diagonale Vorace',
    shortTitle: 'Diagonale',
    description:
      'I tuoi alfieri possono catturare 2 pezzi sulla stessa diagonale e fermarsi sul secondo pezzo catturato.',
    category: 'capture',
    passive: true,
    requiresChoice: false,
    icon: 'route',
    tone: 'violet'
  },
  {
    id: 'siege_line',
    title: 'Linea d’Assedio',
    shortTitle: 'Assedio',
    description:
      'Le tue torri possono catturare 2 pezzi sulla stessa linea e fermarsi sul secondo pezzo catturato.',
    category: 'capture',
    passive: true,
    requiresChoice: false,
    icon: 'tower-control',
    tone: 'steel'
  },
  {
    id: 'golden_pawn',
    title: 'Pedone Dorato',
    shortTitle: 'Dorato',
    description:
      'Scegli un tuo pedone. Diventa dorato per il ciclo e si prepara a muoversi come una regina.',
    category: 'upgrade',
    passive: false,
    requiresChoice: true,
    icon: 'crown',
    tone: 'gold'
  },
  {
    id: 'black_fog',
    title: 'Nebbia Nera',
    shortTitle: 'Nebbia',
    description:
      'L’avversario vede i tuoi pezzi censurati con un punto interrogativo per questo ciclo.',
    category: 'visibility',
    passive: true,
    requiresChoice: false,
    icon: 'eye-off',
    tone: 'fog'
  },
  {
    id: 'rigged_time',
    title: 'Tempo Truccato',
    shortTitle: 'Tempo',
    description:
      'Le tue mosse risultano da 1 secondo. Se pensi 3 minuti o più, quella mossa vale 10 minuti.',
    category: 'time',
    passive: true,
    requiresChoice: false,
    icon: 'hourglass',
    tone: 'time'
  },
  {
    id: 'reinforcements',
    title: 'Rinforzi',
    shortTitle: 'Rinforzi',
    description:
      'Scegli 3 caselle libere nella tua metà campo e posiziona 3 pedoni.',
    category: 'spawn',
    passive: false,
    requiresChoice: true,
    icon: 'users',
    tone: 'ruby'
  },
  {
    id: 'arcane_draft',
    title: 'Draft Arcano',
    shortTitle: 'Draft',
    description:
      'Scegli tra 2 abilità proposte. La scelta avviene nel tuo primo turno utile.',
    category: 'draft',
    passive: false,
    requiresChoice: true,
    icon: 'sparkles',
    tone: 'indigo'
  },
  {
    id: 'royal_shield',
    title: 'Scudo Reale',
    shortTitle: 'Scudo',
    description:
      'Proteggi un tuo pezzo che non sia re o regina. La prossima cattura contro quel pezzo viene annullata.',
    category: 'defense',
    passive: false,
    requiresChoice: true,
    icon: 'shield',
    tone: 'royal'
  },
  {
    id: 'shadow_swap',
    title: 'Scambio d’Ombra',
    shortTitle: 'Scambio',
    description:
      'Scegli 2 tuoi pezzi: si scambiano posizione se lo scambio non lascia il re in scacco.',
    category: 'position',
    passive: false,
    requiresChoice: true,
    icon: 'shuffle',
    tone: 'shadow'
  }
];

export const ABILITY_BY_ID = SCACCHI_MATTI_ABILITIES.reduce(
  (lookup, ability) => {
    lookup[ability.id] = ability;
    return lookup;
  },
  {} as Record<AbilityId, AbilityDefinition>
);

export function getAbilityDefinition(id: AbilityId): AbilityDefinition {
  return ABILITY_BY_ID[id];
}

export function getDraftableAbilities(excludedId: AbilityId): AbilityDefinition[] {
  return SCACCHI_MATTI_ABILITIES.filter((ability) => ability.id !== excludedId);
}
