// error-overlay.js — Anzeige des Fehler-Monitors für die Entwicklung (nur localhost, darum nachgeladen): Marke unten links, Klick öffnet die Liste

/** @param {{ getLogs(): { t: string, type: string, msg: string }[], clear(): void }} monitor @param {(href: string) => Promise<unknown>} ensureCss @returns {() => void} Marke neu zeichnen */
export function showErrors(monitor, ensureCss) {
  ensureCss('css/error-overlay.css');
  const badge = document.createElement('div');
  badge.id = 'error-monitor-badge';
  badge.addEventListener('click', () => togglePanel(monitor, badge));
  const redraw = () => {
    const n = monitor.getLogs().length;
    badge.hidden = n === 0;
    badge.textContent = `⚠ ${n} error${n !== 1 ? 's' : ''}`;
  };
  const add = () => { document.body.appendChild(badge); redraw(); };
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
  return redraw;
}

function togglePanel(monitor, badge) {
  const existing = document.getElementById('error-monitor-panel');
  if (existing) { existing.remove(); return; }

  const panel = document.createElement('div');
  panel.id = 'error-monitor-panel';

  monitor.getLogs().forEach(e => {
    const row = document.createElement('div');
    row.className = 'error-row';
    const time = document.createElement('span');
    time.className = 'error-time';
    time.textContent = e.t.slice(11, 19) + ' ';
    row.appendChild(time);
    row.appendChild(document.createTextNode(`[${e.type}] ${e.msg}`));
    panel.appendChild(row);
  });

  const clearBtn = document.createElement('button');
  clearBtn.textContent = 'clear all';
  clearBtn.className = 'error-clear';
  clearBtn.addEventListener('click', () => { monitor.clear(); panel.remove(); });
  panel.appendChild(clearBtn);

  document.body.appendChild(panel);

  const outside = (e) => {
    if (!panel.contains(e.target) && e.target !== badge) {
      panel.remove();
      document.removeEventListener('pointerdown', outside);
    }
  };
  setTimeout(() => document.addEventListener('pointerdown', outside), 0);
}
