// @ts-check
// space-submit.js — Formular absenden: neuer Space oder Änderung wird ein GitHub-Issue (mit Admin-Token direkt, sonst über submit/issue.php; Besucher brauchen kein GitHub)

import { t } from './overlay-texts.js';
import { WORKSHOPS } from './space-form-view.js';
import { pairIncomplete, submissionProblems, withScheme } from '../shared/submission-check.js';
import { POSTCODE_FORMATS, isHouseNumber, isPostcode, normalizePostcode } from '../shared/place.js';
import { REPO } from '../shared/issue-patterns.js';
import { STORE } from '../shared/app-context.js';

/** @typedef {{ space: { ID: number } | null, workshopsAvailable: boolean, snapshot: Record<string, string> | null }} EditState space-editor.js; space = null → neuer Space */

const MIN_FILL_MS = 3000;   // schneller füllt kein Mensch das Formular aus

/** Feldnamen im Issue (Aufbau der Issue-Vorlage) → Feld im Formular; submit/issue.php kennt dieselbe Liste */
export const ISSUE_FIELDS = [
  ['Name', 'name'], ['Country', 'country'], ['Postal code', 'plz'], ['City', 'city'], ['Street', 'street_name'], ['Street number', 'street_number'],
  ['Address addition', 'street_ext'], ['Latitude', 'lat'], ['Longitude', 'long'], ['Style', 'style'],
  ['Website (URL)', 'url'], ['Link display text', 'url_text'], ['Weekly open day (optional)', 'weekly_weekday'], ['Weekly open time (optional)', 'weekly_time'],
  ['SpaceAPI Endpoint (optional)', 'spaceapi'], ['Event calendar URL (optional)', 'events_url'],
  ['Founded (optional)', 'founded'], ['Space closed (optional)', 'closed'],
];

/** Formularinhalt: bei einer Änderung mit altem Stand (`old`); `workshops` = null, wenn unverändert oder nicht ladbar */
function collect(form, { space, workshopsAvailable, snapshot }) {
  const g = name => { const el = form.elements[name]; return el?.type === 'checkbox' && !el.checked ? '' : (el?.value || '').trim(); };
  const checked = [...form.querySelectorAll('input[name="workshop"]:checked')].map(el => el.value);
  const isCorrection = !!space && !!snapshot;
  const changed = workshopsAvailable && (!isCorrection || [...checked].sort().join(',') !== snapshot?._workshops);
  return {
    id: space ? space.ID : null,
    name: g('name'),
    fields: ISSUE_FIELDS.map(([label, name]) => ({ label, value: g(name), ...(isCorrection ? { old: String(snapshot[name] ?? '') } : {}) })),
    workshops: changed ? WORKSHOPS.map(([name]) => ({ name, checked: checked.includes(name) })) : null,
    workshopsSubmitted: workshopsAvailable,
  };
}

/** Text des Issues im Aufbau der Issue-Vorlage. Neuer Space: alle Felder; Änderung: nur, was sich unterscheidet */
export function buildIssueBody({ id, fields, workshops, workshopsSubmitted }) {
  const isCorrection = !!id && fields.some(f => f.old !== undefined);
  const list = fields.map(({ label, value, old }) => {
    if (!isCorrection) return `### ${label}\n\n${value || '_No response_'}`;
    return value === old ? null : `### ${label}\n\n~~${old || '_empty_'}~~ → **${value || '_empty_'}**`;
  });
  const boxes = workshops ? workshops.map(w => `- [${w.checked ? 'x' : ' '}] ${w.name}`).join('\n') : (!isCorrection && !workshopsSubmitted ? '_No response_' : null);
  const lines = [
    id ? `### Existing ID\n\n${id}` : null,
    ...list.slice(0, 10),
    boxes && `### Workshop types (optional)\n\n${boxes}`,
    isCorrection ? null : `### Workshops submitted\n\n${workshopsSubmitted ? 'yes' : 'no'}`,
    ...list.slice(10),
  ].filter(Boolean);

  if (isCorrection && lines.length === 1) lines.push('_No changes detected._');   // nur die ID-Zeile

  return lines.join('\n\n');
}

// ─── Ohne GitHub-Konto (submit/issue.php) ─────────────────────────────────

const SUBMIT_URL = 'submit/issue.php';

/** Beim Öffnen des Formulars: Der Server reicht vorgemerkte Einsendungen nach */
export const nudgeQueue = () => void fetch(SUBMIT_URL).catch(() => {});

