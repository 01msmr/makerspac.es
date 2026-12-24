// @ts-check
// popup-builder.js — Shared marker popup HTML builder (main map + embed)

/** @typedef {import('../shared/types.js').MakerSpace} MakerSpace */

import { appContext } from '../shared/app-context.js';
import AppConfig from '../shared/config.js';
import { isRoomyDevice } from '../shared/layout-mode.js';
import { getWorkshopsTooltipParts, tooltipColumnWidth, tooltipTabSize } from '../data/workshop-types.js';
import { isWeeklyToday } from '../data/date-utils.js';

const styleTranslationMap = {
  'for all':              'style.forAll',
  'for students':         'style.forStudents',
  'for youth':            'style.forYouth',
  'for students & youth': 'style.forStudents',
  'commercial':           'style.commercial'
};

/** Tooltip der Workshop-Liste: ab so vielen Einträgen zweispaltig (nur ab 768 px Breite, s. popup.css; Phone bleibt einspaltig) */
const WORKSHOP_TIP_TWO_COLS_FROM = 8;

/**
 * Build the Leaflet popup HTML for a makerspace marker.
 * @param {MakerSpace} location
 * @param {{ bookmarkManager?: { createBookmarkIcon: (id: number, cls: string) => string } | null, editable?: boolean }} [opts]
 *   editable: Stift „Eintrag bearbeiten“ in der Titelzeile, hinter dem Namen (nur Hauptkarte; der Embed hat kein Overlay)
 * @returns {string}
 */
export function buildPopupHTML(location, opts = {}) {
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
    statusColor = 'var(--space-unknown-text)';   // Fläche hinter dem Namen: popup.css h3.space-unknown
    const tipLabel = location.statusMessage || t('tooltips.spaceUnknown');
    const tipPos   = location.statusMessage ? 'top-right' : 'bottom';
    statusIconHtml = `<span aria-label="${tipLabel}" role="tooltip" data-microtip-position="${tipPos}"><i class="fas fa-question-circle"></i></span> `;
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
  // zweispaltig auf Desktop und iPad (auch Hochformat mit Safari-Seitenleiste: Viewport < 768 px, Gerät aber ≥ 768), Phone einspaltig
  const wsCols = kw.length >= WORKSHOP_TIP_TWO_COLS_FROM && isRoomyDevice() ? 2 : 1;
  // Spaltenbreite = längste Beschriftung in der echten Schrift (statt fester 105 px): kurze Namen → schmaler Tooltip
  const wsColW = kw.length ? (({ heading, names }) => tooltipColumnWidth(names, heading, wsCols === 2))(getWorkshopsTooltipParts(kw)) : 105;
  // Tabulatorweite (Leerzeichen-Breiten) für die rechte Spalte: Spaltenbreite + Lücke (Zeilen „links ⇥ rechts“, s. getWorkshopsTooltip)
  const wsTab = wsCols === 2 ? tooltipTabSize(wsColW) : 8;
  const workshopsHtml = kw.length > 0
    ? `<div></div><div class="popup-workshops" style="--ws-min:${Math.ceil(kw.length / 2)};--ws-cols:${wsCols};--ws-colw:${wsColW}px;--ws-tab:${wsTab}" aria-label="${AppConfig.getWorkshopsTooltip(kw, wsCols)}" role="tooltip" data-microtip-position="top"><span class="popup-workshops-row">${kw.map(w => `<i class="${AppConfig.getWorkshopIcon(w)}"></i>`).join('')}</span></div>`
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
    if (location.events) {
      weeklyHtml = `<div></div><div class="popup-weekly"><a href="${location.events}" target="_blank" class="popup-events-link" aria-label="${_evLabel}" role="tooltip" data-microtip-position="bottom-right"><i class="fas fa-calendar-day"></i> ${_weeklyText}</a></div>`;
    } else {
      weeklyHtml = `<div></div><div class="popup-weekly" aria-label="${_t('weekly.tooltip')}" role="tooltip" data-microtip-position="bottom"><i class="fas fa-calendar-day"></i> ${_weeklyText}</div>`;
    }
  } else if (location.events) {
    const _evLabel = _t('weekly.eventsCalendar');
    weeklyHtml = `<div></div><div class="popup-weekly"><a href="${location.events}" target="_blank" class="popup-events-line"><i class="fas fa-calendar-day"></i> ${_evLabel}</a></div>`;
  }

  // Stift „Eintrag bearbeiten“ (nur Hauptkarte): 1. Zeile, direkt hinter dem Namen-Link, vor dem Lesezeichen
  const editBtn = editable
    ? `<button type="button" class="popup-edit" data-id="${location.ID}" aria-label="${t('tooltips.editSpace')}" role="tooltip" data-microtip-position="bottom"><i class="fas fa-pen-to-square"></i></button>`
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
    <div style="--status-color: ${statusColor};">
      <div class="popup-body-grid">
        ${workshopsHtml}
        <div class="popup-style-cell">${styleIconHtml}</div>
        <div class="popup-title-row">
          <a id="titleurl" href="${linkUrl}" target="_blank" title="${AppConfig.escapeHtml(location.name || '')}">
            <h3 class="${nameClass}" data-id="${location.ID}">
              ${statusIconHtml}${location.name || 'Unnamed Space'}
            </h3>
          </a>
          ${editBtn}
          ${bookmarkIcon}
        </div>
        ${weeklyHtml}
      </div>
      <a href="#" class="popup-street-line navigation-icon" data-service="${navService}" aria-label="Route zu ${location.name || ''}" role="tooltip" data-microtip-position="bottom">
        <i></i>
        <div class="popup-address-lines">
          <div>${streetName} ${streetNumber}<span class="streetext">${streetExt}</span></div>
          <div>${AppConfig.zfill(location.loc?.plz || '', countryName)} <b>${location.loc?.city || ''}</b></div>
          <div><span class="fi fi-${AppConfig.getCountryCode(countryName)}"></span> ${translatedCtry}</div>
        </div>
      </a>
      <a id="url" href="${linkUrl}" target="_blank"><b>${linkText}</b></a>
    `;
}
