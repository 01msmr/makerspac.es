// embed-overlay.js — Unified overlay: Add Space + Embed guide

import { WEEKDAY_NAMES } from './date-utils.js';
import AppConfig from './config.js';
import { appContext } from './app-context.js';
import { changesText, renderChanges } from './changes-panel.js';
import { fetchEnrichment, searchSpaces, initLocationMap, initStreetAutocomplete, handleSubmit, WORKSHOPS } from './add-space-form.js';

const COUNTRIES    = ['Germany', 'Austria', 'Switzerland', 'Netherlands', 'Belgium', 'Denmark', 'Ukraine', 'other'];
const STYLES       = ['for all', 'for youth', 'for students', 'commercial'];
const WEEKDAYS     = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// i18n shorthands
const t  = (key, fb) => window.i18n?.t(`addMakerspace.${key}`) ?? fb;  // addMakerspace namespace
const ti = (key, fb) => window.i18n?.t(key) ?? fb;                      // full key path
const ts = (key, fb) => window.i18n?.t(`settings.${key}`) ?? fb;         // settings namespace: Reiter-Namen = Einträge in „Mehr zu makerspac.es“ (data-store.js), alle klein

// ─── About content (7 languages) ──────────────────────────────────────────────
const ABOUT = {
  de: {
    lead: `makerspac.es ist die interaktive Karte aller Makerspaces, FabLabs und Hackerspaces in Europa – mit Öffnungsstatus, vorhandenen Werkstätten und dem Link zum Event-Kalender des jeweiligen Ortes.<br>Favorisiere Deine Lieblingsorte, um Benachrichtigungen zu deren nächsten regelmäßigen Treffen zu erhalten – aktivierbar in den Einstellungen.`,
    featH: `Was kann die Karte?`, feat: [
      `<b>In der Nähe suchen:</b> Rechtsklick (am Handy: langes Tippen) auf die Karte zeigt alle Spaces im Umkreis von 10 bis 65 km – auch mit den Pfeiltasten einstellbar.`,
      `<b>Filtern:</b> nach Werkstatt-Typ, Land, Status und Wochentag.`,
      `<b>Heute:</b> Du siehst sofort, welche Spaces heute ein Treffen haben – mit Uhrzeit.`,
      `<b>Mitmachen:</b> Fehlt ein Ort oder stimmt etwas nicht? Trag ihn ein („space hinzufügen“) oder korrigiere ihn („space bearbeiten“).`,
    ],
    makerH: `Was ist ein Makerspace?`, makerP: `Ein Makerspace ist eine offene Werkstatt, in der Menschen gemeinsam an Projekten arbeiten, Ideen verwirklichen und voneinander lernen. Typische Ausstattung: 3D-Drucker, Lasercutter, CNC-Fräsen, Elektronikwerkzeug, Nähmaschinen. Oft als Verein organisiert und der Öffentlichkeit zugänglich.`,
    fablabH: `Was ist ein FabLab?`, fablabP: `FabLab (Fabrication Laboratory) ist ein Konzept von MIT-Professor Neil Gershenfeld für offene Labore mit standardisierter Ausstattung. Offizielle FabLabs sind Mitglieder im weltweiten FabLab-Netzwerk und verpflichten sich zur Offenheit und zum Wissensaustausch.`,
    hackH: `Was ist ein Hackerspace?`, hackP: `Hackerspaces sind community-betriebene Räume für Technikbegeisterte, Programmierer und Kreative. „Hacker" meint konstruktiven Umgang mit Technik – nicht Kriminalität. Typische Themen: Elektronik, Open Source, 3D-Druck, digitale Kunst.`,
    diffH: `Was ist der Unterschied?`, diffP: `Die Begriffe überschneiden sich erheblich. In der Praxis sind alle drei Varianten desselben Gedankens: offener Raum, gemeinschaftliches Wissen, selbst machen.`,
    cta: `Alle Spaces auf der Karte →`,
  },
  en: {
    lead: `makerspac.es is the interactive map of all makerspaces, FabLabs and hackerspaces in Europe – with opening status, available workshops and a link to each place's event calendar.<br>Favourite your places to get notified about their next regular meetings – switch it on in Settings.`,
    featH: `What can the map do?`, feat: [
      `<b>Search nearby:</b> right-click (on a phone: long press) on the map to see all spaces within 10 to 65 km – adjustable with the arrow keys, too.`,
      `<b>Filter:</b> by workshop type, country, status and weekday.`,
      `<b>Today:</b> see at a glance which spaces have a meeting today – with the time.`,
      `<b>Contribute:</b> a place missing or something wrong? Add it (“add space”) or correct it (“edit space”).`,
    ],
    makerH: `What is a Makerspace?`, makerP: `A makerspace is an open workshop where people collaborate on projects, bring ideas to life and learn from each other. Typical equipment: 3D printers, laser cutters, CNC routers, electronics tools, sewing machines. Often run as non-profits and open to the public.`,
    fablabH: `What is a FabLab?`, fablabP: `FabLab (Fabrication Laboratory) is a concept by MIT professor Neil Gershenfeld for open labs with standardised equipment. Official FabLabs are members of the global FabLab network and commit to openness and knowledge sharing.`,
    hackH: `What is a Hackerspace?`, hackP: `Hackerspaces are community-run spaces for technology enthusiasts, programmers and creatives. "Hacker" means constructive engagement with technology – not crime. Typical topics: electronics, open source, 3D printing, digital art.`,
    diffH: `What is the difference?`, diffP: `The terms overlap considerably. In practice all three are variations of the same idea: open space, shared knowledge, do-it-yourself.`,
    cta: `Find all spaces on the map →`,
  },
  fr: {
    lead: `makerspac.es est la carte interactive de tous les makerspaces, FabLabs et hackerspaces en Europe – avec le statut d'ouverture, les ateliers disponibles et le lien vers l'agenda des événements de chaque lieu.<br>Mets tes lieux préférés en favoris pour être notifié de leurs prochaines réunions régulières – à activer dans les réglages.`,
    featH: `Que peut faire la carte ?`, feat: [
      `<b>Chercher à proximité :</b> clic droit (sur mobile : appui long) sur la carte pour voir tous les espaces dans un rayon de 10 à 65 km – réglable aussi avec les flèches du clavier.`,
      `<b>Filtrer :</b> par type d'atelier, pays, statut et jour de la semaine.`,
      `<b>Aujourd'hui :</b> voyez d'un coup d'œil quels espaces ont une réunion aujourd'hui – avec l'heure.`,
      `<b>Participer :</b> un lieu manque ou une info est fausse ? Ajoutez-le (« ajouter un space ») ou corrigez-le (« modifier un space »).`,
    ],
    makerH: `Qu'est-ce qu'un Makerspace ?`, makerP: `Un makerspace est un atelier ouvert où les gens travaillent ensemble sur des projets et apprennent les uns des autres. Équipement typique : imprimantes 3D, découpeuses laser, fraiseuses CNC, outils électroniques, machines à coudre.`,
    fablabH: `Qu'est-ce qu'un FabLab ?`, fablabP: `FabLab (Fabrication Laboratory) est un concept du professeur Neil Gershenfeld du MIT. Les FabLabs officiels sont membres du réseau mondial et s'engagent à l'ouverture et au partage des connaissances.`,
    hackH: `Qu'est-ce qu'un Hackerspace ?`, hackP: `Les hackerspaces sont des espaces communautaires pour passionnés de technologie, programmeurs et créatifs. « Hacker » désigne un rapport constructif avec la technologie. Sujets typiques : électronique, logiciel libre, impression 3D.`,
    diffH: `Quelle est la différence ?`, diffP: `Les termes se recoupent considérablement. En pratique, les trois concepts sont des variations de la même idée : espace ouvert, savoir partagé, faire soi-même.`,
    cta: `Trouver tous les espaces sur la carte →`,
  },
  nl: {
    lead: `makerspac.es is de interactieve kaart van alle makerspaces, FabLabs en hackerspaces in Europa – met openingsstatus, beschikbare werkplaatsen en een link naar de evenementenkalender van de betreffende plek.<br>Zet je favoriete plekken in je favorieten om meldingen te krijgen over hun volgende reguliere bijeenkomsten – in te schakelen bij Instellingen.`,
    featH: `Wat kan de kaart?`, feat: [
      `<b>In de buurt zoeken:</b> rechtsklik (op de telefoon: lang indrukken) op de kaart toont alle spaces binnen 10 tot 65 km – ook instelbaar met de pijltoetsen.`,
      `<b>Filteren:</b> op type werkplaats, land, status en weekdag.`,
      `<b>Vandaag:</b> zie direct welke spaces vandaag een bijeenkomst hebben – met tijd.`,
      `<b>Meedoen:</b> ontbreekt een plek of klopt er iets niet? Voeg hem toe (“space toevoegen”) of corrigeer hem (“space bewerken”).`,
    ],
    makerH: `Wat is een Makerspace?`, makerP: `Een makerspace is een open werkplaats waar mensen samenwerken aan projecten en van elkaar leren. Typisch uitrusting: 3D-printers, lasersnijders, CNC-freesmachines, elektronicatools, naaimachines.`,
    fablabH: `Wat is een FabLab?`, fablabP: `FabLab (Fabrication Laboratory) is een concept van MIT-professor Neil Gershenfeld. Officiële FabLabs zijn lid van het wereldwijde FabLab-netwerk en zetten zich in voor openheid.`,
    hackH: `Wat is een Hackerspace?`, hackP: `Hackerspaces zijn gemeenschapsgeleide ruimtes voor techneuten, programmeurs en creatieven. "Hacker" betekent constructief omgaan met technologie. Typisch: elektronica, open source, 3D-printen.`,
    diffH: `Wat is het verschil?`, diffP: `De termen overlappen aanzienlijk. In de praktijk zijn alle drie concepten variaties van hetzelfde idee: open ruimte, gedeelde kennis, zelf doen.`,
    cta: `Alle spaces op de kaart vinden →`,
  },
  it: {
    lead: `makerspac.es è la mappa interattiva di tutti i makerspace, FabLab e hackerspace in Europa – con stato di apertura, laboratori disponibili e link al calendario eventi di ogni luogo.<br>Salva i tuoi luoghi del cuore tra i preferiti per ricevere notifiche sui loro prossimi incontri regolari – da attivare nelle impostazioni.`,
    featH: `Cosa può fare la mappa?`, feat: [
      `<b>Cercare nei dintorni:</b> clic destro (su telefono: pressione prolungata) sulla mappa mostra tutti gli spazi entro 10–65 km – regolabile anche con i tasti freccia.`,
      `<b>Filtrare:</b> per tipo di laboratorio, paese, stato e giorno della settimana.`,
      `<b>Oggi:</b> vedi subito quali spazi hanno un incontro oggi – con l'orario.`,
      `<b>Partecipare:</b> manca un luogo o qualcosa non torna? Aggiungilo («aggiungi space») o correggilo («modifica space»).`,
    ],
    makerH: `Cos'è un Makerspace?`, makerP: `Un makerspace è un'officina aperta dove le persone lavorano insieme su progetti e imparano le une dalle altre. Attrezzatura tipica: stampanti 3D, tagliatrici laser, fresatrici CNC, strumenti elettronici, macchine da cucire.`,
    fablabH: `Cos'è un FabLab?`, fablabP: `FabLab (Fabrication Laboratory) è un concetto del professor Neil Gershenfeld del MIT. I FabLab ufficiali sono membri della rete mondiale FabLab e si impegnano all'apertura e alla condivisione della conoscenza.`,
    hackH: `Cos'è un Hackerspace?`, hackP: `Gli hackerspace sono spazi comunitari per appassionati di tecnologia, programmatori e creativi. "Hacker" indica un approccio costruttivo alla tecnologia. Temi tipici: elettronica, open source, stampa 3D.`,
    diffH: `Qual è la differenza?`, diffP: `I termini si sovrappongono notevolmente. In pratica tutti e tre sono variazioni della stessa idea: spazio aperto, conoscenza condivisa, fare da sé.`,
    cta: `Trova tutti gli spazi sulla mappa →`,
  },
  da: {
    lead: `makerspac.es er det interaktive kort over alle makerspaces, FabLabs og hackerspaces i Europa – med åbningsstatus, tilgængelige værksteder og link til stedets begivenhedskalender.<br>Gem dine yndlingssteder som favoritter for at få besked om deres næste faste møder – slås til i indstillingerne.`,
    featH: `Hvad kan kortet?`, feat: [
      `<b>Søg i nærheden:</b> højreklik (på mobil: langt tryk) på kortet viser alle spaces inden for 10 til 65 km – kan også justeres med piletasterne.`,
      `<b>Filtrér:</b> efter værkstedstype, land, status og ugedag.`,
      `<b>I dag:</b> se med det samme, hvilke spaces har møde i dag – med klokkeslæt.`,
      `<b>Vær med:</b> mangler et sted, eller er noget forkert? Tilføj det (“tilføj space”) eller ret det (“rediger space”).`,
    ],
    makerH: `Hvad er et Makerspace?`, makerP: `Et makerspace er et åbent værksted, hvor mennesker samarbejder om projekter og lærer af hinanden. Typisk udstyr: 3D-printere, lasersnittere, CNC-fræsere, elektronikværktøj, symaskiner.`,
    fablabH: `Hvad er et FabLab?`, fablabP: `FabLab (Fabrication Laboratory) er et koncept af MIT-professor Neil Gershenfeld. Officielle FabLabs er medlemmer af det globale FabLab-netværk og forpligter sig til åbenhed.`,
    hackH: `Hvad er et Hackerspace?`, hackP: `Hackerspaces er fællesskabsdrevne rum for teknologiinteresserede, programmører og kreative. "Hacker" betyder konstruktiv omgang med teknologi. Typiske emner: elektronik, open source, 3D-print.`,
    diffH: `Hvad er forskellen?`, diffP: `Begreberne overlapper i høj grad. I praksis er alle tre variationer af den samme idé: åbent rum, delt viden, gør-det-selv.`,
    cta: `Find alle spaces på kortet →`,
  },
  uk: {
    lead: `makerspac.es — інтерактивна карта всіх makerspace, FabLab та hackerspace в Європі — зі статусом відкрито/закрито, наявними майстернями та посиланням на календар подій кожного місця.<br>Додавайте улюблені місця в закладки, щоб отримувати сповіщення про їхні найближчі регулярні зустрічі — вмикається в налаштуваннях.`,
    featH: `Що вміє карта?`, feat: [
      `<b>Пошук поруч:</b> клік правою кнопкою (на телефоні — довге натискання) на карті показує всі spaces у радіусі від 10 до 65 км — налаштовується й стрілками на клавіатурі.`,
      `<b>Фільтри:</b> за типом майстерні, країною, статусом і днем тижня.`,
      `<b>Сьогодні:</b> одразу видно, у яких spaces сьогодні зустріч — із часом.`,
      `<b>Долучайтеся:</b> бракує місця чи щось не так? Додайте його («додати space») або виправте («редагувати space»).`,
    ],
    makerH: `Що таке Makerspace?`, makerP: `Makerspace — відкрита майстерня, де люди спільно працюють над проектами та навчаються одне від одного. Типове обладнання: 3D-принтери, лазерні різаки, фрезери з ЧПУ, інструменти для електроніки, швейні машини.`,
    fablabH: `Що таке FabLab?`, fablabP: `FabLab (Fabrication Laboratory) — концепція MIT-профессора Ніла Ґершенфелда. Офіційні FabLab є членами глобальної мережі та зобов'язуються до відкритості та обміну знаннями.`,
    hackH: `Що таке Hackerspace?`, hackP: `Hackerspaceи — простори, якими керує спільнота, для ентузіастів технологій, програмістів та творчих людей. «Хакер» означає конструктивний підхід до технологій. Теми: електроніка, відкрите ПЗ, 3D-друк.`,
    diffH: `У чому різниця?`, diffP: `Поняття значно перетинаються. На практиці всі три концепції — варіації однієї ідеї: відкритий простір, спільні знання, зроби сам.`,
    cta: `Знайти всі простори на карті →`,
  },
};

