import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_SYNC_DOMAINS, EXCLUDED_DOMAINS, EXTENDED_DOMAINS } from '../backends/firebase/domain-sync.mjs';
import { EXCLUDED_LOCAL_DOMAINS, EXTENDED_SYNC_DOMAINS, SYNC_DOMAINS } from '../src/lib/familyDomains';
import { BUILTIN_MINI_APP_DEFS } from '../src/modules/registry';

function listTsxFiles(dir, relBase = 'src') {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    const rel = join(relBase, entry.name);
    if (entry.isDirectory()) out.push(...listTsxFiles(full, rel));
    else if (entry.isFile() && entry.name.endsWith('.tsx')) out.push(rel);
  }
  return out;
}

describe('HomeWally design & native bridge guardrails (AGENTS.md)', () => {
  it('ensures every dashboard widget <Head> passes a Wapp iconName', () => {
    const dir = join(process.cwd(), 'src', 'dashboard', 'widgets');
    const files = readdirSync(dir).filter((f) => f.endsWith('Widget.tsx') || f.endsWith('Widgets.tsx'));
    expect(files.length).toBeGreaterThan(15);

    const violations = [];
    for (const file of files) {
      const src = readFileSync(join(dir, file), 'utf8');
      for (const match of src.matchAll(/<Head\b[^>]*>/g)) {
        if (!match[0].includes('iconName=')) {
          violations.push(`${file}: ${match[0]} is missing iconName=`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('never hides .dw-head-icon on narrow dashboard tiles and enforces inner padding on widget bodies', () => {
    const css = readFileSync(join(process.cwd(), 'src', 'dashboard', 'dashboard.css'), 'utf8');
    expect(css).not.toMatch(/\.dw-head-icon\s*\{[^}]*display:\s*none/);

    for (const selector of [
      '.dw-miniapp-body',
      '.w-meal-s',
      '.w-meal-list',
      '.w-waste-s',
      '.w-waste-list',
      '.w-cyc-body',
      '.w-trn-body',
      '.w-std-s',
      '.w-std-list',
      '.w-dep-s',
      '.w-dep-list',
      '.w-timer-s',
      '.w-timer-list',
    ]) {
      const esc = selector.replace('.', '\\.');
      expect(css, `Missing inner padding on ${selector} in dashboard.css`).toMatch(new RegExp(`${esc}\\s*\\{[^}]*padding:`));
    }
  });

  it('marks tinted non-avatar .chip.on buttons with .tinted so text contrast stays readable in all themes', () => {
    const files = listTsxFiles(join(process.cwd(), 'src'));
    const violations = [];
    for (const rel of files) {
      const src = readFileSync(join(process.cwd(), rel), 'utf8');
      for (const match of src.matchAll(/<button[^>]*className=\{`chip[^`]*`\}[^>]*>[\s\S]*?<\/button>/g)) {
        const snippet = match[0];
        if (snippet.includes('color-mix') && !snippet.includes('<Avatar') && !snippet.includes('tinted')) {
          violations.push(`${rel}: tinted non-avatar chip missing .tinted class`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('exposes every AppLauncherPlugin method declared in launcher.ts as a @PluginMethod in Java', () => {
    const javaSrc = readFileSync(
      join(process.cwd(), 'android', 'app', 'src', 'main', 'java', 'io', 'github', 'indigodev', 'homewally', 'AppLauncherPlugin.java'),
      'utf8',
    );
    for (const method of [
      'consumeRecoveryStart',
      'getApps',
      'getAppIcon',
      'launch',
      'openSettings',
      'openAppInfo',
      'uninstall',
      'isDefaultLauncher',
      'isDefaultAssistant',
      'setKeepAwake',
      'setSystemBars',
      'getBattery',
      'getDeviceInfo',
      'saveTextFile',
    ]) {
      expect(javaSrc, `Missing @PluginMethod ${method} in AppLauncherPlugin.java`).toMatch(
        new RegExp(`@PluginMethod\\s+public\\s+void\\s+${method}\\s*\\(`),
      );
    }
  });

  it('never renders double-plus (++ or + +) labels on Add buttons across TSX and i18n', () => {
    const plusKeys = new Set();
    for (const langFile of ['src/i18n/de.ts', 'src/i18n/en.ts']) {
      const lines = readFileSync(join(process.cwd(), langFile), 'utf8').split(/\r?\n/);
      const stack = [];
      for (const line of lines) {
        const singleObj = line.match(/^\s*([a-zA-Z0-9_]+)\s*:\s*\{(.+)\},?\s*$/);
        if (singleObj) {
          for (const m of singleObj[2].matchAll(/([a-zA-Z0-9_]+)\s*:\s*(['"])([^'"]*)\2/g)) {
            if (m[3].trimStart().startsWith('+')) plusKeys.add([...stack, singleObj[1], m[1]].join('.'));
          }
          continue;
        }
        const open = line.match(/^\s*(?:export\s+const\s+\w+\s*=\s*|([a-zA-Z0-9_]+)\s*:\s*)\{\s*$/);
        if (open) {
          if (open[1]) stack.push(open[1]);
          continue;
        }
        if (/^\s*\}(?:\s+as\s+const)?[;,]?\s*$/.test(line)) {
          if (stack.length > 0) stack.pop();
          continue;
        }
        const kv = line.match(/^\s*([a-zA-Z0-9_]+)\s*:\s*(['"])((?:\\.|(?!\2).)*)\2/);
        if (kv && kv[3].trimStart().startsWith('+')) {
          plusKeys.add([...stack, kv[1]].join('.'));
        }
      }
    }

    const files = listTsxFiles(join(process.cwd(), 'src'));
    const violations = [];
    for (const rel of files) {
      const lines = readFileSync(join(process.cwd(), rel), 'utf8').split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (/(?:>|['"`])\s*\+\s*\+/.test(line)) {
          violations.push(`${rel}:${i + 1}: literal double plus (${line.trim()})`);
        }
        const m = line.match(/\+[^\n<]*\{t\(['"]([^'"]+)['"]/);
        if (m && plusKeys.has(m[1])) {
          violations.push(`${rel}:${i + 1}: prefix '+' combined with i18n key '${m[1]}' that already starts with '+'`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('does not reintroduce long-press default-view selection in ViewTabs or Calendar Header', () => {
    const viewTabs = readFileSync(join(process.cwd(), 'src', 'components', 'ViewTabs.tsx'), 'utf8');
    const header = readFileSync(join(process.cwd(), 'src', 'components', 'Header.tsx'), 'utf8');
    expect(viewTabs).not.toContain('onSetDefault');
    expect(viewTabs).not.toContain('useTapOrLongPress');
    expect(header).not.toContain('onSetDefaultView');
  });

  it('guards wally nav hover rules with pointer: fine so touch/Home-button switches never leave sticky bold icons', () => {
    const wallyCss = readFileSync(join(process.cwd(), 'src', 'wally.css'), 'utf8');
    expect(wallyCss).not.toMatch(/@media\s*\(\s*hover:\s*hover\s*\)\s*\{\s*\[data-style='wally'\]\s*\.module-btn:hover/);
  });

  it('keeps the Weather top-left hero card (.wx-now) free of decorative circles', () => {
    const wallyCss = readFileSync(join(process.cwd(), 'src', 'wally.css'), 'utf8');
    const wxCss = readFileSync(join(process.cwd(), 'src', 'weather', 'weather.css'), 'utf8');
    const wallyWxNow = wallyCss.match(/\[data-style='wally'\]\s*\.wx-now\s*\{[^}]*\}/)?.[0] ?? '';
    expect(wallyWxNow).not.toContain('radial-gradient');
    expect(wxCss).not.toMatch(/\.wx-now::after/);
  });

  it('renders transient Wapp feedback toasts via the floating top-center OverlayToast instead of inline flow boxes', () => {
    const stylesCss = readFileSync(join(process.cwd(), 'src', 'styles.css'), 'utf8');
    expect(stylesCss).toMatch(/\.app-toast-layer\s*\{[^}]*position:\s*fixed/);
    const legacy = [
      ['src/flatshare/flatshare.css', '.wg-toast'],
      ['src/meals/meals.css', '.meal-toast'],
      ['src/prepping/prepping.css', '.prep-toast'],
      ['src/waste/waste.css', '.waste-toast'],
      ['src/finance/finance.css', '.finance-toast'],
      ['src/shopping/shopping.css', '.shop-toast'],
      ['src/apps/apps.css', '.apps-notice'],
      ['src/components/personaPicker.css', '.persona-toast'],
    ];
    for (const [rel, selector] of legacy) {
      const css = readFileSync(join(process.cwd(), rel), 'utf8');
      expect(css, `${rel} must not define layout-shifting ${selector}`).not.toContain(selector);
    }
  });

  it('classifies every built-in Wapp for Family Sync and keeps rules, backend and app domain lists in lockstep (AGENTS.md §2)', () => {
    expect([...SYNC_DOMAINS]).toEqual([...ALL_SYNC_DOMAINS]);
    expect([...EXTENDED_SYNC_DOMAINS]).toEqual([...EXTENDED_DOMAINS]);
    expect([...EXCLUDED_LOCAL_DOMAINS]).toEqual([...EXCLUDED_DOMAINS]);

    const rules = readFileSync(join(process.cwd(), 'backends', 'firebase', 'firestore.rules'), 'utf8');
    for (const dom of EXTENDED_DOMAINS) {
      expect(rules, `firestore.rules missing validDomain entry for '${dom}'`).toContain(`'${dom}'`);
    }

    const moduleToDomain = { timetable: 'school', frame: 'photos', apps: 'launcher' };
    const classified = new Set([...SYNC_DOMAINS, ...EXCLUDED_LOCAL_DOMAINS]);
    const unclassified = [];
    for (const mod of BUILTIN_MINI_APP_DEFS) {
      const key = moduleToDomain[mod.id] ?? mod.id;
      if (!classified.has(key)) unclassified.push(`${mod.id} (mapped: ${key})`);
    }
    expect(unclassified, 'Every new built-in Wapp must be classified in SYNC_DOMAINS or EXCLUDED_LOCAL_DOMAINS').toEqual([]);
  });

  it('never renders bare unpadded className="modal" dialogs and ensures history modals define opaque padded bodies', () => {
    const files = listTsxFiles(join(process.cwd(), 'src'));
    const bareModals = [];
    for (const rel of files) {
      const src = readFileSync(join(process.cwd(), rel), 'utf8');
      if (/className=["']modal["']/.test(src)) {
        bareModals.push(`${rel}: bare className="modal" without padding/layout class`);
      }
    }
    expect(bareModals).toEqual([]);

    for (const [cssRel, dialogSel, headSel, bodySel] of [
      ['src/reminders/reminders.css', '.rm-dialog-wide', '.rm-dialog-head', '.rm-dialog-body'],
      ['src/pets/pets.css', '.pet-dialog-wide', '.pet-dialog-head', '.pet-dialog-body'],
      ['src/cleaning/cleaning.css', '.cl-dialog-wide', '.cl-dialog-head', '.cl-dialog-body'],
      ['src/finance/finance.css', '.finance-history-modal', '.fin-modal-head', '.fin-modal-scroll'],
    ]) {
      const css = readFileSync(join(process.cwd(), cssRel), 'utf8');
      expect(css, `${cssRel} missing opaque --sheet surface on ${dialogSel}`).toMatch(
        new RegExp(`${dialogSel.replace('.', '\\.')}\\s*\\{[^}]*--sheet`),
      );
      expect(css, `${cssRel} missing padding on ${headSel}`).toMatch(new RegExp(`${headSel.replace('.', '\\.')}\\s*\\{[^}]*padding:`));
      expect(css, `${cssRel} missing padding on ${bodySel}`).toMatch(new RegExp(`${bodySel.replace('.', '\\.')}\\s*\\{[^}]*padding:`));
    }
  });

  it('enforces DESIGN_SYSTEM §2 & §6 shared frame guardrails (unified accent, pinned core, opaque mobile sheet, Shopping exception)', () => {
    const wallyCss = readFileSync(join(process.cwd(), 'src', 'wally.css'), 'utf8');
    expect(wallyCss).not.toMatch(/\.shell\[data-module='[^']+'\]/);
    expect(wallyCss).not.toMatch(/\.module-btn\[data-module='(?:calendar|todos|shopping|weather|timetable)'\]/);
    expect(wallyCss).not.toMatch(/\.dw\.dw-(?:events|todos|shopping|weather)/);

    const headerTsx = readFileSync(join(process.cwd(), 'src', 'components', 'Header.tsx'), 'utf8');
    expect(headerTsx).toMatch(/clock\s*=\s*false/);
    expect(headerTsx).toContain('MemberScopeBar');

    const navTsx = readFileSync(join(process.cwd(), 'src', 'components', 'ModuleNav.tsx'), 'utf8');
    expect(navTsx).toContain("id === 'calendar'");
    expect(navTsx).toContain('module-nav-phone');
    expect(navTsx).toContain('wapps-sheet');

    const stylesCss = readFileSync(join(process.cwd(), 'src', 'styles.css'), 'utf8');
    expect(stylesCss).toMatch(/\.member-drop-menu\s*\{[^}]*--sheet/);
    expect(stylesCss).toMatch(/\.wapps-sheet\s*\{[^}]*--sheet/);

    // Shopping exception: keeps its dedicated workspace & mobile List/Pantry segmented switcher
    const shoppingTsx = readFileSync(join(process.cwd(), 'src', 'shopping', 'ShoppingModule.tsx'), 'utf8');
    expect(shoppingTsx).toContain('segmented');
  });

  it('keeps the entire app free of native confirm()/alert()/prompt(), stacked settings modals, and hardcoded switch colors (DS-01..DS-11)', () => {
    const allTsx = listTsxFiles(join(process.cwd(), 'src'));
    const nativeDialogViolations = [];
    for (const rel of allTsx) {
      const src = readFileSync(join(process.cwd(), rel), 'utf8');
      if (/\b(?:confirm|alert|prompt)\s*\(/.test(src)) {
        nativeDialogViolations.push(`${rel}: uses native confirm/alert/prompt instead of <ConfirmDialog />`);
      }
    }
    expect(nativeDialogViolations).toEqual([]);

    const settingsDir = join(process.cwd(), 'src', 'settings');
    const miniSettings = readFileSync(join(settingsDir, 'MiniAppSettingsTab.tsx'), 'utf8');
    expect(miniSettings).not.toContain('<PlacesSheet');
    expect(miniSettings).toContain('<PlacesManager');
    // Option pickers in Settings must use radiogroup (or OptionGroup), never role="tablist"
    expect(miniSettings).not.toMatch(/role=["']tablist["']/);

    const wakeTest = readFileSync(join(settingsDir, 'WakeWordTest.tsx'), 'utf8');
    expect(wakeTest).not.toContain('<Modal');

    const stylesCss = readFileSync(join(process.cwd(), 'src', 'styles.css'), 'utf8');
    expect(stylesCss).toMatch(/\.switch input:checked \+ \.switch-track\s*\{\s*background:\s*var\(--ok/);

    const featCss = readFileSync(join(settingsDir, 'feature-order.css'), 'utf8');
    expect(featCss).toMatch(/\.feat-order-grip\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px;/);
    expect(featCss).toMatch(/\.feat-order-step\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px;/);

    // Settings option pickers & person pickers use shared Pit-of-Success primitives (DS-06, DS-07)
    for (const file of ['MiniAppSettingsTab.tsx', 'SoundsTab.tsx', 'VoiceTab.tsx', 'ViewTab.tsx']) {
      const src = readFileSync(join(settingsDir, file), 'utf8');
      expect(src, `${file} should use <OptionGroup /> instead of hand-rolled segmented radios`).not.toMatch(/className=["']segmented/);
    }
    for (const file of ['DeviceTab.tsx', 'FamilyConnection.tsx', 'CalendarsTab.tsx', 'MiniAppSettingsTab.tsx']) {
      const src = readFileSync(join(settingsDir, file), 'utf8');
      expect(src, `${file} should use <PersonPicker /> for harmonized person selection`).toContain('<PersonPicker');
    }
  });
});
