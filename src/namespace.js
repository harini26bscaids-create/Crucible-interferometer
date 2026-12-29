/**
 * G0514: Crucible Interferometer — Shared Namespace & Constants
 * Centralizes configuration, design tokens, game states, and a lightweight event bus
 * so all modules communicate cleanly without polluting the global scope.
 */
(function (global) {
  'use strict';

  const GameState = Object.freeze({
    LOADING: 'LOADING',
    MENU: 'MENU',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    FAILED: 'FAILED',
    COMPLETED: 'COMPLETED'
  });

  const Config = Object.freeze({
    GAME_ID: 'G0514',
    TITLE: 'Crucible Interferometer',
    WORLD_WIDTH: 1280,
    WORLD_HEIGHT: 720,
    MAX_DT: 0.05,
    LOADING_MIN_MS: 2100,
    INTERACT_RADIUS: 78
  });

  const Palette = Object.freeze({
    voidBg: '#0b0d10',
    bayFloor: '#14181f',
    bayFloorAlt: '#171c24',
    gridLine: 'rgba(255, 255, 255, 0.045)',
    gridMajor: 'rgba(240, 148, 54, 0.11)',
    wallFill: '#1e242e',
    wallEdge: '#5e4931',
    wallTrim: '#c87d32',
    ember: '#f09436',
    emberHot: '#ffd484',
    teal: '#3ad1c8',
    tealDim: 'rgba(58, 209, 200, 0.22)',
    textLight: '#eef1f5',
    textMuted: '#98a2b3'
  });

  /**
   * Minimal publish/subscribe event bus for decoupled cross-module messaging.
   */
  function createEventBus() {
    const listeners = new Map();

    return {
      on(eventName, handler) {
        if (!listeners.has(eventName)) {
          listeners.set(eventName, new Set());
        }
        listeners.get(eventName).add(handler);
        return () => this.off(eventName, handler);
      },

      off(eventName, handler) {
        const set = listeners.get(eventName);
        if (set) {
          set.delete(handler);
        }
      },

      emit(eventName, payload) {
        const set = listeners.get(eventName);
        if (!set) return;
        set.forEach((handler) => handler(payload));
      }
    };
  }

  global.CrucibleGame = {
    GameState,
    Config,
    Palette,
    createEventBus,
    modules: {}
  };
})(window);
