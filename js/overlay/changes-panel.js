// changes-panel.js — Reiter „news“ im Overlay: letzte Änderungen/Ergänzungen, nach Monaten gebündelt (wie ein Blog).
// Je Tag steht das Datum einmal, darunter eine fortlaufend nummerierte Liste (Nummern je Tag); mehrere Änderungen am selben Tag
// an einem Space stehen unter EINER Nummer, gleiche Verben zusammengefasst („Wöchentliches Treffen und Kalender ergänzt“).
// Daten: data/changes.json (tools/build-changelog.js, bei jedem Deploy aus der Git-Historie). Leaf-Modul ohne Abhängigkeiten.

// Texte je Sprache: lang.json → changes (Bundle „overlay“, siehe i18n.js loadBundle). Aufbau je Sprache:
// `more` = Muster „2 weitere Werkstätten“ (zu schon vorhandenen Werkstätten ergänzt; optional `forms` für andere Wortform).
// `ops` = Verb-Formen; bei Sprachen mit Genus/Numerus (fr, it) nach Form `m | f | mp | fp` getrennt, `gender` ordnet die Art zu.
// `and` = Wort vor der letzten Angabe einer Aufzählung.

import { appContext } from '../shared/app-context.js';

/** Reihenfolge der Änderungen an einem Space innerhalb einer Zeile */
export const KIND_ORDER = ['added', 'name', 'address', 'link', 'style', 'weekly', 'workshops', 'events', 'spaceapi'];

export const changesText = lang => appContext.i18n?.get('changes', lang) || appContext.i18n?.get('changes', 'en');

/** Art einer Angabe („Kalender“, „8 Werkstätten“) samt Genus für das Verb (nur fr/it) */
function noun(entry, lang) {
  const tx = changesText(lang);
  if (entry.k !== 'workshops' || !entry.n) return { text: tx.kinds[entry.k] ?? entry.k, gender: tx.gender?.[entry.k] ?? 'm', counted: false };
  let cat = 'other';
  try { cat = new Intl.PluralRules(lang).select(entry.n); } catch { /* unbekannte Sprache */ }
  const word = tx.workshopForms[cat] ?? tx.workshopForms.other;
  let text = `${entry.n} ${word}`;
  if (entry.more && entry.o === 'add') {   // zu schon vorhandenen Werkstätten: „2 weitere Werkstätten“
    const tpl = tx.more[cat] ?? tx.more.other;
    text = tpl.replace('{n}', entry.n).replace('{w}', tx.more.forms?.[cat] ?? word);
  }
  return { text, gender: cat === 'one' ? 'm' : 'mp', counted: true };
}

/** Verb zur Art; bei mehreren Arten Plural: nur weibliche → `fp`, sonst `mp` (fr, it) */
function verb(o, parts, lang) {
  const tx = changesText(lang);
  const gender = parts.length === 1 ? parts[0].gender : parts.every(p => p.gender === 'f') ? 'fp' : 'mp';
  return ` ${(tx.ops.add ? tx.ops : tx.ops[gender])[o] ?? o}`;
}

/**
 * Alle Änderungen einer Zeile als Textstücke. Regel: Angaben mit demselben Verb werden aufgezählt und das Verb steht einmal dahinter
 * („Wöchentliches Treffen, 9 Werkstätten und Kalender ergänzt“); verschiedene Verben trennt ein Komma. Bei Werkstatt-Zahlen steht
 * „8 Werkstätten“ in einem Stück (`nowrap` → <span class="nowrap">), der Rest darf umbrechen.
 * @returns {{ text: string, nowrap?: boolean }[]}
 */
export function rowSegments(items, lang) {
  const tx = changesText(lang);
  const groups = new Map();
  for (const item of items) {
    const key = item.o ?? item.k;   // ohne Verb („Neuer Space“): für sich
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const segments = [];
  for (const group of groups.values()) {
    if (segments.length) segments.push({ text: ', ' });
    const parts = group.map(item => noun(item, lang));
    parts.forEach((part, i) => {
      if (i) segments.push({ text: i === parts.length - 1 ? ` ${tx.and} ` : ', ' });
      // Mitten in der Aufzählung klein; im Deutschen bleiben Hauptwörter groß
      const text = i && lang !== 'de' ? part.text.charAt(0).toLocaleLowerCase(lang) + part.text.slice(1) : part.text;
      segments.push(group[0].o ? { text, nowrap: part.counted } : { text });
    });
    if (group[0].o) segments.push({ text: verb(group[0].o, parts, lang) });
  }
  return segments;
}

/** Eine einzelne Angabe: „Werkstätten ergänzt“ (ohne Trennpunkt); neuer Space nur „Neuer Space“ */
export const changeLabel = (entry, lang) => rowSegments([entry], lang).map(s => s.text).join('');

/**
 * Aktueller Status eines Spaces für den Link — gleiche Regeln wie der Titel im Popover (popup-builder.js, dort mitpflegen):
 * geöffnet → grün + Tür, geschlossen → rot + Schloss, SpaceAPI ohne Antwort → gelb/orange + Fragezeichen, sonst Standardblau ohne Symbol.
 * @param {{ isOpen?: boolean, spaceapi?: { endpoint?: string } }} loc
 * @returns {{ cls: string, icon: string }}
 */
export function statusOf(loc) {
  if (loc?.isOpen === true) return { cls: 'space-open', icon: 'fa-door-open' };
  if (loc?.isOpen === false) return { cls: 'space-closed', icon: 'fa-lock' };
  if (loc?.spaceapi?.endpoint) return { cls: 'space-unknown', icon: 'fa-question-circle' };
  return { cls: '', icon: '' };
}

/** Monatsüberschrift „November 2026“ (Sprache des Nutzers) */
export function monthLabel(ym, lang) {
  const [y, m] = ym.split('-').map(Number);
  try { return new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1))); }
  catch { return ym; }
}

