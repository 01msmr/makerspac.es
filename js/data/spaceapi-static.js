// spaceapi-static.js - Lädt Status aus statischer JSON (GitHub Actions generiert)

import { fetchEarly } from './data-preload.js';

export class StaticSpaceAPI {
  constructor() {
    this.statusData = null;
    this.listeners = [];
  }

  // Event-Listener hinzufügen
  onStatusUpdate(callback) {
    this.listeners.push(callback);
  }

  // Event feuern
  /** @param {import('../shared/types.js').MakerSpace[]} locations alle Spaces mit neuem Status — EIN Aufruf für alle (je Space einer hieß > 100 Filterläufe beim Start) */
  fireStatusUpdate(locations) {
    this.listeners.forEach(callback => {
      try {
        callback(locations);
      } catch (error) {
        console.error("Status update callback error:", error);
      }
    });
  }

  // Lade Status aus statischer JSON
  async enrichLocationData(locations) {

    try {
      // Früh gestartet vom Inline-Skript in index.html (dort mit Zeitstempel gegen Zwischenspeicher); ein zweiter Aufruf fragt beim Server nach
      const response = await fetchEarly('./status.json', { cache: 'no-cache' });

      if (!response.ok) {
        console.error('❌ Failed to load status.json:', response.status);
        return locations;
      }

      this.statusData = await response.json();


      // Mappe Status auf Locations
      const updated = [];
      locations.forEach(location => {
        if (location.spaceapi?.endpoint) {
          // O(1)-Lookup per Endpoint-Key
          const spaceData = this.statusData.spaces[location.spaceapi.endpoint];

          if (spaceData) {
            location.isOpen = spaceData.status;
            location.statusMessage = spaceData.message || null;
            updated.push(location);
          } else {
            // Endpoint nicht in Status-Daten gefunden
            location.isOpen = null;
          }
        }
      });
      if (updated.length) this.fireStatusUpdate(updated);

      return locations;

    } catch (error) {
      console.error('❌ Error loading status.json:', error);
      return locations;
    }
  }
}
