// @ts-check
// toast.js — kurzer Info-Toast unter dem Logo (gelb/schwarz, Microtip-Optik)
// Leaf-Modul ohne Abhängigkeiten. Genutzt für Kopier-Bestätigungen und Info-Meldungen.

const TOAST_CLASS = 'settings-hash-toast';
const HIDE_AFTER_MS = 3000;
const FADE_MS = 300;
const INSTANT_CLASS = 'settings-hash-toast--instant';   // Folge-Toast: Übergänge aus

/** Mittiger, bleibender Toast (z. B. „Veraltet“) — eigene Instanz, damit ein kurzer Toast ihn nicht überschreibt */
let centerToast = null;

/** Kurzen Toast sofort wegnehmen (z. B. wenn sich das Einstellungs-Menü darunter öffnet) */
export function hideToast() {
  document.querySelector(`.${TOAST_CLASS}:not(.${TOAST_CLASS}--center)`)?.remove();
}

/**
 * Zeigt einen Toast. Standard: unter dem Logo, linksbündig, blendet nach 3 s aus; ein laufender Toast wird wiederverwendet.
 * Optionen: `quiet` (zurückhaltend statt gelb, für Nebensachen), `center` (mittig auf der Seite), `sticky` (kein Ausblenden), `action` (Knopf, invertiert, optional mit führendem Symbol `icon`),
 * `ms` (Dauer), `above` (statt unter dem Logo: über dem obersten dieser Elemente, z. B. den Leisten unten am Handy).
 * @param {string} html feste, eigene Texte (kein Nutzerinhalt)
 * @param {{ quiet?: boolean, center?: boolean, sticky?: boolean, ms?: number, above?: (Element|null|undefined)[], action?: { label: string, icon?: string, onClick: () => void } }} [opts]
 */
export function showToast(html, opts = {}) {
  const { center = false, sticky = false, quiet = false, action = null, ms = HIDE_AFTER_MS, above = null } = opts;
  /** @type {(HTMLElement & { _hideTimer?: ReturnType<typeof setTimeout>, _removeTimer?: ReturnType<typeof setTimeout> })|null} */
  let toast = center ? (centerToast?.isConnected ? centerToast : null) : document.querySelector(`.${TOAST_CLASS}:not(.${TOAST_CLASS}--center)`);
  if (toast) {
    clearTimeout(toast._hideTimer);
    clearTimeout(toast._removeTimer);   // läuft gerade das Ausblenden: das Entfernen darf den wiederverwendeten Toast nicht treffen
    if (toast.classList.contains('show') || toast.classList.contains('zoom-out')) {
      // Folge-Toast gleicher Art während der vorige noch zu sehen ist (oder ausblendet): sofort ohne Animation austauschen
      toast.classList.add(INSTANT_CLASS);
      toast.classList.remove('zoom-out');
      toast.classList.add('show');
      requestAnimationFrame(() => toast.classList.remove(INSTANT_CLASS));
    } else {
      toast.classList.remove('show', 'zoom-out');
    }
  } else {
    toast = document.createElement('div');
    toast.className = TOAST_CLASS + (center ? ` ${TOAST_CLASS}--center` : '');
    document.body.appendChild(toast);
    if (center) centerToast = toast;
  }

  toast.classList[quiet ? 'add' : 'remove'](`${TOAST_CLASS}--quiet`);   // der Toast wird wiederverwendet

  const logo = center ? null : document.querySelector('.title-bar .title');
  if (logo) {
    const rect = logo.getBoundingClientRect();
    toast.style.setProperty('--at-x', `${rect.left}px`);
    toast.style.setProperty('--at-y', `${rect.bottom + 8}px`);
    toast.classList.add(`${TOAST_CLASS}--anchored`);
  }

  toast.innerHTML = html;
  if (action) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'settings-confirm-yes';
    if (action.icon) btn.innerHTML = `<i class="${action.icon}" aria-hidden="true"></i> ${action.label}`;   // feste Texte/Klassen, kein Nutzerinhalt
    else btn.textContent = action.label;
    btn.addEventListener('click', action.onClick);
    toast.appendChild(btn);
    toast.classList.add(`${TOAST_CLASS}--active`);   // Knopf muss klickbar sein (sonst pointer-events: none)
  }
  const bars = above?.map(el => el?.getBoundingClientRect()).filter(r => r?.height);
  if (bars?.length) {
    toast.style.setProperty('--at-x', `${(document.documentElement.clientWidth - toast.offsetWidth) / 2}px`);   // mittig: links bleibt Platz für „zurück“
    toast.style.setProperty('--at-y', `${Math.min(...bars.map(r => r.top)) - toast.offsetHeight - 8}px`);
  }
  requestAnimationFrame(() => toast.classList.add('show'));

  if (sticky) return;
  toast._hideTimer = setTimeout(() => {
    toast.classList.remove('show');
    toast.classList.add('zoom-out');
    toast._removeTimer = setTimeout(() => toast.remove(), FADE_MS);
  }, ms);
}
