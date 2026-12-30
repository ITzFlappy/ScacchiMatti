import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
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
  onDraftSelect: (abilityId: AbilityId, keyboard: boolean) => void;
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
      {state.diceRoll ? createPortal(<RoyalDiceRoll roll={state.diceRoll} />, document.body) : null}

      {isReveal ? createPortal(
        <section className="ability-reveal-overlay" aria-live="polite">
          <div className="ability-slot-machine" aria-label="Nuove abilita ScacchiMatti">
            <AbilityRevealCard label="La tua abilita" activeAbility={state.active.w} />
            <AbilityRevealCard label="Abilita avversario" activeAbility={state.active.b} />
          </div>
          <div className="ability-detail-popover">
            <strong>Si parte tra {state.revealSecondsLeft}s</strong>
            <span>{state.notice}</span>
          </div>
        </section>,
        document.body
      ) : null}

      {!isReveal && !isPendingReveal ? (
        <ActiveAbilityCards active={state.active} />
      ) : null}

      {state.noChoiceTargets ? (
        <p className="ability-notice" role="status">{state.notice}</p>
      ) : null}

      {state.shieldBlock === 'single' ? (
        <p className="ability-notice" role="status">Scudo Reale esaurito. Cattura annullata, chi attacca può riprovare nello stesso turno.</p>
      ) : null}

      {state.shieldBlock === 'reply' ? (
        <p className="ability-notice" role="status">Scudo Reale esaurito. Lo scacco resta, la cattura può essere ripetuta.</p>
      ) : null}

      {state.shieldBlock === 'double' ? (
        <p className="ability-notice" role="status">Scudo Reale esaurito. Doppia cattura annullata, nessun pezzo spostato o catturato.</p>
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
      <div className="royal-dice-stage" role="group" aria-label="Lancio Dado Reale">
        <DiceFace className="royal-die-white" label="Dado bianco" value={roll.white} />
        <DiceFace className="royal-die-black" label="Dado nero" value={roll.black} />
      </div>
      <strong>{roll.message}</strong>
    </section>
  );
}

function DiceFace({ className, label, value }: { className: string; label: string; value: number }) {
  return (
    <span role="img" className={`royal-die ${className} royal-die-${value}`} aria-label={`${label}: ${value}`}>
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
    <article className={`ability-reveal-card ability-tone-${ability.tone}`}>
      <span>{label}</span>
      <div className="ability-reveal-icon">
        <Icon aria-hidden="true" size={52} />
      </div>
      <strong>{ability.title}</strong>
      <p>{ability.description}</p>
    </article>
  );
}

function ActiveAbilityCards({ active }: { active: AbilityCycleState['active'] }) {
  const [preview, setPreview] = useState<'w' | 'b' | null>(null);
  const [selected, setSelected] = useState<'w' | 'b' | null>(null);
  const panelId = useId();
  const visible = preview ?? selected;
  const definition = visible ? active[visible]?.definition : null;

  return (
    <div
      className="ability-rail"
      aria-label="Abilita attive"
      onMouseLeave={() => setPreview(null)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPreview(null);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setPreview(null);
          setSelected(null);
        }
      }}
    >
      <div className="ability-buttons">
        {(['w', 'b'] as const).map((color) => {
          const ability = active[color]?.definition;
          if (!ability) return null;

          const Icon = ICONS[ability.icon] ?? Sparkles;
          return (
            <button
              key={color}
              className={`ability-mini-card ability-tone-${ability.tone}`}
              aria-controls={panelId}
              aria-expanded={visible === color}
              aria-describedby={visible === color ? panelId : undefined}
              onMouseEnter={() => setPreview(color)}
              onFocus={() => setPreview(color)}
              onClick={() => {
                setPreview(null);
                setSelected((current) => current === color ? null : color);
              }}
              type="button"
            >
              <span className="ability-owner">{color === 'w' ? 'Tu' : 'Avversario'}</span>
              <span className="ability-title">
                <Icon aria-hidden="true" size={18} />
                <strong>{ability.shortTitle}</strong>
              </span>
            </button>
          );
        })}
      </div>
      <div id={panelId} className="ability-details" hidden={!definition}>
        {definition ? <><strong>{definition.title}</strong><p>{definition.description}</p></> : null}
      </div>
    </div>
  );
}

function ChoicePanel({
  onDraftSelect,
  state
}: {
  state: AbilityCycleState;
  onDraftSelect: (abilityId: AbilityId, keyboard: boolean) => void;
}) {
  const draftId = useId();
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
            const descriptionId = `${draftId}-${abilityId}`;

            return (
              <button
                className={`draft-option ability-tone-${ability.tone}`}
                key={abilityId}
                onClick={(event) => onDraftSelect(abilityId, event.detail === 0 && event.currentTarget === document.activeElement)}
                aria-label={ability.title}
                aria-describedby={descriptionId}
                type="button"
              >
                <strong><Icon aria-hidden="true" size={18} />{ability.title}</strong>
                <span id={descriptionId}>{ability.description}</span>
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
