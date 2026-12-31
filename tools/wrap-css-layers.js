// Einmal-Werkzeug (idempotent): packt jede CSS-Datei in ihre Cascade Layer — `@layer <name> { … }` um den UNVERÄNDERTEN Inhalt.
// Ebenen: `vendor` (unten) und `app` (alle App-Dateien in EINER Ebene, damit Spezifität/Dateireihenfolge/!important wie vorher gelten); Reihenfolge steht in tokens.css. Aufruf: node tools/wrap-css-layers.js [--check]
import { readFileSync, writeFileSync } from 'node:fs';

export const LAYER_OF = {
  'libs/leaflet/leaflet.css': 'vendor',
  'libs/leaflet-markercluster/MarkerCluster.css': 'vendor',
  'libs/leaflet-markercluster/MarkerCluster.Default.css': 'vendor',
  'libs/microtip.css': 'vendor',
  'libs/flag-icons/css/flag-icons.min.css': 'vendor',
  'libs/fontawesome/css/subset.min.css': 'vendor',
  'libs/maplibre-gl/maplibre-gl.css': 'vendor',
  'css/tokens.css': 'app',
  'css/main-layout.css': 'app',
  'css/colors-dark.css': 'app',
  'css/main-components.css': 'app',
  'css/popup.css': 'app',
  'css/greeting.css': 'app',
  'css/error-overlay.css': 'app',
  'css/settings.css': 'app',
  'css/overlay.css': 'app',
  'css/space-form-view.css': 'app',
  'css/changes-panel.css': 'app',
  'css/main-responsive.css': 'app',
  'css/listing-core.css': 'app',
  'css/search.css': 'app',
  'css/result-list.css': 'app',
  'css/category-bar.css': 'app',
  'css/mobile-filter.css': 'app',
  'css/nearby.css': 'app',
  'css/nearest-mode.css': 'app',
  'css/place-picker.css': 'app',
  'css/close-button.css': 'app',
  'css/search-pills.css': 'app',
  'css/embed.css': 'app',
  'admin/admin.css': 'app',
  'admin/spaces.css': 'app',
};
const open = n => `@layer ${n} {\n`;

/** Gegenstück für Analysen (tools/css-debt): entfernt den Wrapper wieder; tokens.css bleibt unberührt (dort steht die Ebenen-Reihenfolge) */
export function unwrap(src) {
  const m = src.match(/\/\* layer:[a-z]+ \*\/\n@layer [a-z]+ \{\n/);
  return m ? src.replace(m[0], '').replace(/\n\}\n$/, '\n') : src;
}

export function wrap(src, name) {
  if (src.includes(`/* layer:${name} */\n@layer ${name} {`)) return src;
  const old = src.match(/\/\* layer:([a-z]+) \*\/\n@layer \1 \{\n/);   // schon in anderer Ebene → nur umbenennen
  if (old) return src.replace(old[0], `/* layer:${name} */\n${open(name)}`);
  const charset = src.match(/^@charset[^;]*;\s*/);
  const head = charset ? charset[0] : '';
  const body = src.slice(head.length);
  return `${head}/* layer:${name} */\n${open(name)}${body.replace(/\s+$/, '')}\n}\n`;
}

if (process.argv[1] && process.argv[1].endsWith('wrap-css-layers.js')) {
  for (const [f, name] of Object.entries(LAYER_OF)) {
    const s = readFileSync(f, 'utf8');
    if (process.argv.includes('--unwrap')) { if (f !== 'css/tokens.css' && !f.startsWith('libs/')) { const u = unwrap(s); if (u !== s) writeFileSync(f, u); } continue; }
    const w = wrap(s, name);
    if (process.argv.includes('--check')) { if (w !== s) { console.error('nicht in Ebene:', f); process.exitCode = 1; } continue; }
    if (w !== s) { writeFileSync(f, w); console.log('gewickelt:', f, '→', name); }
  }
}
