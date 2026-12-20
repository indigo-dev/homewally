import { useStore } from '../store';
import { Group, OptionGroup, Row, Switch } from './controls';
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
            <OptionGroup<0 | 1>
              size="default"
              label={t('settings.view.weekStarts')}
              value={settings.weekStartsOn}
              onChange={(weekStartsOn) => updateSettings({ weekStartsOn })}
              options={[
                { value: 1, label: t('settings.view.monday') },
                { value: 0, label: t('settings.view.sunday') },
              ]}
            />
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
