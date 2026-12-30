// same-spot.js — Einträge auf demselben Pin (gleiche Koordinaten auf ~1 m). Anzeige: EIN Popup für alle; „teilt Räume“ nur, wenn im Admin angehakt.

export const spotKey = space => (typeof space?.loc?.lat === 'number' ? `${space.loc.lat.toFixed(5)},${space.loc.long.toFixed(5)}` : null);

/** Alle Einträge auf dem Pin von `space` (er selbst dabei), alphabetisch @param {any} space @param {Iterable<any>} all */
export function spaceAndMates(space, all) {
  const key = spotKey(space);
  const mates = key ? [...all].filter(other => other.ID !== space.ID && spotKey(other) === key) : [];
  return [space, ...mates].sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

/** Angehakt genügt auf einer Seite: die Verbindung gilt in beide Richtungen @param {any} a @param {any} b */
export const sharesRooms = (a, b) => !!(a.sharesWith?.includes(b.ID) || b.sharesWith?.includes(a.ID));

/** Ein Pin steht für alle Einträge an seinem Punkt @param {any} marker @returns {number[]} */
export const idsOf = marker => marker.locationIds ?? [marker.locationId];

/** Wessen Status zeigt der Pin: offen, sobald einer offen ist @param {any[]} spaces */
export const statusSpace = spaces => spaces.find(s => s.isOpen === true) ?? spaces.find(s => s.isOpen === false) ?? spaces.find(s => s.spaceapi?.endpoint) ?? spaces[0];
