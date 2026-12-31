// @ts-check
// location-map.js — kleine Karte im Formular: Pin ↔ Koordinaten ↔ Adresse (Daten: address-lookup.js)

import { addressAt, coordsOf } from './address-lookup.js';
import { debounce } from '../shared/debounce.js';
import { t } from './overlay-texts.js';
import { OSM_TILES } from '../shared/config.js';

const DEFAULT_CENTER = /** @type {[number, number]} */ ([48.5, 10.5]);
const DEFAULT_ZOOM = 5;
const ADDRESS_FIELDS = ['city', 'plz', 'street_name', 'street_number'];

/** Schild oben in der Karte: Adresse zum Pin + Knopf „Adresse übernehmen“ */
function createAddressChip(mapEl) {
  const chip = document.createElement('div');
  chip.className = 'addspace-map-addr';
  const text = document.createElement('span');
  text.className = 'addspace-map-addr-text';
  const button = document.createElement('button');
  button.className = 'addspace-map-addr-btn';
  button.type = 'button';
  button.textContent = t('useAddress', 'use address');
  chip.append(text, button);
  mapEl.appendChild(chip);
  L.DomEvent.disableClickPropagation(chip);
  return {
    button,
    hide: () => chip.classList.remove('is-visible'),
    markUsed: () => chip.classList.add('is-used'),
    /** @param {{ street?: string, number?: string, postcode?: string, city?: string }} address */
    show({ street, number, postcode, city }) {
      const words = (...parts) => parts.filter(Boolean).join(' ');
      text.textContent = [words(street, number), words(postcode, city)].filter(Boolean).join(', ');
      chip.classList.add('is-visible');
      chip.classList.remove('is-used');
    },
  };
}

/** Adresse des Pins ins Formular schreiben; fehlende Angaben lassen das Feld, wie es ist */
function fillAddress(form, { street, number, postcode, city, country }) {
  const [, digits, addition] = number?.match(/^(\d+)\s*([^\d\s].*)?\s*$/) ?? [];   // „12 b“ → Nummer 12, Zusatz b
  const values = { city, plz: postcode, street_name: street, street_number: digits ?? number, street_ext: addition?.trim() ?? '', country };
  for (const [name, value] of Object.entries(values)) if (value != null) form.elements[name].value = value;
}

/**
 * @param {HTMLFormElement} form
 * @returns {{ invalidate: () => void } | null} `invalidate`: nach dem Einblenden des Formulars aufrufen (Leaflet misst neu)
 */
export function initLocationMap(form) {
  const mapEl = /** @type {HTMLElement | null} */ (form.querySelector('.addspace-map-preview'));
  if (!mapEl || !window.L) return null;
  const field = name => /** @type {HTMLInputElement} */ (form.elements[name]);
  const lat = field('lat'), long = field('long');

  const map = L.map(mapEl, { zoomControl: true, attributionControl: false, scrollWheelZoom: false }).setView(DEFAULT_CENTER, DEFAULT_ZOOM);
  L.tileLayer(OSM_TILES, { maxZoom: 19 }).addTo(map);
  const chip = createAddressChip(mapEl);

  let marker = null;
  let address = null;            // Adresse zum Pin, solange das Schild sie anbietet
  let takingAddress = false;     // „Adresse übernehmen“ läuft: der Pin bleibt, wo er ist

  /** @returns {[number, number] | null} */
  function coords() {
    const la = parseFloat(lat.value), lo = parseFloat(long.value);
    return Math.abs(la) <= 90 && Math.abs(lo) <= 180 ? [la, lo] : null;   // NaN fällt hier auch durch
  }
  function setCoords(la, lo) {
    lat.value = la.toFixed(7);
    long.value = lo.toFixed(7);
  }
  function placeMarker(position) {
    marker ??= L.marker(position).addTo(map);
    marker.setLatLng(position);
    map.setView(position, map.getZoom() < 12 ? 14 : map.getZoom());
  }

  /** Koordinaten geändert → Pin setzen, Adresse dazu anbieten */
  async function updateFromCoords() {
    const position = coords();
    if (!position) {
      marker?.remove();
      marker = address = null;
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
      return chip.hide();
    }
    placeMarker(position);
    address = await addressAt(position);
    if (address) chip.show(address); else chip.hide();
  }

  /** Adresse eingetippt → Pin dorthin; das Schild wäre nur eine Wiederholung */
  async function updateFromAddress() {
    const [city, plz, street, number] = ADDRESS_FIELDS.map(name => field(name).value.trim());
    if (takingAddress || !city) return;
    const position = await coordsOf([number, street, plz, city].filter(Boolean).join(' '));
    if (!position) return;
    setCoords(...position);
    placeMarker(position);
    address = null;
    chip.hide();
  }

  // Schon bei mousedown: der Klick verlässt ein Adressfeld (blur), das sonst den Pin versetzen würde
  chip.button.addEventListener('mousedown', () => { takingAddress = true; });
  chip.button.addEventListener('click', () => {
    if (!address) return;
    fillAddress(form, address);
    chip.markUsed();
    setTimeout(() => { takingAddress = false; }, 200);
  });
  map.on('click', e => { setCoords(e.latlng.lat, e.latlng.lng); updateFromCoords(); });

  /** Beim Tippen verzögert, beim Verlassen des Felds sofort */
  const onChange = (input, update, ms) => {
    const soon = debounce(update, ms);
    input.addEventListener('input', () => soon());
    input.addEventListener('blur', () => { soon.cancel(); update(); });
  };
  for (const input of [lat, long]) onChange(input, updateFromCoords, 400);
  for (const name of ADDRESS_FIELDS) onChange(field(name), updateFromAddress, 700);

  requestAnimationFrame(() => { map.invalidateSize(); updateFromCoords(); });
  return { invalidate: () => requestAnimationFrame(() => map.invalidateSize()) };
}
