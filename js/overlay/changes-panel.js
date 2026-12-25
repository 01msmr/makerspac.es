// changes-panel.js — Reiter „news“ im Overlay: letzte Änderungen/Ergänzungen, nach Monaten gebündelt (wie ein Blog).
// Je Tag steht das Datum einmal, darunter eine fortlaufend nummerierte Liste (Nummern je Tag); mehrere Änderungen am selben Tag
// an einem Space stehen unter EINER Nummer, durch Komma getrennt („Wöchentliches Treffen ergänzt, Werkstätten ergänzt“).
// Daten: data/changes.json (tools/build-changelog.js, bei jedem Deploy aus der Git-Historie). Leaf-Modul ohne Abhängigkeiten.

// Texte je Sprache: lang.json → changes (Bundle „overlay“, siehe i18n.js loadBundle). Aufbau je Sprache:
// `more` = Muster „2 weitere Werkstätten“ (zu schon vorhandenen Werkstätten ergänzt; optional `forms` für andere Wortform).
// `ops` = Verb-Formen; bei Sprachen mit Genus/Numerus (fr, it) nach Form `m | f | mp` getrennt, `gender` ordnet die Art zu.

import { appContext } from '../shared/app-context.js';

/** Reihenfolge der Änderungen an einem Space innerhalb einer Zeile */
export const KIND_ORDER = ['added', 'name', 'address', 'link', 'style', 'weekly', 'workshops', 'events', 'spaceapi'];

export const changesText = lang => appContext.i18n?.get('changes', lang) || appContext.i18n?.get('changes', 'en');

/**
 * Eine Angabe als Textstücke: Bei Werkstatt-Zahlen steht „8 Werkstätten“ in einem Stück (`nowrap` → <span class="nowrap">, kein Umbruch
 * zwischen Zahl und Wort); der Rest („ergänzt“) darf umbrechen.
 * @returns {{ text: string, nowrap?: boolean }[]}
 */
export function changeSegments(entry, lang) {
  const tx = changesText(lang);
  let kind = tx.kinds[entry.k] ?? entry.k;
  let gender = tx.gender?.[entry.k] ?? 'm';
  let counted = false;
  if (entry.k === 'workshops' && entry.n) {   // „3 Werkstätten ergänzt“ / „1 Werkstatt entfernt“
    let cat = 'other';
    try { cat = new Intl.PluralRules(lang).select(entry.n); } catch { /* unbekannte Sprache */ }
    const noun = tx.workshopForms[cat] ?? tx.workshopForms.other;
    kind = `${entry.n} ${noun}`;
    if (entry.more && entry.o === 'add') {   // zu schon vorhandenen Werkstätten: „2 weitere Werkstätten“
      const tpl = tx.more[cat] ?? tx.more.other;
      kind = tpl.replace('{n}', entry.n).replace('{w}', tx.more.forms?.[cat] ?? noun);
    }
    gender = cat === 'one' ? 'm' : 'mp';
    counted = true;
  }
  if (!entry.o) return [{ text: kind }];
  const ops = tx.ops.add ? tx.ops : tx.ops[gender];
  return [{ text: kind, nowrap: counted }, { text: ` ${ops[entry.o] ?? entry.o}` }];
}

/** „Werkstätten ergänzt“ (ohne Trennpunkt); neuer Space nur „Neuer Space“ */
export const changeLabel = (entry, lang) => changeSegments(entry, lang).map(s => s.text).join('');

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
 * (`items` nach KIND_ORDER); die Zeilen eines Tages behalten die Reihenfolge der Einträge (nach Space-ID).
 * `features` ({ d, f }) stehen als Schlüssel an ihrem Tag (`day.features`), auch wenn sich dort kein Space geändert hat.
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

/** Alle Änderungen einer Zeile, durch Komma getrennt */
export const rowLabel = (row, lang) => row.items.map(e => changeLabel(e, lang)).join(', ');

/**
 * Zeichnet die Liste in `container` (nur textContent/DOM-API, kein innerHTML).
 * @param {HTMLElement} container
 * @param {{d:string,id:number,k:string,o?:string,n?:number,more?:number}[]} entries
 * @param {{ lang:string, locationById: Map<number, any>, onOpen: (loc:any)=>void, features?: {d:string,f:string}[] }} opts
 */
export function renderChanges(container, entries, { lang, locationById, onOpen, features = [] }) {
  container.replaceChildren();
  const shown = entries.filter(e => locationById.has(e.id));
  const texts = changesText(lang).features ?? {};
  const news = features.filter(x => texts[x.f]);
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
      for (const key of day.features ?? []) {   // Neue Funktionen: nur Text, kein Link
        const note = Object.assign(document.createElement('p'), { className: 'changes-feature' });
        const icon = Object.assign(document.createElement('i'), { className: 'fas fa-wand-magic-sparkles' });
        icon.setAttribute('aria-hidden', 'true');
        note.append(icon, Object.assign(document.createElement('span'), { textContent: texts[key] }));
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
        row.items.forEach((item, i) => {
          if (i) what.append(', ');
          for (const seg of changeSegments(item, lang)) {
            if (seg.nowrap) what.append(Object.assign(document.createElement('span'), { className: 'nowrap', textContent: seg.text }));   // „8 Werkstätten“ nicht trennen
            else what.append(seg.text);
          }
        });
        li.append(btn, what);
        ol.append(li);
      }
      group.append(ol);
    }
  }
}
