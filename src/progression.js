/**
 * ProgressionModule
 * Reusable level-unlock and player-progress persistence using localStorage
 * with safe in-memory fallback. Automatically scales as new levels are added.
 */
(function (namespace) {
  'use strict';

  const STORAGE_KEY = 'g0514_crucible_progress_v1';

  function createProgressionModule(options) {
    const opts = options || {};
    const storageKey = opts.storageKey || STORAGE_KEY;

    let totalLevels = Math.max(1, opts.totalLevels || 1);
    let state = {
      highestUnlockedIndex: 0,
      currentLevelIndex: 0,
      completedLevelIds: []
    };

    function readStorage() {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          const raw = window.localStorage.getItem(storageKey);
          if (raw) {
            return JSON.parse(raw);
          }
        }
      } catch (_) {
        // Ignore storage access errors (e.g. private mode / sandboxed iframe).
      }
      return null;
    }

    function writeStorage() {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(storageKey, JSON.stringify(state));
          return true;
        }
      } catch (_) {
        // Ignore storage write errors.
      }
      return false;
    }

    function sanitize(parsed) {
      const data = parsed && typeof parsed === 'object' ? parsed : {};
      const maxIdx = Math.max(0, totalLevels - 1);
      const completed = Array.isArray(data.completedLevelIds)
        ? data.completedLevelIds.filter((id) => typeof id === 'string')
        : [];

      let highest = Number.isInteger(data.highestUnlockedIndex)
        ? Math.max(0, data.highestUnlockedIndex)
        : 0;
      // Ensure unlocking scales smoothly if completed levels >= highest.
      highest = Math.max(highest, Math.min(maxIdx, completed.length));

      const current = Number.isInteger(data.currentLevelIndex)
        ? Math.max(0, Math.min(Math.min(highest, maxIdx), data.currentLevelIndex))
        : 0;

      return {
        highestUnlockedIndex: highest,
        currentLevelIndex: current,
        completedLevelIds: Array.from(new Set(completed))
      };
    }

    function load(levelCount) {
      if (typeof levelCount === 'number' && levelCount > 0) {
        totalLevels = levelCount;
      }
      state = sanitize(readStorage());
      writeStorage();
      return getState();
    }

    function isUnlocked(index) {
      return index >= 0 && index < totalLevels && index <= state.highestUnlockedIndex;
    }

    function isCompleted(levelId) {
      return state.completedLevelIds.includes(levelId);
    }

    function setCurrentIndex(index) {
      if (!isUnlocked(index)) return false;
      state.currentLevelIndex = index;
      writeStorage();
      return true;
    }

    function markCompleted(levelId, levelIndex, levelCount) {
      if (typeof levelCount === 'number' && levelCount > 0) {
        totalLevels = levelCount;
      }
      if (levelId && !state.completedLevelIds.includes(levelId)) {
        state.completedLevelIds.push(levelId);
      }
      const nextUnlock = levelIndex + 1;
      if (nextUnlock > state.highestUnlockedIndex) {
        state.highestUnlockedIndex = nextUnlock;
      }
      writeStorage();
      return {
        unlockedNext: nextUnlock < totalLevels,
        nextIndex: Math.min(nextUnlock, totalLevels - 1),
        state: getState()
      };
    }

    function resetProgress() {
      state = {
        highestUnlockedIndex: 0,
        currentLevelIndex: 0,
        completedLevelIds: []
      };
      writeStorage();
      return getState();
    }

    function getState() {
      return {
        highestUnlockedIndex: state.highestUnlockedIndex,
        currentLevelIndex: state.currentLevelIndex,
        completedLevelIds: [...state.completedLevelIds]
      };
    }

    return {
      load,
      isUnlocked,
      isCompleted,
      setCurrentIndex,
      markCompleted,
      resetProgress,
      getState
    };
  }

  namespace.modules.ProgressionModule = { createProgressionModule };
})(window.CrucibleGame);