// ─── Embed-Reiter: Texte (7 Sprachen; Snippets/Code bleiben unübersetzt) ─────────────────────────────────────────
const EMBED = {
  de: {
    lead: `Zeige auf Deiner Webseite Deine <b>Position</b>, den <b>Status</b> Deines Makerspace (offen/geschlossen) und verbinde Dich mit <b>befreundeten Spaces</b>.`,
    previewH: `1. Live-Vorschau`,
    m440: `a) 440 px — ohne Minikarte`,
    m640: `b) 640 px — mit Minikarte`,
    iframeH: `2. Einbinden per iframe <em>(empfohlen)</em>`,
    iframeP: `Kopiere eines der folgenden Snippets und füge es auf Deiner Website dort ein, wo die Karte erscheinen soll.`,
    paramH: `c) Parameter`,
    thParam: `Parameter`,
    thDesc: `Beschreibung`,
    thEx: `Beispiel`,
    required: `Pflicht`,
    optional: `optional`,
    idDesc: `Die ID Deines Makerspace (fahre im Pin-Popup mit der Maus über den Link).`,
    friendsDesc: `IDs befreundeter Makerspaces, durch Komma getrennt.`,
    divH: `3. Einbinden per div &amp; JavaScript`,
    divP: `Lade die Karte direkt in ein div, um das Aussehen selbst zu bestimmen.`,
    faqH: `4. FAQ`,
    q1: `Wie finde ich meine ID?`,
    a1: `Suche Deinen Makerspace und klicke auf den Pin. Fahre im Popup mit der Maus über den farbigen Link.`,
    q2: `Was sind die Freunde?`,
    a2: `IDs befreundeter Makerspaces. Beispiel: <code>&amp;friends=x,y,z</code>`,
    q3: `Was passiert, wenn mein Space geschlossen ist?`,
    a3: `Wenn Du die SpaceAPI nutzt, wird der Pin rot und die Seitenleiste zeigt „geschlossen“.`,
    copy: `kopieren`,
    copied: `kopiert!`,
  },
  en: {
    lead: `Show your <b>position</b>, your makerspace-<b>status</b> (open/closed) and connect with <b>friendly spaces of yours</b> – on your website.`,
    previewH: `1. Live Preview`,
    m440: `a) 440 px — without minimap`,
    m640: `b) 640 px — with minimap`,
    iframeH: `2. Embed by iframe <em>(recommended)</em>`,
    iframeP: `Copy one of the following snippets and insert it on your website where you want the map to appear.`,
    paramH: `c) Parameters`,
    thParam: `parameter`,
    thDesc: `description`,
    thEx: `example`,
    required: `required`,
    optional: `optional`,
    idDesc: `The ID of your makerspace (hover the link in the marker popup).`,
    friendsDesc: `IDs of friendly makerspaces, comma-separated.`,
    divH: `3. Embed by div &amp; JavaScript`,
    divP: `Load the map directly into a div to control the styling yourself.`,
    faqH: `4. FAQ`,
    q1: `How do I find my ID?`,
    a1: `Search for your makerspace and click on the pin. Hover the coloured link in the popup.`,
    q2: `What are those friends?`,
    a2: `IDs of friendly makerspaces. Example: <code>&amp;friends=x,y,z</code>`,
    q3: `What happens when my space is closed?`,
    a3: `When you use the SpaceAPI, the marker turns red and the sidebar displays "closed."`,
    copy: `copy`,
    copied: `copied!`,
  },
  fr: {
    lead: `Montre sur ton site ta <b>position</b>, le <b>statut</b> de ton makerspace (ouvert/fermé) et connecte-toi avec des <b>espaces amis</b>.`,
    previewH: `1. Aperçu en direct`,
    m440: `a) 440 px — sans minicarte`,
    m640: `b) 640 px — avec minicarte`,
    iframeH: `2. Intégrer par iframe <em>(recommandé)</em>`,
    iframeP: `Copie l'un des extraits suivants et colle-le sur ton site à l'endroit où la carte doit apparaître.`,
    paramH: `c) Paramètres`,
    thParam: `paramètre`,
    thDesc: `description`,
    thEx: `exemple`,
    required: `obligatoire`,
    optional: `facultatif`,
    idDesc: `L'ID de ton makerspace (survole le lien dans la fenêtre du pin).`,
    friendsDesc: `IDs des makerspaces amis, séparés par des virgules.`,
    divH: `3. Intégrer par div &amp; JavaScript`,
    divP: `Charge la carte directement dans un div pour gérer toi-même la mise en forme.`,
    faqH: `4. FAQ`,
    q1: `Comment trouver mon ID ?`,
    a1: `Cherche ton makerspace et clique sur le pin. Survole le lien coloré dans la fenêtre.`,
    q2: `Que sont ces amis ?`,
    a2: `IDs des makerspaces amis. Exemple : <code>&amp;friends=x,y,z</code>`,
    q3: `Que se passe-t-il quand mon space est fermé ?`,
    a3: `Avec la SpaceAPI, le pin devient rouge et la barre latérale affiche « fermé ».`,
    copy: `copier`,
    copied: `copié !`,
  },
  nl: {
    lead: `Toon op je website je <b>positie</b>, de <b>status</b> van je makerspace (open/gesloten) en verbind met <b>bevriende spaces</b>.`,
    previewH: `1. Live voorbeeld`,
    m440: `a) 440 px — zonder minikaart`,
    m640: `b) 640 px — met minikaart`,
    iframeH: `2. Insluiten via iframe <em>(aanbevolen)</em>`,
    iframeP: `Kopieer een van de volgende snippets en plak die op je website op de plek waar de kaart moet verschijnen.`,
    paramH: `c) Parameters`,
    thParam: `parameter`,
    thDesc: `beschrijving`,
    thEx: `voorbeeld`,
    required: `verplicht`,
    optional: `optioneel`,
    idDesc: `De ID van je makerspace (beweeg in de pin-popup over de link).`,
    friendsDesc: `ID's van bevriende makerspaces, gescheiden door komma's.`,
    divH: `3. Insluiten via div &amp; JavaScript`,
    divP: `Laad de kaart rechtstreeks in een div om de opmaak zelf te bepalen.`,
    faqH: `4. FAQ`,
    q1: `Hoe vind ik mijn ID?`,
    a1: `Zoek je makerspace en klik op de pin. Beweeg in de popup over de gekleurde link.`,
    q2: `Wat zijn die vrienden?`,
    a2: `ID's van bevriende makerspaces. Voorbeeld: <code>&amp;friends=x,y,z</code>`,
    q3: `Wat gebeurt er als mijn space gesloten is?`,
    a3: `Met de SpaceAPI wordt de pin rood en toont de zijbalk „gesloten”.`,
    copy: `kopiëren`,
    copied: `gekopieerd!`,
  },
  it: {
    lead: `Mostra sul tuo sito la tua <b>posizione</b>, lo <b>stato</b> del tuo makerspace (aperto/chiuso) e collegati con <b>spazi amici</b>.`,
    previewH: `1. Anteprima dal vivo`,
    m440: `a) 440 px — senza minimappa`,
    m640: `b) 640 px — con minimappa`,
    iframeH: `2. Incorporare con iframe <em>(consigliato)</em>`,
    iframeP: `Copia uno dei seguenti snippet e incollalo sul tuo sito dove vuoi che appaia la mappa.`,
    paramH: `c) Parametri`,
    thParam: `parametro`,
    thDesc: `descrizione`,
    thEx: `esempio`,
    required: `obbligatorio`,
    optional: `facoltativo`,
    idDesc: `L'ID del tuo makerspace (passa il mouse sul link nel popup del pin).`,
    friendsDesc: `ID dei makerspace amici, separati da virgola.`,
    divH: `3. Incorporare con div &amp; JavaScript`,
    divP: `Carica la mappa direttamente in un div per gestire tu lo stile.`,
    faqH: `4. FAQ`,
    q1: `Come trovo il mio ID?`,
    a1: `Cerca il tuo makerspace e clicca sul pin. Passa il mouse sul link colorato nel popup.`,
    q2: `Cosa sono questi amici?`,
    a2: `ID dei makerspace amici. Esempio: <code>&amp;friends=x,y,z</code>`,
    q3: `Cosa succede quando il mio space è chiuso?`,
    a3: `Con la SpaceAPI il pin diventa rosso e la barra laterale mostra «chiuso».`,
    copy: `copia`,
    copied: `copiato!`,
  },
  da: {
    lead: `Vis på din hjemmeside din <b>position</b>, dit makerspaces <b>status</b> (åben/lukket) og forbind dig med <b>venlige spaces</b>.`,
    previewH: `1. Live-forhåndsvisning`,
    m440: `a) 440 px — uden minikort`,
    m640: `b) 640 px — med minikort`,
    iframeH: `2. Indlejr med iframe <em>(anbefalet)</em>`,
    iframeP: `Kopiér et af følgende uddrag og indsæt det på din hjemmeside, hvor kortet skal vises.`,
    paramH: `c) Parametre`,
    thParam: `parameter`,
    thDesc: `beskrivelse`,
    thEx: `eksempel`,
    required: `påkrævet`,
    optional: `valgfri`,
    idDesc: `ID'et på dit makerspace (hold musen over linket i pin-popup'en).`,
    friendsDesc: `ID'er på venlige makerspaces, adskilt med komma.`,
    divH: `3. Indlejr med div &amp; JavaScript`,
    divP: `Indlæs kortet direkte i en div for selv at styre udseendet.`,
    faqH: `4. FAQ`,
    q1: `Hvordan finder jeg mit ID?`,
    a1: `Søg efter dit makerspace og klik på pinnen. Hold musen over det farvede link i popup'en.`,
    q2: `Hvad er de venner?`,
    a2: `ID'er på venlige makerspaces. Eksempel: <code>&amp;friends=x,y,z</code>`,
    q3: `Hvad sker der, når mit space er lukket?`,
    a3: `Bruger du SpaceAPI, bliver pinnen rød, og sidebjælken viser „lukket“.`,
    copy: `kopiér`,
    copied: `kopieret!`,
  },
  uk: {
    lead: `Покажіть на своєму сайті свою <b>позицію</b>, <b>статус</b> свого makerspace (відкрито/закрито) і з'єднайтеся з <b>дружніми spaces</b>.`,
    previewH: `1. Попередній перегляд`,
    m440: `a) 440 px — без мінікарти`,
    m640: `b) 640 px — з мінікартою`,
    iframeH: `2. Вбудувати через iframe <em>(рекомендовано)</em>`,
    iframeP: `Скопіюйте один із фрагментів нижче й вставте його на свій сайт там, де має з'явитися карта.`,
    paramH: `c) Параметри`,
    thParam: `параметр`,
    thDesc: `опис`,
    thEx: `приклад`,
    required: `обов'язково`,
    optional: `необов'язково`,
    idDesc: `ID вашого makerspace (наведіть курсор на посилання у спливному вікні піна).`,
    friendsDesc: `ID дружніх makerspace через кому.`,
    divH: `3. Вбудувати через div &amp; JavaScript`,
    divP: `Завантажте карту прямо в div, щоб самостійно керувати виглядом.`,
    faqH: `4. FAQ`,
    q1: `Як знайти мій ID?`,
    a1: `Знайдіть свій makerspace і натисніть на пін. Наведіть курсор на кольорове посилання у спливному вікні.`,
    q2: `Що таке «друзі»?`,
    a2: `ID дружніх makerspace. Приклад: <code>&amp;friends=x,y,z</code>`,
    q3: `Що буде, коли мій space закритий?`,
    a3: `З SpaceAPI пін стає червоним, а бічна панель показує «закрито».`,
    copy: `копіювати`,
    copied: `скопійовано!`,
  },
};

