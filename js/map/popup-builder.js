// @ts-check
// popup-builder.js — Shared marker popup HTML builder (main map + embed)

/** @typedef {import('../shared/types.js').MakerSpace} MakerSpace */

import { appContext } from '../shared/app-context.js';
import AppConfig from '../shared/config.js';
import { getWorkshopNames, workshopColumns } from '../data/workshop-types.js';
import { isWeeklyToday } from '../data/date-utils.js';
import { spaceAndMates, sharesRooms } from '../data/same-spot.js';

const styleTranslationMap = {
  'for all':              'style.forAll',
  'for students':         'style.forStudents',
  'for youth':            'style.forYouth',
  'for students & youth': 'style.forStudentsAndYouth',
  'commercial':           'style.commercial'
};

/**
 * Popup eines Pins: liegen mehrere Einträge darauf, stehen sie alphabetisch untereinander in EINEM Popup.
 * @param {MakerSpace} location
 * @param {Parameters<typeof spaceBlock>[1] & { all?: Iterable<any> }} [opts] `all`: alle Einträge (Embed); sonst die geladenen
 */
export function buildPopupHTML(location, opts = {}) {
  const spaces = spaceAndMates(location, opts.all ?? appContext.locationById.values());
  return spaces.map((space, i) => spaceBlock(space, opts, spaces.slice(0, i).filter(other => sharesRooms(space, other)))).join('');   // der Hinweis nur einmal: beim unteren
}

/**
 * Build the Leaflet popup HTML for a makerspace marker.
 * Aufbau: Was? = Name, darunter die Werkstätten · Wann/Wo? = weißes Feld mit zwei getrennten Links (Termin → Kalender, Adresse → Route) · Website.
 * @param {MakerSpace} location
 * @param {{ bookmarkManager?: { createBookmarkIcon: (id: number, cls: string) => string } | null, editable?: boolean }} [opts]
 *   editable: Stift „Eintrag bearbeiten“ in der Titelzeile, hinter dem Namen (nur Hauptkarte; der Embed hat kein Overlay)
 * @returns {string}
 */
