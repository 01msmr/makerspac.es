// error-overlay.js — Anzeige des Fehler-Monitors für die Entwicklung (nur localhost, darum nachgeladen): Marke unten links, Klick öffnet die Liste

/** @param {{ getLogs(): { t: string, type: string, msg: string }[], clear(): void }} monitor @returns {() => void} Marke neu zeichnen */
export function showErrors(monitor) {
  const badge = document.createElement('div');
  badge.id = 'error-monitor-badge';
  badge.style.cssText = [
    'display:none', 'position:fixed', 'bottom:8px', 'left:8px', 'z-index:99999',
    'background:#c0392b', 'color:#fff', 'padding:4px 10px', 'border-radius:4px',
    'font:12px/20px monospace', 'cursor:pointer', 'opacity:0.85', 'user-select:none'
  ].join(';');
  badge.addEventListener('click', () => togglePanel(monitor, badge));
  const redraw = () => {
    const n = monitor.getLogs().length;
    badge.style.display = n > 0 ? 'block' : 'none';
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
  panel.style.cssText = [
    'position:fixed', 'bottom:36px', 'left:8px', 'z-index:99999',
    'max-width:540px', 'max-height:320px', 'overflow-y:auto',
    'background:#1a1a1a', 'color:#f5f5f5',
    'border:1px solid #c0392b', 'border-radius:4px',
    'padding:8px', 'font:11px/16px monospace'
  ].join(';');

  monitor.getLogs().forEach(e => {
    const row = document.createElement('div');
    row.style.cssText = 'margin-bottom:4px;border-bottom:1px solid #333;padding-bottom:4px';
    const time = document.createElement('span');
    time.style.color = '#888';
    time.textContent = e.t.slice(11, 19) + ' ';
    row.appendChild(time);
    row.appendChild(document.createTextNode(`[${e.type}] ${e.msg}`));
    panel.appendChild(row);
  });

  const clearBtn = document.createElement('button');
  clearBtn.textContent = 'clear all';
  clearBtn.style.cssText = 'background:#c0392b;color:#fff;border:none;padding:2px 8px;cursor:pointer;border-radius:2px;font-size:11px;margin-top:4px';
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
