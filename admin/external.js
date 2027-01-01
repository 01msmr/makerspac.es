// external.js — Einsendungen von außen (ohne Konto oder fremdes GitHub-Konto) als änderbare Zeilen wie im Reiter „Spaces“.
// „Übernehmen“ schreibt die (geprüften, ggf. korrigierten) Werte in das Issue und setzt add-space/update-space: den Rest macht der
// vorhandene Workflow. Nichts Fremdes wird selbsttätig geladen; Links öffnen nur auf Klick in einem neuen Tab. Nur textContent.

import { ADDRESS, readFields, rowFields, collect } from './external-lib.js';
import { el, editRow, activeFirst, headRow } from './rows.js';
import { rewriteFormBody, PROBLEM_LABEL } from './admin-lib.js';
import { REPO, hasLabel } from '../js/shared/issue-patterns.js';
import { ISSUE_SECTIONS as S } from '../js/shared/space-fields.js';

/**
 * Die Grunddaten-Zeilen der eigenen Seite (spaces.js): gleicher Aufbau wie in einer Einsendung.
 * `issueBody()` → null, wenn nichts geändert ist; sonst der Text eines Änderungs-Issues (oder der Grund, warum noch nicht).
 */
export function ownBaseRows(space) {
  const fields = rowFields(space);
  for (const f of fields) if (!f.page) f.row = editRow(f);
  const base = fields.filter(f => f.row);
  return {
    rows: base.map(f => f.row),
    issueBody() {
      if (!base.some(f => f.row.include.checked && f.row.changed())) return null;
      const { values, error } = collect(fields, { isNew: false });
      // bisherige Werte mitschreiben, damit das Issue „alt → neu“ zeigt
      const before = fields.filter(f => !f.page && values.has(f.headings[0])).map(f => `### ${f.headings[0]}\n\n~~${f.today || '_empty_'}~~ → **${f.today}**`);
      return error ? { error } : { body: rewriteFormBody([`### ${S.id}\n\n${space.ID}`, ...before].join('\n\n'), values) };
    },
  };
}

/**
 * Eine Einsendung als Seite des Space: alt links, neu in der Eingabe, Änderungen wie bei eigenen Vorschlägen markiert, Unverändertes blass.
 * @param {object} item das Issue · @param {object|null} space heutiger, verschmolzener Stand (null = neuer Space)
 * @param {{ gh: Function, toast: Function, msg: Function, busy: Function, audit?: Function, done: Function }} ctx
 * @returns {{ trs: HTMLTableRowElement[], accept: Function, reject: Function }} Kopfzeile + eine Zeile je Angabe; die Knöpfe stellt die Seite (space-page.js)
 */
export function externalRows(item, space, ctx) {
  const full = headRow(item, !space);
  // Wiedervorlage: die Übernahme ist gescheitert → Grund direkt an der Einsendung
  const failed = hasLabel(item, PROBLEM_LABEL);
  if (failed) {
    const why = el('p', { className: 'ext-problem', textContent: '❌ Nicht übernommen – Grund wird geladen …' });
    full.firstChild.append(why);
    ctx.gh(`/repos/${REPO}/issues/${item.number}/comments?per_page=100`)
      .then(list => { why.textContent = list.map(c => c.body).filter(b => b.startsWith('❌')).pop() ?? '❌ Nicht übernommen (ohne Angabe eines Grunds)'; })
      .catch(err => { why.textContent = `❌ Nicht übernommen – Grund nicht lesbar: ${err.message}`; });
  }

  const fields = readFields(item.body, space);
  for (const f of fields) {
    f.row = editRow({ ...f, space: !!space, check: !!space,   // neuer Space: nichts abzuwählen, wie bei den Kandidaten
      hint: space && ADDRESS.has(f.key) && !f.today ? 'Fehlt' : '' });
    f.row.tr.classList.add('extern');
  }
  const rows = fields.filter(f => f.row).map(f => f.row.tr);

  const run = async (kind, work) => {
    ctx.busy(true);
    try { await work(); ctx.audit?.(item.number, kind); ctx.toast(`#${item.number} ${kind === 'ok' ? 'übernommen – der Workflow läuft' : 'abgelehnt'}`, kind === 'ok' ? 'ok' : 'no'); await ctx.done(item, kind); }
    catch (err) { ctx.msg(`Fehler: ${err.message}`); ctx.busy(false); }
  };
  const accept = () => {
    const { values, error } = collect(fields, { isNew: !space });
    if (error) { ctx.msg(error); return; }
    run('ok', async () => {
      if (failed) await ctx.gh(`/repos/${REPO}/issues/${item.number}/labels/${PROBLEM_LABEL}`, { method: 'DELETE' });
      await ctx.gh(`/repos/${REPO}/issues/${item.number}`, { method: 'PATCH', body: { body: rewriteFormBody(item.body, values) } });
      await ctx.gh(`/repos/${REPO}/issues/${item.number}/labels`, { method: 'POST', body: { labels: [space ? 'update-space' : 'add-space'] } });
    });
  };
  const reject = () => run('reject', () => ctx.gh(`/repos/${REPO}/issues/${item.number}`, { method: 'PATCH', body: { state: 'closed', state_reason: 'not_planned' } }));
  return { trs: [full, ...activeFirst(rows)], accept, reject };
}
