/**
 * ProgressionModule
 * Reusable level-unlock and completion persistence backed by localStorage.
 * Safely handles unavailable storage (e.g. private browsing or headless tests).
 */
(function (namespace) {
  'use strict';

  const STORAGE_KEY = 'g0514_crucible_progress_v1';

  function createProgressionModule(options) {
    const storage =
      (options && options.storage) ||
      (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);

    let state = {
      highestUnlockedIndex: 0,
      currentIndex: 0,
      completedIds: []
    };

    function load() {
      if (!storage) return getState();
      try {
        const raw = storage.getItem(STORAGE_KEY);
        if (!raw) return getState();
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          state.highestUnlockedIndex = Math.max(0, Number(parsed.highestUnlockedIndex || 0));
          state.currentIndex = Math.max(
            0,
            Math.min(state.highestUnlockedIndex, Number(parsed.currentIndex || 0))
          );
          state.completedIds = Array.isArray(parsed.completedIds)
            ? parsed.completedIds.filter((id) => typeof id === 'string')
            : [];
        }
      } catch (err) {
        // Ignore malformed or blocked storage gracefully.
      }
      return getState();
    }

    function save() {
      if (!storage) return false;
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(state));
        return true;
      } catch (err) {
        return false;
      }
    }

    function isUnlocked(index) {
      return index >= 0 && index <= state.highestUnlockedIndex;
    }

    function isCompleted(levelId) {
      return state.completedIds.includes(levelId);
    }

    function setCurrentIndex(index, totalLevels) {
      const maxIdx = typeof totalLevels === 'number' ? Math.max(0, totalLevels - 1) : index;
      const clamped = Math.max(0, Math.min(maxIdx, index));
      if (!isUnlocked(clamped)) return false;
      state.currentIndex = clamped;
      save();
      return true;
    }

    function unlockNext(completedIndex, levelId, totalLevels) {
      if (levelId && !state.completedIds.includes(levelId)) {
        state.completedIds.push(levelId);
      }
      const nextIndex = completedIndex + 1;
      const maxIndex = typeof totalLevels === 'number' ? Math.max(0, totalLevels - 1) : nextIndex;
      if (nextIndex <= maxIndex && nextIndex > state.highestUnlockedIndex) {
        state.highestUnlockedIndex = nextIndex;
      }
      save();
      return getState();
    }

    function resetProgress() {
      state = {
        highestUnlockedIndex: 0,
        currentIndex: 0,
        completedIds: []
      };
      save();
      return getState();
    }

    function getState() {
      return {
        highestUnlockedIndex: state.highestUnlockedIndex,
        currentIndex: state.currentIndex,
        completedIds: [...state.completedIds]
      };
    }

    return {
      load,
      save,
      isUnlocked,
      isCompleted,
      setCurrentIndex,
      unlockNext,
      resetProgress,
      getState
    };
  }

  namespace.modules.ProgressionModule = {
    createProgressionModule,
    STORAGE_KEY
  };
})(window.CrucibleGame);
