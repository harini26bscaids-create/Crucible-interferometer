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
      menuLevelList: document.getElementById('menu-level-list'),
      pauseScreen: document.getElementById('pause-screen'),
      failScreen: document.getElementById('fail-screen'),
      failReason: document.getElementById('fail-reason'),
      winScreen: document.getElementById('win-screen'),
      winTitle: document.getElementById('win-title'),
      winDesc: document.getElementById('win-desc'),
      hud: document.getElementById('hud'),
      hudTitle: document.getElementById('hud-title'),
      hudLevelNum: document.getElementById('hud-level-num'),
      hudLevel: document.getElementById('hud-level'),
      hudTargets: document.getElementById('hud-targets'),
      hudTargetsBar: document.getElementById('hud-targets-bar'),
      hudCooling: document.getElementById('hud-cooling'),
      hudCoolingText: document.getElementById('hud-cooling-text'),
      hudTimerChip: document.getElementById('hud-timer-chip'),
      hudTimer: document.getElementById('hud-timer'),
      hudInstructionsPanel: document.getElementById('hud-instructions-panel'),
      hudInstructions: document.getElementById('hud-instructions'),
      btnStart: document.getElementById('btn-start'),
      btnResetProgress: document.getElementById('btn-reset-progress'),
      btnHudReset: document.getElementById('btn-hud-reset'),
      btnPause: document.getElementById('btn-pause'),
      btnResume: document.getElementById('btn-resume'),
      btnReset: document.getElementById('btn-reset'),
      btnMenu: document.getElementById('btn-menu'),
      btnFailRestart: document.getElementById('btn-fail-restart'),
      btnFailMenu: document.getElementById('btn-fail-menu'),
      btnNextLevel: document.getElementById('btn-next-level'),
      btnWinReplay: document.getElementById('btn-win-replay'),
      btnWinMenu: document.getElementById('btn-win-menu'),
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
      if (els.btnResetProgress) {
        els.btnResetProgress.addEventListener('click', () => {
          if (callbacks.onResetProgress) callbacks.onResetProgress();
        });
      }
      if (els.btnHudReset) {
        els.btnHudReset.addEventListener('click', () => {
          if (callbacks.onReset) callbacks.onReset();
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
      if (els.btnFailRestart) {
        els.btnFailRestart.addEventListener('click', () => {
          if (callbacks.onRestartLevel) callbacks.onRestartLevel();
        });
      }
      if (els.btnFailMenu) {
        els.btnFailMenu.addEventListener('click', () => {
          if (callbacks.onReturnMenu) callbacks.onReturnMenu();
        });
      }
      if (els.btnNextLevel) {
        els.btnNextLevel.addEventListener('click', () => {
          if (callbacks.onNextLevel) callbacks.onNextLevel();
        });
      }
      if (els.btnWinReplay) {
        els.btnWinReplay.addEventListener('click', () => {
          if (callbacks.onRestartLevel) callbacks.onRestartLevel();
        });
      }
      if (els.btnWinMenu) {
        els.btnWinMenu.addEventListener('click', () => {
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
        if (els.failScreen) els.failScreen.hidden = true;
        if (els.winScreen) els.winScreen.hidden = true;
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
      if (els.failScreen) els.failScreen.hidden = state !== GameState.FAILED;
      if (els.winScreen) els.winScreen.hidden = state !== GameState.COMPLETED;
      els.hud.hidden = state === GameState.MENU;
    }

    function renderLevelSelect(levelsList, progressionState, selectedIndex) {
      if (!els.menuLevelList) return;
      els.menuLevelList.innerHTML = '';

      for (let i = 0; i < levelsList.length; i += 1) {
        const lvl = levelsList[i];
        const unlocked = i <= progressionState.highestUnlockedIndex;
        const cleared = progressionState.completedLevelIds.includes(lvl.id);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `level-select-btn${i === selectedIndex ? ' is-selected' : ''}`;
        btn.disabled = !unlocked;
        btn.setAttribute('data-level-index', String(i));

        const nameSpan = document.createElement('span');
        nameSpan.className = 'level-select-name';
        nameSpan.textContent = lvl.name;

        const badgeSpan = document.createElement('span');
        badgeSpan.className = `level-select-badge ${
          cleared ? 'is-cleared' : unlocked ? 'is-ready' : ''
        }`;
        badgeSpan.textContent = cleared ? 'CLEARED' : unlocked ? 'READY' : 'LOCKED';

        btn.appendChild(nameSpan);
        btn.appendChild(badgeSpan);

        if (unlocked) {
          btn.addEventListener('click', () => {
            if (callbacks.onSelectLevel) callbacks.onSelectLevel(i);
          });
        }

        els.menuLevelList.appendChild(btn);
      }
    }

    function setWinInfo(hasNext, levelName) {
      if (els.winTitle) {
        els.winTitle.textContent = hasNext ? 'BAY STABILIZED' : 'FOUNDRY CALIBRATED';
      }
      if (els.winDesc) {
        els.winDesc.textContent = hasNext
          ? `${levelName || 'Bay'} stabilized! Proceed to the next interferometer stage.`
          : 'All calibration bays stabilized! You can replay this bay or return to menu.';
      }
      if (els.btnNextLevel) {
        els.btnNextLevel.hidden = !hasNext;
      }
    }

    function setFailReason(reason) {
      if (els.failReason && reason) {
        els.failReason.textContent = reason;
      }
    }

    function formatTimer(seconds) {
      const total = Math.max(0, Math.ceil(seconds));
      const mins = Math.floor(total / 60);
      const secs = total % 60;
      return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }

    function updateHUD(data) {
      if (els.hudTitle && data.gameTitle) {
        els.hudTitle.textContent = data.gameTitle.toUpperCase();
      }

      if (els.hudLevelNum && typeof data.levelIndex === 'number') {
        els.hudLevelNum.textContent = `LVL ${String(data.levelIndex).padStart(2, '0')}`;
      }

      if (els.hudLevel && data.levelName) {
        els.hudLevel.textContent = data.levelName;
      }

      const pState = data.puzzleState || {};
      const locked = Number(pState.targetsLocked || 0);
      const total = Math.max(1, Number(pState.targetsTotal || 1));
      if (els.hudTargets) {
        els.hudTargets.textContent = `${locked} / ${total}`;
      }
      if (els.hudTargetsBar) {
        const pct = Math.max(0, Math.min(100, Math.round((locked / total) * 100)));
        els.hudTargetsBar.style.width = `${pct}%`;
      }

      if (els.hudCooling && els.hudCoolingText) {
        const level = pState.coolingLevel || 'nominal';
        const label = pState.coolingStatus || 'NOMINAL';
        els.hudCooling.setAttribute('data-hazard', level);
        els.hudCoolingText.textContent = label;
      }

      if (els.hudTimerChip && els.hudTimer) {
        const showTimer = Boolean(pState.showTimer);
        els.hudTimerChip.hidden = !showTimer;
        if (showTimer) {
          els.hudTimer.textContent = formatTimer(pState.timeRemainingSec || 0);
        }
      }

      if (els.hudInstructionsPanel && els.hudInstructions) {
        const tut = data.tutorialState;
        if (tut && tut.active && !tut.completed && tut.prompt) {
          els.hudInstructionsPanel.classList.add('is-highlight');
          els.hudInstructions.textContent = `STEP ${tut.step}/${tut.total} · ${tut.prompt}`;
        } else if (pState.syncWindowActive) {
          els.hudInstructionsPanel.classList.add('is-highlight');
          const sw = Math.ceil(pState.syncWindowRemaining || 0);
          els.hudInstructions.textContent = `SYNC WINDOW: ${sw}s remaining — align the second lane before lockout!`;
        } else if (pState.nearbySplitter) {
          els.hudInstructionsPanel.classList.add('is-highlight');
          els.hudInstructions.textContent = `Press [E] to shift ${pState.nearbySplitter.label} (${pState.nearbySplitter.modeLabel})`;
        } else if (pState.nearbyNode) {
          els.hudInstructionsPanel.classList.add('is-highlight');
          els.hudInstructions.textContent = `Press [E] to inspect ${pState.nearbyNode.label} (${pState.nearbyNode.type})`;
        } else if (pState.sharedSync && pState.sharedSync.totalRings >= 3 && !pState.sharedSync.allRingsSynced) {
          els.hudInstructionsPanel.classList.add('is-highlight');
          const pending = pState.sharedSync.ringAdjustments
            .filter((a) => !a.synced)
            .map((a) => `${a.label} (+${a.stepsNeeded})`)
            .join(', ');
          els.hudInstructions.textContent =
            `RINGS ${pState.sharedSync.syncedRings}/${pState.sharedSync.totalRings} SYNCED · Adjust: ${pending}`;
        } else if (data.isGuided) {
          els.hudInstructionsPanel.classList.remove('is-highlight');
          els.hudInstructions.textContent =
            locked >= total
              ? 'CH-01 stabilized! Walk across the cooled slag bridge to DET-01.'
              : (data.guideText || 'Walk to WS-01 and press [E] to align REV · 180°.');
        } else {
          els.hudInstructionsPanel.classList.remove('is-highlight');
          els.hudInstructions.textContent =
            'A / D or Arrows Move · W / Space Jump · S Drop · E Inspect · R Restart';
        }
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
      setFailReason,
      setWinInfo,
      renderLevelSelect,
      updateHUD,
      showToast,
      showError
    };
  }

  namespace.modules.UIModule = { createUIModule };
})(window.CrucibleGame);
