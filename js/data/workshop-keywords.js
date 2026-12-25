// workshop-keywords.js — Stichwörter je Workshop-Typ (Single Source of Truth)
// Genutzt von tools/workshop-crawler.js (Node) und admin/admin-lib.js (Freitext → Typen). Pure, kein DOM.
// Neue Typen: zuerst in workshop-types.js anlegen, dann hier Stichwörter ergänzen.

/** @type {Record<string, string[]>} */
export const WORKSHOP_KEYWORDS = {
  '3d': [
    '3d-drucker', '3d drucker', '3d-druck', '3d druck', '3d printer', '3d printing',
    'fdm drucker', 'fdm-drucker', 'resin drucker', 'sla drucker', 'dlp drucker',
    'filamentdrucker', 'filament drucker', 'additive fertigung',
    'prusa', 'bambulab', 'bambu lab', 'ultimaker', 'creality', 'reprap',
  ],
  'laser': [
    'lasercutter', 'laser cutter', 'lasergravur', 'laser gravur',
    'lasergravierer', 'laser engraver', 'co2-laser', 'co2 laser',
    'laser cutting', 'lasercutting', 'lasersnijder',
    'laserschneider', 'laser schneider', 'laseranlage', 'laser anlage',
    'trotec', 'epilog laser', 'full spectrum',
  ],
  'electronics': [
    'lötstation', 'loetstation', 'löten', 'loeten', 'lötkolben', 'loetkolben',
    'lötplatz', 'loetplatz', 'elektronikwerkstatt', 'elektronik werkstatt',
    'elektroniklabor', 'elektronik labor', 'lötbereich',
    'oszilloskop', 'oszi', 'multimeter', 'pcb fräse', 'platinenfräse',
    'reflow ofen', 'heißluftlötstation', 'elektrowerkstatt', 'soldering', 'solderen',
  ],
  'coding': [
    'programmierworkshop', 'programmier-workshop', 'hackathon',
    'coding workshop', 'software workshop', 'coding space', 'hack space',
    'code & coffee', 'code and coffee', 'linux workshop', 'python workshop',
    'maker education', 'stem workshop',
  ],
  'vr': [
    'vr-brille', 'vr brille', 'virtual reality', 'vr-headset', 'vr headset',
    'vr-raum', 'vr raum', 'oculus', 'meta quest', 'htc vive', 'valve index',
    'augmented reality', 'mixed reality',
  ],
  'music': [
    'musikstudio', 'musik studio', 'recording studio', 'aufnahmestudio',
    'aufnahme studio', 'tonstudio', 'ton studio', 'synthesizer',
    'midi studio', 'musikproduktion', 'musik produktion',
    'proberaum', 'probe raum', 'drum machine', 'modular synth',
  ],
  'wood': [
    'holzwerkstatt', 'holz werkstatt', 'tischkreissäge', 'tischkreissaege',
    'drechselbank', 'oberfräse', 'oberfraese',
    'bandsäge', 'bandsaege', 'holzbearbeitung', 'holzfräse', 'holzfraese',
    'tischfräse', 'kreissäge', 'stichsäge',
    'woodworking', 'carpentry', 'wood shop', 'woodshop',
  ],
  'metal': [
    'schweißen', 'schweissen', 'schweißgerät', 'schweissgeraet',
    'mig/mag', 'mig-schweißen', 'tig-schweißen', 'wig-schweißen',
    'drehbank', 'metallwerkstatt', 'metall werkstatt',
    'plasmaschneider', 'plasma schneider', 'metallbearbeitung',
    'metallfräse', 'metall fräse', 'cnc drehen',
    'drehmaschine', 'metalworking', 'welding',
    'schlosser', 'schmieden', 'schmied',
  ],
  'textile': [
    'nähmaschine', 'naehmaschine', 'nähen', 'naehen', 'stickmaschine',
    'sticken', 'textilwerkstatt', 'textil werkstatt', 'nähwerkstatt',
    'naehwerkstatt', 'webmaschine', 'stricken', 'schneidern',
    'silhouette', 'cricut', 'vinylcutter', 'sewing',
  ],
  'screenprint': [
    'siebdruck', 'siebdruckanlage', 'siebdruck-anlage', 'siebdruck anlage',
    'screen print', 'screenprint', 'siebdruckwerkstatt',
    'risographie', 'riso druck',
  ],
  'cnc': [
    'cnc-fräse', 'cnc fräse', 'cnc-router', 'cnc router',
    'cnc maschine', 'cnc-maschine', 'cnc milling', 'portalfräse',
    'computergesteuertes fräsen', 'cnc gravieren', 'cnc-gravur',
  ],
  'ceramics': [
    'töpferei', 'toepferei', 'töpfern', 'toepfern', 'keramikwerkstatt',
    'brennofen', 'töpferofen', 'töpferscheibe', 'glasur',
    'ceramics', 'pottery', 'kiln', 'keramik werkstatt',
  ],
  'photo': [
    'fotostudio', 'foto studio', 'fotolabor', 'foto labor',
    'dunkelkammer', 'darkroom', 'analoge fotografie',
    'filmentwicklung', 'fotoentwicklung', 'lichtstudio',
    'blitzanlage', 'studiobeleuchtung', 'greenscreen', 'green screen',
    'podcaststudio', 'podcast studio',
  ],
  'bike': [
    'fahrradwerkstatt', 'fahrrad werkstatt', 'fahrrad reparatur',
    'velowerkstatt', 'velo werkstatt', 'fahrrad selbsthilfe',
    'bike repair', 'bicycle repair', 'bike workshop', 'fahrrad selbst reparieren',
  ],
  // Bewusst nur eindeutige Begriffe (Repair-Café/Reparatur-Treff/-Werkstatt), kein bloßes „Reparatur“ (Fahrrad-Reparatur gehört zu 'bike')
  'repair': [
    'repair café', 'repair cafe', 'repair-café', 'repair-cafe', 'repaircafé', 'repaircafe',
    'reparaturcafé', 'reparaturcafe', 'reparatur-café', 'reparatur café', 'reparatur-cafe', 'reparatur cafe',
    'reparaturtreff', 'reparatur-treff', 'reparatur treff', 'repair treff', 'repair-treff',
    'reparaturwerkstatt', 'reparatur-werkstatt', 'reparatur werkstatt', 'repair workshop',
  ],
};

