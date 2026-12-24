// space-form-view.js — Aufbau des Formulars „add space“ / „edit space“ (nur HTML, kein Verhalten)

import { WORKSHOP_TYPES } from '../data/workshop-types.js';
import { t, ti } from './overlay-texts.js';

/** [englisches Label, Schlüssel] — aus workshop-types.js (SSOT), Reihenfolge wie dort */
export const WORKSHOPS = Object.entries(WORKSHOP_TYPES).map(([key, { label }]) => [label, key]);

const COUNTRIES = ['Germany', 'Austria', 'Switzerland', 'Netherlands', 'Belgium', 'Denmark', 'Ukraine'];
const STYLES = { 'for all': 'forAll', 'for youth': 'forYouth', 'for students': 'forStudents', commercial: 'commercial' };
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// ─── Bausteine ────────────────────────────────────────────────────────────────

const required = () => `<span class="embed-pill embed-pill-required">${t('required', 'required')}</span>`;
const optional = () => `<span class="embed-pill">${t('optional', 'optional')}</span>`;
const heading = (text, pill = '') => `<h3 class="embed-h3">${text} ${pill}</h3>`;
const label = (text, pill = '') => `<label class="addspace-label">${text} ${pill}</label>`;
const options = pairs => pairs.map(([value, text]) => `<option value="${value}">${text}</option>`).join('');

/** Pflichtfeld mit Beschriftung */
const requiredText = (name, text, attrs = '') => `
  ${label(text, required())}
  <input type="text" name="${name}" class="addspace-input" required ${attrs}>`;

// ─── Abschnitte ───────────────────────────────────────────────────────────────

const spaceInfo = () => `
  ${heading(t('sectionSpaceInfo', 'Space info'))}
  ${requiredText('name', t('labelName', 'Name'), `placeholder="${t('namePlaceholder', 'Your Makerspace Name')}"`)}
  ${label(ti('filter.style', 'Style'), required())}
  <select name="style" class="addspace-input" required><option value="" disabled selected hidden>${t('stylePlaceholder', '— please choose —')}</option>${
    options(Object.entries(STYLES).map(([style, key]) => [style, ti(`style.${key}`, style)]))}</select>
  ${label(t('labelWebsite', 'Website'), required())}
  <input type="url" name="url" class="addspace-input" required placeholder="https://">
  ${requiredText('url_text', t('labelLinkText', 'Link display text'))}`;

const location = () => `
  ${heading(t('sectionLocation', 'Location'))}
  <div class="addspace-row">
    <div>${requiredText('lat', t('labelLatitude', 'Latitude'))}</div>
    <div>${requiredText('long', t('labelLongitude', 'Longitude'))}</div>
  </div>
  <div class="addspace-map-preview"></div>
  <div class="addspace-row">
    <div>
      ${label(ti('filter.country', 'Country'), required())}
      <select name="country" class="addspace-input">${options([...COUNTRIES.map(c => [c, ti(`countries.${c}`, c)]), ['other', t('countryOther', 'other')]])}</select>
    </div>
    <div>${requiredText('city', t('labelCity', 'City'), 'autocomplete="off"')}</div>
    <div class="addspace-col-narrow">${requiredText('plz', t('labelPostalCode', 'Postal code'), 'autocomplete="off"')}</div>
  </div>
  <div class="addspace-row">
    <div class="addspace-street-wrap">${requiredText('street_name', t('labelStreet', 'Street'), 'autocomplete="off"')}</div>
    <div class="addspace-col-narrow">${requiredText('street_number', t('labelStreetNo', 'Street no.'), 'autocomplete="off"')}</div>
    <div>
      ${label(t('labelAddressAddition', 'Address addition'))}
      <input type="text" name="street_ext" class="addspace-input" autocomplete="off">
    </div>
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
  ${heading(t('sectionMeeting', 'Regular meeting'), optional())}
  <div class="addspace-row">
    <div>
      ${label(t('labelWeekday', 'Weekday'))}
      <select name="weekly_weekday" class="addspace-input">${options([['', t('weekdayNone', '— none —')], ...WEEKDAYS.map(d => [d, t(`weekday${d}`, d)])])}</select>
    </div>
    <div>
      ${label(t('labelTime', 'Time'))}
      <input type="text" name="weekly_time" class="addspace-input">
    </div>
  </div>`;

const online = () => `
  ${heading(t('sectionOnline', 'Online presence'), optional())}
  ${label(t('labelSpaceAPI', 'SpaceAPI Endpoint'))}
  <input type="url" name="spaceapi" class="addspace-input" placeholder="https://">
  ${label(t('labelEventsUrl', 'Event calendar URL'))}
  <input type="url" name="events_url" class="addspace-input" placeholder="https://">`;

/** Bereich für beide Reiter: Suchfeld (nur „edit“) und Formular; das Verhalten liegt in space-editor.js */
export const spacePanel = () => `
  <div class="embed-tab-panel" data-tab="addspace">
    <p class="embed-tab-intro addspace-intro">${t('tabIntro', 'Submit your makerspace to the map. A maintainer will review and publish it.')}</p>
    <div class="addspace-top-area">
      <div class="addspace-lookup" hidden>
        <div class="addspace-lookup-field">
          <input type="text" class="addspace-input addspace-lookup-input" placeholder="${t('lookupPlaceholder', 'Name, city, postal code or ID')}" autocomplete="off" spellcheck="false">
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
      <div class="addspace-submit-row">
        <button type="submit" class="addspace-submit-btn">${t('submitBtn', 'Submit to maintainers')}</button>
        <span class="addspace-status"></span>
      </div>
    </form>
  </div>`;
