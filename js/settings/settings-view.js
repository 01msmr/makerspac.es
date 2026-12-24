// settings-view.js - HTML des Einstellungs-Menüs (nur Markup, kein Verhalten; lazy über settings-menu.js)
//
// Beschriftungen tragen ihren Schlüssel im Markup: data-label (Text) und data-aria (Tooltip/Vorlesename), jeweils settings.<key> aus lang.json.
// settings-menu.js refresh() setzt sie beim Sprachwechsel neu — eine neue Zeile braucht deshalb nur hier einen Eintrag.

/** @typedef {(key: string) => string} Translate */

export const LANGUAGES = [
  { code: 'de', flag: 'de', name: 'Deutsch' },
  { code: 'en', flag: 'gb', name: 'English' },
  { code: 'fr', flag: 'fr', name: 'Français' },
  { code: 'nl', flag: 'nl', name: 'Nederlands' },
  { code: 'it', flag: 'it', name: 'Italiano' },
  { code: 'da', flag: 'dk', name: 'Dansk' },
  { code: 'uk', flag: 'ua', name: 'Українська' }
];

/** „Mehr zu makerspac.es“: Reiter des „+“-Fensters. Texte in lang.json (Schreibweise: außer Deutsch klein) */
const MORE_LINKS = [
  { tab: 'addspace',  icon: 'fa-square-plus',    key: 'moreAdd' },
  { tab: 'editspace', icon: 'fa-pen-to-square',  key: 'moreEdit' },
  { tab: 'embed',     icon: 'fa-code',           key: 'moreEmbed' },
  { tab: 'about',     icon: 'fa-circle-info',    key: 'moreAbout' },
  { tab: 'changes',   icon: 'fa-newspaper',      key: 'moreNews' },
];

/** Zeilenkopf: Symbol + Text @param {Translate} t @param {string} icon @param {string} key */
const heading = (t, icon, key) => `
  <div class="settings-header-content">
    <i class="fas ${icon}"></i>
    <span data-label="${key}">${t(key)}</span>
  </div>`;

/**
 * Knopf mit Symbol und Tooltip.
 * @param {Translate} t
 * @param {{ data: string, icon: string, key?: string, name?: string, pos?: string, large?: boolean, danger?: boolean }} o
 *   data = Attribut wie `data-mode="dark"`; key = übersetzter Tooltip, name = fester (Eigenname)
 */
const iconButton = (t, { data, icon, key, name, pos = 'bottom-left', large, danger }) =>
  `<span class="settings-icon-btn${danger ? ' settings-icon-danger' : ''}" ${data} aria-label="${key ? t(key) : name}"${key ? ` data-aria="${key}"` : ''} role="button tooltip" tabindex="0" data-microtip-position="${pos}"${large ? ' data-microtip-size="large"' : ''}><i class="${icon}"></i></span>`;

/** Zeile: links Symbol + Text, rechts Knöpfe @param {Translate} t @param {string} icon @param {string} key @param {Parameters<typeof iconButton>[1][]} buttons */
const row = (t, icon, key, buttons) => `
  <div class="settings-header">
    ${heading(t, icon, key)}
    <div class="settings-header-icons">${buttons.map(b => iconButton(t, b)).join('')}</div>
  </div>`;

/** @param {Translate} t */
const titleRow = t => `
  <div class="settings-header settings-title-header">
    ${heading(t, 'fa-gear', 'title')}
    <button class="settings-close-btn" aria-label="${t('close')}" data-aria="close"><i class="fas fa-xmark"></i></button>
  </div>`;

/** @param {Translate} t */
const languageRow = t => `
  <div class="settings-header settings-header-languages">
    <div class="settings-header-row">${heading(t, 'fa-language', 'language')}</div>
    <div class="settings-header-row">
      <div class="settings-header-icons settings-language-icons">
        ${LANGUAGES.map(({ code, flag, name }, i) => {
          const pos = i >= LANGUAGES.length - 2 ? 'bottom-left' : 'bottom';   // die letzten zwei: Tooltip bliebe sonst nicht im Menü
          return `<span class="fi fi-${flag} settings-icon-btn settings-flag-btn" data-lang="${code}" aria-label="${name}" role="button tooltip" tabindex="0" data-microtip-position="${pos}"></span>`;
        }).join('')}
      </div>
    </div>
  </div>`;