// Weitere Sprachen der Länder auf der Karte (es, ca, it, fr, pl, cs, da, uk). Eindeutige Wendungen statt Einzelwörtern:
// „sede electrónica“ (Behördenportal) oder „posta elettronica“ (E-Mail) sind keine Elektronikwerkstatt.
const MORE_LANGUAGES = {
  '3d': ['impresora 3d', 'impresoras 3d', 'impresión 3d', 'impresion 3d', 'impressora 3d', 'impressores 3d', 'impressió 3d', 'stampante 3d', 'stampanti 3d', 'stampa 3d', 'imprimante 3d', 'imprimantes 3d', 'impression 3d', 'drukarka 3d', 'drukarki 3d', 'drukarek 3d', 'druk 3d', 'druku 3d', '3d tisk', '3d принтер', '3d друк'],
  'laser': ['corte láser', 'corte laser', 'cortadora láser', 'cortadora laser', 'cortadoras láser', 'tall làser', 'talladora làser', 'taglio laser', 'découpe laser', 'decoupe laser', 'découpeuse laser', 'wycinarka laserowa', 'ploter laserowy', 'laserová řezačka', 'laserové řezání', 'laserskærer', 'laserskæring', 'лазерний різак', 'лазерна різка'],
  'cnc': ['fresadora cnc', 'fresa cnc', 'router cnc', 'fresatrice cnc', 'fraiseuse cnc', 'fraiseuse numérique', 'frezarka cnc', 'ploter cnc', 'cnc fréza', 'cnc frézka', 'cnc fræser', 'чпу', 'чпк'],
  'electronics': ['taller de electrónica', 'laboratorio de electrónica', 'banco de electrónica', 'soldador de estaño', 'osciloscopio', 'laboratorio di elettronica', 'saldatore a stagno', 'stazione saldante', 'oscilloscopio', 'atelier électronique', "atelier d'électronique", 'atelier d’électronique', 'fer à souder', 'oscilloscope', 'station de soudage', 'lutownica', 'lutowanie', 'oscyloskop', 'pracownia elektroniczna', 'pracownia elektroniki', 'pájecí stanice', 'páječka', 'elektrodílna', 'loddestation', 'loddekolbe', 'паяльна станція', 'паяльник', 'осцилограф'],
  'coding': ['taller de programación', 'curso de programación', 'corso di programmazione', 'corso di coding', 'atelier de programmation', 'warsztaty programowania', 'nauka programowania', 'kurz programování', 'coderdojo'],
  'vr': ['realidad virtual', 'realitat virtual', 'gafas vr', 'realtà virtuale', 'visore vr', 'réalité virtuelle', 'casque vr', 'wirtualna rzeczywistość', 'wirtualnej rzeczywistości', 'gogle vr', 'virtuální realit', 'віртуальна реальність'],
  'music': ['estudio de grabación', 'studio di registrazione', 'sala prove', 'sala de ensayo', "studio d'enregistrement", 'studio d’enregistrement', 'studio nagrań', 'nahrávací studio', 'øvelokale', 'lydstudie'],
  'wood': ['carpintería', 'carpinteria', 'taller de madera', 'sierra de cinta', 'falegnameria', 'lavorazione del legno', 'sega a nastro', 'menuiserie', 'travail du bois', 'scie à ruban', 'stolarnia', 'stolarska', 'stolarski', 'obróbka drewna', 'fusteria', 'truhlárna', 'truhlářsk', 'træværksted', 'snedkerværksted', 'drejebænk', 'столярна', 'столярка', 'деревообробк'],
  'metal': ['taller de metal', 'herrería', 'soldadura mig', 'soldadura tig', 'saldatura mig', 'saldatura tig', 'lavorazione dei metalli', 'lavorazione del metallo', 'métallerie', 'travail du métal', 'soudure mig', 'soudure tig', 'spawarka', 'spawalnia', 'obróbka metalu', 'kovodílna', 'svařování', 'metalværksted', 'svejsning', 'зварювання', 'слюсарн'],
  'textile': ['máquina de coser', 'máquinas de coser', 'maquina de coser', 'taller de costura', 'màquina de cosir', 'màquines de cosir', 'macchina da cucire', 'macchine da cucire', 'sartoria', 'machine à coudre', 'machines à coudre', 'atelier couture', 'maszyna do szycia', 'maszyny do szycia', 'szwalnia', 'šicí stroj', 'šicí dílna', 'symaskine', 'syværksted', 'швейна машин', 'швейні машин'],
  'screenprint': ['serigrafía', 'serigrafia', 'sérigraphie', 'sitodruk', 'sítotisk', 'silketryk', 'serigrafi værksted', 'шовкодрук', 'шовкографі'],
  'ceramics': ['taller de cerámica', 'horno de cerámica', 'alfarería', 'torno alfarero', 'laboratorio di ceramica', 'forno per ceramica', 'atelier céramique', 'atelier de céramique', 'tour de potier', 'pracownia ceramiczna', 'piec ceramiczny', 'koło garncarskie', 'keramická dílna', 'hrnčířský kruh', 'lerværksted', 'drejeskive', 'гончарн'],
  'photo': ['cuarto oscuro', 'laboratorio fotográfico', 'estudio fotográfico', 'camera oscura', 'studio fotografico', 'chambre noire', 'labo photo', 'studio photo', 'ciemnia', 'studio fotograficzne', 'fotokomora', 'mørkekammer', 'фотостудія'],
  'bike': ['taller de bicicletas', 'taller de bicis', 'reparación de bicicletas', 'ciclofficina', 'ciclofficine', 'atelier vélo', 'réparation de vélos', 'warsztat rowerowy', 'naprawa rowerów', 'cyklodílna', 'cykelværksted', 'веломайстерн'],
  'repair': ['café de reparación', 'café reparación', 'caffè delle riparazioni', 'café de réparation', 'kawiarenka naprawcza', 'opravárna', 'reparationscafé', 'reparationscafe', 'restart party'],
};
for (const [type, more] of Object.entries(MORE_LANGUAGES)) WORKSHOP_KEYWORDS[type].push(...more);

