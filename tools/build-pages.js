// tools/build-pages.js — echte Seiten für Suchmaschinen und zum Weitergeben, aus den Kartendaten erzeugt (ADR-017).
// Aufruf: node tools/build-pages.js <Ordner der Website>   liest dort data/spaces-all.json, schreibt de/…, en/… und sitemap.xml.
// Läuft beim Veröffentlichen (tools/publish-live.sh); im Repo liegen keine erzeugten Seiten.
//   /de/                              Übersicht: Länder, Städte, Werkstätten
//   /de/germany/                      Land       (ab MIN_GROUP Spaces)
//   /de/germany/berlin/               Stadt      (ab MIN_GROUP Spaces: eine Stadtseite mit nur einem Space wäre doppelt)
//   /de/laser-cutting/                Werkstatt
//   /de/germany/berlin/12-c-base/     Space
// Adressen, die es nicht (mehr) gibt, führen über 404.html zur Karte.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { WORKSHOP_TYPES, getSortedWorkshops } from '../js/data/workshop-types.js';
import { CITY_ENGLISH, calculateDistance, citySlug, escapeHtml as esc, slug, zfill } from '../js/shared/place.js';
import { TEXTS } from './pages/texts.js';
import { actions, definitions, door, heading, layout, link, linkRow, nowBoxes, section } from './pages/view.js';

export const SITE = 'https://makerspac.es';
const MIN_GROUP = 2;
const NEAREST = 6;
const lang = JSON.parse(readFileSync(new URL('../lang.json', import.meta.url), 'utf8'));
const LANGS = Object.keys(TEXTS);

/** Niederländische Postleitzahlen stehen in den Daten geteilt: plz 2312, Stadt „PG Leiden“ */
const dutch = s => s.loc.country === 'Netherlands' ? s.loc.city.match(/^([A-Z]{2}) (.+)$/) : null;
const cityOf = s => dutch(s)?.[2] || s.loc.city;
const postcode = s => [zfill(s.loc.plz, s.loc.country), dutch(s)?.[1]].filter(Boolean).join(' ');
const street = s => `${s.loc.street.name.trim()} ${s.loc.street.number || ''}${s.loc.street.ext || ''}`.trim();
const cityName = (city, l) => l === 'en' && CITY_ENGLISH[city] || city;
const kind = s => /fab\s?lab/i.test(s.name) ? 'FabLab' : /hack|chaos|\bccc\b/i.test(s.name) ? 'Hackerspace' : 'Makerspace';
const time = n => `${String(Math.floor(n / 100)).padStart(2, '0')}:${String(n % 100).padStart(2, '0')}`;
const meeting = s => s.weekly?.time && s.weekly.weekday <= 6 ? { day: s.weekly.weekday, time: time(s.weekly.time) } : null;
const day = n => /^\d{8}$/.test(n) ? String(n).replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3') : null;
const edited = spaces => spaces.map(s => day(s.dates?.['space.edited.latest'])).filter(Boolean).sort().at(-1);
const workshopSlug = w => slug(WORKSHOP_TYPES[w].label);
const byName = (a, b) => a.localeCompare(b, 'de');

/** @returns {Map<string, any[]>} */
function group(spaces, key) {
  const map = new Map();
  for (const s of spaces) for (const k of [key(s)].flat()) map.set(k, [...(map.get(k) || []), s]);
  return map;
}

/** Nächster Termin des Wochentags (YYYY-MM-DD) */
function nextDate(weekday, now) {
  const d = new Date(now); d.setUTCDate(d.getUTCDate() + (weekday - d.getUTCDay() + 7) % 7);
  return d.toISOString().slice(0, 10);
}

/**
 * @param {any[]} spaces aktive Spaces (data/spaces-all.json)
 * @param {{ now?: Date }} [options]
 * @returns {Map<string, string>} Datei → Inhalt
 */
