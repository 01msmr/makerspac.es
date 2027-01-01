// space-form-view.js — Aufbau des Formulars „add space“ / „edit space“ (nur HTML, kein Verhalten)

import { COUNTRIES, TIMES, WEEKDAYS } from '../shared/space-fields.js';
import { SPACE_STYLES, styleTextKey } from '../search/filter-config.js';
import { brand } from '../shared/place.js';
import { WORKSHOP_TYPES } from '../data/workshop-types.js';
import { t, ti } from './overlay-texts.js';

/** [englisches Label, Schlüssel] — aus workshop-types.js (SSOT), Reihenfolge wie dort */
export const WORKSHOPS = Object.entries(WORKSHOP_TYPES).map(([key, { label }]) => [label, key]);

/** Art → Schlüssel in lang.json (`for all` → `forAll`) */

// ─── Bausteine ────────────────────────────────────────────────────────────────

const optional = () => `<span class="embed-pill">${t('optional')}</span>`;
const heading = (text, pill = '') => `<h3 class="embed-h3">${text} ${pill}</h3>`;
/** `name` = Feld, das es beschriftet (Klick auf die Beschriftung setzt den Cursor hinein, Vorlese-Programme nennen sie) */
const label = (text, pill = '', name = '') => `<label class="addspace-label"${name ? ` for="space-${name}"` : ''}>${text} ${pill}</label>`;
const options = pairs => pairs.map(([value, text]) => `<option value="${value}">${text}</option>`).join('');

/** Pflichtfeld mit Beschriftung. Markiert wird nur, was freiwillig ist („optional“): fast alles ist Pflicht; `required` sagt es Browser und Vorlese-Programm */
const requiredText = (name, text, attrs = '') => `
  ${label(text, '', name)}
  <input type="text" id="space-${name}" name="${name}" class="addspace-input" required ${attrs}>`;

// ─── Abschnitte ───────────────────────────────────────────────────────────────

const spaceInfo = () => `
  ${heading(t('sectionSpaceInfo'))}
  ${label(ti('filter.style'), '', 'style')}
  <select id="space-style" name="style" class="addspace-input" required><option value="" disabled selected hidden>${t('stylePlaceholder')}</option>${
    options(SPACE_STYLES.map(style => [style, ti(styleTextKey(style)) || style]))}</select>
  ${requiredText('name', t('labelName'), `placeholder="${t('namePlaceholder')}"`)}
  ${label(t('labelWebsite'), '', 'url')}
  <input type="url" id="space-url" name="url" class="addspace-input" required placeholder="https://">
  ${requiredText('url_text', t('labelLinkText'))}`;

const location = () => `
  ${heading(t('sectionLocation'))}
  <div class="addspace-row">
    <div>
      ${label(ti('filter.country'), '', 'country')}
      <select id="space-country" name="country" class="addspace-input">${options([...COUNTRIES.map(c => [c, ti(`countries.${c}`) || c]), ['other', t('countryOther')]])}</select>
    </div>
    <div class="addspace-col-narrow">${requiredText('plz', t('labelPostalCode'), 'autocomplete="off"')}</div>
    <div>${requiredText('city', t('labelCity'), 'autocomplete="off"')}</div>
  </div>
  <div class="addspace-row">
    <div class="addspace-street-wrap">${requiredText('street_name', t('labelStreet'), 'autocomplete="off"')}</div>
    <div class="addspace-col-narrow">${requiredText('street_number', t('labelStreetNo'), 'autocomplete="off"')}</div>
    <div>
      ${label(t('labelAddressAddition'), optional(), 'street_ext')}
      <input type="text" id="space-street_ext" name="street_ext" class="addspace-input" autocomplete="off">
    </div>
  </div>
  <div class="addspace-row">
    <div>${requiredText('lat', t('labelLatitude'))}</div>
    <div>${requiredText('long', t('labelLongitude'))}</div>
  </div>
  <div class="addspace-map-preview"></div>`;

/** Nur im „edit“ (space-editor.js blendet es ein): melden, dass es den Space nicht mehr gibt */
const closed = () => `
  <div class="addspace-closed" hidden>
    <label class="addspace-checkbox-label"><input type="checkbox" name="closed" value="yes"> ${t('labelClosed')}</label>
  </div>`;

const workshops = () => `
  ${heading(ti('filter.workshops'), optional())}
  <p class="addspace-enrich-warning" hidden>${t('workshopLoadError')}</p>
  <div class="addspace-checkboxes">
    ${WORKSHOPS.map(([name, key]) => `
      <label class="addspace-checkbox-label">
        <input type="checkbox" name="workshop" value="${name}"> ${ti(`workshops.${key}`) || name}
      </label>`).join('')}
  </div>`;

const meeting = () => `
  ${heading(t('sectionMeeting'), optional())}
  <div class="addspace-row">
    <div>
      ${label(t('labelWeekday'), '', 'weekly_weekday')}
      <select id="space-weekly_weekday" name="weekly_weekday" class="addspace-input">${options([['', t('weekdayNone')], ...WEEKDAYS.map(d => [d, t(`weekday${d}`)])])}</select>
    </div>
    <div>
      ${label(t('labelTime'), '', 'weekly_time')}
      <select id="space-weekly_time" name="weekly_time" class="addspace-input">${options(['', ...TIMES].map(time => [time, time || '–']))}</select>
    </div>
  </div>`;

const online = () => `
  ${heading(t('sectionOnline'), optional())}
  ${label(t('labelSpaceAPI'), '', 'spaceapi')}
  <input type="url" id="space-spaceapi" name="spaceapi" class="addspace-input" placeholder="https://">
  ${label(t('labelEventsUrl'), '', 'events_url')}
  <input type="url" id="space-events_url" name="events_url" class="addspace-input" placeholder="https://">
  ${label(t('labelFounded'), optional(), 'founded')}
  <input type="date" min="1900-01-01" max="${new Date().toISOString().slice(0, 10)}" id="space-founded" name="founded" class="addspace-input">`;

/** Bereich für beide Reiter: Suchfeld (nur „edit“) und Formular; das Verhalten liegt in space-editor.js */
export const spacePanel = () => `
  <div class="embed-tab-panel" data-tab="addspace">
    <p class="embed-tab-intro addspace-sub">${brand(t('tabSub'))}</p>
    <p class="embed-tab-lead addspace-intro">${brand(t('tabIntro'))}</p>
    <div class="addspace-top-area">
      <p class="addspace-note">${t('allRequired')}</p>
      <div class="addspace-lookup" hidden>
        <div class="addspace-lookup-field">
          <input type="text" class="addspace-input addspace-lookup-input" aria-label="${t('lookupPlaceholder')}" placeholder="${t('lookupPlaceholder')}" autocomplete="off" spellcheck="false">
          <div class="addspace-lookup-results" hidden></div>
        </div>
      </div>
    </div>
    <hr class="addspace-lookup-divider">
    <form class="addspace-form" novalidate>
      <!-- Honigtopf: füllen nur Bots aus -->
      <input name="hp_url" autocomplete="off" tabindex="-1" aria-hidden="true" style="position:absolute;left:-9999px;opacity:0;height:0;pointer-events:none">
      ${spaceInfo()}
      ${location()}
      ${workshops()}
      ${meeting()}
      ${online()}
      ${closed()}
      <div class="addspace-submit-row">
        <button type="submit" class="addspace-submit-btn">${t('submitBtn')}</button>
        <span class="addspace-status"></span>
      </div>
    </form>
  </div>`;
