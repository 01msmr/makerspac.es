// tests/_limits.js — Größen-Grenzen sind Ziele mit Luft: bis TOLERANCE darüber meldet der Test nur einen Hinweis, erst danach schlägt er an.
import assert from 'node:assert/strict';

export const TOLERANCE = 0.05;

/** @param {number} value @param {number} target @param {string} label */
export function within(value, target, label) {
  assert.ok(value <= target * (1 + TOLERANCE), `${label}: ${Math.round(value)} > ${target} + ${TOLERANCE * 100} %`);
  if (value > target) console.warn(`Hinweis: ${label} liegt mit ${Math.round(value)} über dem Ziel ${target} (noch in der Toleranz)`);
}