async function sendAnonymously(data) {
  const res = await fetch(SUBMIT_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  if (!res.ok) throw Object.assign(new Error(`submit ${res.status}`), { rejected: [400, 403, 413, 415].includes(res.status) });   // abgewiesen, nicht nur gerade unmöglich
}

// ─── Direkt-Submit mit Admin-Token ─────────────────────────────────────────

/** Fine-grained PAT aus /admin/ (gleicher Ursprung, localStorage); nur der Schlüssel wird hier gelesen, nie angezeigt/gesendet außer an api.github.com */
export function adminToken() {
  try { return localStorage.getItem(STORE.adminPat) || ''; } catch { return ''; }
}

/** Legt das Issue per REST an (Issues: Write genügt). @returns {Promise<{number:number, html_url:string}>} */
export async function createIssueWithToken(token, title, body, fetchImpl = fetch) {
  const res = await fetchImpl(`https://api.github.com/repos/${REPO}/issues`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, body }),
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  const issue = await res.json();
  if (!issue?.number || !/^https:\/\/github\.com\//.test(issue.html_url || '')) throw new Error('unerwartete Antwort');
  return issue;
}

// ─── Entwurf: was nicht ankam, bleibt auf dem Gerät ─────────────────────────

/** @returns {{ id: number | null, values: [string, string][] } | null} */
function readDraft() {
  try { return JSON.parse(localStorage.getItem(STORE.submitDraft) || 'null'); } catch { return null; }
}

/** @param {HTMLFormElement} form @param {number | null} id Space (null = neuer) */
function saveDraft(form, id) {
  const values = [...new FormData(form)].filter(([name]) => name !== 'hp_url');
  try { localStorage.setItem(STORE.submitDraft, JSON.stringify({ id, values })); } catch { /* voller Speicher: Eingaben stehen noch im Formular */ }
}

/** @param {number | null} id */
function dropDraft(id) {
  if (readDraft()?.id === id) localStorage.removeItem(STORE.submitDraft);
}

/** Entwurf für diesen Space wieder einsetzen @param {HTMLFormElement} form @param {number | null} id */
export function restoreDraft(form, id) {
  const draft = readDraft();
  if (!draft || draft.id !== id) return;
  const all = /** @type {HTMLInputElement[]} */ ([...form.elements]);
  for (const field of all.filter(f => f.name && f.name !== 'hp_url')) {
    if (field.type === 'checkbox') field.checked = draft.values.some(([n, v]) => n === field.name && v === field.value);
    else field.value = draft.values.find(([n]) => n === field.name)?.[1] ?? field.value;
  }
  form.elements['lat'].dispatchEvent(new Event('input', { bubbles: true }));   // Kartenvorschau folgt
}

// ─── Absenden ────────────────────────────────────────────────────────────────

/** PLZ und Hausnummer landestypisch? Die PLZ wird dabei in die Schreibweise des Landes gebracht → Hinweistext, sonst null */
function addressComplaint(form) {
  const { plz, street_number: number, country } = form.elements;
  if (!plz) return null;
  plz.value = normalizePostcode(plz.value, country.value);
  if (plz.value && !isPostcode(plz.value, country.value)) { plz.focus(); return t('statusPostcode', 'Postal code format, e.g. {example}').replace('{example}', POSTCODE_FORMATS[country.value][1]); }
  if (!isHouseNumber(number.value.trim())) { number.focus(); return t('statusHouseNumber', 'Street number: digits only — letters and ranges go into the address addition.'); }
  return null;
}

/** Fehlendes „https://“ in den Adressfeldern ergänzen (beim Verlassen des Felds und vor dem Absenden) */
export function completeUrls(form) {
  for (const input of form.querySelectorAll('input[type="url"]')) {
    const full = withScheme(input.value);
    if (full === input.value) continue;
    input.value = full;
    input.dispatchEvent(new Event('input', { bubbles: true }));   // Anzeigetext und Vorschau folgen
  }
}

/** Geprüfter Wert → Feld im Formular */
const CHECKED = { lat: 'lat', long: 'long', url: 'url', spaceapi: 'spaceapi', events: 'events_url', time: 'weekly_time', founded: 'founded' };

/** Würde die Übernahme etwas abweisen? (PLZ und Hausnummer meldet addressComplaint genauer) → Hinweistext, sonst null */
function valueComplaint(form) {
  const { weekly_weekday: day, weekly_time: time } = form.elements;
  if (day && time && pairIncomplete(day.value, time.value)) {
    (day.value ? time : day).focus();
    return t('statusMeetingPair', 'Regular meetup: please give weekday and time together.');
  }
  const values = Object.fromEntries(Object.entries(CHECKED).map(([key, name]) => [key, form.elements[name]?.value.trim()]));
  const names = submissionProblems(values).map(key => CHECKED[key]);
  if (!names.length) return null;
  form.elements[names[0]].focus();
  const labels = names.map(name => form.querySelector(`label[for="space-${name}"]`)?.firstChild?.textContent.trim() || name);
  return t('statusInvalid', 'Please check: {fields}').replace('{fields}', labels.join(', '));
}

/** Fehlt etwas? → Hinweistext, sonst null */
function complaint(form, isUpdate, openedAt) {
  if (!isUpdate && Date.now() - openedAt < MIN_FILL_MS) return t('statusTooFast', 'Please take a moment to fill in the form completely.');
  // Website und Anzeigetext: beide Pflicht; fehlt nur eines, sagt der Hinweis, dass sie zusammengehören
  const { url, url_text: text } = form.elements;
  if (pairIncomplete(url.value.trim(), text.value.trim())) {
    (url.value.trim() ? text : url).focus();
    return t('statusLinkPair', 'Website and link display text belong together — both are required.');
  }
  const missing = ['name', 'lat', 'long', 'url', 'url_text', ...(form.elements.closed?.checked ? [] : ['street_name', 'street_number', 'plz', 'city']), ...(isUpdate ? [] : ['style'])].filter(name => !form.elements[name].value.trim());
  if (!missing.length) return addressComplaint(form) ?? valueComplaint(form);
  if (missing.join() === 'style') form.elements.style.focus();   // nur der Stil fehlt (startet bewusst ohne Vorauswahl)
  return t('statusRequired', 'Please fill in all required fields.');
}

/**
 * @param {HTMLFormElement} form
 * @param {EditState} edit
 * @param {number} openedAt Zeitpunkt, zu dem das Fenster aufging
 */
export async function submitSpace(form, edit, openedAt) {
  if (form.elements['hp_url'].value !== '') return;   // Honigtopf: das Feld sehen nur Bots
  const status = form.querySelector('.addspace-status');
  const button = /** @type {HTMLButtonElement} */ (form.querySelector('.addspace-submit-btn'));
  const isUpdate = !!edit.space;
  completeUrls(form);
  const problem = complaint(form, isUpdate, openedAt);
  if (problem) { status.textContent = problem; return; }

  const name = form.elements['name'].value.trim();
  const title = isUpdate ? `update makerspace: ${name} (ID ${edit.space.ID})` : `neuer Makerspace: ${name}`;
  const data = collect(form, edit);
  const body = buildIssueBody(data);
  const done = isUpdate ? t('statusCorrectionSuccess', 'Correction submitted') : t('statusSuccess', 'Submitted');

  // Mit Admin-Token (FGT/PAT aus /admin/, gleicher Browser): Issue direkt anlegen — kein GitHub-Login/-Tab nötig.
  // Die Workflows (validate-makerspace-issue → update-makerspace-pr / add-makerspace-pr) laufen wie bei jedem Issue.
  const token = adminToken();
  if (token) {
    button.disabled = true;
    try {
      const issue = await createIssueWithToken(token, title, body);
      const link = Object.assign(document.createElement('a'), { href: issue.html_url, target: '_blank', rel: 'noopener', textContent: `#${issue.number} ↗` });
      // Abkürzung in den Admin: dort dieselbe Karte mit „übernehmen“ wie bei Einsendungen von außen
      const apply = Object.assign(document.createElement('a'), { href: isUpdate ? `admin/?space=${edit.space.ID}` : 'admin/?list=add', target: '_blank', rel: 'noopener', textContent: t('applyNow', 'Apply now') });
      status.replaceChildren(`✅ ${done} — Issue `, link, ' · ', apply);
      dropDraft(data.id);
      return;
    } catch (err) {
      console.warn('Issue per Token nicht angelegt — Weg wie ohne Token:', err.message);   // z. B. Token abgelaufen/ohne Issues-Recht
    } finally {
      button.disabled = false;
    }
  }

  button.disabled = true;
  try {
    await sendAnonymously({ ...data, elapsed: Date.now() - openedAt, hp: form.elements['hp_url'].value });
    dropDraft(data.id);
    status.textContent = `✅ ${done} — ${t('statusAnonymous', 'Thank you! We’ll check it.')}`;
  } catch (err) {
    console.warn('Einsendung nicht angenommen:', err.message);
    saveDraft(form, data.id);
    status.textContent = err.rejected
      ? t('statusRejected', 'This submission was not accepted. Please check your entries — they are kept.')
      : t('statusRetry', 'That didn’t work right now. Please send again later — your entries are kept.');
  } finally {
    button.disabled = false;
  }
}
