// overlay-panels.js — Reiterleiste und die Bereiche „embed“, „über“ und „news“ im „+“-Fenster (nur HTML; das Formular liegt in space-form-view.js)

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

export function aboutPanel() {
  const a = { feat: [], ...aboutText() };
  return `
    <div class="embed-tab-panel" data-tab="about" hidden>
      <p class="embed-tab-intro">${a.lead}</p>
      <h3 class="embed-h3">${a.featH}</h3>
      <ul class="about-features">${a.feat.map(f => `<li>${f}</li>`).join('')}</ul>
      <h3 class="embed-h3">${a.makerH}</h3><p>${a.makerP}</p>
      <h3 class="embed-h3">${a.fablabH}</h3><p>${a.fablabP}</p>
      <h3 class="embed-h3">${a.hackH}</h3><p>${a.hackP}</p>
      <h3 class="embed-h3">${a.diffH}</h3><p>${a.diffP}</p>
      <p style="margin-top:24px;"><a href="/" class="embed-cta-link">${a.cta}</a> <a href="/${appContext.i18n?.currentLang === 'de' ? 'de' : 'en'}/" class="embed-cta-link">${a.list}</a></p>
    </div>`;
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

/** Reihenfolge wie die Kopier-Knöpfe im Bereich */
export const snippets = [snippet440, snippet640];

export function embedPanel() {
  const e = embedText();
  const lang = appContext.i18n?.currentLang || 'en';   // Vorschau in der eingestellten Sprache
  return `
        <div class="embed-tab-panel" data-tab="embed" hidden>
          <p class="embed-tab-intro">${e.lead}</p>
          <h3 class="embed-h3">${e.previewH}</h3>

          <h4 class="embed-h4">${e.m440}</h4>
          <div class="embed-preview embed-preview-440">
            <iframe src="embed.html?id=1&friends=73,187,45,67&noscroll=1&lang=${lang}" width="100%" height="100%" frameborder="0" loading="lazy"></iframe>
          </div>

          <h4 class="embed-h4">${e.m640}</h4>
          <div class="embed-preview embed-preview-640">
            <iframe src="embed.html?id=1&friends=2,45,67&noscroll=1&minimap&lang=${lang}" width="100%" height="100%" frameborder="0" loading="lazy"></iframe>
          </div>

          <h3 class="embed-h3">${e.iframeH}</h3>
          <p>${e.iframeP}</p>

          <h4 class="embed-h4">${e.m440}</h4>
          <div class="embed-code-block">
            <pre class="embed-snippet">${AppConfig.escapeHtml(snippet440)}</pre>
            <button class="embed-copy-btn">${e.copy}</button>
          </div>

          <h4 class="embed-h4">${e.m640}</h4>
          <div class="embed-code-block">
            <pre class="embed-snippet">${AppConfig.escapeHtml(snippet640)}</pre>
            <button class="embed-copy-btn">${e.copy}</button>
          </div>

          <h4 class="embed-h4">${e.paramH}</h4>
          <table class="embed-param-table">
            <thead><tr><th>${e.thParam}</th><th>${e.thDesc}</th><th>${e.thEx}</th></tr></thead>
            <tbody>
              <tr>
                <td><code>id</code> <span class="embed-pill embed-pill-required">${e.required}</span></td>
                <td>${e.idDesc}</td>
                <td><code>id=1</code></td>
              </tr>
              <tr>
                <td><code>friends</code> <span class="embed-pill">${e.optional}</span></td>
                <td>${e.friendsDesc}</td>
                <td><code>friends=12,34,56</code></td>
              </tr>
              <tr>
                <td><code>lang</code> <span class="embed-pill">${e.optional}</span></td>
                <td>${e.langDesc}</td>
                <td><code>lang=fr</code></td>
              </tr>
            </tbody>
          </table>

          <h3 class="embed-h3">${e.faqH}</h3>
          <p><strong>${e.q1}</strong><br>
            ${e.a1}</p>
          <p><strong>${e.q2}</strong><br>
            ${e.a2}</p>
          <p><strong>${e.q3}</strong><br>
            ${e.a3}</p>
        </div><!-- /embed panel -->`;
}
