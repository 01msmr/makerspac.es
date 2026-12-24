// tests/_sources.js — alle eigenen Browser-Module (js/ samt Unterordnern) für die Wächter: ['js/map.js', 'js/search/search-header.js', …]
import { readdirSync } from 'node:fs';

export const jsFiles = () => readdirSync(new URL('../js/', import.meta.url), { recursive: true }).map(f => `js/${f}`).filter(f => f.endsWith('.js') && !f.includes('/__')).sort();
