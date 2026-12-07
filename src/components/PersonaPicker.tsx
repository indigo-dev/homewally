import type { CSSProperties } from 'react';
import { t } from '../i18n';
import { PERSONAS, personaAccent, type PersonaId, type PersonaTemplate } from '../lib/personas';
import { useStore } from '../store';
import './personaPicker.css';

interface Props {
  selectedId?: PersonaId | null;
  onSelect: (persona: PersonaTemplate) => void;
  compact?: boolean;
}

export function PersonaPicker({ selectedId, onSelect, compact }: Props) {
  const { settings } = useStore();
  return (
    <div className={`persona-grid ${compact ? 'compact' : ''}`}>
      {PERSONAS.map((p) => {
        const active = selectedId === p.id;
        const accent = personaAccent(p, settings);
        return (
          <button
            key={p.id}
            type="button"
            className={`persona-card ${active ? 'on' : ''}`}
            style={{ '--persona-color': accent } as CSSProperties}
            onClick={() => onSelect(p)}
            aria-pressed={active}
          >
            <div className="persona-card-top">
              <span className="persona-orb" aria-hidden>
                {p.icon}
              </span>
              <div className="persona-head-text">
                <strong>{t(`personas.${p.id}.title`)}</strong>
                <span className="persona-style-badge">{t(`styles.${p.style}.label`)}</span>
              </div>
              {active && (
                <span className="persona-check" aria-hidden>
                  ✓
                </span>
              )}
            </div>

            <p className="persona-desc">{t(`personas.${p.id}.desc`)}</p>

            <div className="persona-chips" aria-hidden>
              {p.highlights.map((em, i) => (
                <span key={i} className="persona-chip">
                  {em}
                </span>
              ))}
            </div>
          </button>
        );
      })}
    </div>
  );
}