const embedText = () => EMBED[window.i18n?.currentLang] || EMBED.en;

function aboutPanel() {
  const lang = window.i18n?.currentLang || 'en';
  const a = ABOUT[lang] || ABOUT.en;
  return `
    <div class="embed-tab-panel" data-tab="about" hidden>
      <p class="embed-tab-intro">${a.lead}</p>
      <h3 class="embed-h3">${a.featH}</h3>
      <ul class="about-features">${a.feat.map(f => `<li>${f}</li>`).join('')}</ul>
      <h3 class="embed-h3">${a.makerH}</h3><p>${a.makerP}</p>
      <h3 class="embed-h3">${a.fablabH}</h3><p>${a.fablabP}</p>
      <h3 class="embed-h3">${a.hackH}</h3><p>${a.hackP}</p>
      <h3 class="embed-h3">${a.diffH}</h3><p>${a.diffP}</p>
      <p style="margin-top:24px;"><a href="/" class="embed-cta-link">${a.cta}</a></p>
    </div>`;
}

function embedPanel() {
  const e = embedText();
  return `
        <div class="embed-tab-panel" data-tab="embed" hidden>
          <p class="embed-tab-intro">${e.lead}</p>
          <h3 class="embed-h3">${e.previewH}</h3>

          <h4 class="embed-h4">${e.m440}</h4>
          <div class="embed-preview embed-preview-440">
            <iframe src="embed.html?id=1&friends=73,187,45,67&noscroll=1" width="100%" height="100%" frameborder="0" loading="lazy"></iframe>
          </div>

          <h4 class="embed-h4">${e.m640}</h4>
          <div class="embed-preview embed-preview-640">
            <iframe src="embed.html?id=1&friends=2,45,67&noscroll=1&minimap" width="100%" height="100%" frameborder="0" loading="lazy"></iframe>
          </div>

          <h3 class="embed-h3">${e.iframeH}</h3>
          <p>${e.iframeP}</p>

          <h4 class="embed-h4">${e.m440}</h4>
          <div class="embed-code-block">
            <pre class="embed-snippet">${AppConfig.escapeHtml(snippet440)}</pre>
            <button class="embed-copy-btn">${e.copy}</button>
          </div>

          <h4 class="embed-h4">${e.m640}</h4>
          <div class="embed-code-block">
            <pre class="embed-snippet">${AppConfig.escapeHtml(snippet640)}</pre>
            <button class="embed-copy-btn">${e.copy}</button>
          </div>

          <h4 class="embed-h4">${e.paramH}</h4>
          <table class="embed-param-table">
            <thead><tr><th>${e.thParam}</th><th>${e.thDesc}</th><th>${e.thEx}</th></tr></thead>
            <tbody>
              <tr>
                <td><code>id</code> <span class="embed-pill embed-pill-required">${e.required}</span></td>
                <td>${e.idDesc}</td>
                <td><code>id=1</code></td>
              </tr>
              <tr>
                <td><code>friends</code> <span class="embed-pill">${e.optional}</span></td>
                <td>${e.friendsDesc}</td>
                <td><code>friends=12,34,56</code></td>
              </tr>
            </tbody>
          </table>

          <h3 class="embed-h3">${e.divH}</h3>
          <p>${e.divP}</p>
          <div class="embed-code-block">
            <pre class="embed-snippet">${AppConfig.escapeHtml(snippetDiv)}</pre>
            <button class="embed-copy-btn">${e.copy}</button>
          </div>

          <h3 class="embed-h3">${e.faqH}</h3>
          <p><strong>${e.q1}</strong><br>
            ${e.a1}</p>
          <p><strong>${e.q2}</strong><br>
            ${e.a2}</p>
          <p><strong>${e.q3}</strong><br>
            ${e.a3}</p>
        </div><!-- /embed panel -->`;
}

