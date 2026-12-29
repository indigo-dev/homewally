import type { ReactNode } from 'react';
import type { Member } from '../types';
import { Avatar } from './Avatar';
import { personSegmentColors } from '../lib/colors';
import { useIsDarkMode } from '../lib/hooks';

interface BaseProps {
  members: readonly Member[];
  label: string;
  avatarSize?: number;
  className?: string;
  chipClassName?: string;
  titleFor?: (member: Member, selected: boolean) => string | undefined;
}

export interface SinglePersonPickerProps extends BaseProps {
  mode: 'single';
  value: string | null;
  onChange: (memberId: string | null) => void;
  /** Optional "All / Household" option corresponding to `value === null`. */
  allOption?: { label: ReactNode };
}

export interface MultiPersonPickerProps extends BaseProps {
  mode: 'multi';
  selectedIds: readonly string[];
  onToggle: (member: Member, currentlySelected: boolean) => void;
  /** Optional "All" chip active when `selectedIds.length === 0`. */
  allOption?: { label: ReactNode; active?: boolean; onSelectAll: () => void };
}

export type PersonPickerProps = SinglePersonPickerProps | MultiPersonPickerProps;

/**
 * Shared accessible person picker (single or multi select) enforcing DESIGN_SYSTEM §6 B:
 * - Always renders `<Avatar ring={false} />` alongside the person's name
 * - Applies central WCAG-checked `personSegmentColors()` fill when selected
 * - Uses proper `radiogroup`/`radio` (single) or `group`/`aria-pressed` (multi) ARIA semantics
 */
export function PersonPicker(props: PersonPickerProps) {
  const dark = useIsDarkMode();
  const { members, label, avatarSize = 22, className = 'chip-row', chipClassName = '', titleFor } = props;

  if (props.mode === 'single') {
    const { value, onChange, allOption } = props;
    return (
      <div className={className} role="radiogroup" aria-label={label}>
        {allOption && (
          <button
            type="button"
            role="radio"
            aria-checked={value === null}
            className={`chip all ${value === null ? 'on' : ''} ${chipClassName}`.trim()}
            onClick={() => onChange(null)}
          >
            {allOption.label}
          </button>
        )}
        {members.map((m) => {
          const on = value === m.id;
          const seg = on ? personSegmentColors(m.color, dark) : null;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={on}
              title={titleFor?.(m, on)}
              className={`chip ${on ? 'on' : ''} ${chipClassName}`.trim()}
              style={seg ? { background: seg.bg, borderColor: seg.bg, color: seg.fg } : undefined}
              onClick={() => onChange(m.id)}
            >
              <Avatar member={m} size={avatarSize} ring={false} />
              <span>{m.name}</span>
            </button>
          );
        })}
      </div>
    );
  }

  const { selectedIds, onToggle, allOption } = props;
  const allOn = allOption?.active ?? selectedIds.length === 0;
  return (
    <div className={className} role="group" aria-label={label}>
      {allOption && (
        <button
          type="button"
          className={`chip all ${allOn ? 'on' : ''} ${chipClassName}`.trim()}
          aria-pressed={allOn}
          onClick={allOption.onSelectAll}
        >
          {allOption.label}
        </button>
      )}
      {members.map((m) => {
        const on = selectedIds.includes(m.id);
        const seg = on ? personSegmentColors(m.color, dark) : null;
        return (
          <button
            key={m.id}
            type="button"
            className={`chip ${on ? 'on' : ''} ${chipClassName}`.trim()}
            style={seg ? { background: seg.bg, borderColor: seg.bg, color: seg.fg } : undefined}
            aria-pressed={on}
            title={titleFor?.(m, on)}
            onClick={() => onToggle(m, on)}
          >
            <Avatar member={m} size={avatarSize} ring={false} />
            <span>{m.name}</span>
          </button>
        );
      })}
    </div>
  );
}
