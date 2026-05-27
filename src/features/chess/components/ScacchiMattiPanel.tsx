import {
  Crown,
  Dice5,
  EyeOff,
  Hourglass,
  Route,
  Shield,
  Shuffle,
  Sparkles,
  TowerControl,
  Users,
  type LucideIcon
} from 'lucide-react';
import { getAbilityDefinition } from '../modes/scacchiMatti/abilityRegistry';
import type { AbilityCycleState, AbilityId, ActiveAbility } from '../modes/scacchiMatti/scacchiMattiTypes';

interface ScacchiMattiPanelProps {
  state: (AbilityCycleState & { turnsUntilNextRoll: number }) | null;
  onDraftSelect: (abilityId: AbilityId) => void;
}

const ICONS: Record<string, LucideIcon> = {
  'dice-5': Dice5,
  route: Route,
  'tower-control': TowerControl,
  crown: Crown,
  'eye-off': EyeOff,
  hourglass: Hourglass,
  users: Users,
  sparkles: Sparkles,
  shield: Shield,
  shuffle: Shuffle
};

export function ScacchiMattiPanel({ state, onDraftSelect }: ScacchiMattiPanelProps) {
  if (!state) {
    return null;
  }

  const isReveal = state.revealSecondsLeft > 0;
  const isPendingReveal = state.revealDelaySecondsLeft > 0;

  return (
    <>
      {state.diceRoll ? <RoyalDiceRoll roll={state.diceRoll} /> : null}

      {isReveal ? (
        <section className="ability-reveal-overlay" aria-live="polite">
          <div className="ability-slot-machine" aria-label="Nuove abilita ScacchiMatti">
            <AbilityRevealCard label="La tua abilita" activeAbility={state.active.w} />
            <AbilityRevealCard label="Abilita avversario" activeAbility={state.active.b} />
          </div>
          <div className="ability-detail-popover">
            <strong>Si parte tra {state.revealSecondsLeft}s</strong>
            <span>{state.notice}</span>
          </div>
        </section>
      ) : null}

      {!isReveal && !isPendingReveal ? (
        <div className="ability-rail" aria-label="Abilita attive">
          <AbilityMiniCard className="ability-mini-card-opponent" label="Avversario" activeAbility={state.active.b} />
          <AbilityMiniCard className="ability-mini-card-player" label="Tu" activeAbility={state.active.w} />
        </div>
      ) : null}

      {!isReveal && !isPendingReveal && state.pendingChoice ? (
        <ChoicePanel state={state} onDraftSelect={onDraftSelect} />
      ) : null}
    </>
  );
}

function RoyalDiceRoll({ roll }: { roll: NonNullable<AbilityCycleState['diceRoll']> }) {
  return (
    <section className="royal-dice-overlay" aria-live="assertive">
      <div className="royal-dice-stage" aria-label="Lancio Dado Reale">
        <DiceFace className="royal-die-white" label="Dado bianco" value={roll.white} />
        <DiceFace className="royal-die-black" label="Dado nero" value={roll.black} />
      </div>
      <strong>{roll.message}</strong>
    </section>
  );
}

function DiceFace({ className, label, value }: { className: string; label: string; value: number }) {
  return (
    <span className={`royal-die ${className} royal-die-${value}`} aria-label={`${label}: ${value}`}>
      {Array.from({ length: value }).map((_, index) => (
        <span aria-hidden="true" key={index} />
      ))}
    </span>
  );
}

function AbilityRevealCard({
  activeAbility,
  label
}: {
  activeAbility: ActiveAbility | null;
  label: string;
}) {
  if (!activeAbility) {
    return null;
  }

  const ability = activeAbility.definition;
  const Icon = ICONS[ability.icon] ?? Sparkles;

  return (
    <article className={`ability-reveal-card ability-tone-${ability.tone}`} title={ability.description}>
      <span>{label}</span>
      <div className="ability-reveal-icon">
        <Icon aria-hidden="true" size={52} />
      </div>
      <strong>{ability.title}</strong>
      <p>{ability.description}</p>
    </article>
  );
}

function AbilityMiniCard({
  activeAbility,
  className,
  label
}: {
  activeAbility: ActiveAbility | null;
  className: string;
  label: string;
}) {
  if (!activeAbility) {
    return null;
  }

  const ability = activeAbility.definition;
  const Icon = ICONS[ability.icon] ?? Sparkles;

  return (
    <article
      className={`ability-mini-card ${className} ability-tone-${ability.tone}`}
      title={ability.description}
    >
      <span className="ability-owner">{label}</span>
      <div className="ability-title">
        <Icon aria-hidden="true" size={18} />
        <strong>{ability.shortTitle}</strong>
      </div>
    </article>
  );
}

function ChoicePanel({
  onDraftSelect,
  state
}: {
  state: AbilityCycleState;
  onDraftSelect: (abilityId: AbilityId) => void;
}) {
  const pendingDraft = state.pendingChoice?.abilityId === 'arcane_draft' ? state.pendingChoice : null;

  if (!state.pendingChoice) {
    return null;
  }

  return (
    <div className="choice-panel board-choice-panel" aria-live="polite">
      <strong>{state.pendingChoice.color === 'w' ? 'Bianco' : 'Nero'} deve scegliere</strong>
      <span>{getAbilityDefinition(state.pendingChoice.abilityId).description}</span>
      {pendingDraft?.draftOptions ? (
        <div className="draft-options">
          {pendingDraft.draftOptions.map((abilityId) => {
            const ability = getAbilityDefinition(abilityId);
            const Icon = ICONS[ability.icon] ?? Sparkles;

            return (
              <button
                className={`draft-option ability-tone-${ability.tone}`}
                key={abilityId}
                onClick={() => onDraftSelect(abilityId)}
                title={ability.description}
                type="button"
              >
                <Icon aria-hidden="true" size={18} />
                {ability.shortTitle}
              </button>
            );
          })}
        </div>
      ) : (
        <span className="choice-help">Seleziona le caselle evidenziate sulla scacchiera.</span>
      )}
    </div>
  );
}
