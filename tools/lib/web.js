// tools/lib/web.js — Seitenabruf und HTML → Text, für alle Crawler gleich.
import { sleep } from './run.js';

export const CRAWLER_AGENT = 'makerspaces-crawler/1.0 (https://makerspac.es; data enrichment)';
const ACCEPT = 'text/html,application/xhtml+xml,*/*';

/** Abruf mit Zeitgrenze (gilt auch für das Lesen der Antwort) */
export const fetchWithTimeout = (url, { timeout, method = 'GET' } = {}) =>
  fetch(url, { method, redirect: 'follow', signal: AbortSignal.timeout(timeout), headers: { 'User-Agent': CRAWLER_AGENT, Accept: ACCEPT } });

/** Wie fetchWithTimeout, bei Netzfehler bis zu `retries` Versuche mit `delay` Pause */
export async function fetchWithRetry(url, { timeout, method, retries, delay }) {
  for (let attempt = 1; ; attempt++) {
    try { return await fetchWithTimeout(url, { timeout, method }); }
    catch (err) {
      if (attempt >= retries) throw err;
      await sleep(delay);
    }
  }
}

const UMLAUTS = { auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é',
  aacute: 'á', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', agrave: 'à', egrave: 'è', igrave: 'ì', ograve: 'ò', ugrave: 'ù', ccedil: 'ç', ecirc: 'ê', aelig: 'æ', oslash: 'ø', aring: 'å', rsquo: '’' };
const NAMED_ENTITY = new RegExp(`&(${Object.keys(UMLAUTS).join('|')});`, 'g');

/** Sichtbarer Text einer Seite, eine Zeile je Block */
export function htmlToText(html) {
  return html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|h[1-6]|li|tr|br|hr|blockquote|section|article|header|main)[\s>]/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(NAMED_ENTITY, (_, n) => UMLAUTS[n]).replace(/&shy;/g, '')
    .replace(/&#(\d+);/g, (_, n) => (+n >= 192 && +n <= 591 ? String.fromCharCode(+n) : '')).replace(/&\w+;/g, '')
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n/g, '\n').trim();
}
