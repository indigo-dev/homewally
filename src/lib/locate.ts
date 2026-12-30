import { t } from '../i18n';
import { platform } from '../native/platform';
import { publicDemo } from './publicDemo';

export const isApple = () => /iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document;

/** Why locating failed, with a hint the family can act on. */
export class LocateError extends Error {
  constructor(
    message: string,
    public help?: string[],
    public canOpenSettings = false,
  ) {
    super(message);
  }
}

function position(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, options));
}

/**
 * Asks the browser for the device position once. Tablets without GPS often fail the first, quick
 * attempt (Wi-Fi positioning still warming up) – then it tries again more patiently.
 */
export async function locate(maximumAge = 60 * 60_000): Promise<{ lat: number; lon: number }> {
  if (publicDemo) return { lat: 52.52, lon: 13.41 };
  if (!window.isSecureContext) {
    throw new LocateError(t('weather.locate.https'));
  }
  if (!('geolocation' in navigator)) throw new LocateError(t('weather.locate.unsupported'));
  let pos: GeolocationPosition;
  try {
    pos = await position({ enableHighAccuracy: false, timeout: 12_000, maximumAge });
  } catch (e) {
    const err = e as GeolocationPositionError;
    if (err.code === err.PERMISSION_DENIED) throw denied();
    try {
      pos = await position({ enableHighAccuracy: true, timeout: 25_000, maximumAge: 0 });
    } catch (e2) {
      const err2 = e2 as GeolocationPositionError;
      if (err2.code === err2.PERMISSION_DENIED) throw denied();
      throw new LocateError(t('weather.locate.failed'), isApple() ? [t('weather.locate.failedHelpApple')] : undefined);
    }
  }
  return { lat: pos.coords.latitude, lon: pos.coords.longitude };
}

function denied() {
  if (platform === 'android') {
    return new LocateError(t('weather.locate.denied'), [t('weather.locate.deniedAndroid')], true);
  }
  return new LocateError(
    t('weather.locate.denied'),
    isApple()
      ? [
          t('weather.locate.deniedApple1'),
          t('weather.locate.deniedApple2'),
          t('weather.locate.deniedApple3'),
          t('weather.locate.deniedApple4'),
        ]
      : [t('weather.locate.deniedOther')],
  );
}
