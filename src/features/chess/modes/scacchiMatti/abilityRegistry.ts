import type { AbilityDefinition, AbilityId } from './scacchiMattiTypes';

export const SCACCHI_MATTI_ABILITIES: AbilityDefinition[] = [
  {
    id: 'royal_dice',
    title: 'Dado Reale',
    shortTitle: 'Dado',
    description:
      'All’inizio del tuo turno lanciate un dado a testa. Se vinci, ottieni da 1 a 5 mosse extra, pari alla differenza dei dadi. Se perdi, salti il turno salvo quando devi rispondere allo scacco. Le mosse extra continuano al cambio di ciclo e terminano se dai scacco.',
    category: 'chance',
    passive: true,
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
      'Scegli un tuo pedone. Diventa dorato per il ciclo e si muove, cattura e controlla le caselle come una regina anche nel turno avversario.',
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
      'Posiziona 3 pedoni su caselle libere della tua metà campo, esclusa la traversa iniziale del re. Nessuno dei tre deve poter catturare subito.',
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
      'Proteggi un tuo pezzo che non sia re o regina. La prossima cattura contro quel pezzo viene annullata e lo scudo si esaurisce. Se la cattura è doppia, vengono annullate entrambe le prese. Chi attacca mantiene il turno e può riprovare, anche sotto scacco.',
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
      'Scambia due tuoi pezzi, escluso il re. Nessun re può risultare sotto scacco e i pezzi scambiati non devono poter catturare una regina avversaria.',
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
