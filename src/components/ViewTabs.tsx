import type { ReactNode } from 'react';
import { haptic } from '../lib/haptics';

export interface ViewTabOption<T extends string> {
  id: T;
  label: string;
  content?: ReactNode;
}

/**
 * Clean segmented view switcher.
 * Default start view is determined by feature/view ordering in Settings rather than long-press.
 */
export function ViewTabs<T extends string>({
  options,
  value,
  ariaLabel,
  className = 'segmented',
  onChange,
}: {
  options: readonly ViewTabOption<T>[];
  value: T;
  ariaLabel?: string;
  className?: string;
  onChange: (next: T) => void;
}) {
  return (
    <div className={className} role="tablist" aria-label={ariaLabel}>
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          role="tab"
          aria-selected={value === opt.id}
          className={value === opt.id ? 'active' : ''}
          onClick={() => {
            haptic('tap');
            onChange(opt.id);
          }}
        >
          {opt.content ?? opt.label}
        </button>
      ))}
    </div>
  );
}
