/**
 * AudioModule
 * Zero-dependency Web Audio API synthesizer for industrial-fantasy SFX
 * and persistent audio/visual settings. Gracefully no-ops in headless environments.
 */
(function (namespace) {
  'use strict';

  const SETTINGS_KEY = 'g0514_crucible_settings_v1';

  function createAudioModule() {
    let ctx = null;
    let settings = {
      muted: false,
      volume: 0.55,
      reducedParticles: false
    };

    function loadSettings() {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          const raw = window.localStorage.getItem(SETTINGS_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (typeof parsed.muted === 'boolean') settings.muted = parsed.muted;
            if (typeof parsed.volume === 'number') {
              settings.volume = Math.max(0, Math.min(1, parsed.volume));
            }
            if (typeof parsed.reducedParticles === 'boolean') {
              settings.reducedParticles = parsed.reducedParticles;
            }
          }
        }
      } catch (_) {
        // Ignore storage errors.
      }
      return { ...settings };
    }

    function saveSettings() {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
        }
      } catch (_) {
        // Ignore storage errors.
      }
    }

    function ensureContext() {
      if (ctx) {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          ctx.resume().catch(() => {});
        }
        return ctx;
      }
      const AudioCtx =
        typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
      } catch (_) {
        ctx = null;
      }
      return ctx;
    }

    function playTone(freqStart, freqEnd, duration, type, gainPeak, delaySec) {
      if (settings.muted || settings.volume <= 0) return;
      const audio = ensureContext();
      if (!audio) return;

      const start = audio.currentTime + (delaySec || 0);
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freqStart, start);
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
      }

      const vol = Math.max(0.001, gainPeak * settings.volume);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    }

    function playCue(payload) {
      const cue = payload && payload.cue;
      if (!cue || settings.muted) return;

      switch (cue) {
        case 'splitter_shift':
          playTone(210, 320, 0.11, 'triangle', 0.18, 0);
          break;
        case 'splitter_lock':
          playTone(440, 440, 0.08, 'sine', 0.14, 0);
          break;
        case 'ring_sync':
          playTone(523.25, 659.25, 0.18, 'sine', 0.16, 0);
          break;
        case 'channel_stabilized':
          playTone(392, 587.33, 0.24, 'triangle', 0.18, 0);
          break;
        case 'resonant_lock':
          playTone(440, 440, 0.16, 'sine', 0.16, 0);
          playTone(554.37, 554.37, 0.18, 'sine', 0.16, 0.08);
          playTone(659.25, 880, 0.28, 'sine', 0.18, 0.16);
          break;
        case 'cooling_warning':
        case 'surge_warning':
          playTone(620, 480, 0.14, 'sawtooth', 0.12, 0);
          playTone(620, 480, 0.14, 'sawtooth', 0.12, 0.18);
          break;
        case 'penalty_hit':
        case 'hazard_burn':
        case 'piston_strike':
          playTone(190, 95, 0.22, 'sawtooth', 0.18, 0);
          break;
        case 'level_failed':
          playTone(260, 110, 0.42, 'sawtooth', 0.2, 0);
          break;
        case 'level_complete':
          playTone(523.25, 523.25, 0.14, 'triangle', 0.18, 0);
          playTone(659.25, 659.25, 0.14, 'triangle', 0.18, 0.1);
          playTone(783.99, 783.99, 0.16, 'triangle', 0.2, 0.2);
          playTone(1046.5, 1046.5, 0.34, 'sine', 0.22, 0.32);
          break;
        default:
          playTone(360, 420, 0.08, 'sine', 0.1, 0);
          break;
      }
    }

    function updateSettings(partial) {
      if (partial && typeof partial === 'object') {
        if (typeof partial.muted === 'boolean') settings.muted = partial.muted;
        if (typeof partial.volume === 'number') {
          settings.volume = Math.max(0, Math.min(1, partial.volume));
        }
        if (typeof partial.reducedParticles === 'boolean') {
          settings.reducedParticles = partial.reducedParticles;
        }
        saveSettings();
      }
      return { ...settings };
    }

    loadSettings();

    return {
      playCue,
      updateSettings,
      getSettings: () => ({ ...settings })
    };
  }

  namespace.modules.AudioModule = { createAudioModule };
})(window.CrucibleGame);
