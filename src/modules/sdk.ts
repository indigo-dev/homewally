import type { CalEvent } from '../types';
import { fmtTime, overlaps, rangeFor } from '../lib/dates';
import type { MiniAppManifest } from './manifest';

export function todaysWappEvents(events: CalEvent[], today: Date) {
  const range = rangeFor('day', today, 1);
  return events
    .filter((event) => overlaps(event.start, event.end, range.start, range.end))
    .map((event) => ({
      title: event.title,
      allDay: event.allDay,
      memberIds: event.memberIds,
      startTime: event.allDay ? undefined : fmtTime(event.start),
      endTime: event.allDay ? undefined : fmtTime(event.end),
    }));
}

export interface MiniAppThemeSnapshot {
  style: string;
  mode: 'light' | 'dark';
  language: string;
  fontFamily: string;
  tokens: Record<string, string>;
}

export interface WidgetSnapshotItem {
  text: string;
  done?: boolean;
  meta?: string;
}

export interface WidgetSnapshot {
  metric?: string;
  unit?: string;
  label?: string;
  badge?: string;
  items?: WidgetSnapshotItem[];
  updatedAt?: number;
}

export interface SdkInitialContext {
  channelId: string;
  manifest: Pick<MiniAppManifest, 'id' | 'version' | 'name' | 'permissions' | 'allowedHosts'>;
  theme: MiniAppThemeSnapshot;
}

export const CORE_THEME_TOKENS = [
  '--bg',
  '--surface',
  '--surface-2',
  '--sheet',
  '--tint-base',
  '--line',
  '--line-strong',
  '--text',
  '--muted',
  '--accent',
  '--accent-text',
  '--today',
  '--today-text',
  '--ok',
  '--danger',
  '--radius',
  '--shadow',
  '--display',
  '--mono',
] as const;

/** Reads active HomeWally design tokens from `document.documentElement`. */
export function readCoreThemeSnapshot(language: string): MiniAppThemeSnapshot {
  const root = document.documentElement;
  const css = getComputedStyle(root);
  const tokens: Record<string, string> = {};
  for (const k of CORE_THEME_TOKENS) {
    const val = css.getPropertyValue(k).trim();
    if (val) tokens[k] = val;
  }
  return {
    style: root.getAttribute('data-style') || 'wally',
    mode: root.getAttribute('data-mode') === 'dark' ? 'dark' : 'light',
    language,
    fontFamily: getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif',
    tokens,
  };
}

/** Generates `<style>` CSS applying HomeWally tokens inside a sandboxed Mini-App iframe. */
export function buildThemeCss(theme: MiniAppThemeSnapshot): string {
  const vars = Object.entries(theme.tokens)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n');
  return `:root {\n${vars}\n  color-scheme: ${theme.mode};\n}\nhtml, body {\n  background: transparent;\n  color: var(--text, #0f172a);\n  font-family: ${theme.fontFamily};\n  margin: 0;\n}`;
}

/** Builds the tiny in-iframe `window.HomeWally` SDK client script (no external network, PostMessage RPC only). */
export function buildSdkClientScript(ctx: SdkInitialContext): string {
  const safeCtx = JSON.stringify(ctx).replace(/</g, '\\u003c');
  return `(function(){
  var C = ${safeCtx};
  var seq = 1;
  var pending = new Map();
  var themeListeners = [];
  var voiceListeners = [];
  var settingsListeners = [];
  var pendingOpenSettings = false;
  var themeStyle = document.getElementById('hw-theme-style');

  function applyTheme(th) {
    C.theme = th;
    document.documentElement.setAttribute('data-style', th.style || 'wally');
    document.documentElement.setAttribute('data-mode', th.mode || 'light');
    document.documentElement.setAttribute('lang', th.language || 'de');
    if (themeStyle) {
      var vars = Object.keys(th.tokens || {}).map(function(k){ return '  ' + k + ': ' + th.tokens[k] + ';'; }).join('\\n');
      themeStyle.textContent = ':root {\\n' + vars + '\\n  color-scheme: ' + (th.mode || 'light') + ';\\n}\\nhtml, body {\\n  background: transparent;\\n  color: var(--text, #0f172a);\\n  font-family: ' + (th.fontFamily || 'system-ui, sans-serif') + ';\\n  margin: 0;\\n}';
    }
    for (var i = 0; i < themeListeners.length; i++) {
      try { themeListeners[i](th); } catch (e) {}
    }
  }

  function call(method, params) {
    return new Promise(function(resolve, reject) {
      var id = 'rpc-' + (seq++);
      var timer = setTimeout(function() {
        if (pending.delete(id)) reject(new Error('HomeWally RPC timeout: ' + method));
      }, 15000);
      pending.set(id, { resolve: resolve, reject: reject, timer: timer });
      window.parent.postMessage({ __hw: C.channelId, kind: 'rpc', id: id, method: method, params: params || {} }, '*');
    });
  }

  window.addEventListener('message', function(ev) {
    if (ev.source !== window.parent) return;
    var msg = ev && ev.data;
    if (!msg || msg.__hw !== C.channelId) return;
    if (msg.kind === 'reply') {
      var entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      clearTimeout(entry.timer);
      if (msg.error) entry.reject(new Error(msg.error));
      else entry.resolve(msg.result);
    } else if (msg.kind === 'theme' && msg.theme) {
      applyTheme(msg.theme);
    } else if (msg.kind === 'voice' && msg.command) {
      for (var i = 0; i < voiceListeners.length; i++) {
        try { voiceListeners[i](msg.command); } catch (e) {}
      }
    } else if (msg.kind === 'openSettings') {
      if (settingsListeners.length === 0) {
        pendingOpenSettings = true;
      } else {
        for (var j = 0; j < settingsListeners.length; j++) {
          try { settingsListeners[j](); } catch (e) {}
        }
      }
    }
  });

  window.HomeWally = Object.freeze({
    version: 1,
    manifest: C.manifest,
    get theme() { return C.theme; },
    get language() { return C.theme.language; },
    storage: {
      get: function(key) { return call('storage.get', { key: key }); },
      set: function(key, value) { return call('storage.set', { key: key, value: value }); },
      remove: function(key) { return call('storage.remove', { key: key }); }
    },
    widget: {
      update: function(snapshot) { return call('widget.update', { snapshot: snapshot }); }
    },
    feedback: {
      sound: function(sound) { return call('feedback.sound', { sound: sound }); },
      haptic: function(kind) { return call('feedback.haptic', { kind: kind }); }
    },
    family: {
      list: function() { return call('family.list', {}); }
    },
    calendar: {
      today: function() { return call('calendar.today', {}); }
    },
    fetch: function(url, options) {
      return call('net.fetch', { url: url, options: options || {} });
    },
    onThemeChange: function(cb) {
      if (typeof cb === 'function') themeListeners.push(cb);
      return function() { themeListeners = themeListeners.filter(function(f){ return f !== cb; }); };
    },
    onVoiceCommand: function(cb) {
      if (typeof cb === 'function') voiceListeners.push(cb);
      return function() { voiceListeners = voiceListeners.filter(function(f){ return f !== cb; }); };
    },
    onOpenSettings: function(cb) {
      if (typeof cb === 'function') {
        settingsListeners.push(cb);
        if (pendingOpenSettings) {
          pendingOpenSettings = false;
          setTimeout(function() { try { cb(); } catch (e) {} }, 0);
        }
      }
      return function() { settingsListeners = settingsListeners.filter(function(f){ return f !== cb; }); };
    }
  });
})();`;
}