/**
 * Space aus dem Reiter „news“ auf der Karte öffnen: Overlay zu, Space wie bei einem Listen-Klick wählen und das Popup öffnen.
 * Auf Touch öffnet handleItemClick das Popup selbst; am Desktop (Hover-Popups) nicht → hier ergänzt und „sticky“ gesetzt.
 */
function openSpaceOnMap(location) {
  _closeEmbed();
  appContext.searchHeader?.handleItemClick(location);
  const marker = appContext.markerById.get(location.ID);
  if (!marker) return;
  const open = () => {
    if (!marker.isPopupOpen()) { marker._openedByItemClick = true; marker.openPopup(); }
    window.mapUtils?.setStickyPopup?.(marker);
  };
  setTimeout(() => {
    const clusters = window.clusterGroup;
    if (marker._map || marker._icon || !clusters?.zoomToShowLayer) open();
    else clusters.zoomToShowLayer(marker, open);   // Marker steckt in einem Cluster → erst aufdecken
  }, 500);
}

export function openOverlayTab(tab, { editId = null } = {}) {
  const existing = document.querySelector('.embed-overlay');
  if (existing && editId == null) {
    existing.querySelector(`.embed-tab[data-tab="${tab}"]`)?.click();
    return;
  }
  if (existing) _closeEmbed();   // neu aufbauen, damit der Space frisch vorbelegt wird
  showOverlay(tab, { editId });
}

