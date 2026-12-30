import { publicDemo } from '../lib/publicDemo';
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { t, useLanguage } from '../i18n';
import { rangeFor } from '../lib/dates';
import { useToday } from '../lib/clock';
import { useEvents } from '../lib/events';
import { proxyOf } from '../lib/icsFetch';
import { haptic, type HapticPattern } from '../lib/haptics';
import { playSound, type SoundName } from '../lib/sounds';
import { capabilities } from '../native/platform';
import { useStore } from '../store';
import type { CalEvent } from '../types';
import { isAllowedMiniAppUrl, pickLocalized } from './manifest';
import {
  loadMiniAppFiles,
  readMiniAppState,
  removeMiniAppStateKey,
  updateMiniAppWidget,
  writeMiniAppStateKey,
  type InstalledMiniApp,
} from './miniAppsStore';
import { buildSrcDocHtml } from './package';
import { readCoreThemeSnapshot, todaysWappEvents } from './sdk';

const SOUND_MAP: Record<string, SoundName> = {
  select: 'shopPop',
  done: 'todoDone',
  saved: 'eventSaved',
  ok: 'voiceOk',
  win: 'gameWin',
  error: 'voiceError',
};

const HAPTICS: readonly HapticPattern[] = ['tap', 'hit', 'match', 'combo', 'score', 'error'];
const MAX_FETCH_BODY_BYTES = 512 * 1024;

