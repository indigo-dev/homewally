(function () {
  const hw = window.HomeWally;
  const STRINGS = {
    de: {
      title: 'Meine Mini-App',
      subtitle: 'Nutzt HomeWally-Design-Tokens, Speicher & Dashboard-Widget.',
      settings: 'Einstellungen',
      done: 'Fertig',
      settingsNote: 'Zählerstand zurücksetzen:',
      reset: 'Auf 0 zurücksetzen',
      widgetLabel: 'Aktueller Stand',
    },
    en: {
      title: 'My Mini-App',
      subtitle: 'Uses HomeWally design tokens, storage & dashboard widget.',
      settings: 'Settings',
      done: 'Done',
      settingsNote: 'Reset counter value:',
      reset: 'Reset to 0',
      widgetLabel: 'Current count',
    },
  };

  let count = 0;

  const el = (id) => document.getElementById(id);
  const tr = () => STRINGS[hw.language === 'en' ? 'en' : 'de'];

  function renderText() {
    const s = tr();
    el('title').textContent = s.title;
    el('subtitle').textContent = s.subtitle;
    el('settings-btn').textContent = s.settings;
    el('settings-title').textContent = s.settings;
    el('settings-close').textContent = s.done;
    el('settings-note').textContent = s.settingsNote;
    el('reset-btn').textContent = s.reset;
  }

  function renderCount() {
    el('count').textContent = String(count);
  }

  async function save() {
    await hw.storage.set('count', count);
    await hw.widget.update({
      metric: String(count),
      label: tr().widgetLabel,
      updatedAt: Date.now(),
    });
  }

  async function change(delta) {
    count = Math.max(0, count + delta);
    renderCount();
    hw.feedback.sound('select');
    hw.feedback.haptic('tap');
    await save();
  }

  function setSheetOpen(open) {
    el('settings-sheet').hidden = !open;
  }

  el('inc-btn').addEventListener('click', () => void change(1));
  el('dec-btn').addEventListener('click', () => void change(-1));
  el('settings-btn').addEventListener('click', () => setSheetOpen(true));
  el('settings-close').addEventListener('click', () => setSheetOpen(false));
  el('reset-btn').addEventListener('click', async () => {
    count = 0;
    renderCount();
    hw.feedback.sound('done');
    hw.feedback.haptic('match');
    await save();
    setSheetOpen(false);
  });

  hw.onThemeChange(() => renderText());
  hw.onOpenSettings(() => setSheetOpen(true));

  renderText();
  hw.storage.get('count').then((saved) => {
    if (typeof saved === 'number' && Number.isFinite(saved)) count = saved;
    renderCount();
  });
})();
