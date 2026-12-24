// overlay-texts.js — Kurzformen für die Texte im „+“-Fenster (Leaf); zweiter Parameter = Ersatztext, falls die Übersetzung fehlt
import { appContext } from '../shared/app-context.js';

const text = (path, fb) => appContext.i18n?.t(path) ?? fb;

/** lang.json → addMakerspace.<key> (Formular) */
export const t = (key, fb) => text(`addMakerspace.${key}`, fb);
/** lang.json, ganzer Pfad (z. B. filter.style) */
export const ti = text;
/** lang.json → settings.<key>: Reiter-Namen = Einträge in „Mehr zu makerspac.es“ (data-store.js), alle klein */
export const ts = (key, fb) => text(`settings.${key}`, fb);

// Reiter „über“ und „embed“: Bundle „overlay“, overlay-loader.js lädt es vor dem Öffnen
export const embedText = () => appContext.i18n?.get('embedGuide') || {};
export const aboutText = () => appContext.i18n?.get('about') || {};
