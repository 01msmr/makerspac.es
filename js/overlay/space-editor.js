// space-editor.js — Verhalten des Formulars: „add“ (leer) oder „edit“ (Space suchen, auswählen, vorbelegt ändern)

import { selectValue, timeText } from '../shared/space-fields.js';
import { brand } from '../shared/place.js';
import { appContext } from '../shared/app-context.js';
import AppConfig from '../shared/config.js';
import { WEEKDAY_NAMES } from '../data/date-utils.js';
import { initAddressFields } from './address-fields.js';
import { initLocationMap } from './location-map.js';
import { t } from './overlay-texts.js';
import { WORKSHOPS } from './space-form-view.js';
import { isoDate } from '../shared/submission-check.js';
import { anonymousAvailable, submitSpace, completeUrls } from './space-submit.js';

// ─── Space suchen ─────────────────────────────────────────────────────────────

/** PLZ als Text mit führender Null (deutsche liegen als Zahl vor: 6112 → 06112) */
const plzText = loc => (loc?.plz ? AppConfig.zfill(loc.plz, loc.country) : '');
const spaceLabel = ({ ID, name, loc }) => `ID ${ID} - ${name} - ${[plzText(loc), loc?.city].filter(Boolean).join(' ')}`;

export function searchSpaces(query) {
  const spaces = appContext.locationById ? [...appContext.locationById.values()] : [];
  const q = query.trim().toLowerCase();
  if (!q) return spaces.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  // Nur Ziffern → ID (enthält) oder PLZ (beginnt mit, wie beim Tippen); genaue ID zuerst, dann IDs, dann PLZ
  if (/^\d+$/.test(q)) {
    const rank = s => (String(s.ID) === q ? 0 : String(s.ID).includes(q) ? 1 : plzText(s.loc).startsWith(q) ? 2 : 3);
    return spaces.filter(s => rank(s) < 3).sort((a, b) => rank(a) - rank(b) || a.ID - b.ID);
  }
  // Sonst muss jedes Wort in Name, Stadt oder PLZ vorkommen („20457 Hamburg“)
  const words = q.split(/\s+/);
  return spaces.filter(s => {
    const text = `${s.name || ''} ${s.loc?.city || ''} ${plzText(s.loc)}`.toLowerCase();
    return words.every(w => text.includes(w));
  });
}

/** Trefferliste unter dem Suchfeld */
class ResultList {
  /** @param {HTMLElement} el @param {(space: object) => void} onChoose */
  constructor(el, onChoose) {
    this.el = el;
    this.onChoose = onChoose;
    this.spaces = [];
    this.active = -1;
  }

  hide() { this.el.hidden = true; }

  show(spaces) {
    this.spaces = spaces;
    this.active = -1;
    this.el.replaceChildren(...spaces.map(space => {
      const item = Object.assign(document.createElement('button'), { type: 'button', className: 'addspace-lookup-item', textContent: spaceLabel(space) });
      item.addEventListener('mousedown', e => { e.preventDefault(); this.onChoose(space); });
      return item;
    }));
    this.el.hidden = !spaces.length;
  }

  move(step) {
    this.active = Math.max(-1, Math.min(this.spaces.length - 1, this.active + step));
    [...this.el.children].forEach((item, i) => item.classList.toggle('is-active', i === this.active));
    this.el.children[this.active]?.scrollIntoView({ block: 'nearest' });
  }
}

// ─── Formular vorbelegen ──────────────────────────────────────────────────────

let enrichment;   // loc-enrichment.json (Werkstätten, Treffen, Links): null = nicht erreichbar, der nächste Aufruf versucht es wieder
async function loadEnrichment() {
  enrichment ??= await fetch('/loc-enrichment.json').then(res => (res.ok ? res.json() : null)).catch(() => null);
  return enrichment;
}

/** Leere Angaben lassen das Feld, wie es ist */
function setFields(form, values) {
  for (const [name, value] of Object.entries(values)) {
    if (value == null || value === '') continue;
    const field = form.elements[name];
    if (field instanceof HTMLSelectElement) selectValue(field, String(value)); else field.value = value;
  }
}

