# makerspac.es

The interactive map of makerspaces, FabLabs, hackerspaces and repair cafés in Europe.

**Live:** [makerspac.es](https://makerspac.es) · Programmed and curated by Ulrich Maasmeier & AI.

---

## In short

Find an open workshop near you, see whether it is open right now, filter by what you want to build, and embed the map on your own website. Free, no account, installable as an app, in eight languages.

## Overview

makerspac.es lists 292 spaces in 10 countries (as of December 2026), most of them in Germany, Austria and Switzerland.

- **Search and filter** by name, city, postal code, street or ID, by 15 workshop types, audience, opening status, meetup day, country and favourites.
- **Nearby:** pick a place or use your location and set a radius from 5 to 100 km.
- **Live status** (open/closed) through [SpaceAPI](https://spaceapi.io) and adapters for spaces without it.
- **Favourites** with optional push notifications before a weekly meetup.
- **Community data:** anyone can add or correct a space, with or without a GitHub account. Every change is reviewed.
- **Lightweight:** plain HTML, CSS and ES modules, no framework, no database. Hosting is static files plus a few small PHP scripts.

Contents of the full description: [Features](#features) · [Data](#data) · [Editing and review](#editing-and-review) · [Architecture](#architecture) · [Development](#development) · [Deployment](#deployment) · [Privacy](#privacy) · [Credits](#credits)

---

## Features

### Map
- Clustered pins; a click on a cluster lists exactly those spaces, hovering shows their names. Clustering can be switched off.
- Popups with workshops, address (opens your preferred map service), website, event calendar, weekly meetup and status. Spaces at the same coordinates share one popup.
- A line connects the highlighted list entry with its pin.
- Back button to return to the previous view; light and dark map.

### Search and list
- Accents do not matter; alternative place names such as "Munich" or "Danzig" work.
- List grouped by country, largest first, north to south within a country.
- Keyboard operation with arrow keys, Enter and Escape; screen reader announcements.
- Selected filters appear as round buttons; one click removes one, and from two on there is a "clear all" button.
- With no result, a single button removes exactly what is set: search, filters, or both.
- The address bar reflects the view (`#/germany/hamburg?laser&mon`), so any view can be shared as a link. Short forms such as `makerspac.es/open` work too.

### Filters

| Filter | Values |
|---|---|
| Workshops (several at once) | 3D printing, laser cutting, CNC, electronics, coding, VR, music, photography, woodworking, metalworking, bike repair, repair café, textile, screen printing, ceramics |
| Audience | for all, students and youth, commercial |
| Status | open, closed, or any space with a live status |
| Meetup | weekday |
| Other | country, favourites |

### Nearby
- Start with a town or postal code, your location, a right-click on the map, or a long press on touch devices.
- Radius slider from 5 to 100 km; the list is sorted by distance.

### Status colours

| Colour | Meaning |
|---|---|
| Green | open now |
| Red | closed |
| Orange | usually reports its status, currently does not |
| Grey pin, blue entry | no live status |

"Open" counts only if its timestamp is less than 24 hours old; otherwise the status is unknown ([ADR-010](adr/010-status-adapter-ohne-spaceapi.md)).

### Favourites and settings
- Bookmarks are stored in the browser only.
- **Notifications:** for favourites with a weekly meetup in the next 3 hours, as a message on the page and optionally as web push (on iPhone and iPad only in the installed app) ([ADR-011](adr/011-push-meldungen-favoriten.md)).
- **Move to another device** with a settings link or QR code.
- Settings: language (German, English, French, Italian, Dutch, Danish, Ukrainian, Polish), theme (light, auto, dark), clustering, navigation service, notifications.

### Installable app
Progressive web app with offline support through a service worker, and a notice when a new version is available.

### Embed on your website

```html
<script src="https://makerspac.es/embed-loader.js" data-id="YOUR_ID" data-friends="ID1,ID2"></script>
```

The script inserts an iframe showing your space with its status, plus friendly spaces in a list.

| Script attribute | Meaning |
|---|---|
| `data-id` | your space ID (required) |
| `data-friends` | IDs of friendly spaces, comma-separated |
| `data-lang` | `de`, `en`, `fr`, `it`, `nl`, `da`, `uk` or `pl` |
| `data-height` | height of the frame in pixels (default 440) |

When using the iframe directly (`embed.html?id=…`), there are also `friends`, `lang`, `minimap`, `noscroll` and `friendsrows`. The "embed" tab on the site offers ready-made snippets and a preview.

### Extras
- **News** tab with the latest additions and changes, generated from the Git history.
- Search field commands: `/zoom` (show zoom level), `/demo` (kiosk demo mode), `/admin` (review page).

---

## Data

| File | Content |
|---|---|
| `locations.json` | core data: ID, name, address, coordinates, audience, website, dates |
| `loc-enrichment.json` | per ID: SpaceAPI endpoint or status adapter, workshops, weekly meetup, event calendar |
| `lang.json` | all texts in eight languages |

The two data files are merged at build time into `data/*.json` (not committed). `status.json` is generated every few minutes and not committed either.

Spaces with their own status page are welcome to offer a small SpaceAPI endpoint: JSON with `state.open`, served over HTTPS with `Access-Control-Allow-Origin: *`.

---

## Editing and review

### Contributing data
- **On the site:** "add makerspace" or "edit makerspace" (also the pencil icon in a popup). The form completes addresses and lets you place the pin on a map. No GitHub account is needed.
- **On GitHub:** use the issue templates or see [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md).

### Automated proposals
Crawlers look for workshops, event calendars, weekly meetups, founding dates, SpaceAPI endpoints and dead websites. They never change data directly; each finding becomes a GitHub issue with its evidence.

### Admin review
`/admin/` is a static page without a backend; it uses a fine-grained GitHub token ([ADR-006](adr/006-admin-review-ohne-backend.md), [ADR-009](adr/009-admin-space-als-review-einheit.md)).

- One card per space with all properties, proposals prefilled and editable.
- Keys: `y` accept, `n` reject, `ä` later, `z` undo, `←` `→` switch the property filter.
- Accepted proposals are labelled `ok`. They are applied with the "Übernehmen" button, or automatically at 10 accepted proposals or one hour after the last one.
- Applying makes one commit and one deployment. It takes about 5 minutes until the change is online.
- Several reviewers with roles are supported.

---

## Architecture

```
index.html
└── js/map.js            lifecycle: idle → services → map → data → app
    ├── js/map/          Leaflet map, pins, popups, clusters, zoom
    ├── js/search/       search, list, filters (desktop and touch)
    ├── js/nearby/       radius search
    ├── js/overlay/      news, add/edit form, embed, about (lazy)
    ├── js/settings/     settings menu, push subscription
    ├── js/data/         data loading, bookmarks, status
    ├── js/shared/       config, colours, i18n, routing, context
    └── js/extras/       notifications, demo mode, update notice
```

| Folder | Content |
|---|---|
| `css/` | one stylesheet per component, design tokens in `tokens.css` |
| `admin/` | review page |
| `tools/` | crawlers, apply scripts, build scripts |
| `submit/`, `push/`, `status/` | small PHP scripts on the web host |
| `tests/` | unit tests and browser tests |
| `docs/`, `adr/` | reference documentation and design decisions (in German) |

### Data flow

```
locations.json + loc-enrichment.json ──► tools/build-spaces.js ──► data/*.json ──► map
SpaceAPI endpoints / adapters        ──► scheduled workflow    ──► status.json ──► pins and list
crawlers and forms ──► GitHub issues ──► /admin/ ──► apply-all-issues.yml ──► commit + deploy
```

### Principles
- No framework and no runtime package dependencies; Leaflet and MapLibre GL are bundled as libraries.
- No build step during development; deployment bundles and minifies ([ADR-016](adr/016-ausliefern-gebaut.md)).
- Standard CSS and web APIs only, no browser-specific workarounds.
- Phone, tablet and desktop layouts; touch is detected by capability, not by window width.

---

## Development

Requirements: Node.js 22 and Python 3 (or any static web server).

```bash
npm install                # development tools only
npm run generate           # build data/*.json and language files (needed before serving)
python3 -m http.server 8080
```

| Command | Purpose |
|---|---|
| `npm test` | unit tests |
| `npm run test:browser` | main user flows in a real browser |
| `npm run visual` | before/after screenshots against `origin/main` |
| `npm run perf` | startup cost on a throttled CPU |
| `npm run validate` | check both data files |
| `npm run validate:ci` | validate, generate and run all unit tests, as CI does |
| `npm run sync:forms` | update issue templates after adding a workshop type |

Where to change what: [docs/so-aendere-ich.md](docs/so-aendere-ich.md). Full reference: [docs/architektur.md](docs/architektur.md).

---

## Deployment

A push to `main` runs validation, unit tests and browser tests. If all pass, GitHub Actions builds the branch `live`, which the web host pulls ([ADR-013](adr/013-deploy-per-git-pull.md)). The version online is shown at [makerspac.es/version.txt](https://makerspac.es/version.txt).

The live status runs on its own schedule and does not need a deployment ([ADR-012](adr/012-status-takt-und-pull.md)).

---

## Privacy

No accounts. Favourites and settings stay in your browser. Data leaves it only for functions you use:

- map tiles from the tile server,
- address lookup when you search for a place or fill in the form,
- a push subscription with your favourites if you enable notifications,
- your submission if you send the form.

---

## Credits

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, vector tiles by [OpenFreeMap](https://openfreemap.org)
- [Leaflet](https://leafletjs.com) and [MapLibre GL](https://maplibre.org)
- Postal codes and places from [GeoNames](https://www.geonames.org); address lookup by OpenPLZ and Photon
- Status through [SpaceAPI](https://spaceapi.io)
- Icons by [Font Awesome](https://fontawesome.com), font Roboto
