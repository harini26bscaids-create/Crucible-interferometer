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
      spawn: { x: 356, y: 592 },
      walls: [
        // Stepped riveted steel platforms reachable via jumping.
        { id: 'pillar-north', x: 548, y: 404, w: 184, h: 24, label: 'BAFFLE-N' },
        { id: 'pillar-south', x: 548, y: 516, w: 184, h: 24, label: 'BAFFLE-S' }
      ],
      // Optical anchor pedestals positioned on floor and platforms for E-key inspection.
      puzzleNodes: [
        { id: 'emitter-alpha', type: 'emitter', x: 276, y: 564, angleDeg: 0, label: 'SRC-A' },
        { id: 'mirror-north', type: 'mirror', x: 640, y: 374, angleDeg: 135, label: 'M-01' },
        { id: 'splitter-main', type: 'splitter', x: 640, y: 486, angleDeg: 45, label: 'BS-01' },
        { id: 'receiver-core', type: 'receiver', x: 1004, y: 564, angleDeg: 180, label: 'DET-01' }
      ],
      // Narrow molten-lava channels embedded in the bay floor (central hazard & cooling mechanic).
      channels: [
        {
          id: 'slag-channel-west',
          label: 'CH-01',
          x: 428,
          y: 590,
          w: 96,
          h: 22,
          flowDir: 1,
          phaseOffset: 0,
          sourceA: { amplitude: 1, direction: 1, phase: 0, propagation: 1 },
          sourceB: { amplitude: 1, direction: 1, phase: 0, propagation: 1 },
          state: 'molten',
          crustProgress: 0,
          controllerNodeId: 'emitter-alpha'
        },
        {
          id: 'slag-channel-east',
          label: 'CH-02',
          x: 760,
          y: 590,
          w: 108,
          h: 22,
          flowDir: -1,
          phaseOffset: 0,
          sourceA: { amplitude: 1, direction: 1, phase: 0, propagation: 1 },
          sourceB: { amplitude: 1, direction: -1, phase: 0, propagation: 1 },
          state: 'molten',
          crustProgress: 0,
          controllerNodeId: 'splitter-main'
        }
      ],
      // Mechanical wave-splitters mounted on rails beside molten channels.
      waveSplitters: [
        {
          id: 'wave-splitter-west',
          label: 'WS-01',
          channelId: 'slag-channel-west',
          positionIndex: 0,
          positions: [
            { x: 400, y: 556, flowDir: 1, phaseOffset: 0, modeLabel: 'FWD · 0°' },
            { x: 476, y: 556, flowDir: -1, phaseOffset: Math.PI, modeLabel: 'REV · 180°' },
            { x: 544, y: 556, flowDir: 1, phaseOffset: Math.PI * 0.5, modeLabel: 'QUAD · 90°' }
          ]
        },
        {
          id: 'wave-splitter-east',
          label: 'WS-02',
          channelId: 'slag-channel-east',
          positionIndex: 0,
          positions: [
            { x: 742, y: 556, flowDir: -1, phaseOffset: 0, modeLabel: 'REV · 0°' },
            { x: 814, y: 556, flowDir: 1, phaseOffset: Math.PI * 0.5, modeLabel: 'FWD · 90°' },
            { x: 888, y: 556, flowDir: -1, phaseOffset: Math.PI, modeLabel: 'REV · 180°' }
          ]
        }
      ],
      // Metadata for future puzzle rules (not enforced yet).
      puzzleConfig: {
        mode: 'interference',
        targetPhaseShift: Math.PI,
        requiredDetectors: 2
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
