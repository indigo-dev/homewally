import type { ReactNode } from 'react';
import { t } from '../i18n';

/* Building blocks shared by the settings tabs. */
export function Group({ title, note, children }: { title?: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="set-group">
      {title && <h4 className="set-group-title">{title}</h4>}
      {children}
      {note && <p className="set-note">{note}</p>}
    </section>
  );
}

export function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="set-row">
      <div className="set-row-label">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      <div className="set-row-ctrl">{children}</div>
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <label className="switch">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        aria-label={label}
      />
      <span className="switch-track" aria-hidden />
    </label>
  );
}

export function Stepper({
  value,
  min,
  max,
  unit,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="stepper">
      <button onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={t('common.less')}>
        −
      </button>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Math.min(max, Math.max(min, Number(e.target.value) || min)))}
      />
      <span className="stepper-unit">{unit}</span>
      <button onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={t('common.more')}>
        +
      </button>
    </div>
  );
}

export function FragmentRow({ dt, dd }: { dt: string; dd: string }) {
  return (
    <>
      <dt>{dt}</dt>
      <dd>{dd}</dd>
    </>
  );
}

export interface OptionGroupItem<T extends string | number> {
  value: T;
  label: ReactNode;
}

/** Accessible single-choice segmented option picker enforcing `role="radiogroup"` / `role="radio"` (DESIGN_SYSTEM DS-07). */
export function OptionGroup<T extends string | number>({
  options,
  value,
  onChange,
  label,
  size = 'small',
  className = '',
}: {
  options: readonly OptionGroupItem<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  size?: 'default' | 'small';
  className?: string;
}) {
  const cls = ['segmented', size === 'small' ? 'small' : '', className].filter(Boolean).join(' ');
  return (
    <div className={cls} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={value === o.value ? 'active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
