// @ts-check
// address-fields.js — Ort, PLZ und Straße im Formular: Vorschläge beim Tippen, und die Felder ergänzen sich gegenseitig (Daten: address-lookup.js)

import { citiesLike, citiesOfPostcode, countryCode, postcodesLike, postcodesOfCity, postcodesOfStreet, streetsLike } from './address-lookup.js';
import { debounce } from '../shared/debounce.js';

/** Vorschlagsliste unter einem Eingabefeld (Maus, ↓/↑, Enter) */
class SuggestionList {
  /** @param {HTMLInputElement} input */
  constructor(input) {
    this.el = document.createElement('div');
    this.el.className = 'addspace-street-dropdown';
    this.el.hidden = true;
    this.active = -1;
    this.onSelect = _value => {};
    input.parentElement.classList.add('has-suggestions');
    input.parentElement.appendChild(this.el);
    input.addEventListener('keydown', e => this.onKey(e));
    input.addEventListener('blur', () => setTimeout(() => this.hide(), 150));   // erst nach einem Klick auf einen Vorschlag
  }

  hide() { this.el.hidden = true; }

  /** @param {string[]} values @param {(value: string) => void} onSelect */
  show(values, onSelect) {
    this.active = -1;
    this.onSelect = onSelect;
    this.el.replaceChildren(...values.map(value => {
      const item = document.createElement('div');
      item.className = 'addspace-street-item';
      item.textContent = value;
      item.addEventListener('mousedown', e => { e.preventDefault(); this.select(value); });
      return item;
    }));
    this.el.hidden = !values.length;
  }

  select(value) {
    this.onSelect(value);
    this.hide();
  }

  onKey(e) {
    if (this.el.hidden) return;
    const items = [...this.el.children];
    if (e.key === 'Enter' && this.active >= 0) { e.preventDefault(); return this.select(items[this.active].textContent); }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    this.active = e.key === 'ArrowDown' ? Math.min(this.active + 1, items.length - 1) : Math.max(this.active - 1, -1);
    items.forEach((el, i) => el.classList.toggle('is-active', i === this.active));
    items[this.active]?.scrollIntoView({ block: 'nearest' });
  }
}

/** @param {HTMLFormElement} form */
export function initAddressFields(form) {
  const field = name => /** @type {HTMLInputElement} */ (form.elements[name]);
  const city = field('city'), plz = field('plz'), street = field('street_name'), number = field('street_number');
  const cityList = new SuggestionList(city), plzList = new SuggestionList(plz), streetList = new SuggestionList(street);

  const value = input => input.value.trim();
  const country = () => countryCode(field('country').value);
  /** @returns {[number, number] | null} */
  const pin = () => {
    const lat = parseFloat(field('lat').value), lon = parseFloat(field('long').value);
    return isNaN(lat) || isNaN(lon) ? null : [lat, lon];
  };
  const clear = (input, list) => { input.value = ''; list?.hide(); };

  // ── PLZ aus dem Ort ──
  let cityPostcodes = [];   // alle PLZ des eingetragenen Orts, zur Auswahl im PLZ-Feld

  async function loadCityPostcodes() {
    const name = value(city);
    cityPostcodes = name ? await postcodesOfCity(name, country()) : [];
    if (!value(plz) && cityPostcodes.length === 1) { plz.value = cityPostcodes[0]; plzList.hide(); }
  }
  const showPostcodes = codes => plzList.show(codes, code => { plz.value = code; fillCity(); street.focus(); });
  const offerCityPostcodes = () => { if (!value(plz) && cityPostcodes.length > 1) showPostcodes(cityPostcodes); };

  // ── Ort aus der PLZ, PLZ aus der Straße: nur leere, eindeutige Felder ergänzen ──
  async function fillCity() {
    if (!value(plz) || value(city)) return;
    const names = await citiesOfPostcode(value(plz), country());
    if (!value(city) && names.length === 1) city.value = names[0];
  }
  async function fillPostcode() {
    if (!value(city) || !value(street) || value(plz)) return;
    const codes = await postcodesOfStreet({ street: value(street), number: value(number), city: value(city), country: country() });
    if (value(plz) || !codes.length) return;
    if (codes.length === 1) { plz.value = codes[0]; plzList.hide(); }
    else plzList.show(codes, code => { plz.value = code; });
  }

  // ── Ort ──
  async function selectCity(name) {
    city.value = name;
    await loadCityPostcodes();
    if (value(plz) || cityPostcodes.length < 2) return;
    offerCityPostcodes();
    plz.focus();
  }
  const suggestCities = debounce(async query => {
    cityList.show(await citiesLike(query, { country: country(), pin: pin() }), selectCity);
    loadCityPostcodes();
  }, 300);
  city.addEventListener('input', () => {
    if (value(plz)) { clear(plz, plzList); cityPostcodes = []; }
    clear(street, streetList);
    clear(number);
    suggestCities.cancel();
    if (value(city).length >= 2) return suggestCities(value(city));
    cityList.hide();
    loadCityPostcodes();
  });
  city.addEventListener('blur', () => loadCityPostcodes().then(offerCityPostcodes));

  // ── PLZ ──
  const suggestPostcodes = debounce(async digits => showPostcodes(await postcodesLike(digits, country())), 300);
  const fillCitySoon = debounce(fillCity, 500);
  plz.addEventListener('input', () => {
    clear(city, cityList);
    clear(street, streetList);
    clear(number);
    plzList.hide();
    suggestPostcodes.cancel();
    fillCitySoon();
    const digits = value(plz);
    if (digits.length < 2) return;
    const known = cityPostcodes.filter(code => code.startsWith(digits));   // schon geladen → keine Anfrage
    if (known.length) showPostcodes(known); else suggestPostcodes(digits);
  });
  plz.addEventListener('focus', offerCityPostcodes);
  plz.addEventListener('blur', () => { suggestPostcodes.cancel(); fillCitySoon.cancel(); fillCity(); });

  // ── Straße und Hausnummer ──
  const suggestStreets = debounce(async query => {
    if (!value(city) && !value(plz)) return streetList.hide();
    const streets = await streetsLike(query, { city: value(city), postcode: value(plz), country: country(), pin: pin() });
    streetList.show(streets, name => { street.value = name; fillPostcode(); number.focus(); });
  }, 300);
  street.addEventListener('input', () => {
    suggestStreets.cancel();
    if (value(street)) suggestStreets(value(street)); else streetList.hide();
  });
  const fillPostcodeSoon = debounce(fillPostcode, 500);
  number.addEventListener('input', () => fillPostcodeSoon());
  number.addEventListener('blur', () => { fillPostcodeSoon.cancel(); fillPostcode(); });
}
