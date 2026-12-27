// @ts-check
// pin-reveal.js — Pin angeklickt: seinen Eintrag in der Liste markieren und herholen (Leaf, lazy aus marker-manager.js).
// Liegt der Pin außerhalb eines angeklickten Kreises („9 in Hamburg“), fällt die Einschränkung weg, sonst fehlte der Eintrag.

/** @param {any} app appContext, hineingereicht: ein eigener Import zerlegte das Startpaket @param {number} id */
export function reveal(app, id) {
  const search = app.searchHeader, circle = search?.searchFilter?.circle;
  if (circle && !circle.has(id)) search.restoreCircle(null);
  const list = document.getElementById('suggestions-dropdown');
  list?.querySelector('.listing-item.active')?.classList.remove('active');
  const item = list?.querySelector(`.listing-item[data-location-id="${id}"]`);
  item?.classList.add('active');
  item?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
