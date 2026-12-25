import 'maplibre-gl/dist/maplibre-gl.css';
import { setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { maplibreGL } from '@maplibre/maplibre-gl-leaflet';

// MapLibre GL JS v6 ships its Web Worker as a separate ESM file; bundlers (Vite/Rolldown)
// must register the built worker asset URL explicitly before any map instance is created.
setWorkerUrl(workerUrl);

export { maplibreGL };