/** Was die Farben bedeuten; gleiche Symbole wie in Liste und Popup */
const LEGEND = [
  { icon: 'fa-door-open',       color: '--space-open',    key: 'legendOpen' },
  { icon: 'fa-lock',            color: '--space-closed',  key: 'legendClosed' },
  { icon: 'fa-question-circle', color: '--space-unknown', key: 'legendUnknown' },
  { icon: 'fa-location-dot',    color: '--space-hover',   key: 'legendNone' },
];

/** @param {Translate} t */
const legendRow = t => `
  <div class="settings-header settings-header-languages">
    <div class="settings-header-row">${heading(t, 'fa-location-dot', 'legend')}</div>
    <ul class="settings-legend">${LEGEND.map(({ icon, color, key }) =>
      `<li><i class="fas ${icon}" style="color:var(${color})" aria-hidden="true"></i><span data-label="${key}">${t(key)}</span></li>`).join('')}</ul>
  </div>`;

/** Web Push: bleibt versteckt, bis settings-menu.js weiß, dass der Browser es kann @param {Translate} t */
const notificationsRow = t => `
  <div class="settings-header settings-header-notify is-hidden">
    ${heading(t, 'fa-bell', 'notifications')}
    <div class="settings-header-icons">
      ${iconButton(t, { data: 'data-push="on"', icon: 'fas fa-bell', key: 'notificationsOn', large: true })}
      ${iconButton(t, { data: 'data-push="off"', icon: 'fas fa-bell-slash', key: 'notificationsOff', large: true })}
    </div>
    <p class="settings-hint" hidden></p>
  </div>`;

/** @param {Translate} t */
const moreRows = t => `
  <div class="settings-header settings-title-header settings-more-heading">
    <div class="settings-header-content"><span data-label="moreTitle">${t('moreTitle')}</span></div>
  </div>
  ${MORE_LINKS.map(({ tab, icon, key }) => `
    <button type="button" class="settings-header settings-more-link" data-tab="${tab}">
      <div class="settings-header-content"><i class="fas ${icon}" aria-hidden="true"></i><span data-label="${key}">${t(key)}</span></div>
    </button>`).join('')}`;

/** Inhalt des Menüs, von oben nach unten. Welcher Knopf aktiv ist, setzt settings-menu.js refresh(). @param {Translate} t */
export const menuHtml = t => [
  titleRow(t),
  legendRow(t),
  languageRow(t),
  row(t, 'fa-circle-half-stroke', 'colorScheme', [
    { data: 'data-mode="auto"', icon: 'fas fa-adjust', key: 'auto', pos: 'bottom' },
    { data: 'data-mode="light"', icon: 'far fa-circle', key: 'light' },
    { data: 'data-mode="dark"', icon: 'fas fa-circle', key: 'dark' },
  ]),
  row(t, 'fa-circle-nodes', 'clustering', [
    { data: 'data-cluster="on"', icon: 'fas fa-circle-nodes', key: 'clusteringOn', pos: 'bottom' },
    { data: 'data-cluster="off"', icon: 'fas fa-location-dot', key: 'clusteringOff' },
  ]),
  row(t, 'fa-route', 'mapService', [
    { data: 'data-nav="osm"', icon: 'fas fa-map', name: 'OpenStreetMap', pos: 'bottom' },
    { data: 'data-nav="google"', icon: 'fab fa-google', name: 'Google Maps', pos: 'bottom' },
    { data: 'data-nav="apple"', icon: 'fab fa-apple', name: 'Apple Maps', pos: 'bottom' },
  ]),
  notificationsRow(t),
  row(t, 'fa-floppy-disk', 'savedSettings', [
    { data: 'data-action="qr-settings"', icon: 'fas fa-qrcode', key: 'qrSettings' },
    { data: 'data-action="delete-all"', icon: 'fas fa-trash', key: 'deleteAll', danger: true },
  ]),
  moreRows(t),
].join('');
