import { isValidElement, createContext, useContext, useId, type ReactNode } from 'react';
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

const RowLabel = createContext('');
export function Row({ label, hint, icon, children }: { label: string; hint?: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <div
      className={icon ? 'set-row has-icon' : 'set-row'}
      onClick={
        isValidElement(children) && children.type === Switch
          ? (event) => {
              if (event.target instanceof Element && !event.target.closest('label,button,input,a,select,textarea'))
                event.currentTarget.querySelector<HTMLInputElement>('input[role=switch]')?.click();
            }
          : undefined
      }
    >
      {icon && (
        <span className="set-row-icon" aria-hidden>
          {icon}
        </span>
      )}
      <div className="set-row-label">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      <RowLabel.Provider value={label}>
        <div className="set-row-ctrl">{children}</div>
      </RowLabel.Provider>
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
  const label = useContext(RowLabel);
  const unitId = useId();
  return (
    <div className="stepper">
      <button onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={label + ' · ' + t('common.less')}>
        −
      </button>
      <input
        type="number"
        aria-label={label}
        aria-describedby={unitId}
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Math.min(max, Math.max(min, Number(e.target.value) || min)))}
      />
      <span className="stepper-unit" id={unitId}>
        {unit}
      </span>
      <button onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={label + ' · ' + t('common.more')}>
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

export { OptionGroup, type OptionGroupItem } from '../components/OptionGroup';