/** Anzeigetext, wie ihn die Daten führen: die Domain ohne „www.“ (leer, solange die Adresse noch keine ist) */
const linkText = url => {
  try { const host = new URL(url).hostname.replace(/^www\./, ''); return host.includes('.') ? host : ''; } catch { return ''; }
};

/** Der Anzeigetext folgt der Website, bis ihn jemand selbst ändert */
function prefillLinkText(form) {
  const { url, url_text: text } = form.elements;
  let auto = '';
  url.addEventListener('input', () => {
    if (text.value && text.value !== auto) return;
    text.value = auto = linkText(url.value);
  });
}

function fillFromSpace(form, { name, style, loc, link, dates }) {
  const init = dates?.['space.init'];   // 20010000 = unbekannt
  if (init && init !== 20010000) form.elements.founded.value = isoDate(String(init));
  setFields(form, {
    name, style, city: loc?.city, plz: plzText(loc), country: loc?.country,
    street_name: loc?.street?.name, street_number: loc?.street?.number, street_ext: loc?.street?.ext,
    lat: loc?.lat, long: loc?.long, url: link?.url, url_text: link?.text,
  });
  form.elements.lat.dispatchEvent(new Event('blur'));   // Karte und Adress-Schild nachziehen
}

function fillFromEnrichment(form, { workshops = [], weekly, spaceapi, events }) {
  const labels = new Set(WORKSHOPS.filter(([, key]) => workshops.includes(key)).map(([label]) => label));
  form.querySelectorAll('input[name="workshop"]').forEach(box => { box.checked = labels.has(box.value); });
  setFields(form, { weekly_weekday: WEEKDAY_NAMES[weekly?.weekday], weekly_time: weekly?.time ? timeText(weekly.time) : '', spaceapi: spaceapi?.endpoint, events_url: events });
}

/** Alle vorbelegten Werte, damit nur Geändertes abgeschickt wird (space-submit.js) */
function takeSnapshot(form) {
  const names = ['name', 'city', 'plz', 'street_name', 'street_number', 'street_ext', 'lat', 'long', 'url', 'url_text', 'style', 'country', 'weekly_weekday', 'weekly_time', 'spaceapi', 'events_url', 'founded'];
  return {
    ...Object.fromEntries(names.map(name => [name, form.elements[name].value.trim()])),
    closed: '',
    _workshops: [...form.querySelectorAll('input[name="workshop"]:checked')].map(box => box.value).sort().join(','),
  };
}

// ─── Editor ───────────────────────────────────────────────────────────────────

/**
 * @param {HTMLElement} panel Bereich aus space-form-view.js
 * @returns {{ setEditMode: (on: boolean, opts?: { focus?: boolean }) => void, chooseSpace: (space: object) => void }}
 */
