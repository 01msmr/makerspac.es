// marker-state.js — Zustand je Pin (Maus darüber, Eintrag in der Liste darüber, laufende Timer), Schlüssel = Space-ID (Leaf)

export const markerStateManager = {
  states: new Map(),

  setState(locationId, state) {
    this.states.set(locationId, { ...this.getState(locationId), ...state });
    this.onChange?.(locationId);   // marker-manager.js: Pin-Größe (pin-big) aus dem Zustand ableiten
  },

  getState(locationId) {
    return this.states.get(locationId) || {
      isHovering: false,
      isDropdownHovering: false,
      hoverTimeout: null,
      stickyTimeout: null,
      closeTimeout: null,
      debounceTimeout: null
    };
  },

  isAnyHoverActive(locationId) {
    const state = this.getState(locationId);
    return state.isHovering || state.isDropdownHovering;
  },

  clearTimeouts(locationId) {
    const state = this.getState(locationId);
    for (const name of ['hoverTimeout', 'stickyTimeout', 'closeTimeout', 'debounceTimeout']) {
      if (state[name]) clearTimeout(state[name]);
      state[name] = null;
    }
    this.setState(locationId, state);
  }
};