/**
 * Erkennt Workshop-Typen in einem Freitext (Teilstring-Treffer, Groß-/Kleinschreibung egal).
 * @param {string} text
 * @returns {string[]} Typen in der Reihenfolge von WORKSHOP_KEYWORDS
 */
export function detectTypes(text) {
  const lower = String(text).toLowerCase();
  return Object.keys(WORKSHOP_KEYWORDS).filter(type => WORKSHOP_KEYWORDS[type].some(kw => lower.includes(kw)));
}

/**
 * Bewusst KEIN „fablab": Ein FabLab hat typischerweise digitale Fertigung (Laser, 3D-Druck, CNC), aber das ist nicht garantiert —
 * ohne genannte Geräte wird nichts abgeleitet (der „Website scannen"-Knopf liest die konkreten Geräte aus).
 * Lockere Stichwörter NUR für bewusst eingefügten Text (Admin-Freitext), z. B. Überschriften wie
 * „HOLZ • METALL • ELEKTRONIK • FABLAB • FAHRRAD". Nicht fürs Crawlen fremder Websites verwenden (zu viele Fehlalarme).
 * @type {Record<string, string[]>}
 */
export const WORKSHOP_LOOSE_KEYWORDS = {
  '3d':          ['3d'],
  'laser':       ['laser'],
  'cnc':         ['cnc', 'fräse', 'fraese', 'carvera', 'makera'],
  'electronics': ['elektronik', 'electronics', 'esp8266', 'esp32', 'arduino', 'raspberry pi', 'mikrocontroller', 'microcontroller', 'ws2812', 'led-strip', 'led strip', 'sensor', 'platine'],
  'wood':        ['holz', 'wood'],
  'metal':       ['metall', 'metal', 'carvera'], // Carvera = Desktop-CNC, fräst u. a. Aluminium (Annahme, bitte prüfen)
  'bike':        ['fahrrad', 'bike', 'velo'],
  'textile':     ['textil', 'nähen', 'naehen'],
  'screenprint': ['siebdruck'],
  'ceramics':    ['keramik', 'töpfer', 'toepfer'],
  'repair':      ['repair', 'reparatur', 'reparier'],
};