// Der Klick auf "+" liegt in overlay-loader.js (lädt dieses Modul erst bei Bedarf); Escape gilt ab dem Laden.
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') _closeEmbed();
});

function _closeEmbed() {
  const backdrop = document.querySelector('.embed-backdrop');
  if (backdrop) {
    backdrop.classList.remove('show');
    backdrop.classList.add('fade-out');
    setTimeout(() => backdrop.remove(), 300);
  }
  document.querySelector('.embed-overlay')?.remove();
  document.body.style.overflow = '';
}

// ─── HTML helpers ─────────────────────────────────────────────────────────────

function opt(values, selected = '') {
  return values.map(v => {
    const [val, label] = Array.isArray(v) ? v : [v, v];
    return `<option value="${val}"${val === selected ? ' selected' : ''}>${label}</option>`;
  }).join('');
}

// ─── Embed snippets ────────────────────────────────────────────────────────────

const snippet440 =
`<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2"
  width="100%"
  height="440px"
  frameborder="0">
</iframe>`;

const snippet640 =
`<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2&minimap"
  width="100%"
  height="640px"
  frameborder="0">
</iframe>`;

const snippetDiv =
`<!-- CSS in the <head> -->
<link rel="stylesheet" href="https://makerspac.es/embed.css">

<!-- div at the desired location -->
<div id="map-container" style="position:relative; height:440px;">
  <div id="map"></div>
  <div id="loading" class="loading">📍 loading...</div>
</div>

<!-- scripts at the end of <body> -->
<script src="https://makerspac.es/libs/leaflet/leaflet.js"></script>
<script src="https://makerspac.es/embed.js"></script>`;

// ─── Overlay ───────────────────────────────────────────────────────────────────

