// settings-dialogs.js - Dialoge aus dem Einstellungs-Menü: QR-Code (Umzugslink) und „Alle löschen“-Rückfrage (lazy über settings-menu.js)

import { appContext } from '../shared/app-context.js';
import { loadQrCode, ensureCss } from '../overlay/overlay-loader.js';
import { showToast } from '../shared/toast.js';

/** QR-Code + Kopierknopf für den Umzugslink (Farbe, Sprache, Favoriten → anderes Gerät) @param {string} url */
export async function showQrDialog(url) {
  await ensureCss('css/settings.css');
  const { i18n } = appContext;

  const dialog = document.createElement('div');
  dialog.className = 'sync-dialog-overlay';
  dialog.innerHTML = `
    <div class="sync-dialog">
      <h2>${i18n?.get('settings.qrTitle') || 'Übergib Einstellungen und Lesezeichen an ein anderes Gerät'}</h2>
      <div class="sync-section">
        <div class="sync-qr-container" id="qr-settings-code"></div>
      </div>
      <div class="sync-actions">
        <button class="sync-btn sync-btn-primary" id="qr-settings-copy">
          <i class="fas fa-copy"></i> URL kopieren
        </button>
        <button class="sync-btn sync-btn-secondary" id="qr-settings-close">
          ${i18n?.get('sync.close') || 'Schließen'}
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(dialog);

  // Bibliothek erst jetzt laden (Dialog steht schon; der Code erscheint, sobald sie da ist)
  loadQrCode().then(QR => new QR(dialog.querySelector('#qr-settings-code'), {
    text: url,
    width: 200,
    height: 200,
    colorDark: '#000000',
    colorLight: '#ffffff',
    correctLevel: QR.CorrectLevel.M
  })).catch(() => { /* offline: Dialog bleibt ohne QR, die URL lässt sich kopieren */ });

  dialog.querySelector('#qr-settings-close').addEventListener('click', () => dialog.remove());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.remove(); });
  dialog.querySelector('#qr-settings-copy').addEventListener('click', () => {
    navigator.clipboard.writeText(url).then(() => showToast('✓ URL kopiert'));
  });
}

/**
 * Kleine Rückfrage über dem Papierkorb; Klick daneben schließt sie.
 * @param {Element} anchor @param {{ question: string, yes: string, onConfirm: () => void }} o
 */
export function confirmAt(anchor, { question, yes, onConfirm }) {
  document.querySelector('.settings-confirm-tooltip')?.remove();

  const tooltip = document.createElement('div');
  tooltip.className = 'settings-confirm-tooltip';
  tooltip.innerHTML = `<span>${question}</span> <button class="settings-confirm-yes">${yes}</button>`;
  document.body.appendChild(tooltip);

  // Position über dem Icon (wie Microtip)
  const rect = anchor.getBoundingClientRect();
  tooltip.style.setProperty('--at-x', `${rect.left + rect.width / 2}px`);
  tooltip.style.setProperty('--at-y', `${rect.top - 8}px`);
  requestAnimationFrame(() => tooltip.classList.add('show'));

  const dismiss = (e) => {
    if (tooltip.contains(e.target) || e.target === anchor) return;
    close();
  };
  const close = () => {
    tooltip.remove();
    document.removeEventListener('click', dismiss, true);
  };
  tooltip.querySelector('.settings-confirm-yes').addEventListener('click', (e) => {
    e.stopPropagation();
    onConfirm();
    close();
  });
  setTimeout(() => document.addEventListener('click', dismiss, true), 0);
}