/**
 * Lockere GANZE Wörter (nicht Teil eines längeren Worts) — für kurze Begriffe wie „Code", die als Teilstring zu viele
 * Fehlalarme gäben („Unicode", „Barcode"). Nur für eingefügten Text im Admin.
 * @type {Record<string, string[]>}
 */
export const WORKSHOP_LOOSE_WORDS = {
  'coding': ['code', 'coding', 'programmieren', 'programmierung', 'software', 'github', 'gitlab', 'python', 'javascript'],
};

const wordRe = kw => new RegExp(`(?<![\\p{L}\\p{N}])${kw}(?![\\p{L}\\p{N}])`, 'iu');

/** Wie detectTypes, zusätzlich mit lockeren Stichwörtern und ganzen Wörtern (nur für eingefügten Text). */
export function detectTypesLoose(text) {
  const lower = String(text).toLowerCase();
  const strict = new Set(detectTypes(text));
  const loose = Object.keys(WORKSHOP_LOOSE_KEYWORDS).filter(t => WORKSHOP_LOOSE_KEYWORDS[t].some(kw => lower.includes(kw)));
  const words = Object.keys(WORKSHOP_LOOSE_WORDS).filter(t => WORKSHOP_LOOSE_WORDS[t].some(kw => wordRe(kw).test(String(text))));
  return Object.keys(WORKSHOP_KEYWORDS).filter(t => strict.has(t) || loose.includes(t) || words.includes(t));
}
