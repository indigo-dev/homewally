import type { ReactNode } from 'react';
import { t } from '../i18n';
import { haptic } from '../lib/haptics';
import { useTapOrLongPress } from '../lib/hooks';
import { playSound } from '../lib/sounds';

export interface ViewTabOption<T extends string> {
  id: T;
  label: string;
  content?: ReactNode;
}

function ViewTabButton<T extends string>({
  option,
  active,
  isDefault,
  onSelect,
  onSetDefault,
}: {
  option: ViewTabOption<T>;
  active: boolean;
  isDefault: boolean;
  onSelect: () => void;
  onSetDefault: () => void;
}) {
  const press = useTapOrLongPress(
    () => {
      haptic('tap');
      onSelect();
    },
    () => {
      playSound('eventSaved');
      haptic('hit');
      onSetDefault();
    },
  );
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      className={active ? 'active' : ''}
      title={isDefault ? t('common.defaultViewCurrent') : t('common.longPressDefaultHint')}
      {...press}
    >
      {option.content ?? option.label}
    </button>
  );
}

/**
 * Segmented view switcher supporting tap-to-switch and long-press-to-set-default
 * (`AGENTS.md` §10: Default View pattern for view-mode tabs, not content filters).
 */
export function ViewTabs<T extends string>({
  options,
  value,
  defaultValue,
  ariaLabel,
  className = 'segmented',
  onChange,
  onSetDefault,
}: {
  options: readonly ViewTabOption<T>[];
  value: T;
  defaultValue: T;
  ariaLabel?: string;
  className?: string;
  onChange: (next: T) => void;
  onSetDefault: (next: T, label: string) => void;
}) {
  return (
    <div className={className} role="tablist" aria-label={ariaLabel}>
      {options.map((opt) => (
        <ViewTabButton
          key={opt.id}
          option={opt}
          active={value === opt.id}
          isDefault={defaultValue === opt.id}
          onSelect={() => onChange(opt.id)}
          onSetDefault={() => {
            onChange(opt.id);
            onSetDefault(opt.id, opt.label);
          }}
        />
      ))}
    </div>
  );
}
