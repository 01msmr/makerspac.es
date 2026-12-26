// @ts-check
// close-button.js — DER Schließen-Knopf (rotes ×, beim Überfahren roter Kreis): eine Definition für alle Fenster, Aussehen = css/close-button.css. Leaf-Modul,
// nur die nachgeladenen Fenster importieren es (nicht in den Start ziehen: das teilte das Startpaket in ein weiteres Skript).

/** @param {string} label gesprochener Name @param {string} cls Platz und Größe im jeweiligen Fenster; `is-corner` = in der Ecke oben rechts */
export const closeButtonHtml = (label, cls) => `<button type="button" class="close-btn ${cls}" aria-label="${label}" data-aria="close"><i class="fas fa-xmark"></i></button>`;
