// overlay-texts.js — Kurzformen für die Texte im „+“-Fenster (Leaf)
import { appContext, tr } from '../shared/app-context.js';

/** lang.json → addMakerspace.<key> (Formular) */
export const t = (key) => tr(`addMakerspace.${key}`);
/** lang.json, ganzer Pfad (z. B. filter.style) */
export const ti = tr;
/** lang.json → settings.<key>: Reiter-Namen = Einträge in „Mehr zu makerspac.es“ (data-store.js), alle klein */
export const ts = (key) => tr(`settings.${key}`);

// Reiter „über“ und „embed“: Bundle „overlay“, overlay-loader.js lädt es vor dem Öffnen
export const embedText = () => appContext.i18n?.get('embedGuide') || {};
export const aboutText = () => appContext.i18n?.get('about') || {};