/** Tag mit vollem Monatsnamen: „22. November“ */
export function dayLabel(d, lang) {
  const [y, m, day] = d.split('-').map(Number);
  try { return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, day))); }
  catch { return d; }
}

/**
 * Einträge (neueste zuerst) → Monate → Tage → Zeilen. Mehrere Einträge desselben Spaces am selben Tag werden EINE Zeile
 * (`items` nach KIND_ORDER); die Zeilen eines Tages behalten die Reihenfolge der Einträge (Zeitpunkt der letzten Änderung).
 * `features` ({ d, f: Text }) stehen an ihrem Tag (`day.features`), auch wenn sich dort kein Space geändert hat.
 * @returns {{ ym:string, days:{ d:string, features?:string[], rows:{ id:number, items:any[] }[] }[] }[]}
 */
export function groupChanges(entries, features = []) {
  const months = [];
  for (const raw of [...features, ...entries].sort((a, b) => b.d.localeCompare(a.d))) {
    const e = raw.k === 'position' ? { ...raw, k: 'address' } : raw;   // ältere changes.json: Position = Adresse
    const ym = e.d.slice(0, 7);
    let m = months[months.length - 1];
    if (!m || m.ym !== ym) { m = { ym, days: [] }; months.push(m); }
    let day = m.days[m.days.length - 1];
    if (!day || day.d !== e.d) { day = { d: e.d, rows: [] }; m.days.push(day); }
    if (e.f) { (day.features ??= []).push(e.f); continue; }
    let row = day.rows.find(r => r.id === e.id);
    if (!row) { row = { id: e.id, items: [] }; day.rows.push(row); }
    if (!row.items.some(i => i.k === e.k && i.o === e.o)) row.items.push(e);   // „Adresse geändert“ nicht doppelt
  }
  for (const m of months) for (const day of m.days) for (const row of day.rows) {
    row.items.sort((a, b) => KIND_ORDER.indexOf(a.k) - KIND_ORDER.indexOf(b.k));
  }
  return months;
}

/** Alle Änderungen einer Zeile als ein Text */
export const rowLabel = (row, lang) => rowSegments(row.items, lang).map(s => s.text).join('');

/**
 * Zeichnet die Liste in `container` (nur textContent/DOM-API, kein innerHTML).
 * @param {HTMLElement} container
 * @param {{d:string,id:number,k:string,o?:string,n?:number,more?:number}[]} entries
 * @param {{ lang:string, locationById: Map<number, any>, onOpen: (loc:any)=>void, features?: Record<string,string>[] }} opts
 */
export function renderChanges(container, entries, { lang, locationById, onOpen, features = [] }) {
  container.replaceChildren();
  const shown = entries.filter(e => locationById.has(e.id));
  const news = features.map(x => ({ d: x.d, f: x[lang] ?? x.en }));
  if (!shown.length && !news.length) {
    container.append(Object.assign(document.createElement('p'), { className: 'changes-empty', textContent: changesText(lang).empty }));
    return;
  }
  for (const month of groupChanges(shown, news)) {
    container.append(Object.assign(document.createElement('h3'), { className: 'embed-h3 changes-month-title', textContent: monthLabel(month.ym, lang) }));
    for (const day of month.days) {
      // Je Tag eine Gruppe: nur das Tagesdatum bleibt (sticky) unter der Reiterleiste stehen, bis die Gruppe endet — dann
      // übernimmt das nächste Datum. „22. Nov.“ nennt den Monat mit, die Monatsüberschrift scrollt normal weg.
      const group = document.createElement('div');
      group.className = 'changes-day-group';
      container.append(group);
      group.append(Object.assign(document.createElement('time'), { className: 'changes-day', dateTime: day.d, textContent: dayLabel(day.d, lang) }));
      for (const text of day.features ?? []) {   // Neue Funktionen: nur Text, kein Link
        const note = Object.assign(document.createElement('p'), { className: 'changes-feature' });
        const icon = Object.assign(document.createElement('i'), { className: 'fas fa-wand-magic-sparkles' });
        icon.setAttribute('aria-hidden', 'true');
        note.append(icon, Object.assign(document.createElement('span'), { textContent: text }));
        group.append(note);
      }
      const ol = document.createElement('ol');
      ol.className = 'changes-list-day';
      for (const row of day.rows) {
        const loc = locationById.get(row.id);
        const li = document.createElement('li');
        // Farbe und Symbol = aktueller Status des Spaces (wie im Popover); ohne Status Standardblau ohne Symbol
        const status = statusOf(loc);
        const btn = Object.assign(document.createElement('button'), { type: 'button', className: `changes-space ${status.cls}`.trim() });
        if (status.icon) {
          const icon = Object.assign(document.createElement('i'), { className: `fas ${status.icon} changes-space-icon` });
          icon.setAttribute('aria-hidden', 'true');
          btn.append(icon);
        }
        btn.append(loc.name);
        btn.addEventListener('click', () => onOpen(loc));
        const what = Object.assign(document.createElement('span'), { className: 'changes-what' });
        for (const seg of rowSegments(row.items, lang)) {
          if (seg.nowrap) what.append(Object.assign(document.createElement('span'), { className: 'nowrap', textContent: seg.text }));   // „8 Werkstätten“ nicht trennen
          else what.append(seg.text);
        }
        li.append(btn, what);
        ol.append(li);
      }
      group.append(ol);
    }
  }
}
