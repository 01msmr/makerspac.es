// Typen für die Editor-/Typprüfung (jsconfig.json, tests/typecheck.test.js): eigene window-Variablen und interne Felder von Leaflet samt Plugins.
import type { AppContext } from './js/shared/app-context.js';

declare global {
  interface Window {
    /** Kontext der App (js/shared/app-context.js) für Konsole, Browser-Tests und das Inline-Skript in index.html; Module importieren `appContext` */
    app?:        AppContext;
    /** Inline-Skript in index.html: alle Stylesheets geladen */
    __cssReady?: Promise<unknown>;

    // sw.js läuft als Service Worker; die DOM-Typen kennen dessen `self` nicht (die WebWorker-Typen vertragen sich nicht mit ihnen)
    addEventListener(type: 'install' | 'activate' | 'fetch' | 'push' | 'notificationclick', listener: (event: any) => void): void;
    skipWaiting(): Promise<void>;
    registration: any;
    clients: any;
  }
  /** Ereignisse kommen hier immer von Elementen (`e.target.closest(…)`) */
  interface EventTarget { closest?(selectors: string): HTMLElement | null }
  interface Navigator { deviceMemory?: number }

  /** Merker, die listing-core.js an den (bleibenden) Listen-Container hängt, damit Listener nicht doppelt gesetzt werden */
  interface HTMLElement {
    _tooltipDirection?: (e: any) => void;
    _tapHandlers?: Record<string, any>;
  }

  /** Selektoren treffen hier praktisch immer HTML-Elemente; bei anderen (SVG, input …) `@type`-Umwandlung an der Stelle */
  interface ParentNode {
    querySelector(selectors: string): HTMLElement | null;
    querySelectorAll(selectors: string): NodeListOf<HTMLElement>;
  }
}

declare module 'leaflet' {
  interface Marker {
    _icon?:                      HTMLElement;
    _spiderLeg?:                 any;
    _popupShown?:                boolean;
    _hasSetUrl?:                 boolean;
    _openedByHover?:             boolean;
    _openedByItemClick?:         boolean;
    _isTemporarilyUnclustered?:  boolean;
    _retainPopup?:               boolean;
    locationId?:                 number;
    locationIds?:                number[];   // ein Pin je Punkt: alle Einträge darauf
    activeId?:                   number;     // in der Liste angeklickter Eintrag dieses Pins
  }
  interface Popup   { _container?: HTMLElement }
  interface Path    { _path?: SVGPathElement }

  /** Leaflet.markercluster */
  interface MarkerClusterGroup extends FeatureGroup {
    addLayers(layers: Layer[]): this;
    removeLayers(layers: Layer[]): this;
    getVisibleParent(marker: Marker): Marker | null;
    zoomToShowLayer(layer: Layer, callback?: () => void): void;
    refreshClusters(layers?: any): this;
    disableClustering(): this;
    enableClustering(): this;
  }
  function markerClusterGroup(options?: Record<string, any>): MarkerClusterGroup;

  /** MapLibre-Ebene in Leaflet */
  function maplibreGL(options: Record<string, any>): any;
}
