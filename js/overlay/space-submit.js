// @ts-check
// space-submit.js — Formular absenden: neuer Space oder Änderung wird ein GitHub-Issue (mit Admin-Token direkt, sonst im neuen Tab)

import { t } from './overlay-texts.js';
import { WORKSHOPS } from './space-form-view.js';
import { POSTCODE_FORMATS, isHouseNumber, isPostcode, normalizePostcode } from '../shared/place.js';

/** @typedef {{ space: { ID: number } | null, workshopsAvailable: boolean, snapshot: Record<string, string> | null }} EditState space-editor.js; space = null → neuer Space */

const GITHUB_REPO = '01msmr/makerspac.es';
const MIN_FILL_MS = 3000;   // schneller füllt kein Mensch das Formular aus

/** Text des Issues im Aufbau der Issue-Vorlage. Neuer Space: alle Felder; Änderung: nur, was sich unterscheidet */
function buildIssueBody(form, { space, workshopsAvailable, snapshot }) {
  const g = name => (form.elements[name]?.value || '').trim();
  const checked = [...form.querySelectorAll('input[name="workshop"]:checked')].map(el => el.value);
  const isCorrection = !!space && !!snapshot;

  const field = (label, name) => {
    const val = g(name);
    if (isCorrection) {
      const orig = snapshot[name] ?? '';
      if (val === orig) return null;
      return `### ${label}\n\n~~${orig || '_empty_'}~~ → **${val || '_empty_'}**`;
    }
    return `### ${label}\n\n${val || '_No response_'}`;
  };

  let workshops = null;
  if (workshopsAvailable) {
    const changed = checked.sort().join(',') !== snapshot?._workshops;
    if (!isCorrection || changed) workshops = WORKSHOPS.map(([label]) => `- [${checked.includes(label) ? 'x' : ' '}] ${label}`).join('\n');
  } else if (!isCorrection) {
    workshops = '_No response_';
  }

  const lines = [
    space ? `### Existing ID\n\n${space.ID}` : null,
    field('Name', 'name'),
    field('Country', 'country'),
    field('City', 'city'),
    field('Postal code', 'plz'),
    field('Street', 'street_name'),
    field('Street number', 'street_number'),
    field('Address addition', 'street_ext'),
    field('Latitude', 'lat'),
    field('Longitude', 'long'),
    field('Style', 'style'),
    workshops && `### Workshop types (optional)\n\n${workshops}`,
    isCorrection ? null : `### Workshops submitted\n\n${workshopsAvailable ? 'yes' : 'no'}`,
    field('Website (URL)', 'url'),
    field('Link display text', 'url_text'),
    field('Weekly open day (optional)', 'weekly_weekday'),
    field('Weekly open time (optional)', 'weekly_time'),
    field('SpaceAPI Endpoint (optional)', 'spaceapi'),
    field('Event calendar URL (optional)', 'events_url'),
  ].filter(Boolean);

  if (isCorrection && lines.length === 1) lines.push('_No changes detected._');   // nur die ID-Zeile

  return lines.join('\n\n');
}

// ─── Direkt-Submit mit Admin-Token ─────────────────────────────────────────

/** Fine-grained PAT aus /admin/ (gleicher Ursprung, localStorage); nur der Schlüssel wird hier gelesen, nie angezeigt/gesendet außer an api.github.com */
export function adminToken() {
  try { return localStorage.getItem('admin-pat') || ''; } catch { return ''; }
}

/** Legt das Issue per REST an (Issues: Write genügt). @returns {Promise<{number:number, html_url:string}>} */
export async function createIssueWithToken(token, title, body, fetchImpl = fetch) {
  const res = await fetchImpl(`https://api.github.com/repos/${GITHUB_REPO}/issues`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, body }),
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  const issue = await res.json();
  if (!issue?.number || !/^https:\/\/github\.com\//.test(issue.html_url || '')) throw new Error('unerwartete Antwort');
  return issue;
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

/** Fehlt etwas? → Hinweistext, sonst null */
function complaint(form, isUpdate, openedAt) {
  if (!isUpdate && Date.now() - openedAt < MIN_FILL_MS) return t('statusTooFast', 'Please take a moment to fill in the form completely.');
  const missing = ['name', 'lat', 'long', 'url', ...(isUpdate ? [] : ['style'])].filter(name => !form.elements[name].value.trim());
  if (!missing.length) return addressComplaint(form);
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
  const problem = complaint(form, isUpdate, openedAt);
  if (problem) { status.textContent = problem; return; }

  const name = form.elements['name'].value.trim();
  const title = isUpdate ? `update makerspace: ${name} (ID ${edit.space.ID})` : `neuer Makerspace: ${name}`;
  const body = buildIssueBody(form, edit);
  const done = isUpdate ? t('statusCorrectionSuccess', 'Correction submitted') : t('statusSuccess', 'Submitted');

  // Mit Admin-Token (FGT/PAT aus /admin/, gleicher Browser): Issue direkt anlegen — kein GitHub-Login/-Tab nötig.
  // Die Workflows (validate-makerspace-issue → update-makerspace-pr / add-makerspace-pr) laufen wie bei jedem Issue.
  const token = adminToken();
  if (token) {
    button.disabled = true;
    try {
      const issue = await createIssueWithToken(token, title, body);
      const link = Object.assign(document.createElement('a'), { href: issue.html_url, target: '_blank', rel: 'noopener', textContent: `#${issue.number} ↗` });
      status.replaceChildren(`✅ ${done} — Issue `, link);
      return;
    } catch (err) {
      console.warn('Issue per Token nicht angelegt — Fallback auf GitHub-Tab:', err.message);   // z. B. Token abgelaufen/ohne Issues-Recht
    } finally {
      button.disabled = false;
    }
  }

  const url_gh = `https://github.com/${GITHUB_REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  if (window.open(url_gh, '_blank', 'noopener')) {
    status.textContent = `✅ ${done} — ${t('statusGitHubOpened', 'GitHub opened in new tab')}.`;
  } else {   // Popup-Blocker: Link zum Anklicken
    status.replaceChildren(Object.assign(document.createElement('a'), { href: url_gh, target: '_blank', rel: 'noopener', textContent: `${t('statusViewIssue', 'Open on GitHub')} ↗` }));
  }
}
