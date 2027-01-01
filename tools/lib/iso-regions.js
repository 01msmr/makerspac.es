// tools/lib/iso-regions.js — die erste Regionen-Ebene nach ISO 3166-2, so wie Unicode CLDR sie führt: gültige Codes, was worin liegt, abgelöste Codes.
// Nichts Eigenes: was hier nicht eindeutig zuzuordnen ist, bekommt keine Region.
export const CLDR_RELEASE = '48';
const BASE = `https://raw.githubusercontent.com/unicode-org/cldr/release-${CLDR_RELEASE}/common`;

/** @param {string} file Pfad unter common/ */
export async function cldr(file) {
  const res = await fetch(`${BASE}/${file}`);
  if (!res.ok) throw new Error(`CLDR ${file}: HTTP ${res.status}`);
  return res.text();
}

/** „ad02~8“ → ad02 … ad08 */
const expand = token => {
  const [from, to] = token.split('~');
  if (!to) return [from];
  return Array.from({ length: to.charCodeAt(0) - from.at(-1).charCodeAt(0) + 1 }, (_, i) => from.slice(0, -1) + String.fromCharCode(from.at(-1).charCodeAt(0) + i));
};

/**
 * Liefert zu einem Code (auch tiefer liegend oder abgelöst) den gültigen Code der ersten Ebene, sonst null.
 * @param {{ validity: string, containment: string, metadata: string }} xml
 */
export function topLevel({ validity, containment, metadata }) {
  const regular = new Set(validity.match(/idStatus='regular'>([\s\S]*?)<\/id>/)[1].trim().split(/\s+/).flatMap(expand));
  const parent = new Map(), top = new Set();
  for (const [, type, contains] of containment.matchAll(/<subgroup type="(\w+)" contains="([^"]+)"/g))
    for (const child of contains.split(' ')) { if (type.length === 2 && type === type.toUpperCase()) top.add(child); else parent.set(child, type); }
  const replaced = new Map([...metadata.matchAll(/<subdivisionAlias type="(\w+)" replacement="(\w+)"/g)].map(([, from, to]) => [from, to]));   // nur eindeutige Ablösungen
  /** @param {string} iso z. B. „PL-DS“ @returns {string | null} z. B. „PL-02“ */
  return iso => {
    let code = iso.replace('-', '').toLowerCase();
    code = replaced.get(code) ?? code;
    while (parent.has(code)) code = parent.get(code);
    return top.has(code) && regular.has(code) ? `${code.slice(0, 2)}-${code.slice(2)}`.toUpperCase() : null;
  };
}

export const loadTopLevel = async () => topLevel({
  validity: await cldr('validity/subdivision.xml'), containment: await cldr('supplemental/subdivisions.xml'), metadata: await cldr('supplemental/supplementalMetadata.xml'),
});
