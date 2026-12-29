/**
 * LevelsModule
 * Stores structured level definitions and provides lookup helpers.
 * Starts with Bay 01 ("Calibration Bay") as a minimal sandbox ready for expansion.
 */
(function (namespace) {
  'use strict';

  const LEVEL_DATA = [
    {
      id: 'bay-01',
      index: 1,
      name: '01 · Calibration',
      subtitle: 'Crucible Foundry Sandbox',
      // Elevated steel calibration platform centered inside the molten-lava foundry chasm.
      bounds: { x: 196, y: 204, w: 888, h: 408 },
      spawn: { x: 348, y: 492 },
      walls: [
        // Heavy riveted thermal-baffle manifolds anchored on the platform deck.
        { id: 'pillar-north', x: 548, y: 250, w: 184, h: 34, label: 'BAFFLE-N' },
        { id: 'pillar-south', x: 548, y: 528, w: 184, h: 34, label: 'BAFFLE-S' }
      ],
      // Optical anchor pedestals aligned cleanly along orthogonal brass deck channels.
      puzzleNodes: [
        { id: 'emitter-alpha', type: 'emitter', x: 276, y: 344, angleDeg: 0, label: 'SRC-A' },
        { id: 'mirror-north', type: 'mirror', x: 640, y: 344, angleDeg: 135, label: 'M-01' },
        { id: 'splitter-main', type: 'splitter', x: 640, y: 436, angleDeg: 45, label: 'BS-01' },
        { id: 'receiver-core', type: 'receiver', x: 1004, y: 436, angleDeg: 180, label: 'DET-01' }
      ],
      // Metadata for future puzzle rules (not enforced yet).
      puzzleConfig: {
        mode: 'scaffold',
        targetPhaseShift: 0,
        requiredDetectors: 1
      }
    }
  ];

  function createLevelsModule() {
    let currentIndex = 0;

    function cloneLevel(level) {
      return JSON.parse(JSON.stringify(level));
    }

    function getCurrentLevel() {
      return cloneLevel(LEVEL_DATA[currentIndex]);
    }

    function getLevelById(id) {
      const found = LEVEL_DATA.find((level) => level.id === id);
      return found ? cloneLevel(found) : null;
    }

    function getLevelCount() {
      return LEVEL_DATA.length;
    }

    function setLevelByIndex(index) {
      if (index < 0 || index >= LEVEL_DATA.length) return false;
      currentIndex = index;
      return true;
    }

    function listLevels() {
      return LEVEL_DATA.map((level) => ({
        id: level.id,
        index: level.index,
        name: level.name,
        subtitle: level.subtitle
      }));
    }

    return {
      getCurrentLevel,
      getLevelById,
      getLevelCount,
      setLevelByIndex,
      listLevels
    };
  }

  namespace.modules.LevelsModule = { createLevelsModule };
})(window.CrucibleGame);