function spaceBlock(location, opts = {}, sharing = []) {
  const { bookmarkManager = null, editable = false } = opts;
  const t = (key) => appContext.i18n ? appContext.i18n.t(key) : '';

  let statusIconHtml = '';
  let nameClass = '';
  let statusColor = 'var(--space-hover)';

  if (location.isOpen === true) {
    statusColor = 'var(--space-open)';
    statusIconHtml = `<span aria-label="${t('tooltips.spaceOpen')}" role="tooltip" data-microtip-position="bottom"><i class="fas fa-door-open"></i></span> `;
    nameClass = 'space-open';
  } else if (location.isOpen === false) {
    statusColor = 'var(--space-closed)';
    statusIconHtml = `<span aria-label="${t('tooltips.spaceClosed')}" role="tooltip" data-microtip-position="bottom"><i class="fas fa-lock"></i></span> `;
    nameClass = 'space-closed';
  } else if (location.spaceapi && location.spaceapi.endpoint) {
    statusColor = 'var(--space-unknown)';
    statusIconHtml = `<span aria-label="${t('tooltips.spaceUnknown')}" role="tooltip" data-microtip-position="bottom"><i class="fas fa-question-circle"></i></span> `;
    nameClass = 'space-unknown';
  }

  const locationStyle  = location.style ? location.style.toLowerCase() : '';
  const styleIconClass = AppConfig.getStyleIcon(locationStyle);
  let styleIconHtml = '';
  if (styleIconClass) {
    const translatedStyle = t(styleTranslationMap[locationStyle]) || location.style;
    styleIconHtml = `<span aria-label="${translatedStyle}" role="tooltip" data-microtip-position="top"><i class="${styleIconClass}"></i></span>`;
  }

  const kw = AppConfig.getSortedWorkshops(location.workshops);
  const names = getWorkshopNames(kw);
  const workshopsHtml = kw.length > 0
    ? `<ul class="popup-workshops" style="--ws-cols:${workshopColumns(names)}">${kw.map((w, i) => `<li><i class="${AppConfig.getWorkshopIcon(w)}"></i>${names[i]}</li>`).join('')}</ul>`
    : '';

  const _t          = t;
  const _hasWeekly  = location.weekly && location.weekly.time && location.weekly.weekday <= 6;
  let weeklyHtml = '';
  if (_hasWeekly) {
    const _isToday  = isWeeklyToday(location);
    const _timeStr  = String(location.weekly.time).padStart(4, '0').replace(/(\d{2})(\d{2})/, '$1:$2');
    const _suf      = _t('weekly.timeSuffix');
    const _label    = _isToday ? _t('weekly.today') : _t('weekdaysShort.' + location.weekly.weekday);
    const _evLabel  = _t('weekly.eventsCalendar');
    const _weeklyText = `${_label} — ${_timeStr}${_suf}`;
    weeklyHtml = location.events
      ? `<a href="${location.events}" target="_blank" class="popup-visit-row popup-weekly" aria-label="${_evLabel}, ${_weeklyText}"><i class="fas fa-calendar-day"></i> ${_weeklyText}</a>`
      : `<div class="popup-visit-row popup-weekly"><i class="fas fa-calendar-day"></i> ${_weeklyText}</div>`;
  } else if (location.events) {
    weeklyHtml = `<a href="${location.events}" target="_blank" class="popup-visit-row popup-weekly"><i class="fas fa-calendar-day"></i> ${_t('weekly.eventsCalendar')}</a>`;
  }

  // Stift „Eintrag bearbeiten“ (nur Hauptkarte): 1. Zeile, direkt hinter dem Namen-Link, vor dem Lesezeichen
  const editBtn = editable
    ? `<button type="button" class="popup-edit" data-id="${location.ID}" aria-label="${t('tooltips.editSpace').replace('{id}', String(location.ID))}" role="tooltip" data-microtip-position="bottom-right"><i class="fas fa-pen-to-square"></i></button>`
    : '';

  const streetName     = location.loc?.street?.name   || '';
  const streetNumber   = location.loc?.street?.number || '';
  const streetExt      = location.loc?.street?.ext    || '';
  const linkUrl        = location.link?.url  || '#';
  const linkText       = location.link?.text || linkUrl;
  const countryName    = location.loc?.country || '';
  const translatedCtry = t(`countries.${countryName}`);
  // Gewählte Karten-App schon beim Aufbau mitgeben: Leaflet baut den Popup-Inhalt bei popup.update() neu auf, der popupopen-Handler
  // (updateNavigationIconAppearance) setzt data-service sonst nur beim Öffnen. Ohne Wert gilt OSM (Karten-Symbol).
  const savedService   = appContext.consent?.get?.('mapService');
  const navService     = ['google', 'apple', 'osm'].includes(savedService) ? savedService : 'osm';
  const bookmarkIcon   = bookmarkManager
    ? bookmarkManager.createBookmarkIcon(location.ID, 'popup-bookmark')
    : '';

  return `
    <div class="popup-space" data-id="${location.ID}" style="--status-color: ${statusColor};">
      <div class="popup-body-grid">
        <div class="popup-style-cell">${styleIconHtml}</div>
        <div class="popup-title-row">
          <a id="titleurl" href="${linkUrl}" target="_blank" title="${AppConfig.escapeHtml(location.name || '')}">
            <h3 class="${nameClass}">
              ${statusIconHtml}${location.name || 'Unnamed Space'}
            </h3>
          </a>
          ${editBtn}
          ${bookmarkIcon}
        </div>
        ${workshopsHtml}
      </div>
      ${sharing.length ? `<div class="popup-shared">${t('popup.sharedRooms').replace('{name}', sharing.map(s => AppConfig.escapeHtml(s.name)).join(', '))}</div>` : ''}
      <div class="popup-visit">
        ${weeklyHtml}
        <a href="#" class="popup-visit-row popup-street-line navigation-icon" data-service="${navService}" aria-label="Route zu ${location.name || ''}" role="tooltip" data-microtip-position="bottom">
          <i></i>
          <div class="popup-address-lines">
            <div>${streetName} ${streetNumber}<span class="streetext">${streetExt}</span></div>
            <div><span class="fi fi-${AppConfig.getCountryCode(countryName)} popup-flag" role="img" aria-label="${translatedCtry}"></span> ${AppConfig.zfill(location.loc?.plz || '', countryName)} <b>${location.loc?.city || ''}</b></div>
          </div>
        </a>
      </div>
      <a id="url" href="${linkUrl}" target="_blank"><b>${linkText}</b></a>
    </div>`;
}