export function buildPages(spaces, { now = new Date() } = {}) {
  const files = new Map(), sitemap = [];
  const countries = group(spaces, s => s.loc.country);
  const cities = group(spaces, s => `${slug(s.loc.country)}/${citySlug(cityOf(s))}/`);
  const workshops = group(spaces, s => getSortedWorkshops(s.workshops));
  const orderedWorkshops = getSortedWorkshops([...workshops.keys()]);
  const cityKey = s => `${slug(s.loc.country)}/${citySlug(cityOf(s))}/`;
  const spacePath = s => `${cityKey(s)}${s.ID}-${slug(s.name).replace(/-{2,}/g, '-').replace(/^-|-$/g, '')}/`;
  const hasCity = s => cities.get(cityKey(s)).length >= MIN_GROUP;
  const hasCountry = c => countries.get(c).length >= MIN_GROUP;

  /** Eine Seite in allen Sprachen. `key` = Adresse hinter dem Sprachkürzel, `make(l, t)` = Inhalt */
  function add(key, changed, make) {
    const paths = Object.fromEntries(LANGS.map(l => [l, TEXTS[l].base + key]));
    for (const l of LANGS) {
      files.set(`${paths[l].slice(1)}index.html`, layout({ lang: l, site: SITE, path: paths[l], paths, ...make(l, TEXTS[l]) }));
      sitemap.push({ path: paths[l], paths, changed });
    }
  }
  const crumbs = (l, t, s, ...more) => /** @type {[string, string][]} */ ([
    [t.overview, t.base],
    ...(s && hasCountry(s.loc.country) ? [[lang.countries[s.loc.country]?.[l] || s.loc.country, `${t.base}${slug(s.loc.country)}/`]] : []),
    ...more,
  ]);
  const cityCrumb = (l, t, s) => [cityName(cityOf(s), l), t.base + cityKey(s)];
  const weekday = (l, m) => lang.weekdays[m.day][l];
  const workshopList = (l, s) => getSortedWorkshops(s.workshops).map(w => lang.workshops[w][l]);

  const card = (l, t, s, extra) => {
    const m = meeting(s);
    return `<li class="space">${link(t.base + spacePath(s), s.name)} ${door(s)}<p>${esc(extra || [street(s), cityName(cityOf(s), l)].filter(Boolean).join(', '))}</p>`
      + (m ? `<p data-day="${m.day}">${t.meeting}: ${weekday(l, m)}, ${t.time(m.time)}</p>` : '')
      + (s.workshops?.length ? `<p>${esc(workshopList(l, s).join(', '))}</p>` : '') + '</li>';
  };
  const cards = (l, t, list, extra) => `<ul class="cards">${[...list].sort((a, b) => byName(a.name, b.name)).map(s => card(l, t, s, extra?.(s))).join('')}</ul>`;
  /** Liste nach Orten: Überschrift je Stadt nur, wo es sich lohnt */
  const cardsByCity = (l, t, list) => [...group(list, cityOf)].sort(([a], [b]) => byName(a, b)).map(([city, all]) => section(cityName(city, l), cards(l, t, all, street))).join('');
  const itemList = (t, list) => ({ '@type': 'ItemList', numberOfItems: list.length, itemListElement: list.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: s.name, url: SITE + t.base + spacePath(s) })) });
  const top = (l, t, list) => t.list([...group(list, s => getSortedWorkshops(s.workshops))].filter(([, all]) => all.length > 1).sort((a, b) => b[1].length - a[1].length).slice(0, 4).map(([w]) => lang.workshops[w][l]));
  const weeklyCount = list => list.filter(meeting).length;
  const workshopLinks = (l, t, list = orderedWorkshops) => linkRow(list.map(w => [`${t.base}${workshopSlug(w)}/`, lang.workshops[w][l], workshops.get(w).length]));
  const nearest = (s, skip = o => o === s) => spaces.filter(o => !skip(o)).map(o => ({ o, km: calculateDistance(s.loc.lat, s.loc.long, o.loc.lat, o.loc.long) })).sort((a, b) => a.km - b.km).slice(0, NEAREST);

  // ─── Übersicht ─────────────────────────────────────────────────────────────
  const cityPages = [...cities].filter(([, all]) => all.length >= MIN_GROUP).sort((a, b) => b[1].length - a[1].length || byName(cityOf(a[1][0]), cityOf(b[1][0])));
  const countryList = [...countries].sort((a, b) => b[1].length - a[1].length);
  add('', edited(spaces), (l, t) => {
    const lead = t.homeLead(spaces.length, countries.size, cities.size), about = lang.about[l];
    return {
      title: t.homeTitle, description: lead, crumbs: crumbs(l, t), ld: [{ '@type': 'CollectionPage', name: t.homeTitle, url: SITE + t.base, inLanguage: l }],
      body: heading(t.homeTitle) + `<p class="lead">${esc(lead)}</p>` + actions([['/#/', t.map]])
        + section(t.countries, linkRow(countryList.map(([c, all]) => [t.base + (hasCountry(c) ? `${slug(c)}/` : spacePath(all[0])), lang.countries[c]?.[l] || c, all.length])))
        + section(t.cities, linkRow(cityPages.map(([key, all]) => [t.base + key, cityName(cityOf(all[0]), l), all.length])))
        + section(t.byWorkshop, workshopLinks(l, t))
        + ['maker', 'fablab', 'hack', 'diff'].map(k => section(about[`${k}H`], `<p class="lead">${about[`${k}P`]}</p>`)).join(''),
    };
  });

  // ─── Länder ────────────────────────────────────────────────────────────────
  for (const [country, all] of countries) {
    if (!hasCountry(country)) continue;
    const key = `${slug(country)}/`;
    add(key, edited(all), (l, t) => {
      const where = t.inCountry[country] || `in ${lang.countries[country]?.[l] || country}`, lead = t.placeLead(where, all.length, weeklyCount(all), top(l, t, all));
      return {
        title: t.countryTitle(where, all.length), description: lead, crumbs: crumbs(l, t, all[0]), ld: [itemList(t, all)],
        body: heading(t.placeH1(where)) + `<p class="lead">${esc(lead)}</p>` + nowBoxes(l) + actions([[`/#/${slug(country)}`, t.onMap]])
          + section(t.cities, linkRow(cityPages.filter(([k]) => k.startsWith(key)).map(([k, list]) => [t.base + k, cityName(cityOf(list[0]), l), list.length])))
          + cardsByCity(l, t, all),
      };
    });
  }

  // ─── Städte ────────────────────────────────────────────────────────────────
  for (const [key, all] of cityPages) {
    const first = all[0], near = nearest(first, o => cityKey(o) === key);
    add(key, edited(all), (l, t) => {
      const city = cityName(cityOf(first), l), where = t.inCity(city), lead = t.placeLead(where, all.length, weeklyCount(all), top(l, t, all));
      return {
        title: t.cityTitle(city, all.length), description: lead, crumbs: crumbs(l, t, first, cityCrumb(l, t, first)), ld: [itemList(t, all)],
        body: heading(t.placeH1(where)) + `<p class="lead">${esc(lead)}</p>` + nowBoxes(l) + actions([[`/#/${key.slice(0, -1)}`, t.onMap]])
          + cards(l, t, all, street) + section(t.nearbyIn, `<ul class="cards">${near.map(({ o, km }) => card(l, t, o, `${cityName(cityOf(o), l)}, ${Math.round(km)} km`)).join('')}</ul>`)
          + section(t.byWorkshop, workshopLinks(l, t, getSortedWorkshops([...new Set(all.flatMap(s => s.workshops || []))]))),
      };
    });
  }

  // ─── Werkstätten ───────────────────────────────────────────────────────────
  for (const w of orderedWorkshops) {
    const all = workshops.get(w);
    if (all.length < MIN_GROUP) continue;
    add(`${workshopSlug(w)}/`, edited(all), (l, t) => {
      const name = t.workshop[w] || lang.workshops[w][l], lead = t.workshopLead(name, all.length, group(all, cityKey).size, weeklyCount(all));
      return {
        title: t.workshopTitle(name), description: lead, crumbs: crumbs(l, t, null, [lang.workshops[w][l], `${t.base}${workshopSlug(w)}/`]), ld: [itemList(t, all)],
        body: heading(t.workshopH1(name)) + `<p class="lead">${esc(lead)}</p>` + nowBoxes(l) + actions([[`/#/${w}`, t.onMap]])
          + cardsByCity(l, t, all) + section(t.byWorkshop, workshopLinks(l, t, orderedWorkshops.filter(o => o !== w))),
      };
    });
  }

  // ─── Spaces ────────────────────────────────────────────────────────────────
  for (const s of spaces) {
    const m = meeting(s), near = nearest(s);
    add(spacePath(s), edited([s]), (l, t) => {
      const city = cityName(cityOf(s), l), country = lang.countries[s.loc.country]?.[l] || s.loc.country, url = SITE + t.base + spacePath(s);
      const style = t.style[s.style] || s.style, names = workshopList(l, s);
      const lead = t.spaceLead(s.name, kind(s), city, country, style);
      const named = slug(s.name).includes(slug(cityOf(s))) || /makerspace|fab\s?lab|hack(er)?space/i.test(s.name);
      const founded = String(s.dates?.['space.init'] || '').match(/^(19|20)\d\d/)?.[0];
      const place = {
        '@type': 'Place', '@id': `${url}#place`, name: s.name, url, sameAs: s.link?.url,
        address: { '@type': 'PostalAddress', streetAddress: street(s), postalCode: postcode(s), addressLocality: cityOf(s), addressCountry: s.loc.country },
        geo: { '@type': 'GeoCoordinates', latitude: s.loc.lat, longitude: s.loc.long },
        ...(names.length && { amenityFeature: names.map(name => ({ '@type': 'LocationFeatureSpecification', name, value: true })) }),
      };
      const event = m && {
        '@type': 'Event', name: `${s.name}: ${t.meeting}`, startDate: `${nextDate(m.day, now)}T${m.time}`, location: { '@id': place['@id'] }, url: s.events || url,
        // Ende, Preis und Mitwirkende kennen wir nicht: Die Felder fehlen lieber, als erfunden zu sein (Search Console meldet sie als „nicht kritisch“)
        description: `${t.meets(weekday(l, m), m.time)} ${lead}`, image: `${SITE}/icons/android-chrome-512x512.png`,
        eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode', eventStatus: 'https://schema.org/EventScheduled',
        organizer: { '@type': 'Organization', name: s.name, url: s.link?.url },
        eventSchedule: { '@type': 'Schedule', repeatFrequency: 'P1W', byDay: `https://schema.org/${['Sun', 'Mon', 'Tues', 'Wednes', 'Thurs', 'Fri', 'Satur'][m.day]}day`, startTime: m.time },
      };
      return {
        title: t.spaceTitle(s.name, kind(s), city, named), description: [lead, m && t.meets(weekday(l, m), m.time), names.length && t.has(names.join(', '))].filter(Boolean).join(' '),
        crumbs: crumbs(l, t, s, ...(hasCity(s) ? [cityCrumb(l, t, s)] : []), [s.name, t.base + spacePath(s)]), ld: [place, event].filter(Boolean),
        body: `<h1>${esc(s.name)} ${door(s)}</h1><p class="lead">${esc(lead)}</p>`
          + actions([[`/#/${s.ID}`, t.onMap], s.link?.url && [s.link.url, t.website], s.events && [s.events, t.events]].filter(Boolean))
          + definitions([
            [t.address, [street(s), `${postcode(s)} ${cityOf(s)}`.trim(), country].filter(Boolean).map(esc).join('<br>')],
            [t.meeting, m && `<span data-day="${m.day}">${weekday(l, m)}, ${t.time(m.time)}</span>`],
            [t.workshops, getSortedWorkshops(s.workshops).map(w => workshops.get(w).length >= MIN_GROUP ? link(`${t.base}${workshopSlug(w)}/`, lang.workshops[w][l]) : esc(lang.workshops[w][l])).join(', ')],
            [t.openFor, esc(style)], [t.since, founded],
            [t.checked, (d => d && `<time datetime="${d}">${new Date(d).toLocaleDateString(l === 'de' ? 'de-DE' : 'en-GB', { year: 'numeric', month: 'long', timeZone: 'UTC' })}</time>`)(edited([s]))],
          ])
          + section(t.nearby, `<ul class="cards">${near.map(({ o, km }) => card(l, t, o, `${cityName(cityOf(o), l)}, ${km < 10 ? km.toLocaleString(l, { maximumFractionDigits: 1 }) : Math.round(km)} km`)).join('')}</ul>`)
          + section(t.yours, `<p>${t.yoursEdit}</p><p>${t.yoursEmbed}</p><pre tabindex="0">${esc(`<iframe src="${SITE}/embed.html?id=${s.ID}" width="100%" height="440" frameborder="0"></iframe>\n<a href="${url}">${s.name} – makerspac.es</a>`)}</pre>`),
      };
    });
  }

  const entry = ({ path: p, paths, changed }) => `<url><loc>${SITE}${p}</loc>${changed ? `<lastmod>${changed}</lastmod>` : ''}${Object.entries(paths || {}).map(([l, a]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${a}"/>`).join('')}</url>`;
  files.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${[{ path: '/', changed: edited(spaces) }, ...sitemap].map(entry).join('\n')}\n</urlset>\n`);
  return files;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2];
  if (!dir) { console.error('Aufruf: node tools/build-pages.js <Ordner der Website>'); process.exit(1); }
  const files = buildPages(JSON.parse(readFileSync(path.join(dir, 'data/spaces-all.json'), 'utf8')));
  for (const [f, text] of files) {
    mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    writeFileSync(path.join(dir, f), text);
  }
  console.log(`✅ ${files.size - 1} Seiten + sitemap.xml erzeugt`);
}
