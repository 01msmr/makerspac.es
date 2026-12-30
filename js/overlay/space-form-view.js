// space-form-view.js — Aufbau des Formulars „add space“ / „edit space“ (nur HTML, kein Verhalten)

import { COUNTRIES, SPACE_STYLES, TIMES, WEEKDAYS } from '../shared/space-fields.js';
import { brand } from '../shared/place.js';
import { WORKSHOP_TYPES } from '../data/workshop-types.js';
import { t, ti } from './overlay-texts.js';

/** [englisches Label, Schlüssel] — aus workshop-types.js (SSOT), Reihenfolge wie dort */
export const WORKSHOPS = Object.entries(WORKSHOP_TYPES).map(([key, { label }]) => [label, key]);

/** Art → Schlüssel in lang.json (`for all` → `forAll`) */
const styleKey = style => style.replace(/ (\w)/g, (_, c) => c.toUpperCase());

// ─── Bausteine ────────────────────────────────────────────────────────────────

const optional = () => `<span class="embed-pill">${t('optional', 'optional')}</span>`;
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
  ${heading(t('sectionSpaceInfo', 'Space info'))}
  ${requiredText('name', t('labelName', 'Name'), `placeholder="${t('namePlaceholder', 'Your Makerspace Name')}"`)}
  ${label(ti('filter.style', 'Style'), '', 'style')}
  <select id="space-style" name="style" class="addspace-input" required><option value="" disabled selected hidden>${t('stylePlaceholder', '— please choose —')}</option>${
    options(SPACE_STYLES.map(style => [style, ti(`style.${styleKey(style)}`, style)]))}</select>
  ${label(t('labelWebsite', 'Website'), '', 'url')}
  <input type="url" id="space-url" name="url" class="addspace-input" required placeholder="https://">
  ${requiredText('url_text', t('labelLinkText', 'Link display text'))}`;

const location = () => `
  ${heading(t('sectionLocation', 'Location'))}
  <div class="addspace-row">
    <div>
      ${label(ti('filter.country', 'Country'), '', 'country')}
      <select id="space-country" name="country" class="addspace-input">${options([...COUNTRIES.map(c => [c, ti(`countries.${c}`, c)]), ['other', t('countryOther', 'other')]])}</select>
    </div>
    <div>${requiredText('city', t('labelCity', 'City'), 'autocomplete="off"')}</div>
    <div class="addspace-col-narrow">${requiredText('plz', t('labelPostalCode', 'Postal code'), 'autocomplete="off"')}</div>
  </div>
  <div class="addspace-row">
    <div class="addspace-street-wrap">${requiredText('street_name', t('labelStreet', 'Street'), 'autocomplete="off"')}</div>
    <div class="addspace-col-narrow">
      ${label(t('labelStreetNo', 'Street no.'), optional(), 'street_number')}
      <input type="text" id="space-street_number" name="street_number" class="addspace-input" autocomplete="off">
    </div>
    <div>
      ${label(t('labelAddressAddition', 'Address addition'), optional(), 'street_ext')}
      <input type="text" id="space-street_ext" name="street_ext" class="addspace-input" autocomplete="off">
    </div>
  </div>
  <div class="addspace-row">
    <div>${requiredText('lat', t('labelLatitude', 'Latitude'))}</div>
    <div>${requiredText('long', t('labelLongitude', 'Longitude'))}</div>
  </div>
  <div class="addspace-map-preview"></div>`;

/** Nur im „edit“ (space-editor.js blendet es ein): melden, dass es den Space nicht mehr gibt */
const closed = () => `
  <div class="addspace-closed" hidden>
    <label class="addspace-checkbox-label"><input type="checkbox" name="closed" value="yes"> ${t('labelClosed', 'This space no longer exists')}</label>
  </div>`;

const workshops = () => `
  ${heading(ti('filter.workshops', 'Workshops'), optional())}
  <p class="addspace-enrich-warning" hidden>${t('workshopLoadError', '⚠ Workshop data could not be loaded — please check all workshops that apply manually.')}</p>
  <div class="addspace-checkboxes">
    ${WORKSHOPS.map(([name, key]) => `
      <label class="addspace-checkbox-label">
        <input type="checkbox" name="workshop" value="${name}"> ${ti(`workshops.${key}`, name)}
      </label>`).join('')}
  </div>`;

const meeting = () => `
  ${heading(t('sectionMeeting', 'Regular meetup'), optional())}
  <div class="addspace-row">
    <div>
      ${label(t('labelWeekday', 'Weekday'), '', 'weekly_weekday')}
      <select id="space-weekly_weekday" name="weekly_weekday" class="addspace-input">${options([['', t('weekdayNone', '— none —')], ...WEEKDAYS.map(d => [d, t(`weekday${d}`, d)])])}</select>
    </div>
    <div>
      ${label(t('labelTime', 'Time'), '', 'weekly_time')}
      <select id="space-weekly_time" name="weekly_time" class="addspace-input">${options(['', ...TIMES].map(time => [time, time || '–']))}</select>
    </div>
  </div>`;

const online = () => `
  ${heading(t('sectionOnline', 'Online presence'), optional())}
  ${label(t('labelSpaceAPI', 'SpaceAPI Endpoint'), '', 'spaceapi')}
  <input type="url" id="space-spaceapi" name="spaceapi" class="addspace-input" placeholder="https://">
  ${label(t('labelEventsUrl', 'Event calendar URL'), '', 'events_url')}
  <input type="url" id="space-events_url" name="events_url" class="addspace-input" placeholder="https://">
  ${label(t('labelFounded', 'Founding date'), optional(), 'founded')}
  <input type="date" min="1900-01-01" max="${new Date().toISOString().slice(0, 10)}" id="space-founded" name="founded" class="addspace-input">`;

/** Bereich für beide Reiter: Suchfeld (nur „edit“) und Formular; das Verhalten liegt in space-editor.js */
export const spacePanel = () => `
  <div class="embed-tab-panel" data-tab="addspace">
    <p class="embed-tab-intro addspace-intro">${brand(t('tabIntro', 'Submit your makerspace to makerspac.es. We’ll review and publish it.'))}</p>
    <div class="addspace-top-area">
      <p class="addspace-note">${t('githubHint', 'To submit, GitHub opens in a new tab — you need a free GitHub account.')} ${t('allRequired', 'All fields not marked “optional” are required.')}</p>
      <div class="addspace-lookup" hidden>
        <div class="addspace-lookup-field">
          <input type="text" class="addspace-input addspace-lookup-input" aria-label="${t('lookupPlaceholder', 'Name, city, postal code or ID')}" placeholder="${t('lookupPlaceholder', 'Name, city, postal code or ID')}" autocomplete="off" spellcheck="false">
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
        <button type="submit" class="addspace-submit-btn">${t('submitBtn', 'Send suggestion')}</button>
        <span class="addspace-status"></span>
      </div>
    </form>
  </div>`;