function showOverlay(initialTab = 'addspace', { editId = null } = {}) {
  if (document.querySelector('.embed-overlay')) return;

  const backdrop = document.createElement('div');
  backdrop.className = 'map-backdrop embed-backdrop';
  backdrop.style.zIndex = '99999';
  document.body.appendChild(backdrop);
  requestAnimationFrame(() => backdrop.classList.add('show'));

  const overlay = document.createElement('div');
  overlay.className = 'embed-overlay';
  overlay.innerHTML = `
    <div class="embed-modal">
      <div class="embed-modal-header">
        <div class="embed-modal-header-text">
          <h2>${ts('moreTitle', 'more on makerspac.es')}</h2>
          <div class="embed-tabs">
            <!-- Fünf feste Reiter; auf dem Handy nur Icons, nur der aktive zeigt sein Wort (CSS). aria-label/title für die reinen Icons. -->
            <button class="embed-tab active" data-tab="addspace" aria-label="${ts('moreAdd', 'add space')}" title="${ts('moreAdd', 'add space')}"><i class="fas fa-square-plus"></i> <span class="tab-label-full">${ts('moreAdd', 'add space')}</span><span class="tab-label-short">add</span></button>
            <button class="embed-tab" data-tab="editspace" aria-label="${ts('moreEdit', 'edit space')}" title="${ts('moreEdit', 'edit space')}"><i class="fas fa-pen-to-square"></i> <span class="tab-label-full">${ts('moreEdit', 'edit space')}</span><span class="tab-label-short">edit</span></button>
            <button class="embed-tab" data-tab="embed" aria-label="${ts('moreEmbed', 'embed')}" title="${ts('moreEmbed', 'embed')}"><i class="fas fa-code"></i> <span class="tab-label-full">${ts('moreEmbed', 'embed')}</span><span class="tab-label-short">embed</span></button>
            <button class="embed-tab" data-tab="about" aria-label="${ts('moreAbout', 'about')}" title="${ts('moreAbout', 'about')}"><i class="fas fa-circle-info"></i> <span class="tab-label-full">${ts('moreAbout', 'about')}</span><span class="tab-label-short">about</span></button>
            <button class="embed-tab" data-tab="changes" aria-label="${changesText(window.i18n?.currentLang).tab}" title="${changesText(window.i18n?.currentLang).tab}"><i class="fas fa-newspaper"></i> <span class="tab-label-full">${changesText(window.i18n?.currentLang).tab}</span><span class="tab-label-short">${changesText(window.i18n?.currentLang).tab}</span></button>
          </div>
        </div>
        <button class="embed-close-btn" aria-label="Close"><i class="fas fa-times"></i></button>
      </div>
      <hr class="embed-modal-divider">
      <div class="embed-modal-scroll">
        <!-- ── Tab: Add Space ── -->
        <div class="embed-tab-panel" data-tab="addspace">
          <p class="embed-tab-intro addspace-intro">${t('tabIntro', 'Submit your makerspace to the map. A maintainer will review and publish it.')}</p>
          <!-- Top area: silver background -->
          <div class="addspace-top-area">
            <!-- Search (edit mode only) -->
            <div class="addspace-lookup" hidden>
              <div class="addspace-lookup-field">
                <input type="text" class="addspace-input addspace-lookup-input"
                       placeholder="${t('lookupPlaceholder', 'Name or ID')}"
                       autocomplete="off" spellcheck="false">
                <div class="addspace-lookup-results" hidden></div>
              </div>
            </div>

          </div><!-- /addspace-top-area -->
          <hr class="addspace-lookup-divider">

          <form class="addspace-form" novalidate>
            <!-- Honeypot: bots fill this, humans don't -->
            <input name="hp_url" autocomplete="off" tabindex="-1" aria-hidden="true"
                   style="position:absolute;left:-9999px;opacity:0;height:0;pointer-events:none">

            <h3 class="embed-h3">${t('sectionSpaceInfo', 'Space info')}</h3>

            <label class="addspace-label">${t('labelName', 'Name')} <span class="embed-pill embed-pill-required">${t('required', 'required')}</span></label>
            <input type="text" name="name" class="addspace-input" required placeholder="${t('namePlaceholder', 'Your Makerspace Name')}">

            <label class="addspace-label">${ti('filter.style', 'Style')} <span class="embed-pill embed-pill-required">${t('required', 'required')}</span></label>
            <select name="style" class="addspace-input">${opt([
              ['for all',      ti('style.forAll',      'for all')],
              ['for youth',    ti('style.forYouth',    'for youth')],
              ['for students', ti('style.forStudents', 'for students')],
              ['commercial',   ti('style.commercial',  'commercial')],
            ])}</select>

            <label class="addspace-label">${t('labelWebsite', 'Website')} <span class="embed-pill embed-pill-required">${t('required', 'required')}</span></label>
            <input type="url" name="url" class="addspace-input" required placeholder="https://">

            <label class="addspace-label">${t('labelLinkText', 'Link display text')} <span class="embed-pill embed-pill-required">${t('required', 'required')}</span></label>
            <input type="text" name="url_text" class="addspace-input" required>

            <h3 class="embed-h3">${t('sectionLocation', 'Location')}</h3>

            <div class="addspace-row">
              <div>
                <label class="addspace-label">${t('labelLatitude', 'Latitude')} <span class="embed-pill embed-pill-required">${t('required', 'required')}</span></label>
                <input type="text" name="lat" class="addspace-input" required>
              </div>
              <div>
                <label class="addspace-label">${t('labelLongitude', 'Longitude')} <span class="embed-pill embed-pill-required">${t('required', 'required')}</span></label>
                <input type="text" name="long" class="addspace-input" required>
              </div>
            </div>
            <div class="addspace-map-preview"></div>

            <div class="addspace-row">
              <div>
                <label class="addspace-label">${ti('filter.country', 'Country')} <span class="embed-pill embed-pill-required">${t('required', 'required')}</span></label>
                <select name="country" class="addspace-input">${opt([
                  ['Germany',     ti('countries.Germany',     'Germany')],
                  ['Austria',     ti('countries.Austria',     'Austria')],
                  ['Switzerland', ti('countries.Switzerland', 'Switzerland')],
                  ['Netherlands', ti('countries.Netherlands', 'Netherlands')],
                  ['Belgium',     ti('countries.Belgium',     'Belgium')],
                  ['Denmark',     ti('countries.Denmark',     'Denmark')],
                  ['Ukraine',     ti('countries.Ukraine',     'Ukraine')],
                  ['other',       t('countryOther',           'other')],
                ])}</select>
              </div>
              <div>
                <label class="addspace-label">${t('labelCity', 'City')} <span class="embed-pill embed-pill-required">${t('required', 'required')}</span></label>
                <input type="text" name="city" class="addspace-input" required autocomplete="off">
              </div>
              <div class="addspace-col-narrow">
                <label class="addspace-label">${t('labelPostalCode', 'Postal code')} <span class="embed-pill embed-pill-required">${t('required', 'required')}</span></label>
                <input type="text" name="plz" class="addspace-input" required autocomplete="off">
              </div>
            </div>

            <div class="addspace-row">
              <div class="addspace-street-wrap">
                <label class="addspace-label">${t('labelStreet', 'Street')} <span class="embed-pill embed-pill-required">${t('required', 'required')}</span></label>
                <input type="text" name="street_name" class="addspace-input" required autocomplete="off">
              </div>
              <div class="addspace-col-narrow">
                <label class="addspace-label">${t('labelStreetNo', 'Street no.')} <span class="embed-pill embed-pill-required">${t('required', 'required')}</span></label>
                <input type="text" name="street_number" class="addspace-input" required autocomplete="off">
              </div>
              <div>
                <label class="addspace-label">${t('labelAddressAddition', 'Address addition')}</label>
                <input type="text" name="street_ext" class="addspace-input" autocomplete="off">
              </div>
            </div>

            <h3 class="embed-h3">${ti('filter.workshops', 'Workshops')} <span class="embed-pill">${t('optional', 'optional')}</span></h3>
            <p class="addspace-enrich-warning" hidden>${t('workshopLoadError', '⚠ Workshop data could not be loaded — please check all workshops that apply manually.')}</p>
            <div class="addspace-checkboxes">
              ${WORKSHOPS.map(([label, key]) => `
                <label class="addspace-checkbox-label">
                  <input type="checkbox" name="workshop" value="${label}"> ${ti(`workshops.${key}`, label)}
                </label>`).join('')}
            </div>

            <h3 class="embed-h3">${t('sectionMeeting', 'Regular meeting')} <span class="embed-pill">${t('optional', 'optional')}</span></h3>
            <div class="addspace-row">
              <div>
                <label class="addspace-label">${t('labelWeekday', 'Weekday')}</label>
                <select name="weekly_weekday" class="addspace-input">
                  <option value="">${t('weekdayNone', '— none —')}</option>
                  ${opt([
                    ['Monday',    t('weekdayMonday',    'Monday')],
                    ['Tuesday',   t('weekdayTuesday',   'Tuesday')],
                    ['Wednesday', t('weekdayWednesday', 'Wednesday')],
                    ['Thursday',  t('weekdayThursday',  'Thursday')],
                    ['Friday',    t('weekdayFriday',    'Friday')],
                    ['Saturday',  t('weekdaySaturday',  'Saturday')],
                    ['Sunday',    t('weekdaySunday',    'Sunday')],
                  ])}
                </select>
              </div>
              <div>
                <label class="addspace-label">${t('labelTime', 'Time')}</label>
                <input type="text" name="weekly_time" class="addspace-input">
              </div>
            </div>

            <h3 class="embed-h3">${t('sectionOnline', 'Online presence')} <span class="embed-pill">${t('optional', 'optional')}</span></h3>

            <label class="addspace-label">${t('labelSpaceAPI', 'SpaceAPI Endpoint')}</label>
            <input type="url" name="spaceapi" class="addspace-input" placeholder="https://">

            <label class="addspace-label">${t('labelEventsUrl', 'Event calendar URL')}</label>
            <input type="url" name="events_url" class="addspace-input" placeholder="https://">

            <div class="addspace-submit-row">
              <button type="submit" class="addspace-submit-btn">${t('submitBtn', 'Submit to maintainers')}</button>
              <span class="addspace-status"></span>
            </div>
          </form>
        </div><!-- /addspace panel -->

        <!-- ── Tab: Embed guide ── -->
        ${embedPanel()}

        ${aboutPanel()}

        <!-- ── Tab: new (letzte Änderungen, nach Monaten) ── -->
        <div class="embed-tab-panel" data-tab="changes" hidden>
          <p class="embed-tab-intro">${changesText(window.i18n?.currentLang).intro}</p>
          <div class="changes-list"></div>
        </div>

      </div><!-- /.embed-modal-scroll -->
    </div>`;

  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';

  const loadTime = Date.now();
  const header   = overlay.querySelector('.embed-modal-header');
  const scrollEl = overlay.querySelector('.embed-modal-scroll');

  // Block keydown events from reaching main-site document handlers.
  // capture=true: fires before search-header's document listener regardless of focus position.
  const _overlayKeyHandler = (e) => {
    if (!overlay.isConnected) { document.removeEventListener('keydown', _overlayKeyHandler, true); return; }
    // When focus is inside a form field, only intercept Escape + Tab so the field's
    // own keydown handlers (e.g. street autocomplete arrow keys) still fire.
    const inField = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
    if (!inField || e.key === 'Escape' || e.key === 'Tab') e.stopImmediatePropagation();
    if (e.key === 'Escape') { close(); return; }
    if (e.key === 'Tab') {
      const focusable = [...overlay.querySelectorAll(
        'a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])'
      )].filter(el => el.offsetParent !== null);
      if (!focusable.length) { e.preventDefault(); return; }
      const atEdge = e.shiftKey ? document.activeElement === focusable[0] : document.activeElement === focusable.at(-1);
      if (atEdge || !overlay.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? focusable.at(-1) : focusable[0]).focus(); }
    }
  };
  document.addEventListener('keydown', _overlayKeyHandler, true);

  // ── Close ──
  const close = () => { _closeEmbed(); document.removeEventListener('keydown', _overlayKeyHandler, true); };
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelector('.embed-close-btn').addEventListener('click', close);

  // ── Scroll shadow ──
  scrollEl.addEventListener('scroll', () => {
    header.classList.toggle('scrolled', scrollEl.scrollTop >= 100);
  }, { passive: true });

  // ── Wheel forwarding over the header ──
  const forwardWheel = (e) => { scrollEl.scrollTop += e.deltaY; e.preventDefault(); };
  header.addEventListener('wheel', forwardWheel, { passive: false });

  // ── Tab switching ──
  // Reiter „news“: Daten beim ersten Anzeigen laden (data/changes.json, Netz zuerst über den Service Worker)
  let changesLoaded = false;
  async function loadChanges() {
    if (changesLoaded) return;
    changesLoaded = true;
    const list = overlay.querySelector('.changes-list');
    let entries = [];
    try {
      const res = await fetch('./data/changes.json');
      if (res.ok) entries = (await res.json()).entries || [];
    } catch { /* offline / Datei fehlt → leere Liste */ }
    renderChanges(list, entries, {
      lang: window.i18n?.currentLang || 'en',
      locationById: appContext.locationById,
      onOpen: openSpaceOnMap,
    });
  }

  // „add“ und „edit“ sind zwei Reiter, aber EIN Panel (Formular + Suche): der Reiter bestimmt den Modus.
  const PANEL_OF = { editspace: 'addspace' };
  function switchTab(tab, { focus = true } = {}) {
    overlay.querySelectorAll('.embed-tab').forEach(
      t => t.classList.toggle('active', t.dataset.tab === tab)
    );
    const panel = PANEL_OF[tab] || tab;
    overlay.querySelectorAll('.embed-tab-panel').forEach(
      p => { p.hidden = p.dataset.tab !== panel; }
    );
    scrollEl.scrollTop = 0;
    header.classList.remove('scrolled');
    if (panel === 'addspace') setEditMode(tab === 'editspace', { focus });
    if (tab === 'changes') loadChanges();
  }

  overlay.querySelectorAll('.embed-tab').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });


  // ── Copy buttons (embed tab) ──
  const snippets = [snippet440, snippet640, snippetDiv];
  overlay.querySelectorAll('.embed-copy-btn').forEach((btn, i) => {
    btn.addEventListener('click', () => {
      navigator.clipboard.writeText(snippets[i]);
      btn.textContent = embedText().copied;
      setTimeout(() => { btn.textContent = embedText().copy; }, 2500);
    });
  });

  // ── Mode toggle + lookup / prefill ───────────────────────────────────────

  let selectedSpace      = null;
  let workshopsAvailable = true;
  let originalSnapshot   = null;

  const lookupDiv     = overlay.querySelector('.addspace-lookup');
  const lookupInput   = overlay.querySelector('.addspace-lookup-input');
  const lookupResults = overlay.querySelector('.addspace-lookup-results');
  const submitBtn     = overlay.querySelector('.addspace-submit-btn');
  const enrichWarn    = overlay.querySelector('.addspace-enrich-warning');
  const form          = overlay.querySelector('.addspace-form');

  // Modus kommt vom Reiter (add / edit), nicht mehr von einem Umschalter im Panel; die Reiter behalten ihren Namen.
  const introEl = overlay.querySelector('.addspace-intro');
  function setEditMode(on, { focus = true } = {}) {
    if (introEl) introEl.textContent = on
      ? t('editIntro', 'Pick an existing makerspace and change its details. A maintainer will review and publish the change.')
      : t('tabIntro', 'Submit your makerspace to the map. A maintainer will review and publish it.');
    lookupDiv.hidden = !on;
    form.hidden      =  on;
    if (!on) resetLookup();
    if (on && focus) requestAnimationFrame(() => lookupInput.focus());
  }


  let highlightedIndex = -1;

  function setHighlight(index) {
    const items = [...lookupResults.querySelectorAll('.addspace-lookup-item')];
    highlightedIndex = Math.max(-1, Math.min(items.length - 1, index));
    items.forEach((el, i) => el.classList.toggle('is-active', i === highlightedIndex));
    if (highlightedIndex >= 0) items[highlightedIndex].scrollIntoView({ block: 'nearest' });
  }

  function renderResults(results) {
    lookupResults.innerHTML = '';
    highlightedIndex = -1;
    if (!results.length) { lookupResults.hidden = true; return; }
    results.forEach(loc => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'addspace-lookup-item';
      item.textContent = `ID ${loc.ID} - ${loc.name} - ${loc.loc?.plz ? loc.loc.plz + ' ' : ''}${loc.loc?.city || ''}`;
      item._loc = loc;
      item.addEventListener('mousedown', (e) => { e.preventDefault(); chooseSpace(loc, { refocus: true }); });
      lookupResults.appendChild(item);
    });
    lookupResults.hidden = false;
  }

  function selectSpace(loc) {
    selectedSpace = loc;
    lookupInput.value    = `ID ${loc.ID} - ${loc.name} - ${loc.loc?.plz ? loc.loc.plz + ' ' : ''}${loc.loc?.city || ''}`;
    lookupResults.hidden = true;
  }

  /** Auswahl in der Trefferliste: Space merken UND sofort bearbeiten (Formular öffnet, vorbelegt) — kein extra Knopf */
  function chooseSpace(loc, { refocus = false } = {}) {
    selectSpace(loc);
    prefillAndEdit();
    // Aus der Trefferliste gewählt: Fokus bleibt im Feld UND der Text ist markiert → direkt weitertippen ersetzt ihn (neue Suche),
    // ↓/↑ öffnen die Liste wieder — kein „erst woanders klicken, damit das Feld neu fokussiert“. Nicht beim Einstieg über den Popup-Stift (Touch: keine Tastatur).
    if (refocus) { lookupInput.focus({ preventScroll: true }); lookupInput.select(); }
  }

  async function prefillAndEdit() {
    if (!selectedSpace) return;
    const loc = selectedSpace;

    // Show form
    form.hidden = false;
    locationMap?.invalidate();
    form.reset();

    // Smooth-scroll first section header into view (offset controlled by scroll-margin-top in CSS)
    requestAnimationFrame(() => {
      form.querySelector('.embed-h3')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // Pre-fill from locations.json
    const set = (name, val) => {
      const el = form.elements[name];
      if (el && val != null && val !== '') el.value = val;
    };
    set('name',          loc.name);
    set('city',          loc.loc?.city);
    set('plz',           loc.loc?.plz);
    set('street_name',   loc.loc?.street?.name);
    set('street_number', loc.loc?.street?.number);
    set('street_ext',    loc.loc?.street?.ext);
    set('lat',           loc.loc?.lat);
    set('long',          loc.loc?.long);
    form.querySelector('input[name="lat"]').dispatchEvent(new Event('blur'));
    set('url',           loc.link?.url);
    set('url_text',      loc.link?.text);
    if (loc.style)        form.elements['style'].value   = loc.style;
    if (loc.loc?.country) form.elements['country'].value = loc.loc.country;

    submitBtn.textContent = t('submitCorrectionBtn', 'Submit correction');

    // Pre-fill from loc-enrichment.json
    const enrichment = await fetchEnrichment();
    if (enrichment === false) {
      workshopsAvailable = false;
      enrichWarn.hidden  = false;
      return;
    }
    workshopsAvailable = true;
    enrichWarn.hidden  = true;
    const enr = enrichment[String(loc.ID)] || {};

    const active = new Set(enr.workshops || []);
    form.querySelectorAll('input[name="workshop"]').forEach(cb => {
      const key = WORKSHOPS.find(([label]) => label === cb.value)?.[1];
      cb.checked = key ? active.has(key) : false;
    });

    const weekdayName = WEEKDAY_NAMES[enr.weekly?.weekday];
    if (weekdayName) form.elements['weekly_weekday'].value = weekdayName;
    if (enr.weekly?.time) set('weekly_time', enr.weekly.time);
    if (enr.spaceapi?.endpoint) set('spaceapi', enr.spaceapi.endpoint);
    if (enr.events)             set('events_url', enr.events);

    // Capture snapshot of all pre-filled values for diff on submit
    const snap = {};
    ['name','city','plz','street_name','street_number','street_ext','lat','long',
     'url','url_text','style','country','weekly_weekday','weekly_time','spaceapi','events_url'
    ].forEach(n => { snap[n] = (form.elements[n]?.value || '').trim(); });
    snap._workshops = [...form.querySelectorAll('input[name="workshop"]:checked')].map(el => el.value).sort().join(',');
    originalSnapshot = snap;
  }

  function resetLookup() {
    selectedSpace        = null;
    workshopsAvailable   = true;
    originalSnapshot     = null;
    lookupInput.value    = '';
    lookupResults.hidden = true;
    enrichWarn.hidden    = true;
    submitBtn.textContent = t('submitBtn', 'Submit to maintainers');
    form.hidden = false;
    locationMap?.invalidate();
    form.reset();
  }

  lookupInput.addEventListener('input', () => {
    if (selectedSpace) { selectedSpace = null; form.hidden = true; }   // andere Eingabe = Auswahl verworfen → Formular wieder zu
    renderResults(searchSpaces(lookupInput.value));
  });

  // Erneuter Klick ins (schon fokussierte) Feld: Trefferliste sofort zeigen — bei gewähltem Space alle Spaces (Auswahl wechseln), sonst gefiltert
  lookupInput.addEventListener('click', () => {
    if (selectedSpace) lookupInput.select();   // Text markiert → Tippen ersetzt ihn
    renderResults(searchSpaces(selectedSpace ? '' : lookupInput.value));
  });

  lookupInput.addEventListener('focus', () => {
    lookupInput.select();
    renderResults(searchSpaces(''));
  });

  lookupInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (lookupResults.hidden) renderResults(searchSpaces(''));
      setHighlight(highlightedIndex + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!lookupResults.hidden) setHighlight(highlightedIndex - 1);
    } else if (e.key === 'Enter' && highlightedIndex >= 0) {
      e.preventDefault();
      const items = [...lookupResults.querySelectorAll('.addspace-lookup-item')];
      if (items[highlightedIndex]?._loc) chooseSpace(items[highlightedIndex]._loc, { refocus: true });
    } else if (e.key === 'Escape') {
      lookupResults.hidden = true;
      highlightedIndex = -1;
    }
  });

  lookupInput.addEventListener('blur', () => {
    setTimeout(() => { lookupResults.hidden = true; }, 150);
  });

  // ── Location preview map ──
  const locationMap = initLocationMap(overlay);
  initStreetAutocomplete(overlay);

  // ── Form submit ──
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    await handleSubmit(e.target, loadTime, overlay, selectedSpace, workshopsAvailable, originalSnapshot);
  });

  // ── Direkt-Einstieg aus dem Popup-Stift: Bearbeiten-Modus, Space gewählt, Formular vorbelegt ──
  const editLoc = editId != null ? window.locationById?.get(editId) : null;
  if (editLoc) {
    switchTab('editspace', { focus: false });   // kein Fokus → keine Bildschirmtastatur auf Touch
    chooseSpace(editLoc);
  } else if (initialTab !== 'addspace') {
    switchTab(initialTab);
  }
}