export function initSpaceEditor(panel) {
  const find = selector => panel.querySelector(selector);
  const form = find('.addspace-form'), intro = find('.addspace-intro'), lookup = find('.addspace-lookup'), lookupInput = find('.addspace-lookup-input');
  const submitBtn = find('.addspace-submit-btn'), enrichWarning = find('.addspace-enrich-warning');
  const openedAt = Date.now();

  /** @type {import('./space-submit.js').EditState} */
  let edit;
  const resetEdit = (space = null) => { edit = { space, workshopsAvailable: true, snapshot: null }; };
  resetEdit();

  const results = new ResultList(find('.addspace-lookup-results'), space => {
    chooseSpace(space);
    // Fokus bleibt im Feld UND der Text ist markiert → direkt weitertippen ersetzt ihn (neue Suche), ↓/↑ öffnen die Liste wieder.
    // Nicht beim Einstieg über den Popup-Stift (Touch: keine Tastatur).
    lookupInput.focus({ preventScroll: true });
    lookupInput.select();
  });
  const locationMap = initLocationMap(form);
  initAddressFields(form);

  /** Alle Felder, ohne Inhalt. `locked`: „edit“ vor der Auswahl — sichtbar (das Fenster hat gleich seine Größe), aber nicht ausfüllbar */
  function showEmptyForm(locked = false) {
    form.inert = locked;
    locationMap?.invalidate();
    form.reset();
  }

  /** Space merken UND sofort bearbeiten (Formular öffnet, vorbelegt) — kein extra Knopf */
  async function chooseSpace(space) {
    resetEdit(space);
    lookupInput.value = spaceLabel(space);
    results.hide();
    showEmptyForm();
    requestAnimationFrame(() => form.querySelector('.embed-h3')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));   // Abstand oben: scroll-margin-top im CSS
    fillFromSpace(form, space);
    submitBtn.textContent = t('submitCorrectionBtn', 'Submit correction');

    const mine = edit;
    const data = await loadEnrichment();
    if (edit !== mine) return;   // inzwischen anderer Space oder Reiter
    edit.workshopsAvailable = !!data;
    enrichWarning.hidden = !!data;
    if (!data) return;
    fillFromEnrichment(form, data[space.ID] ?? {});
    edit.snapshot = takeSnapshot(form);
  }

  /** Modus kommt vom Reiter: „edit“ zeigt erst die Suche, das Formular nach der Auswahl */
  function setEditMode(on, { focus = true } = {}) {
    intro.innerHTML = brand(on
      ? t('editIntro', 'If you’ve found a mistake or information is missing, you can suggest a change.<br>We’ll check it and put it on the map.')
      : t('tabIntro', 'Submit your makerspace to makerspac.es. We’ll review and publish it.'));
    lookup.hidden = !on;
    find('.addspace-closed').hidden = !on;
    if (on) {
      showEmptyForm(true);
      if (focus) requestAnimationFrame(() => lookupInput.focus());
      return;
    }
    resetEdit();
    lookupInput.value = '';
    results.hide();
    enrichWarning.hidden = true;
    submitBtn.textContent = t('submitBtn', 'Send suggestion');
    showEmptyForm();
  }

  // ── Suchfeld ──
  lookupInput.addEventListener('input', () => {
    if (edit.space) { resetEdit(); showEmptyForm(true); }   // andere Eingabe = Auswahl verworfen → Formular wieder leer und gesperrt
    results.show(searchSpaces(lookupInput.value));
  });
  // Erneuter Klick ins (schon fokussierte) Feld: Trefferliste sofort zeigen — bei gewähltem Space alle (Auswahl wechseln), sonst gefiltert
  lookupInput.addEventListener('click', () => {
    if (edit.space) lookupInput.select();
    results.show(searchSpaces(edit.space ? '' : lookupInput.value));
  });
  lookupInput.addEventListener('focus', () => {
    lookupInput.select();
    results.show(searchSpaces(''));
  });
  lookupInput.addEventListener('blur', () => setTimeout(() => results.hide(), 150));
  lookupInput.addEventListener('keydown', e => {
    e.stopPropagation();
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      if (step > 0 && results.el.hidden) results.show(searchSpaces(''));
      if (!results.el.hidden) results.move(step);
    } else if (e.key === 'Enter' && results.active >= 0) {
      e.preventDefault();
      results.onChoose(results.spaces[results.active]);
    }
  });

  prefillLinkText(form);
  form.addEventListener('change', () => completeUrls(form));
  // Geht Einsenden ohne Konto, sagt der Hinweis das (statt „du brauchst GitHub“)
  anonymousAvailable().then(ok => {
    const note = form.closest('.embed-tab-panel')?.querySelector('.addspace-note');
    if (ok && note) note.textContent = `${t('anonymousHint', 'No account needed: your suggestion goes straight to us.')} ${t('allRequired', 'All fields not marked “optional” are required.')}`;
  });
  form.addEventListener('submit', e => { e.preventDefault(); submitSpace(form, edit, openedAt); });
  return { setEditMode, chooseSpace };
}
