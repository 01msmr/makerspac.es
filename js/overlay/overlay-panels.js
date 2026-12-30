// overlay-panels.js — Reiterleiste und die Bereiche „embed“, „über“ und „news“ im „+“-Fenster (nur HTML; das Formular liegt in space-form-view.js)

import { isPhone } from '../shared/layout-mode.js';
import { appContext } from '../shared/app-context.js';
import AppConfig from '../shared/config.js';
import { changesText } from './changes-panel.js';
import { aboutText, embedText, ts } from './overlay-texts.js';

const newsText = () => changesText(appContext.i18n?.currentLang);

/** Fünf feste Reiter; auf dem Handy nur Icons, nur der aktive zeigt sein (kurzes) Wort (CSS). Lange Namen = Einträge in „Mehr zu makerspac.es“ (data-store.js) */
const tabs = () => [
  { id: 'changes',   icon: 'fa-newspaper',       short: newsText().tab, name: newsText().tab },
  { id: 'addspace',  icon: 'fa-square-plus',     short: 'add',   name: ts('moreAdd', 'add makerspace') },
  { id: 'editspace', icon: 'fa-pen-to-square',   short: 'edit',  name: ts('moreEdit', 'edit makerspace') },
  { id: 'embed',     icon: 'fa-code',            short: 'embed', name: ts('moreEmbed', 'embed') },
  { id: 'about',     icon: 'fa-circle-info',     short: 'about', name: ts('moreAbout', 'about') },
];

export const tabBar = () => `
  <div class="embed-tabs">${tabs().map(({ id, icon, short, name }) => `
    <button class="embed-tab" data-tab="${id}" aria-label="${name}" title="${name}"><i class="fas ${icon}"></i> <span class="tab-label-full">${name}</span><span class="tab-label-short">${short}</span></button>`).join('')}
  </div>`;

export const newsPanel = () => `
  <div class="embed-tab-panel" data-tab="changes" hidden>
    <p class="embed-tab-intro">${newsText().intro}</p>
    <div class="changes-list"></div>
  </div>`;

/** Die Marke im sichtbaren Text hervorheben (nicht in Tags/Attributen und nicht in den Kopiervorlagen) */
export const brand = (html) => html.split(/(<pre[\s\S]*?<\/pre>)/)
  .map((part, i) => (i % 2 ? part : part.replace(/makerspac\.es(?![^<>]*>)/g, '<span class="brand">makerspac.es</span>'))).join('');

export function aboutPanel() {
  const a = { feat: [], ...aboutText() };
  return brand(`
    <div class="embed-tab-panel" data-tab="about" hidden>
      <p class="embed-tab-intro">${a.lead}</p>
      <h3 class="embed-h3">${a.featH}</h3>
      <ul class="about-features">${a.feat.map(f => `<li>${f}</li>`).join('')}</ul>
      <h3 class="embed-h3">${a.makerH}</h3><p>${a.makerP}</p>
      <h3 class="embed-h3">${a.fablabH}</h3><p>${a.fablabP}</p>
      <h3 class="embed-h3">${a.hackH}</h3><p>${a.hackP}</p>
      <h3 class="embed-h3">${a.diffH}</h3><p>${a.diffP}</p>
      <p style="margin-top:24px;"><a href="/" class="embed-cta-link">${a.cta}</a> <a href="/${appContext.i18n?.currentLang === 'de' ? 'de' : 'en'}/" class="embed-cta-link">${a.list}</a></p>
    </div>`);
}

// ─── embed: Vorschau, Vorlagen zum Kopieren, Parameter ───────────────────────

const snippet440 = `<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2"
  width="100%"
  height="440px"
  frameborder="0">
</iframe>`;

const snippet640 = `<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2&minimap"
  width="100%"
  height="640px"
  frameborder="0">
</iframe>`;

/* Die Zeile lädt js/embed-loader.js, das an ihrer Stelle den iframe einsetzt */
const snippetScript = `<script src="https://makerspac.es/embed-loader.js" data-id="YOUR_ID" data-friends="ID1,ID2"><\/script>`;

/** Reihenfolge wie die Kopier-Knöpfe im Bereich */
export const snippets = [snippet440, snippet640, snippetScript];

/** Am Handy ein Bild statt der laufenden Einbettung: sie ist dort zu schmal zum Ansehen und bedienen lässt sie sich im Fenster nicht */
function preview(height, query, alt) {
  const body = isPhone()
    ? ['light', 'dark'].map(t => `<img class="embed-shot-${t}" src="images/embed-${height}-${t}.webp" alt="${alt}" loading="lazy">`).join('')
    : `<iframe src="embed.html?${query}" title="${alt}" width="100%" height="100%" frameborder="0" loading="lazy"></iframe>`;
  return `<div class="embed-preview embed-preview-${height}">${body}</div>`;
}

export function embedPanel() {
  const e = embedText();
  const lang = appContext.i18n?.currentLang || 'en';   // Vorschau in der eingestellten Sprache
  const param = (name, desc, ex, required = false) => `
              <tr>
                <td><code>${name}</code> <span class="embed-pill${required ? ' embed-pill-required' : ''}">${required ? e.required : e.optional}</span></td>
                <td>${desc}</td>
                <td><code>${ex}</code></td>
              </tr>`;
  const code = (snippet) => `
          <div class="embed-code-block">
            <pre class="embed-snippet">${AppConfig.escapeHtml(snippet)}</pre>
            <button class="embed-copy-btn">${e.copy}</button>
          </div>`;
  return brand(`
        <div class="embed-tab-panel" data-tab="embed" hidden>
          <p class="embed-tab-intro">${e.lead}</p>
          <h3 class="embed-h3">${e.featH}</h3>
          <ul class="about-features">${(e.feat || []).map(f => `<li>${f}</li>`).join('')}</ul>

          <h3 class="embed-h3">${e.previewH}</h3>

          <h4 class="embed-h4">${e.m440}</h4>
          ${preview(440, `id=1&friends=73,187,45,67&noscroll=1&lang=${lang}`, e.shotAlt)}

          <h4 class="embed-h4">${e.m640}</h4>
          ${preview(640, `id=1&friends=2,45,67&noscroll=1&minimap&lang=${lang}`, e.shotAlt)}

          <h3 class="embed-h3">${e.iframeH}</h3>
          <p>${e.iframeP}</p>

          <h4 class="embed-h4">${e.m440}</h4>${code(snippet440)}

          <h4 class="embed-h4">${e.m640}</h4>${code(snippet640)}

          <h3 class="embed-h3">${e.scriptH}</h3>
          <p>${e.scriptP}</p>${code(snippetScript)}

          <h4 class="embed-h4">${e.paramH}</h4>
          <table class="embed-param-table">
            <thead><tr><th>${e.thParam}</th><th>${e.thDesc}</th><th>${e.thEx}</th></tr></thead>
            <tbody>${param('id', e.idDesc, 'id=1', true)}${param('friends', e.friendsDesc, 'friends=12,34,56')}${param('lang', e.langDesc, 'lang=fr')}${param('minimap', e.minimapDesc, 'minimap')}${param('noscroll', e.noscrollDesc, 'noscroll=1')}${param('friendsrows', e.rowsDesc, 'friendsrows=4')}
            </tbody>
          </table>

          <h3 class="embed-h3">${e.faqH}</h3>
          <p><strong>${e.q1}</strong><br>
            ${e.a1}</p>
          <p><strong>${e.q2}</strong><br>
            ${e.a2}</p>
          <p><strong>${e.q3}</strong><br>
            ${e.a3}</p>
        </div><!-- /embed panel -->`);
}
