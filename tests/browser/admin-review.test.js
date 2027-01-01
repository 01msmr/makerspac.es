// tests/browser/admin-review.test.js — Einsendungen von außen stehen im Admin ausgefüllt in den Zeilen (GitHub nachgebaut)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launch, openPage, serve, spaces, DESKTOP, REPO } from './_site.js';
import { STORE } from '../../js/shared/app-context.js';
import { ISSUE_LABELS as L } from '../../js/shared/space-fields.js';

let browser, site;
before(async () => { [browser, site] = await Promise.all([launch(), serve()]); });
after(async () => { await browser?.close(); site?.close(); });

const issue = (number, title, sections) => ({ number, title, state: 'open', labels: [{ name: 'anonym' }], user: { login: 'x' }, updated_at: '2026-12-01T10:00:00Z', created_at: '2026-12-01T10:00:00Z',
  html_url: 'https://github.com/x', body: sections.map(([head, value]) => `### ${head}\n\n${value}`).join('\n\n') });

async function admin(query, issues) {
  const page = await openPage(browser, site.url, DESKTOP, { hash: 'admin/', storage: { [STORE.adminPat]: 'test' } });
  const json = body => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('https://api.github.com/**', route => {
    const url = new URL(route.request().url()), file = /\/contents\/(.+)$/.exec(url.pathname)?.[1];
    if (file) return route.fulfill({ status: 200, body: readFileSync(`${REPO}${file}`, 'utf8') });
    if (url.pathname.endsWith('/issues')) return route.fulfill(json(url.searchParams.get('page') > 1 ? [] : issues));
    if (url.pathname.endsWith('/branches/main')) return route.fulfill(json({ commit: { sha: 'abcdef012345' } }));
    if (url.pathname === '/user') return route.fulfill(json({ login: 'pruefer' }));
    return route.fulfill(json(url.pathname.endsWith('/runs') ? { workflow_runs: [] } : { permissions: { push: true } }));
  });
  await page.goto(`${site.url}/admin/${query}`);
  await page.locator('tr.extern').first().waitFor();
  return page;
}
const values = page => page.locator('tr.extern').evaluateAll(rows => rows.flatMap(tr => [...tr.querySelectorAll('input:not([type="checkbox"]), select, textarea')].map(f => f.value)));

test('Neuer Space: jede Angabe steht in ihrer Zeile', async () => {
  const sent = { [L.name]: 'Testwerkstatt', [L.city]: 'Teststadt', [L.street_name]: 'Testweg', [L.url]: 'https://example.org', [L.weekly_weekday]: 'Tuesday', [L.weekly_time]: '18:00' };
  const page = await admin('?list=add', [issue(1, 'neuer Makerspace: Testwerkstatt', Object.entries(sent))]);
  const shown = await values(page);
  for (const value of ['Testwerkstatt', 'Teststadt', 'Testweg', 'https://example.org', '2', '18:00']) assert.ok(shown.includes(value), `${value} fehlt: ${shown}`);
  await page.context().close();
});

test('Änderung am vorhandenen Space: das Treffen steht in der Zeile', async () => {
  const space = spaces().find(s => !s.weekly);
  const page = await admin(`?space=${space.ID}`, [issue(2, `update makerspace: ${space.name} (ID ${space.ID})`,
    [['Existing ID', space.ID], [`${L.weekly_weekday} (optional)`, '~~_empty_~~ → **Saturday**'], [`${L.weekly_time} (optional)`, '~~_empty_~~ → **19:30**']])]);
  const shown = await values(page);
  assert.ok(shown.includes('6') && shown.includes('19:30'), String(shown));
  await page.context().close();
});
