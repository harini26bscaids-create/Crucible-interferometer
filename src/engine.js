/**
 * EngineModule
 * Central orchestrator hosting the requestAnimationFrame game loop,
 * delta-time clamping, state machine transitions, and module wiring.
 */
(function (namespace) {
  'use strict';

  const GameState = namespace.GameState;
  const Config = namespace.Config;

  function createEngine(options) {
    const canvas = options.canvas;
    const bus = namespace.createEventBus();
    const {
      InputModule,
      CollisionModule,
      LevelsModule,
      ProgressionModule,
      InterferenceModule,
      PuzzlesModule,
      TutorialModule,
      PlayerModule,
      SpritesModule,
      RenderingModule,
      UIModule
    } = namespace.modules;

    let state = GameState.LOADING;
    let rafId = null;
    let running = false;
    let lastTimestamp = 0;
    let elapsedSec = 0;
    let loadStartMs = 0;
    let fpsAccumulator = 0;
    let fpsFrames = 0;
    let currentFps = 60;
    let activeLevel = null;

    // Instantiate modular subsystems in clean dependency order.
    const collision = CollisionModule.createCollisionModule();
    const levels = LevelsModule.createLevelsModule();
    const progression = ProgressionModule.createProgressionModule({
      totalLevels: levels.getLevelCount()
    });
    const interference = InterferenceModule.createInterferenceModule();
    const puzzles = PuzzlesModule.createPuzzlesModule({ bus, interference });
    const tutorial = TutorialModule.createTutorialModule({ bus });
    const player = PlayerModule.createPlayerModule({ collision });
    const sprites = SpritesModule.createSpritesModule();
    const renderer = RenderingModule.createRenderingModule({ canvas, sprites });
    const input = InputModule.createInputModule({
      canvas,
      screenToWorld: renderer.screenToWorld,
      bus
    });
    const ui = UIModule.createUIModule({
      callbacks: {
        onStart: startPlay,
        onTogglePause: togglePause,
        onReset: resetBay,
        onRestartLevel: restartFailedLevel,
        onNextLevel: advanceToNextLevel,
        onSelectLevel: selectLevel,
        onResetProgress: resetSavedProgress,
        onReturnMenu: returnToMenu
      }
    });

    let resizeObserver = null;

    function loadActiveLevel() {
      activeLevel = levels.getCurrentLevel();
      puzzles.loadLevel(activeLevel);
      tutorial.loadLevel(activeLevel);
      player.spawn(activeLevel.spawn);
      renderer.prepareLevel(activeLevel);
    }

    function setState(nextState) {
      state = nextState;
      ui.setState(nextState);
      bus.emit('engine:stateChanged', { state: nextState });
    }

    function startPlay() {
      if (state === GameState.LOADING) return;
      setState(GameState.PLAYING);
      const msg = activeLevel && activeLevel.isGuided
        ? 'Foundry Initiation: Shift WS-01 with [E] to cancel the molten ripples.'
        : 'Calibration Bay active — A/D or Arrows to move, W/Up/Space to jump.';
      ui.showToast(msg, 'amber');
    }

    function togglePause() {
      if (state === GameState.PLAYING) {
        setState(GameState.PAUSED);
      } else if (state === GameState.PAUSED) {
        setState(GameState.PLAYING);
      }
    }

    function refreshMenuLevels() {
      const pState = progression.getState();
      ui.renderLevelSelect(levels.listLevels(), pState, pState.currentLevelIndex);
    }

    function selectLevel(index) {
      if (!progression.isUnlocked(index)) return;
      progression.setCurrentIndex(index);
      levels.setLevelByIndex(index);
      loadActiveLevel();
      refreshMenuLevels();
    }

    function resetSavedProgress() {
      progression.resetProgress();
      levels.setLevelByIndex(0);
      loadActiveLevel();
      refreshMenuLevels();
      ui.showToast('Saved progress cleared — Bay 01 ready.', 'amber');
    }

    function returnToMenu() {
      resetBay(true);
      refreshMenuLevels();
      setState(GameState.MENU);
    }

    function resetBay(silent) {
      if (!activeLevel) return;
      puzzles.reset();
      tutorial.loadLevel(activeLevel);
      player.spawn(activeLevel.spawn);
      if (state === GameState.FAILED || state === GameState.COMPLETED) {
        setState(GameState.PLAYING);
      }
      if (!silent) {
        ui.showToast('Bay reset — cooling timers and probe restored.');
      }
    }

    function restartFailedLevel() {
      resetBay(false);
    }

    function advanceToNextLevel() {
      if (!activeLevel) return;
      const nextIndex = activeLevel.index; // 1-based index equals next 0-based index
      if (progression.isUnlocked(nextIndex) && levels.setLevelByIndex(nextIndex)) {
        progression.setCurrentIndex(nextIndex);
        loadActiveLevel();
        refreshMenuLevels();
        setState(GameState.PLAYING);
        ui.showToast(
          activeLevel.guideText || `Entered ${activeLevel.name}.`,
          'amber'
        );
      }
    }

    function wireEvents() {
      bus.on('puzzle:nodePinged', (payload) => {
        ui.showToast(payload.message);
      });

      bus.on('puzzle:hazardHit', (payload) => {
        ui.showToast(payload.message, 'amber');
      });

      bus.on('puzzle:coolingWarning', (payload) => {
        ui.showToast(payload.message, 'amber');
      });

      bus.on('puzzle:surgeWarning', (payload) => {
        ui.showToast(payload.message, 'amber');
      });

      bus.on('puzzle:penalty', (payload) => {
        ui.showToast(payload.reason, 'amber');
      });

      bus.on('puzzle:levelFailed', (payload) => {
        ui.setFailReason(payload.reason);
        setState(GameState.FAILED);
      });

      bus.on('puzzle:levelCompleted', (payload) => {
        const currentIdx = activeLevel ? activeLevel.index - 1 : 0;
        const result = progression.markCompleted(
          activeLevel && activeLevel.id,
          currentIdx,
          levels.getLevelCount()
        );
        refreshMenuLevels();
        ui.setWinInfo(Boolean(result.unlockedNext), payload && payload.levelName);
        setState(GameState.COMPLETED);
      });

      bus.on('puzzle:channelStabilized', (payload) => {
        ui.showToast(payload.message);
      });

      bus.on('puzzle:syncWindow', (payload) => {
        ui.showToast(payload.message, 'amber');
      });

      bus.on('puzzle:allStabilized', (payload) => {
        ui.showToast(payload.message);
      });

      bus.on('splitter:moved', (payload) => {
        tutorial.onSplitterMoved(payload);
      });

      bus.on('tutorial:completed', (payload) => {
        ui.showToast(payload.message);
      });

      bus.on('input:click', (payload) => {
        if (state !== GameState.PLAYING) return;
        puzzles.interactAtPoint(payload.worldX, payload.worldY);
      });

      window.addEventListener('resize', renderer.resize);
      if (typeof ResizeObserver === 'function' && canvas.parentElement) {
        resizeObserver = new ResizeObserver(() => renderer.resize());
        resizeObserver.observe(canvas.parentElement);
      }
    }

    function handleActions() {
      if (state === GameState.MENU) {
        if (input.consumeAction('confirm')) {
          startPlay();
        }
        return;
      }

      if (state === GameState.FAILED) {
        if (input.consumeAction('reset') || input.consumeAction('confirm')) {
          restartFailedLevel();
        }
        return;
      }

      if (state === GameState.COMPLETED) {
        if (input.consumeAction('confirm')) {
          const hasNext = activeLevel && activeLevel.index < levels.getLevelCount();
          if (hasNext) advanceToNextLevel();
          else restartFailedLevel();
        } else if (input.consumeAction('reset')) {
          restartFailedLevel();
        }
        return;
      }

      if (state === GameState.PLAYING || state === GameState.PAUSED) {
        if (input.consumeAction('pause')) {
          togglePause();
          return;
        }
      }

      if (state !== GameState.PLAYING) return;

      if (input.consumeAction('reset')) {
        resetBay(false);
      }

      if (input.consumeAction('interact')) {
        player.triggerInteract();
        const p = player.getState();
        const result = puzzles.interactNear(p.x, p.y);
        if (!result.interacted) {
          ui.showToast('Move near an optical node and press E to inspect.', 'amber');
        }
      }
    }

    function updateFps(dt) {
      fpsAccumulator += dt;
      fpsFrames += 1;
      if (fpsAccumulator >= 0.4) {
        currentFps = Math.round(fpsFrames / fpsAccumulator);
        fpsAccumulator = 0;
        fpsFrames = 0;
      }
    }

    function update(dt, timestamp) {
      if (state === GameState.LOADING) {
        const progress = (timestamp - loadStartMs) / Config.LOADING_MIN_MS;
        ui.updateLoadingProgress(progress);
        if (progress >= 1) {
          setState(GameState.MENU);
        }
        renderer.update(dt);
        return;
      }

      handleActions();

      if (state === GameState.PLAYING) {
        player.update(dt, input, activeLevel);
        const pState = player.getState();
        const hazard = collision.checkChannelHazard(pState, activeLevel.channels);
        const obsHazard = collision.checkMovingObstacleHazard(pState, activeLevel.movingObstacles);
        if (hazard.hit) {
          puzzles.notifyHazardHit(hazard.channel);
          player.spawn(activeLevel.spawn);
        } else if (obsHazard.hit) {
          puzzles.notifyObstacleHit(obsHazard.obstacle);
          player.spawn(activeLevel.spawn);
        }
        puzzles.update(dt, player.getState());
        tutorial.update(player.getState(), puzzles.getState());
        renderer.update(dt);
      } else if (state === GameState.MENU) {
        puzzles.update(dt * 0.5, null);
        renderer.update(dt);
      }
      // In PAUSED state, simulation and particle updates stay frozen.
    }

    function render() {
      renderer.render(
        {
          level: activeLevel,
          player: player.getState(),
          puzzleState: puzzles.getState(),
          tutorialState: tutorial.getState(),
          pointer: input.getPointer(),
          state
        },
        elapsedSec
      );

      if (state === GameState.FAILED) {
        if (input.consumeAction('reset') || input.consumeAction('confirm')) {
          restartFailedLevel();
        }
        return;
      }

      if (state === GameState.COMPLETED) {
        if (input.consumeAction('confirm')) {
          const hasNext = activeLevel && activeLevel.index < levels.getLevelCount();
          if (hasNext) advanceToNextLevel();
          else restartFailedLevel();
        } else if (input.consumeAction('reset')) {
          restartFailedLevel();
        }
        return;
      }

      if (state === GameState.PLAYING || state === GameState.PAUSED || state === GameState.FAILED) {
        ui.updateHUD({
          gameTitle: Config.TITLE,
          levelIndex: activeLevel.index,
          levelName: activeLevel.subtitle || activeLevel.name,
          isGuided: Boolean(activeLevel.isGuided),
          guideText: activeLevel.guideText || '',
          tutorialState: tutorial.getState(),
          puzzleState: puzzles.getState(),
          player: player.getState(),
          pointer: input.getPointer(),
          fps: currentFps
        });
      }
    }

    function tick(timestamp) {
      if (!running) return;

      if (lastTimestamp === 0) {
        lastTimestamp = timestamp;
      }

      const rawDt = (timestamp - lastTimestamp) / 1000;
      const dt = Math.min(Math.max(rawDt, 0), Config.MAX_DT);
      lastTimestamp = timestamp;

      if (state !== GameState.PAUSED && state !== GameState.FAILED && state !== GameState.COMPLETED) {
        elapsedSec += dt;
      }

      updateFps(dt);
      update(dt, timestamp);
      render();

      input.endFrame();
      rafId = window.requestAnimationFrame(tick);
    }

    function start() {
      if (running) return;
      ui.init();
      renderer.resize();
      const saved = progression.load(levels.getLevelCount());
      levels.setLevelByIndex(saved.currentLevelIndex);
      loadActiveLevel();
      refreshMenuLevels();
      input.bind();
      wireEvents();

      setState(GameState.LOADING);
      loadStartMs = performance.now();
      running = true;
      lastTimestamp = 0;
      rafId = window.requestAnimationFrame(tick);
    }

    function stop() {
      running = false;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      input.destroy();
      window.removeEventListener('resize', renderer.resize);
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
    }

    return {
      start,
      stop,
      getState: () => state,
      modules: { input, collision, levels, progression, interference, puzzles, tutorial, player, renderer, ui }
    };
  }

  namespace.modules.EngineModule = { createEngine };
})(window.CrucibleGame);
