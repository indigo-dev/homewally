import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_SYNC_DOMAINS, EXCLUDED_DOMAINS, EXTENDED_DOMAINS } from '../backends/firebase/domain-sync.mjs';
import { EXCLUDED_LOCAL_DOMAINS, EXTENDED_SYNC_DOMAINS, SYNC_DOMAINS } from '../src/lib/familyDomains';
import { BUILTIN_MINI_APP_DEFS } from '../src/modules/registry';
import manifest from '../src/lib/symbol-manifest.json';
import { emojiKey, usedEmoji } from './used-emoji.mjs';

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
  it('renders style-matched <GlyphIcon /> Wapp icons in the Widget Gallery (never raw emoji strings)', () => {
    const gallery = readFileSync(join(process.cwd(), 'src', 'dashboard', 'WidgetGallery.tsx'), 'utf8');
    expect(gallery).toContain('<GlyphIcon glyph={sec.icon} name={sec.iconName} />');
    expect(gallery).not.toMatch(/>\s*\{sec\.icon\}\s*</);
    expect(gallery).toMatch(/iconName:\s*meta\.id/);

    // Every built-in Wapp must have a matching line-SVG icon in src/components/Icon.tsx
    const iconTsx = readFileSync(join(process.cwd(), 'src', 'components', 'Icon.tsx'), 'utf8');
    const missingIcons = [];
    for (const mod of BUILTIN_MINI_APP_DEFS) {
      if (!new RegExp(`\\b${mod.id}\\s*:`).test(iconTsx)) {
        missingIcons.push(mod.id);
      }
    }
    expect(missingIcons, 'Every built-in Wapp needs a design-matched SVG icon in Icon.tsx').toEqual([]);
  });

  it('omits top-left icons on dashboard widget headers and enforces inner padding on widget bodies', () => {
    const shared = readFileSync(join(process.cwd(), 'src', 'dashboard', 'widgets', 'shared.tsx'), 'utf8');
    expect(shared).not.toContain('dw-head-icon');

    const css = readFileSync(join(process.cwd(), 'src', 'dashboard', 'dashboard.css'), 'utf8');
    expect(css).not.toContain('.dw-head-icon');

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
      '.dw-body',
    ]) {
      const esc = selector.replace('.', '\\.');
      expect(css, `Missing inner padding on ${selector} in dashboard.css`).toMatch(new RegExp(`${esc}\\s*\\{[^}]*padding:`));
    }
    for (const [file, body] of [
      ['TimerWidget', 'w-timer-face'],
      ['MedsWidget', 'dw-med-content'],
    ]) {
      const source = readFileSync(join(process.cwd(), 'src', 'dashboard', 'widgets', file + '.tsx'), 'utf8');
      expect(source).toContain(`className="dw-body ${body}"`);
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
    expect(wallyCss).not.toMatch(/\.module-btn\[data-module='(?:calendar|pinboard|shopping|weather|timetable)'\]/);
    expect(wallyCss).not.toMatch(/\.dw\.dw-(?:events|pinboard|shopping|weather)/);

    const headerTsx = readFileSync(join(process.cwd(), 'src', 'components', 'Header.tsx'), 'utf8');
    expect(headerTsx).toMatch(/clock\s*=\s*false/);
    expect(headerTsx).toContain('MemberScopeBar');

    const navTsx = readFileSync(join(process.cwd(), 'src', 'components', 'ModuleNav.tsx'), 'utf8');
    expect(navTsx).toContain("id === 'calendar'");
    expect(navTsx).toContain("id === 'myday'");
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
    const wappPluginsDir = join(settingsDir, 'wappPlugins');
    const miniSettings = [
      readFileSync(join(settingsDir, 'MiniAppSettingsTab.tsx'), 'utf8'),
      ...readdirSync(wappPluginsDir)
        .filter((name) => name.endsWith('.tsx'))
        .map((name) => readFileSync(join(wappPluginsDir, name), 'utf8')),
    ].join('\n');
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

    // App-wide Pit-of-Success guard (DS-07): raw .segmented and role="tablist" only allowed in shared primitives & documented exceptions
    const allowedRawSegmented = new Set(['src/shopping/ShoppingModule.tsx']);
    const allowedRawTablist = new Set([
      'src/components/ViewTabs.tsx',
      'src/components/OnboardingWizard.tsx',
      'src/shopping/ShoppingModule.tsx',
      'src/meds/MedsModule.tsx',
      'src/timetable/TimetableSettingsModal.tsx',
      'src/weather/WeatherModule.tsx',
    ]);
    const legacyTabViolations = [];
    for (const rel of allTsx) {
      const norm = rel.replace(/\\/g, '/');
      const src = readFileSync(join(process.cwd(), rel), 'utf8');
      if (!allowedRawSegmented.has(norm) && /className=(?:["'][^"']*\bsegmented\b|\{`[^`]*\bsegmented\b)/.test(src)) {
        legacyTabViolations.push(`${norm}: raw .segmented control (use <ViewTabs /> or <OptionGroup />)`);
      }
      if (!allowedRawTablist.has(norm) && /role=["']tablist["']/.test(src)) {
        legacyTabViolations.push(`${norm}: raw role="tablist" (use <ViewTabs /> for tabs or <OptionGroup /> for options)`);
      }
    }
    expect(legacyTabViolations).toEqual([]);

    for (const file of ['DeviceTab.tsx', 'FamilyConnection.tsx', 'CalendarsTab.tsx', 'MyDaySettingsTab.tsx']) {
      const src = readFileSync(join(settingsDir, file), 'utf8');
      expect(src, `${file} should use <PersonPicker /> for harmonized person selection`).toContain('<PersonPicker');
    }
    expect(miniSettings, 'MiniAppSettingsTab plugins should use <PersonPicker /> for harmonized person selection').toContain(
      '<PersonPicker',
    );

    // Unified Wapp shell structure (DESIGN_SYSTEM §2): <WappToolbar> always sits outside and above .view content surfaces.
    const toolbarInViewViolations = [];
    for (const rel of allTsx) {
      const norm = rel.replace(/\\/g, '/');
      if (!norm.endsWith('Module.tsx')) continue;
      const src = readFileSync(join(process.cwd(), rel), 'utf8');
      const tokens = src.matchAll(/<(main|section)\b([^>]*)>|<\/(main|section)>|<WappToolbar\b/g);
      let viewDepth = 0;
      const stack = [];
      for (const m of tokens) {
        if (m[0] === '<WappToolbar') {
          if (viewDepth > 0) {
            toolbarInViewViolations.push(`${norm}: <WappToolbar> must sit outside and above .view content surfaces`);
            break;
          }
        } else if (m[1]) {
          const isView = /className=(?:["'][^"']*\bview\b[^"']*["']|\{`[^`]*\bview\b[^`]*`\})/.test(m[2]);
          stack.push(isView);
          if (isView) viewDepth += 1;
        } else if (m[3] && stack.length > 0) {
          if (stack.pop()) viewDepth -= 1;
        }
      }
    }
    expect(toolbarInViewViolations).toEqual([]);
  });

  it('lets a Wapp use data of other Wapps only through the providers (specs/engineering.md)', () => {
    // Which Wapp owns a folder or a data file in src/lib. Shared tools (dates, icsFetch, locate, mapTiles …) belong to nobody.
    const owner = {
      views: 'calendar',
      departuresTypes: 'departures',
      departureFeed: 'departures',
      events: 'calendar',
      gamesNav: 'games',
      localEvents: 'calendar',
      mealDays: 'meals',
      mealsCatalog: 'meals',
      medPack: 'meds',
      petNav: 'pets',
      prepAreas: 'prepping',
      prepNav: 'prepping',
      presence: 'myday',
      preppingCatalog: 'prepping',
      rainRadar: 'weather',
      roadRouting: 'departures',
      school: 'timetable',
      schoolDay: 'timetable',
      schoolExtras: 'timetable',
      schoolOverview: 'timetable',
      useSchoolDays: 'timetable',
      studyFocus: 'study',
      studyHorizon: 'study',
      weatherIcons: 'weather',
      weatherTypes: 'weather',
    };
    const src = join(process.cwd(), 'src');
    const shell = ['assets', 'components', 'dashboard', 'i18n', 'lib', 'modules', 'native', 'settings', 'voice', 'wapps'];
    const folders = readdirSync(src, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !shell.includes(d.name))
      .map((d) => d.name);
    expect(folders).toContain('weather');
    const ownerOf = (name) => {
      if (owner[name]) return owner[name];
      const wapp = name.replace(/Nav$/, '');
      return folders.includes(wapp) ? wapp : undefined;
    };
    const files = folders.flatMap((folder) =>
      readdirSync(join(src, folder), { recursive: true })
        .map((f) => String(f).replaceAll('\\', '/'))
        .filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f))
        .map((f) => ({ file: `${folder}/${f}`, wapp: ownerOf(folder) })),
    );
    files.push({ file: 'CalendarModule.tsx', wapp: 'calendar' });
    // what the tools of a Wapp in src/lib load for it
    files.push({ file: 'lib/useSchoolDays.ts', wapp: 'timetable' });
    const violations = [];
    for (const { file, wapp } of files) {
      const code = readFileSync(join(src, file), 'utf8');
      for (const [, path] of code.matchAll(/(?:from|import)\s*\(?\s*'(\.{1,2}\/[^']+)'/g)) {
        const target = join(src, file, '..', path)
          .slice(src.length + 1)
          .replaceAll('\\', '/')
          .split('/');
        const foreign = target[0] === 'lib' ? ownerOf(target[1]) : target.length > 1 ? ownerOf(target[0]) : undefined;
        if (foreign && foreign !== wapp) violations.push(`${file}: ${path}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('renders gallery previews inside the same size container as real widgets', () => {
    // Widgets scale with cqw/cqh of .dw-inner; without it Timer, Clock and others are drawn at viewport size.
    const src = readFileSync(join(process.cwd(), 'src/dashboard/WidgetGallery.tsx'), 'utf8');
    expect(src).toMatch(/className="dw-inner"/);
    expect(src).toMatch(/dw-\$\{item\.type\}/);
  });

  it('enforces DS-20 unified symbol & object tile tokens and keeps multicolor/object tiles neutral', () => {
    const stylesCss = readFileSync(join(process.cwd(), 'src', 'styles.css'), 'utf8');
    for (const token of ['--accent-ink:', '--tile-mono-bg:', '--tile-mono-border:', '--tile-obj-bg:', '--tile-obj-border:']) {
      expect(stylesCss, `Missing ${token} token in src/styles.css`).toContain(token);
    }
    for (const cls of ['.hw-tile', '.hw-tile--sm', '.hw-tile--lg', '.hw-tile--mono', '.hw-tile--obj']) {
      expect(stylesCss, `Missing ${cls} utility class in src/styles.css`).toContain(cls);
    }

    // Multicolor pictorial/emoji tile classes must use neutral --tile-obj-bg (never --accent tint)
    const objectTileChecks = [
      ['src/prepping/prepping.css', ['.prep-ed-orb']],
      ['src/training/training.css', ['.trn-day-orb']],
      ['src/meals/meals.css', ['.meal-rec-orb', '.meal-detail-orb', '.meal-ed-orb', '.meal-pick-orb']],
      ['src/finance/finance.css', ['.fin-group-orb', '.fin-chore-icon']],
      ['src/birthdays/birthdays.css', ['.bday-hero-orb']],
      ['src/health/health.css', ['.hlth-empty-orb']],
      ['src/departures/departures.css', ['.dep-empty-orb', '.dep-route-orb']],
      ['src/meds/meds.css', ['.med-empty-orb']],
      ['src/pinboard/pinboard.css', ['.todo-empty-orb']],
      ['src/cleaning/cleaning.css', ['.cl-row-ico', '.cl-editor-ico']],
      ['src/pets/pets.css', ['.pet-dossier-badge', '.pet-species-ico', '.pet-editor-ico']],
      ['src/reminders/reminders.css', ['.rm-card-ico', '.rm-kind-ico', '.rm-ent-badge', '.rm-editor-ico']],
    ];
    for (const [rel, selectors] of objectTileChecks) {
      const css = readFileSync(join(process.cwd(), rel), 'utf8');
      for (const sel of selectors) {
        const esc = sel.replace('.', '\\.');
        const match = css.match(new RegExp(`(?:^|[\\r\\n])\\s*${esc}\\s*\\{([^}]*)\\}`));
        expect(match, `Missing ${sel} in ${rel}`).not.toBeNull();
        expect(match[1], `${sel} in ${rel} must use neutral var(--tile-obj-bg)`).toContain('var(--tile-obj-bg)');
        expect(match[1], `${sel} in ${rel} must not tint multicolor/object symbols with --accent`).not.toContain('var(--accent)');
      }
    }

    // Monochrome vector icon tile classes must use --tile-mono-bg + --accent-ink
    const monoTileChecks = [
      ['src/myday/myday.css', ['.myday-empty-orb']],
      ['src/finance/finance.css', ['.finance-orb']],
    ];
    for (const [rel, selectors] of monoTileChecks) {
      const css = readFileSync(join(process.cwd(), rel), 'utf8');
      for (const sel of selectors) {
        const esc = sel.replace('.', '\\.');
        const match = css.match(new RegExp(`(?:^|[\\r\\n])\\s*${esc}\\s*\\{([^}]*)\\}`));
        expect(match, `Missing ${sel} in ${rel}`).not.toBeNull();
        expect(match[1], `${sel} in ${rel} must use var(--tile-mono-bg)`).toContain('var(--tile-mono-bg)');
      }
    }
  });

  it('keeps coloured card edges to real states and the planning grid (DS-21)', () => {
    // Adding an entry here needs a reason from DESIGN_SYSTEM.md DS-21, not just a nicer look.
    const allowed = new Set([
      // real states
      '.w-route-card',
      '.dep-traffic-banner',
      '.w-prep-body .w-prep-warning',
      '.wx-alert-full',
      // calendar grid and the line of a journey
      '.tg-school-band',
      '.dep-leg-stem',
      // connector between a lesson and the card that hangs on it, not an edge of the card
      '.so-column .so-card::before',
      // navigation and focus of a style, never a card
      "[data-style='flow'] .nav .btn.today-active",
      "[data-style='flow'] .clock",
      "[data-style='flow'] .module-btn.active",
    ]);
    const files = readdirSync(join(process.cwd(), 'src'), { recursive: true }).filter((f) => String(f).endsWith('.css'));
    const edge =
      /border-(?:left|inline-start):\s*[2-9]px\s+solid(?!\s+transparent)|box-shadow:[^;]*inset\s+[2-9]px\s+0(?:px)?(?:\s+0)?\s+(?!0|transparent)/;
    const violations = [];
    for (const rel of files) {
      const css = readFileSync(join(process.cwd(), 'src', String(rel)), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const [, selector, body] of css.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
        const name = selector.trim().replace(/\s+/g, ' ');
        const pseudoStripe =
          /::(?:before|after)$/.test(name) &&
          /(?:^|\s)width:\s*[2-6]px/.test(body) &&
          /inset:\s*0 auto 0 0|(?:inset-inline-start|left):/.test(body) &&
          /background:/.test(body);
        if ((edge.test(body) || pseudoStripe) && !allowed.has(name)) violations.push(`${rel}: ${name}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('ranks widget text through the shared type roles instead of own font weights (DS-22)', () => {
    const root = readFileSync(join(process.cwd(), 'src', 'styles.css'), 'utf8');
    for (const role of ['focus', 'strong', 'content', 'label', 'meta']) expect(root).toMatch(new RegExp(`--fw-${role}: \\d+;`));

    // Symbols, the light sky temperature and the route map (shared with the Wapp) are not text in a ranking.
    const allowed = new Set(['.dw-edit-btn', '.dw-check-mark', '.dw-app-letter', '.dw-sky-temp', '.w-rmap-dur', '.w-rmap-dist']);
    const css = readFileSync(join(process.cwd(), 'src', 'dashboard', 'dashboard.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const violations = [];
    for (const [, selector, body] of css.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
      const name = selector.trim().replace(/\s+/g, ' ');
      if (/\.d?w-/.test(name) && /font-weight:(?!\s*var\(--fw-)/.test(body) && !allowed.has(name)) violations.push(name);
    }
    expect(violations).toEqual([]);
  });

  it('has a picture in the default set for every emoji the app shows; run npm run symbols after adding one', () => {
    const have = new Set(manifest.openmoji);
    expect([...usedEmoji()].filter((e) => !have.has(emojiKey(e)))).toEqual([]);
  });
});
