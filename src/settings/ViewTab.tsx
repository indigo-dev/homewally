import { useStore } from '../store';
import { Group, Row, Switch } from './controls';
import { fmtHour } from '../lib/dates';
import { t } from '../i18n';

export function ViewTab() {
  const { settings, updateSettings } = useStore();
  const hours = Array.from({ length: 25 }, (_, i) => i);
  return (
    <div className="form">
      <Group>
        <div className="set-card">
          <Row label={t('settings.view.weekStarts')}>
            <div className="segmented" role="radiogroup" aria-label={t('settings.view.weekStarts')}>
              {(
                [
                  [1, t('settings.view.monday')],
                  [0, t('settings.view.sunday')],
                ] as [0 | 1, string][]
              ).map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={settings.weekStartsOn === v}
                  className={settings.weekStartsOn === v ? 'active' : ''}
                  onClick={() => updateSettings({ weekStartsOn: v })}
                >
                  {l}
                </button>
              ))}
            </div>
          </Row>
          {settings.schoolEnabled && (
            <Row label={t('settings.view.showSchool')} hint={t('settings.view.showSchoolHint')}>
              <Switch
                checked={settings.showSchoolInCalendar}
                onChange={(showSchoolInCalendar) => updateSettings({ showSchoolInCalendar })}
                label={t('settings.view.showSchool')}
              />
            </Row>
          )}
        </div>
      </Group>
      <Group title={t('settings.view.visibleTime')} note={t('settings.view.visibleTimeNote')}>
        <div className="set-card">
          <Row label={t('settings.view.dayStarts')}>
            <select
              aria-label={t('settings.view.dayStarts')}
              value={settings.dayStartHour}
              onChange={(e) => updateSettings({ dayStartHour: Number(e.target.value) })}
            >
              {hours.slice(0, 23).map((h) => (
                <option key={h} value={h}>
                  {fmtHour(h)}
                </option>
              ))}
            </select>
          </Row>
          <Row label={t('settings.view.dayEnds')}>
            <select
              aria-label={t('settings.view.dayEnds')}
              value={settings.dayEndHour}
              onChange={(e) => updateSettings({ dayEndHour: Number(e.target.value) })}
            >
              {hours.slice(settings.dayStartHour + 1).map((h) => (
                <option key={h} value={h}>
                  {fmtHour(h)}
                </option>
              ))}
            </select>
          </Row>
        </div>
      </Group>
    </div>
  );
}
