// tools/pages/view.js — HTML der erzeugten Seiten (nur Darstellung; Gruppen und Adressen kommen aus tools/build-pages.js)
import { readFileSync } from 'node:fs';
import { STATUS_COLOURS } from '../../js/shared/colours.js';
import { brand, escapeHtml as esc } from '../../js/shared/place.js';
import { TEXTS } from './texts.js';

const file = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const css = `:root{--open:${STATUS_COLOURS.open.light};--closed:${STATUS_COLOURS.closed.light}}@media (prefers-color-scheme:dark){:root{--open:${STATUS_COLOURS.open.dark};--closed:${STATUS_COLOURS.closed.dark}}}`
  + file('page.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '');
const js = file('page.js').replace(/^\s*\/\/.*\n/gm, '').replace(/ \/\/ .*$|   \/\/.*$/gm, '').replace(/\n\s*/g, '\n');
/** In <script>: „</script>“ in Daten darf das Skript nicht beenden */
const json = data => JSON.stringify(data).replace(/</g, '\\u003c');

export const link = (href, text) => `<a href="${esc(href)}">${esc(text)}</a>`;

/**
 * @param {{ lang: string, site: string, path: string, paths: Record<string, string>, title: string, description: string, crumbs: [string, string][], ld: object[], body: string }} page
 *   `path` = Adresse der Seite, `paths` = dieselbe Seite je Sprache
 */
export function layout({ lang, site, path, paths, title, description, crumbs, ld, body }) {
  const t = TEXTS[lang];
  const trail = crumbs.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item: site + item }));
  const data = { '@context': 'https://schema.org', '@graph': [...ld, { '@type': 'BreadcrumbList', itemListElement: trail }] };
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${site}${path}">
${Object.entries(paths).map(([l, p]) => `<link rel="alternate" hreflang="${l}" href="${site}${p}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${site}${paths.en}">
<meta property="og:type" content="website"><meta property="og:site_name" content="makerspac.es"><meta property="og:locale" content="${t.locale}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${site}${path}">
<meta property="og:image" content="${site}/icons/android-chrome-512x512.png">
<link rel="icon" href="/icons/favicon.ico"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<style>${css}</style>
<script type="application/ld+json">${json(data)}</script>
</head>
<body>
<a class="skip" href="#main">${t.skip}</a>
<header><a class="logo" href="/" aria-label="makerspac.es">📍maker<span>spac.es</span></a>
<nav>${Object.keys(paths).filter(l => l !== lang).map(l => `<a href="${paths[l]}" hreflang="${l}" lang="${l}">${t.other}</a>`).join(' ')}</nav></header>
<main id="main">
<nav aria-label="Breadcrumb"><ol class="crumbs" style="margin:0;padding:0">${crumbs.map(([name, item], i) => `<li>${i === crumbs.length - 1 ? `<span aria-current="page">${esc(name)}</span>` : link(item, name)} </li>`).join('')}</ol></nav>
${brand(body)}
</main>
<footer><p>${brand(t.foot)} ${link('/', t.map)} · ${link(t.base, t.overview)}</p></footer>
<script>var T=${json({ open: t.open, closed: t.closed, today: t.today })};
${js}</script>
</body>
</html>
`;
}

export const heading = text => `<h1>${esc(text)}</h1>`;
export const section = (title, html) => html ? `<section><h2>${esc(title)}</h2>${html}</section>` : '';
/** Verweise als Knöpfe: [Adresse, Text, Anzahl?] */
export const linkRow = rows => rows.length ? `<ul class="links">${rows.map(([href, text, n]) => `<li><a href="${esc(href)}">${esc(text)}${n ? `<small>${n}</small>` : ''}</a></li>`).join('')}</ul>` : '';
export const actions = rows => `<p class="actions">${rows.map(([href, text]) => link(href, text)).join('')}</p>`;
/** Platzhalter „Jetzt offen: …“ / „Heute Treffen: …“, gefüllt von page.js */
export const nowBoxes = lang => ['open', 'today'].map(id => `<p class="now" id="${id}" hidden><strong>${TEXTS[lang][`${id}Now`]}</strong></p>`).join('');
export const door = space => space.spaceapi?.endpoint ? `<span data-door="${esc(space.spaceapi.endpoint)}"></span>` : '';
export const definitions = rows => `<dl>${rows.filter(([, html]) => html).map(([name, html]) => `<dt>${esc(name)}</dt><dd>${html}</dd>`).join('')}</dl>`;
