// tools/send-status.js — status.json signiert per HTTPS an status/receive.php senden (ADR-012 C; Aufruf in update-status.yml)
//
// Umgebung: STATUS_UPLOAD_KEY (GitHub-Secret, gleich status/private/key.php auf dem Webspace), optional STATUS_UPLOAD_URL (Tests).
// Exit 0 = angekommen (auch: Server hat bereits einen neueren Stand), sonst 1 → der Workflow nimmt FTP als Reserve.
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { errorText } from './lib/fetch-pool.js';

export const sign = (key, time, body) => createHmac('sha256', key).update(`status\n${time}\n`).update(body).digest('hex');

/** @returns {Promise<{ok: boolean, text: string}>} */
export async function sendStatus({ body, key, url, attempts = 3, timeoutMs = 20000, delayMs = 5000, log = console.log }) {
  let text = '';
  for (let n = 1; n <= attempts; n++) {
    const time = String(Math.floor(Date.now() / 1000));   // je Versuch neu, sonst läuft das Zeitfenster ab
    let retry = true;
    try {
      const res = await fetch(url, {
        method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
        headers: { 'Content-Type': 'application/json', 'X-Status-Time': time, 'X-Status-Signature': sign(key, time, body) },
      });
      text = `HTTP ${res.status} ${(await res.text()).slice(0, 200)}`;
      if (res.status === 200 || res.status === 409) return { ok: true, text };
      retry = res.status >= 500 && res.status !== 503;   // 4xx und „kein Schlüssel“ (503) werden durch Wiederholen nicht besser
    } catch (e) { text = errorText(e); }
    log(`   Versuch ${n}/${attempts}: ${text}`);
    if (!retry) break;
    if (n < attempts) await new Promise(r => setTimeout(r, delayMs * n));
  }
  return { ok: false, text };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const key = (process.env.STATUS_UPLOAD_KEY || '').trim();
  if (!key) { console.log('UPLOAD https=ohne-Schlüssel (Secret STATUS_UPLOAD_KEY fehlt)'); process.exit(1); }
  const r = await sendStatus({ body: readFileSync('status.json'), key, url: process.env.STATUS_UPLOAD_URL || 'https://makerspac.es/status/receive.php' });
  console.log(`UPLOAD https=${r.ok ? 'ok' : 'FEHLER'} ${r.text}`);
  process.exitCode = r.ok ? 0 : 1;
}
