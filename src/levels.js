/**
 * LevelsModule
 * Stores structured level definitions and provides lookup helpers.
 * Level 1 ("Foundry Initiation") is a calm, guided starter stage.
 * Level 2 ("Coupled Resonance") introduces dual channels and coupled gear trains.
 */
(function (namespace) {
  'use strict';

  const LEVEL_DATA = [
    {
      id: 'bay-01',
      index: 1,
      name: '01 · Foundry Initiation',
      subtitle: 'Foundry Initiation',
      isGuided: true,
      guideText: 'Walk to WS-01 and press [E] to align REV · 180° and cancel the ripples.',
      bounds: { x: 196, y: 204, w: 888, h: 408 },
      spawn: { x: 320, y: 592 },
      walls: [
        // Single gentle elevated platform for optional exploration above the channel.
        { id: 'platform-center', x: 548, y: 452, w: 184, h: 24, label: 'CATWALK-01' }
      ],
      puzzleNodes: [
        { id: 'emitter-init', type: 'emitter', x: 256, y: 564, angleDeg: 0, label: 'SRC-A' },
        { id: 'receiver-init', type: 'receiver', x: 1004, y: 564, angleDeg: 180, label: 'DET-01' }
      ],
      // Single molten-slag channel with two simple ripple sources and slow, forgiving cooling.
      channels: [
        {
          id: 'slag-channel-init',
          label: 'CH-01',
          x: 560,
          y: 590,
          w: 160,
          h: 22,
          flowDir: 1,
          phaseOffset: 0,
          sourceA: { amplitude: 1, direction: 1, phase: 0, propagation: 1 },
          sourceB: { amplitude: 1, direction: 1, phase: 0, propagation: 1 },
          state: 'molten',
          crustProgress: 0,
          coolingTimer: {
            enabled: true,
            durationSec: 45,
            warningSec: 10,
            coolingSpeed: 0.35
          }
        }
      ],
      // Single movable wave-splitter teaching destructive cancellation (FWD 0° -> REV 180°).
      waveSplitters: [
        {
          id: 'wave-splitter-init',
          label: 'WS-01',
          channelId: 'slag-channel-init',
          positionIndex: 0,
          positions: [
            { x: 472, y: 556, flowDir: 1, phaseOffset: 0, modeLabel: 'FWD · 0°' },
            { x: 532, y: 556, flowDir: -1, phaseOffset: Math.PI, modeLabel: 'REV · 180°' }
          ]
        }
      ],
      // Single uncoupled synchronization ring showing clear alignment feedback.
      puzzleRings: [
        {
          id: 'ring-init',
          label: 'RNG-01',
          x: 640,
          y: 516,
          radius: 30,
          teeth: 12,
          direction: 1,
          stepCount: 2,
          phaseIndex: 0,
          syncTargetIndex: 1,
          linkedSplitterId: 'wave-splitter-init',
          channelId: 'slag-channel-init',
          coupledTo: []
        }
      ],
      coupledGears: [],
      puzzleConfig: {
        mode: 'guided-interference',
        targetPhaseShift: Math.PI,
        requiredDetectors: 1,
        coolingSpeed: 0.35,
        penaltySec: 2
      }
    },
    {
      id: 'bay-02',
      index: 2,
      name: '02 · Split-Lane Synchronization',
      subtitle: 'Split-Lane Synchronization',
      isGuided: false,
      guideText: 'WS-01 and WS-02 are coupled by gears — coordinate both lanes to stabilize CH-01 and CH-02.',
      bounds: { x: 196, y: 204, w: 888, h: 408 },
      spawn: { x: 356, y: 592 },
      walls: [
        { id: 'pillar-north', x: 548, y: 404, w: 184, h: 24, label: 'BAFFLE-N' },
        { id: 'pillar-south', x: 548, y: 516, w: 184, h: 24, label: 'BAFFLE-S' }
      ],
      puzzleNodes: [
        { id: 'emitter-alpha', type: 'emitter', x: 276, y: 564, angleDeg: 0, label: 'SRC-A' },
        { id: 'mirror-north', type: 'mirror', x: 640, y: 374, angleDeg: 135, label: 'M-01' },
        { id: 'splitter-main', type: 'splitter', x: 640, y: 486, angleDeg: 45, label: 'BS-01' },
        { id: 'receiver-core', type: 'receiver', x: 1004, y: 564, angleDeg: 180, label: 'DET-01' }
      ],
      // Two separate molten-slag channels with distinct opposing ripple patterns.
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
          waveNumber: 1.0,
          sourceA: { amplitude: 1, direction: 1, phase: 0, propagation: 1 },
          sourceB: { amplitude: 1, direction: 1, phase: 0, propagation: 1 },
          state: 'molten',
          crustProgress: 0,
          controllerNodeId: 'emitter-alpha',
          coolingTimer: {
            enabled: true,
            durationSec: 28,
            warningSec: 8,
            criticalSec: 4,
            coolingSpeed: 0.65
          }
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
          waveNumber: 1.1,
          sourceA: { amplitude: 1, direction: -1, phase: Math.PI * 0.5, propagation: 1 },
          sourceB: { amplitude: 1, direction: -1, phase: 0, propagation: 1 },
          state: 'molten',
          crustProgress: 0,
          controllerNodeId: 'splitter-main',
          coolingTimer: {
            enabled: true,
            durationSec: 24,
            warningSec: 8,
            criticalSec: 4,
            coolingSpeed: 0.65
          }
        }
      ],
      waveSplitters: [
        {
          id: 'wave-splitter-west',
          label: 'WS-01',
          channelId: 'slag-channel-west',
          positionIndex: 0,
          positions: [
            { x: 400, y: 556, flowDir: 1, phaseOffset: 0, modeLabel: 'FWD · 0°' },
            { x: 476, y: 556, flowDir: -1, phaseOffset: Math.PI, modeLabel: 'REV · 180°' },
            { x: 544, y: 556, flowDir: -1, phaseOffset: Math.PI * 0.5, modeLabel: 'REV · 90°' }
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
            { x: 888, y: 556, flowDir: 1, phaseOffset: Math.PI * 1.5, modeLabel: 'FWD · 270°' }
          ]
        }
      ],
      // Mutually coupled neighboring puzzle rings with distinct tooth counts & ratios.
      puzzleRings: [
        {
          id: 'ring-west',
          label: 'RNG-W',
          x: 476,
          y: 476,
          radius: 34,
          teeth: 12,
          direction: 1,
          stepCount: 3,
          phaseIndex: 0,
          syncTargetIndex: 1,
          linkedSplitterId: 'wave-splitter-west',
          channelId: 'slag-channel-west',
          coupledTo: [
            { ringId: 'ring-east', splitterId: 'wave-splitter-east', stepDelta: 1 }
          ]
        },
        {
          id: 'ring-east',
          label: 'RNG-E',
          x: 814,
          y: 476,
          radius: 30,
          teeth: 10,
          direction: -1,
          stepCount: 3,
          phaseIndex: 0,
          syncTargetIndex: 2,
          linkedSplitterId: 'wave-splitter-east',
          channelId: 'slag-channel-east',
          coupledTo: [
            { ringId: 'ring-west', splitterId: 'wave-splitter-west', stepDelta: 2 }
          ]
        }
      ],
      coupledGears: [
        {
          id: 'gear-train-1',
          x: 562,
          y: 476,
          size: 'large',
          teeth: 10,
          direction: -1,
          ratio: 1.2,
          driverRingId: 'ring-west'
        },
        {
          id: 'gear-train-2',
          x: 646,
          y: 476,
          size: 'medium',
          teeth: 8,
          direction: 1,
          ratio: 1.5,
          driverRingId: 'ring-west'
        },
        {
          id: 'gear-train-3',
          x: 726,
          y: 476,
          size: 'small',
          teeth: 6,
          direction: -1,
          ratio: 2.0,
          driverRingId: 'ring-west'
        }
      ],
      puzzleConfig: {
        mode: 'interference',
        targetPhaseShift: Math.PI,
        requiredDetectors: 2,
        coolingSpeed: 0.65,
        penaltySec: 3,
        syncWindowSec: 10
      }
    },
    {
      id: 'bay-03',
      index: 3,
      name: '03 · Gearbound Resonance',
      subtitle: 'Gearbound Resonance',
      isGuided: false,
      guideText: '3-ring coupled gear train! Synchronize RNG-W, RNG-C, and RNG-E together.',
      bounds: { x: 196, y: 204, w: 888, h: 408 },
      spawn: { x: 356, y: 592 },
      walls: [
        { id: 'baffle-west', x: 420, y: 404, w: 152, h: 24, label: 'BAFFLE-W' },
        { id: 'baffle-east', x: 708, y: 404, w: 152, h: 24, label: 'BAFFLE-E' },
        { id: 'baffle-mid', x: 564, y: 516, w: 152, h: 24, label: 'BAFFLE-C' }
      ],
      puzzleNodes: [
        { id: 'emitter-g3', type: 'emitter', x: 276, y: 564, angleDeg: 0, label: 'SRC-A' },
        { id: 'splitter-g3', type: 'splitter', x: 640, y: 486, angleDeg: 45, label: 'BS-01' },
        { id: 'receiver-g3', type: 'receiver', x: 1004, y: 564, angleDeg: 180, label: 'DET-01' }
      ],
      channels: [
        {
          id: 'slag-channel-g3-w',
          label: 'CH-01',
          x: 428,
          y: 590,
          w: 96,
          h: 22,
          flowDir: 1,
          phaseOffset: 0,
          waveNumber: 1.0,
          sourceA: { amplitude: 1, direction: 1, phase: 0, propagation: 1 },
          sourceB: { amplitude: 1, direction: 1, phase: 0, propagation: 1 },
          state: 'molten',
          crustProgress: 0,
          controllerNodeId: 'emitter-g3',
          coolingTimer: {
            enabled: true,
            durationSec: 26,
            warningSec: 8,
            criticalSec: 4,
            coolingSpeed: 0.72
          }
        },
        {
          id: 'slag-channel-g3-e',
          label: 'CH-02',
          x: 760,
          y: 590,
          w: 108,
          h: 22,
          flowDir: -1,
          phaseOffset: 0,
          waveNumber: 1.1,
          sourceA: { amplitude: 1, direction: -1, phase: 0, propagation: 1 },
          sourceB: { amplitude: 1, direction: -1, phase: 0, propagation: 1 },
          state: 'molten',
          crustProgress: 0,
          controllerNodeId: 'splitter-g3',
          coolingTimer: {
            enabled: true,
            durationSec: 24,
            warningSec: 8,
            criticalSec: 4,
            coolingSpeed: 0.72
          }
        }
      ],
      waveSplitters: [
        {
          id: 'wave-splitter-g3-w',
          label: 'WS-01',
          channelId: 'slag-channel-g3-w',
          positionIndex: 0,
          positions: [
            { x: 396, y: 556, flowDir: 1, phaseOffset: 0, modeLabel: 'FWD · 0°' },
            { x: 448, y: 556, flowDir: -1, phaseOffset: Math.PI * 0.5, modeLabel: 'REV · 90°' },
            { x: 498, y: 556, flowDir: 1, phaseOffset: Math.PI * 1.5, modeLabel: 'FWD · 270°' },
            { x: 548, y: 556, flowDir: -1, phaseOffset: Math.PI, modeLabel: 'REV · 180°' }
          ]
        },
        {
          id: 'wave-splitter-g3-e',
          label: 'WS-02',
          channelId: 'slag-channel-g3-e',
          positionIndex: 0,
          positions: [
            { x: 740, y: 556, flowDir: -1, phaseOffset: 0, modeLabel: 'REV · 0°' },
            { x: 790, y: 556, flowDir: 1, phaseOffset: Math.PI * 0.5, modeLabel: 'FWD · 90°' },
            { x: 840, y: 556, flowDir: 1, phaseOffset: Math.PI, modeLabel: 'FWD · 180°' },
            { x: 890, y: 556, flowDir: -1, phaseOffset: Math.PI * 1.5, modeLabel: 'REV · 270°' }
          ]
        }
      ],
      // Three connected puzzle rings: shifting WS-01 or WS-02 rotates connected rings via gear ratios.
      puzzleRings: [
        {
          id: 'ring-g3-w',
          label: 'RNG-W',
          x: 476,
          y: 476,
          radius: 34,
          teeth: 16,
          direction: 1,
          stepCount: 4,
          phaseIndex: 0,
          syncTargetIndex: 3,
          linkedSplitterId: 'wave-splitter-g3-w',
          channelId: 'slag-channel-g3-w',
          coupledTo: [
            { ringId: 'ring-g3-c', stepDelta: 1 },
            { ringId: 'ring-g3-e', splitterId: 'wave-splitter-g3-e', stepDelta: 1 }
          ]
        },
        {
          id: 'ring-g3-c',
          label: 'RNG-C',
          x: 640,
          y: 382,
          radius: 28,
          teeth: 10,
          direction: 1,
          stepCount: 4,
          phaseIndex: 0,
          syncTargetIndex: 2,
          linkedSplitterId: null,
          channelId: null,
          coupledTo: []
        },
        {
          id: 'ring-g3-e',
          label: 'RNG-E',
          x: 814,
          y: 476,
          radius: 30,
          teeth: 12,
          direction: -1,
          stepCount: 4,
          phaseIndex: 0,
          syncTargetIndex: 2,
          linkedSplitterId: 'wave-splitter-g3-e',
          channelId: 'slag-channel-g3-e',
          coupledTo: [
            { ringId: 'ring-g3-c', stepDelta: 1 },
            { ringId: 'ring-g3-w', splitterId: 'wave-splitter-g3-w', stepDelta: 2 }
          ]
        }
      ],
      coupledGears: [
        {
          id: 'gear-g3-1',
          x: 562,
          y: 476,
          size: 'large',
          teeth: 10,
          direction: -1,
          ratio: 1.35,
          driverRingId: 'ring-g3-w'
        },
        {
          id: 'gear-g3-2',
          x: 646,
          y: 476,
          size: 'medium',
          teeth: 8,
          direction: 1,
          ratio: 1.75,
          driverRingId: 'ring-g3-c'
        },
        {
          id: 'gear-g3-3',
          x: 726,
          y: 476,
          size: 'small',
          teeth: 6,
          direction: -1,
          ratio: 2.35,
          driverRingId: 'ring-g3-e'
        }
      ],
      puzzleConfig: {
        mode: 'interference',
        targetPhaseShift: Math.PI,
        requiredDetectors: 2,
        requireAllRingsSynced: true,
        coolingSpeed: 0.72,
        penaltySec: 3,
        syncWindowSec: 8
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
