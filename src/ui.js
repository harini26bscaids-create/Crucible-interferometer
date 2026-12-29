/**
 * UIModule
 * Manages the Foundry loading screen sequence, menu/pause overlays,
 * minimal HUD updates, non-blocking toasts, and fatal error reporting.
 */
(function (namespace) {
  'use strict';

  const GameState = namespace.GameState;

  const BOOT_STAGES = [
    { at: 0.12, mod: 'engine', text: 'Igniting crucible frame loop...' },
    { at: 0.26, mod: 'input', text: 'Binding keyboard & pointer sensors...' },
    { at: 0.4, mod: 'collision', text: 'Calibrating containment bounds...' },
    { at: 0.54, mod: 'levels', text: 'Loading Bay 01 blueprints...' },
    { at: 0.68, mod: 'puzzles', text: 'Staging interferometer node anchors...' },
    { at: 0.8, mod: 'player', text: 'Spawning calibration probe...' },
    { at: 0.91, mod: 'rendering', text: 'Aligning 2D optical canvas...' },
    { at: 1.0, mod: 'ui', text: 'Foundry Bay G0514 online.' }
  ];

  function createUIModule(options) {
    const callbacks = options.callbacks || {};

    const els = {
      loadingScreen: document.getElementById('loading-screen'),
      loadingEmbers: document.getElementById('loading-embers'),
      loadingProgressBar: document.getElementById('loading-progress-bar'),
      loadingStage: document.getElementById('loading-stage'),
      loadingPercent: document.getElementById('loading-percent'),
      loadingModules: document.getElementById('loading-modules'),
      menuScreen: document.getElementById('menu-screen'),
      pauseScreen: document.getElementById('pause-screen'),
      hud: document.getElementById('hud'),
      hudLevel: document.getElementById('hud-level'),
      hudPuzzleState: document.getElementById('hud-puzzle-state'),
      hudPos: document.getElementById('hud-pos'),
      hudPointer: document.getElementById('hud-pointer'),
      hudFps: document.getElementById('hud-fps'),
      btnStart: document.getElementById('btn-start'),
      btnPause: document.getElementById('btn-pause'),
      btnResume: document.getElementById('btn-resume'),
      btnReset: document.getElementById('btn-reset'),
      btnMenu: document.getElementById('btn-menu'),
      toastContainer: document.getElementById('toast-container'),
      errorBanner: document.getElementById('error-banner'),
      errorMessage: document.getElementById('error-message')
    };

    function seedLoadingEmbers() {
      if (!els.loadingEmbers) return;
      const frag = document.createDocumentFragment();
      for (let i = 0; i < 18; i += 1) {
        const dot = document.createElement('span');
        dot.className = 'ember';
        dot.style.left = `${4 + ((i * 19) % 92)}%`;
        dot.style.setProperty('--size', `${2 + (i % 3)}px`);
        dot.style.setProperty('--dur', `${3.4 + (i % 5) * 0.7}s`);
        dot.style.setProperty('--delay', `${(i * 0.27) % 3.2}s`);
        dot.style.setProperty('--drift', `${(i % 2 === 0 ? 1 : -1) * (14 + (i % 4) * 10)}px`);
        frag.appendChild(dot);
      }
      els.loadingEmbers.appendChild(frag);
    }

    function bindEvents() {
      if (els.btnStart) {
        els.btnStart.addEventListener('click', () => {
          if (callbacks.onStart) callbacks.onStart();
        });
      }
      if (els.btnPause) {
        els.btnPause.addEventListener('click', () => {
          if (callbacks.onTogglePause) callbacks.onTogglePause();
        });
      }
      if (els.btnResume) {
        els.btnResume.addEventListener('click', () => {
          if (callbacks.onTogglePause) callbacks.onTogglePause();
        });
      }
      if (els.btnReset) {
        els.btnReset.addEventListener('click', () => {
          if (callbacks.onReset) callbacks.onReset();
        });
      }
      if (els.btnMenu) {
        els.btnMenu.addEventListener('click', () => {
          if (callbacks.onReturnMenu) callbacks.onReturnMenu();
        });
      }
    }

    function init() {
      seedLoadingEmbers();
      bindEvents();
    }

    function updateLoadingProgress(progress01) {
      const clamped = Math.max(0, Math.min(1, progress01));
      const pct = Math.round(clamped * 100);

      if (els.loadingProgressBar) {
        els.loadingProgressBar.style.width = `${pct}%`;
      }
      if (els.loadingPercent) {
        els.loadingPercent.textContent = `${pct}%`;
      }

      let activeStage = BOOT_STAGES[0];
      for (let i = 0; i < BOOT_STAGES.length; i += 1) {
        const stage = BOOT_STAGES[i];
        if (clamped >= stage.at * 0.92) {
          activeStage = stage;
          if (els.loadingModules) {
            const chip = els.loadingModules.querySelector(`[data-mod="${stage.mod}"]`);
            if (chip) chip.classList.add('is-online');
          }
        }
      }

      if (els.loadingStage && activeStage) {
        els.loadingStage.textContent = activeStage.text;
      }
    }

    function setState(state) {
      if (state === GameState.LOADING) {
        els.loadingScreen.hidden = false;
        els.loadingScreen.classList.remove('is-fading-out');
        els.menuScreen.hidden = true;
        els.pauseScreen.hidden = true;
        els.hud.hidden = true;
        return;
      }

      // Fade out loading screen once ready.
      if (!els.loadingScreen.hidden) {
        els.loadingScreen.classList.add('is-fading-out');
        window.setTimeout(() => {
          els.loadingScreen.hidden = true;
        }, 460);
      }

      els.menuScreen.hidden = state !== GameState.MENU;
      els.pauseScreen.hidden = state !== GameState.PAUSED;
      els.hud.hidden = state === GameState.MENU;
    }

    function updateHUD(data) {
      if (els.hudLevel && data.levelName) {
        els.hudLevel.textContent = data.levelName;
      }
      if (els.hudPuzzleState && data.puzzleLabel) {
        els.hudPuzzleState.textContent = data.puzzleLabel;
      }
      if (els.hudPos && data.player) {
        els.hudPos.textContent = `${Math.round(data.player.x)}, ${Math.round(data.player.y)}`;
      }
      if (els.hudPointer && data.pointer) {
        els.hudPointer.textContent =
          data.pointer.worldX !== null && data.pointer.worldY !== null
            ? `${data.pointer.worldX}, ${data.pointer.worldY}`
            : '—, —';
      }
      if (els.hudFps && typeof data.fps === 'number') {
        els.hudFps.textContent = String(data.fps);
      }
    }

    function showToast(message, tone) {
      if (!els.toastContainer) return;
      const toast = document.createElement('div');
      toast.className = tone === 'amber' ? 'toast is-amber' : 'toast';
      toast.textContent = message;
      els.toastContainer.appendChild(toast);

      // Keep at most 3 simultaneous toasts.
      while (els.toastContainer.children.length > 3) {
        els.toastContainer.removeChild(els.toastContainer.firstChild);
      }

      window.setTimeout(() => {
        toast.classList.add('is-leaving');
        window.setTimeout(() => {
          if (toast.parentNode) toast.parentNode.removeChild(toast);
        }, 260);
      }, 2800);
    }

    function showError(message) {
      if (!els.errorBanner || !els.errorMessage) return;
      els.errorMessage.textContent = message;
      els.errorBanner.hidden = false;
    }

    return {
      init,
      updateLoadingProgress,
      setState,
      updateHUD,
      showToast,
      showError
    };
  }

  namespace.modules.UIModule = { createUIModule };
})(window.CrucibleGame);