async function readWappResponse(response: Response): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > MAX_FETCH_BODY_BYTES) {
        await reader.cancel();
        throw new Error('Wapp response exceeds the size limit.');
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

function CalendarBridgeReader({ eventsRef }: { eventsRef: MutableRefObject<CalEvent[]> }) {
  const { members, calendars, settings } = useStore();
  const today = useToday();
  const range = useMemo(() => rangeFor('day', today, 1), [today]);
  const { events } = useEvents(range, members, calendars, proxyOf(settings), 0);
  useEffect(() => {
    eventsRef.current = events;
  }, [events, eventsRef]);
  return null;
}

/**
 * Sandboxed runtime for installed `.wma` HomeWally Mini-Apps.
 * Runs untrusted mini-app HTML/JS inside `<iframe sandbox="allow-scripts allow-forms">` (no `allow-same-origin`)
 * and mediates every capability request through explicit manifest permissions.
 */
export function MiniAppHost({
  app,
  openSettingsPending = false,
  onSettingsConsumed,
  onOpenSettings,
}: {
  app: InstalledMiniApp;
  openSettingsPending?: boolean;
  onSettingsConsumed?: () => void;
  onOpenSettings: () => void;
}) {
  const { settings, members } = useStore();
  const lang = useLanguage();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const eventsRef = useRef<CalEvent[]>([]);
  const membersRef = useRef(members);
  const permsRef = useRef(app.grantedPermissions);
  const appIdRef = useRef(app.manifest.id);
  const hostsRef = useRef(app.manifest.allowedHosts);

  const [channelId] = useState(
    () =>
      `hw-${app.manifest.id}-${typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2, 10)}`,
  );
  const [files, setFiles] = useState<Map<string, Uint8Array> | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [loadedSrcDoc, setLoadedSrcDoc] = useState<string | null>(null);

  useEffect(() => {
    membersRef.current = members;
    permsRef.current = app.grantedPermissions;
    appIdRef.current = app.manifest.id;
    hostsRef.current = app.manifest.allowedHosts;
  }, [members, app.grantedPermissions, app.manifest.id, app.manifest.allowedHosts]);

  // Load the bundled package when opening or updating a mini-app.
  useEffect(() => {
    let active = true;
    loadMiniAppFiles(app.manifest.id)
      .then((loaded) => {
        if (!active) return;
        if (!loaded || !loaded.has(app.manifest.entry)) {
          setFiles(null);
          setLoadState('missing');
        } else {
          setFiles(loaded);
          setLoadState('ready');
        }
      })
      .catch(() => {
        if (!active) return;
        setFiles(null);
        setLoadState('missing');
      });
    return () => {
      active = false;
    };
  }, [app.manifest.id, app.manifest.entry, app.installedAt]);

  // Capture initial theme snapshot once when bundle becomes ready; subsequent changes push via postMessage without reloading the iframe
  const srcDoc = useMemo(() => {
    if (loadState !== 'ready' || !files) return '';
    return buildSrcDocHtml(app.manifest, files, channelId, readCoreThemeSnapshot(lang));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadState, files, app.manifest, channelId]);

  const iframeLoaded = Boolean(srcDoc) && loadedSrcDoc === srcDoc;

  useEffect(() => {
    if (loadState !== 'ready' || !iframeLoaded) return;
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage({ __hw: channelId, kind: 'theme', theme: readCoreThemeSnapshot(lang) }, '*');
  }, [
    loadState,
    iframeLoaded,
    channelId,
    settings.style,
    settings.theme,
    settings.robotAccent,
    settings.conceptAccent,
    settings.minimumAccent,
    lang,
  ]);

  useEffect(() => {
    if (loadState !== 'ready' || !iframeLoaded || !openSettingsPending) return;
    const win = iframeRef.current?.contentWindow;
    if (win) {
      win.postMessage({ __hw: channelId, kind: 'openSettings' }, '*');
      onSettingsConsumed?.();
    }
  }, [loadState, iframeLoaded, channelId, openSettingsPending, onSettingsConsumed]);

  // RPC message dispatcher enforcing granted permissions
  useEffect(() => {
    const reply = (id: string, result: unknown, error?: string) => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      win.postMessage({ __hw: channelId, kind: 'reply', id, ...(error ? { error } : { result }) }, '*');
    };

    const onMessage = async (ev: MessageEvent) => {
      if (ev.source !== iframeRef.current?.contentWindow) return;
      const msg = ev.data as { __hw?: string; kind?: string; id?: string; method?: string; params?: Record<string, unknown> } | null;
      if (!msg || msg.__hw !== channelId || msg.kind !== 'rpc' || typeof msg.id !== 'string' || typeof msg.method !== 'string') {
        return;
      }

      const id = msg.id;
      const params = msg.params ?? {};
      const appId = appIdRef.current;
      const perms = permsRef.current;

      try {
        switch (msg.method) {
          case 'storage.get': {
            const state = readMiniAppState(appId);
            const k = typeof params.key === 'string' ? params.key : undefined;
            reply(id, k !== undefined ? (Object.hasOwn(state, k) ? state[k] : undefined) : state);
            return;
          }
          case 'storage.set': {
            if (typeof params.key !== 'string' || !params.key) throw new Error('Storage key required.');
            writeMiniAppStateKey(appId, params.key, params.value);
            reply(id, true);
            return;
          }
          case 'storage.remove': {
            if (typeof params.key === 'string') removeMiniAppStateKey(appId, params.key);
            reply(id, true);
            return;
          }
          case 'widget.update': {
            updateMiniAppWidget(appId, params.snapshot);
            reply(id, true);
            return;
          }
          case 'feedback.sound': {
            const name = typeof params.sound === 'string' ? SOUND_MAP[params.sound] : undefined;
            if (name) playSound(name);
            reply(id, Boolean(name));
            return;
          }
          case 'feedback.haptic': {
            const kind =
              typeof params.kind === 'string' && HAPTICS.includes(params.kind as HapticPattern) ? (params.kind as HapticPattern) : 'tap';
            reply(id, haptic(kind));
            return;
          }
          case 'family.list': {
            if (!perms.includes('family:read')) throw new Error('Permission denied: family:read');
            reply(
              id,
              membersRef.current.map((m) => ({ id: m.id, name: m.name, color: m.color, avatar: m.avatar })),
            );
            return;
          }
          case 'calendar.today': {
            if (!perms.includes('calendar:read')) throw new Error('Permission denied: calendar:read');
            reply(id, todaysWappEvents(eventsRef.current, new Date()));
            return;
          }
          case 'net.fetch': {
            if (publicDemo || !capabilities.wappNetwork || !perms.includes('network')) throw new Error('Permission denied: network');
            const url = typeof params.url === 'string' ? params.url : '';
            if (!isAllowedMiniAppUrl(url, hostsRef.current)) {
              throw new Error(`Host not allowed by mini-app manifest: ${url}`);
            }
            const rawOpts = (typeof params.options === 'object' && params.options !== null ? params.options : {}) as Record<
              string,
              unknown
            >;
            const method = typeof rawOpts.method === 'string' ? rawOpts.method.toUpperCase() : 'GET';
            if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
              throw new Error(`HTTP method not allowed: ${method}`);
            }
            const headers: Record<string, string> = {};
            if (typeof rawOpts.headers === 'object' && rawOpts.headers !== null) {
              for (const [hk, hv] of Object.entries(rawOpts.headers as Record<string, unknown>)) {
                if (typeof hv === 'string') headers[hk] = hv;
              }
            }
            const body = typeof rawOpts.body === 'string' ? rawOpts.body : undefined;
            if (body && body.length > 262_144) throw new Error('Request body exceeds 256 KB limit.');
            const res = await fetch(url, {
              method,
              headers,
              credentials: 'omit',
              redirect: 'error',
              signal: AbortSignal.timeout(8000),
              ...(body && method !== 'GET' ? { body } : {}),
            });
            const text = await readWappResponse(res);
            reply(id, { ok: res.ok, status: res.status, statusText: res.statusText, body: text });
            return;
          }
          default:
            reply(id, undefined, `Unknown HomeWally SDK method: ${msg.method}`);
        }
      } catch (err) {
        reply(id, undefined, err instanceof Error ? err.message : String(err));
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [channelId]);

  const title = pickLocalized(app.manifest.name, app.manifest.id, lang);

  if (loadState === 'missing') {
    return (
      <div className="miniapp-missing">
        <div className="miniapp-missing-card card">
          <span className="miniapp-missing-icon" aria-hidden>
            {app.manifest.icon}
          </span>
          <h2>{title}</h2>
          <p className="muted">{t('miniApps.missingPackage')}</p>
          <button className="btn primary" onClick={onOpenSettings}>
            {t('common.settings')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="miniapp-stage">
      {app.grantedPermissions.includes('calendar:read') && <CalendarBridgeReader eventsRef={eventsRef} />}
      {loadState === 'ready' && (
        <iframe
          ref={iframeRef}
          className="miniapp-frame"
          title={title}
          sandbox="allow-scripts allow-forms"
          srcDoc={srcDoc}
          onLoad={() => setLoadedSrcDoc(srcDoc)}
        />
      )}
    </div>
  );
}
