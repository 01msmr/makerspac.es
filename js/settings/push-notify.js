// @ts-check
// push-notify.js — Web-Push-Abo der PWA: „Favoriten, die bald öffnen, melden“ (Einstellungen → Benachrichtigungen).
// Lazy (data-store.js per import()); keine Abhängigkeit zu anderen App-Modulen. Der Versand läuft serverseitig (push/send.php, ADR-011).
//   Abo-Verwaltung: push/subscribe.php (Netcup) — speichert Endpoint, Schlüssel, Favoriten-IDs, Sprache; keine Namen/E-Mail.
//   Merker lokal: localStorage 'pushEnabled' = '1' (Favoriten-Änderungen werden dann nachgemeldet).
// Hinweis: Auf iOS gibt es Web Push nur für die auf den Homescreen installierte PWA (iOS ≥ 16.4) und die Erlaubnis nur per Tipp.

/** Öffentlicher VAPID-Schlüssel (darf im Repo stehen; Gegenstück nur auf dem Webspace: push/data/vapid.php). Leer = Funktion aus. */
export const PUSH_PUBLIC_KEY = 'BGE77y1HWRlynh9x53iVVV2oXRRASuLqs6FoybViKz7uyqqBTxWPZZC377j9yA0Apj9Nwqf184dhSZ-gQcSGgTk';
export const PUSH_ENDPOINT = '/push/subscribe.php';
const STORAGE_KEY = 'pushEnabled';
const SYNC_DELAY_MS = 2000;

/** base64url → Uint8Array (applicationServerKey) */
export function urlBase64ToUint8Array(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}

/**
 * Zustand für die Anzeige:
 *  'unsupported' kein Web Push möglich · 'needs-install' erst als installierte Web-App (Handy/Tablet) · 'denied' Erlaubnis verweigert ·
 *  'off' möglich, aber nicht aktiv · 'on' aktiv
 * @param {boolean} [touch] Handy/Tablet (isTouch(); als Parameter, weil dieses Modul nichts importiert)
 * @returns {Promise<'unsupported'|'needs-install'|'denied'|'off'|'on'>}
 */
export async function pushState(touch = false) {
  if (!PUSH_PUBLIC_KEY || !('serviceWorker' in navigator)) return 'unsupported';
  if (!('PushManager' in window) || !('Notification' in window)) {
    // Manche Browser können Meldungen nur in der installierten Web-App: vorher fehlt dort Notification (PushManager kann trotzdem da sein)
    return touch && !matchMedia('(display-mode: standalone)').matches ? 'needs-install' : 'unsupported';
  }
  if (Notification.permission === 'denied') return 'denied';
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub && localStorage.getItem(STORAGE_KEY) === '1') return 'on';
  } catch { /* privater Modus o. ä. */ }
  return 'off';
}

/** @returns {number[]} aktuelle Favoriten-IDs */
function favorites() {   // Schlüssel wie STORE.bookmarks (app-context.js); Leaf, darf nichts importieren
  try { return (JSON.parse(localStorage.getItem('makerspace_bookmarks') || '[]') || []).map(Number).filter(n => Number.isInteger(n) && n > 0); }
  catch { return []; }
}

const currentLang = () => (localStorage.getItem('preferred_language') || document.documentElement.lang || navigator.language || 'en').slice(0, 2);

/** @param {object} body */
async function post(body) {
  const res = await fetch(PUSH_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true });
  if (!res.ok) throw new Error(`push endpoint ${res.status}`);
}

/** Favoriten + Sprache zum Server schicken (nur bei aktivem Abo) */
export async function syncNow() {
  if (localStorage.getItem(STORAGE_KEY) !== '1') return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  const j = sub.toJSON();
  await post({ endpoint: j.endpoint, keys: j.keys, favorites: favorites(), lang: currentLang() });
}

/** Erlaubnis erfragen (nur aus einem Tipp heraus aufrufen), abonnieren, beim Server anmelden. @returns {Promise<boolean>} */
export async function enable() {
  const st = await pushState();
  if (st === 'unsupported' || st === 'needs-install' || st === 'denied') return false;
  if (await Notification.requestPermission() !== 'granted') return false;
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription())
    || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(PUSH_PUBLIC_KEY) });
  localStorage.setItem(STORAGE_KEY, '1');
  try { await syncNow(); } catch (e) { localStorage.removeItem(STORAGE_KEY); await sub.unsubscribe(); throw e; }   // ohne Server-Eintrag kein Abo
  return true;
}

/** Abo beim Browser und beim Server löschen */
export async function disable() {
  localStorage.removeItem(STORAGE_KEY);
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe();
  try { await post({ endpoint, unsubscribe: true }); } catch { /* Server räumt abgelaufene Abos selbst auf (410) */ }
}

let timer = 0;
/** Beim Start aufrufen, wenn aktiv: Favoriten-/Sprachänderungen verzögert nachmelden */
export function initSync() {
  if (localStorage.getItem(STORAGE_KEY) !== '1') return;
  const later = () => { clearTimeout(timer); timer = window.setTimeout(() => syncNow().catch(() => {}), SYNC_DELAY_MS); };
  window.addEventListener('bookmarksChanged', later);
  later();   // einmal pro Start: Server-Stand angleichen (z. B. Favoriten per QR importiert)
}
