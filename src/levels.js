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
    },
    {
      id: 'bay-04',
      index: 4,
      name: '04 · Furnace of Fractured Waves',
      subtitle: 'Furnace of Fractured Waves',
      isGuided: false,
      guideText: 'Faster cooling, moving pistons, and surging CH-02 ripples! Lock all 3 lanes between surges.',
      bounds: { x: 196, y: 204, w: 888, h: 408 },
      spawn: { x: 236, y: 592 },
      walls: [
        { id: 'g4-step-west', x: 388, y: 516, w: 132, h: 24, label: 'DECK-W' },
        { id: 'g4-step-east', x: 760, y: 516, w: 132, h: 24, label: 'DECK-E' },
        { id: 'g4-bridge-west', x: 460, y: 410, w: 120, h: 24, label: 'SPAN-W' },
        { id: 'g4-bridge-east', x: 700, y: 410, w: 120, h: 24, label: 'SPAN-E' }
      ],
      // Rhythmic moving thermal pistons guarding the lower-to-upper foundry approaches.
      movingObstacles: [
        {
          id: 'piston-west',
          label: 'PST-W',
          baseX: 344,
          baseY: 500,
          w: 28,
          h: 40,
          axis: 'y',
          range: 54,
          speed: 1.55,
          phase: 0
        },
        {
          id: 'piston-east',
          label: 'PST-E',
          baseX: 908,
          baseY: 500,
          w: 28,
          h: 40,
          axis: 'y',
          range: 54,
          speed: 1.55,
          phase: Math.PI
        }
      ],
      puzzleNodes: [
        { id: 'emitter-g4', type: 'emitter', x: 236, y: 564, angleDeg: 0, label: 'SRC-A' },
        { id: 'splitter-g4-1', type: 'splitter', x: 454, y: 486, angleDeg: 45, label: 'BS-01' },
        { id: 'mirror-g4-1', type: 'mirror', x: 640, y: 380, angleDeg: 135, label: 'M-01' },
        { id: 'splitter-g4-2', type: 'splitter', x: 826, y: 486, angleDeg: 45, label: 'BS-02' },
        { id: 'receiver-g4', type: 'receiver', x: 1036, y: 564, angleDeg: 180, label: 'DET-01' }
      ],
      guideLinks: [
        ['emitter-g4', 'splitter-g4-1'],
        ['splitter-g4-1', 'mirror-g4-1'],
        ['mirror-g4-1', 'splitter-g4-2'],
        ['splitter-g4-1', 'splitter-g4-2'],
        ['splitter-g4-2', 'receiver-g4']
      ],
      // Three molten channels across lower and elevated branching paths.
      channels: [
        {
          id: 'slag-channel-g4-w',
          label: 'CH-01',
          x: 280,
          y: 590,
          w: 112,
          h: 22,
          flowDir: 1,
          phaseOffset: 0,
          waveNumber: 1.0,
          sourceA: { amplitude: 1, direction: 1, phase: 0, propagation: 1 },
          sourceB: { amplitude: 1, direction: 1, phase: 0, propagation: 1 },
          state: 'molten',
          crustProgress: 0,
          controllerNodeId: 'emitter-g4',
          coolingTimer: {
            enabled: true,
            durationSec: 24,
            warningSec: 8,
            criticalSec: 4,
            coolingSpeed: 0.92
          }
        },
        {
          id: 'slag-channel-g4-c',
          label: 'CH-02',
          x: 580,
          y: 410,
          w: 120,
          h: 22,
          flowDir: -1,
          phaseOffset: 0,
          waveNumber: 1.12,
          sourceA: { amplitude: 1, direction: -1, phase: Math.PI * 0.5, propagation: 1 },
          sourceB: { amplitude: 1, direction: -1, phase: 0, propagation: 1 },
          state: 'molten',
          crustProgress: 0,
          controllerNodeId: 'mirror-g4-1',
          unstable: {
            enabled: true,
            calmSec: 5.5,
            warningLeadSec: 2.0,
            surgeSec: 2.5
          },
          coolingTimer: {
            enabled: true,
            durationSec: 22,
            warningSec: 8,
            criticalSec: 4,
            coolingSpeed: 0.92
          }
        },
        {
          id: 'slag-channel-g4-e',
          label: 'CH-03',
          x: 888,
          y: 590,
          w: 112,
          h: 22,
          flowDir: 1,
          phaseOffset: 0,
          waveNumber: 1.06,
          sourceA: { amplitude: 1, direction: 1, phase: Math.PI, propagation: 1 },
          sourceB: { amplitude: 1, direction: 1, phase: 0, propagation: 1 },
          state: 'molten',
          crustProgress: 0,
          controllerNodeId: 'splitter-g4-2',
          coolingTimer: {
            enabled: true,
            durationSec: 20,
            warningSec: 8,
            criticalSec: 4,
            coolingSpeed: 0.92
          }
        }
      ],
      waveSplitters: [
        {
          id: 'wave-splitter-g4-w',
          label: 'WS-01',
          channelId: 'slag-channel-g4-w',
          positionIndex: 0,
          positions: [
            { x: 264, y: 556, flowDir: 1, phaseOffset: 0, modeLabel: 'FWD · 0°' },
            { x: 312, y: 556, flowDir: -1, phaseOffset: Math.PI, modeLabel: 'REV · 180°' },
            { x: 360, y: 556, flowDir: -1, phaseOffset: Math.PI * 0.5, modeLabel: 'REV · 90°' },
            { x: 408, y: 556, flowDir: 1, phaseOffset: Math.PI * 1.5, modeLabel: 'FWD · 270°' }
          ]
        },
        {
          id: 'wave-splitter-g4-c',
          label: 'WS-02',
          channelId: 'slag-channel-g4-c',
          positionIndex: 0,
          positions: [
            { x: 548, y: 374, flowDir: -1, phaseOffset: 0, modeLabel: 'REV · 0°' },
            { x: 604, y: 374, flowDir: 1, phaseOffset: Math.PI * 0.5, modeLabel: 'FWD · 90°' },
            { x: 660, y: 374, flowDir: 1, phaseOffset: Math.PI * 1.5, modeLabel: 'FWD · 270°' },
            { x: 716, y: 374, flowDir: -1, phaseOffset: Math.PI, modeLabel: 'REV · 180°' }
          ]
        },
        {
          id: 'wave-splitter-g4-e',
          label: 'WS-03',
          channelId: 'slag-channel-g4-e',
          positionIndex: 0,
          positions: [
            { x: 860, y: 556, flowDir: 1, phaseOffset: 0, modeLabel: 'FWD · 0°' },
            { x: 906, y: 556, flowDir: -1, phaseOffset: Math.PI * 0.5, modeLabel: 'REV · 90°' },
            { x: 952, y: 556, flowDir: 1, phaseOffset: Math.PI, modeLabel: 'FWD · 180°' },
            { x: 998, y: 556, flowDir: -1, phaseOffset: 0, modeLabel: 'REV · 0°' }
          ]
        }
      ],
      puzzleRings: [
        {
          id: 'ring-g4-w',
          label: 'RNG-W',
          x: 420,
          y: 468,
          radius: 30,
          teeth: 14,
          direction: 1,
          stepCount: 4,
          phaseIndex: 0,
          syncTargetIndex: 1,
          linkedSplitterId: 'wave-splitter-g4-w',
          channelId: 'slag-channel-g4-w',
          coupledTo: [
            { ringId: 'ring-g4-c', splitterId: 'wave-splitter-g4-c', stepDelta: 1 }
          ]
        },
        {
          id: 'ring-g4-c',
          label: 'RNG-C',
          x: 640,
          y: 316,
          radius: 32,
          teeth: 16,
          direction: -1,
          stepCount: 4,
          phaseIndex: 0,
          syncTargetIndex: 2,
          linkedSplitterId: 'wave-splitter-g4-c',
          channelId: 'slag-channel-g4-c',
          coupledTo: [
            { ringId: 'ring-g4-e', splitterId: 'wave-splitter-g4-e', stepDelta: 1 }
          ]
        },
        {
          id: 'ring-g4-e',
          label: 'RNG-E',
          x: 860,
          y: 468,
          radius: 30,
          teeth: 12,
          direction: 1,
          stepCount: 4,
          phaseIndex: 0,
          syncTargetIndex: 3,
          linkedSplitterId: 'wave-splitter-g4-e',
          channelId: 'slag-channel-g4-e',
          coupledTo: [
            { ringId: 'ring-g4-w', splitterId: 'wave-splitter-g4-w', stepDelta: 2 }
          ]
        }
      ],
      coupledGears: [
        {
          id: 'gear-g4-1',
          x: 500,
          y: 468,
          size: 'large',
          teeth: 10,
          direction: -1,
          ratio: 1.25,
          driverRingId: 'ring-g4-w'
        },
        {
          id: 'gear-g4-2',
          x: 572,
          y: 356,
          size: 'medium',
          teeth: 8,
          direction: 1,
          ratio: 1.65,
          driverRingId: 'ring-g4-c'
        },
        {
          id: 'gear-g4-3',
          x: 708,
          y: 356,
          size: 'medium',
          teeth: 8,
          direction: -1,
          ratio: 1.65,
          driverRingId: 'ring-g4-c'
        },
        {
          id: 'gear-g4-4',
          x: 780,
          y: 468,
          size: 'small',
          teeth: 6,
          direction: 1,
          ratio: 2.25,
          driverRingId: 'ring-g4-e'
        }
      ],
      puzzleConfig: {
        mode: 'interference',
        targetPhaseShift: Math.PI,
        requiredDetectors: 3,
        requireAllRingsSynced: true,
        coolingSpeed: 0.92,
        penaltySec: 3,
        syncWindowSec: 9
      }
    },
    {
      id: 'bay-05',
      index: 5,
      name: '05 · Crucible Collapse',
      subtitle: 'Crucible Collapse',
      isGuided: false,
      guideText: 'FINAL CRUCIBLE: 4 coupled rings, 3 surging channels, rapid cooling. Sync all 4 rings before collapse!',
      bounds: { x: 196, y: 204, w: 888, h: 408 },
      spawn: { x: 236, y: 592 },
      walls: [
        { id: 'g5-step-west', x: 388, y: 516, w: 132, h: 24, label: 'DECK-W' },
        { id: 'g5-step-east', x: 760, y: 516, w: 132, h: 24, label: 'DECK-E' },
        { id: 'g5-bridge-west', x: 460, y: 410, w: 120, h: 24, label: 'SPAN-W' },
        { id: 'g5-bridge-east', x: 700, y: 410, w: 120, h: 24, label: 'SPAN-E' }
      ],
      movingObstacles: [
        {
          id: 'g5-piston-west',
          label: 'PST-W',
          baseX: 344,
          baseY: 500,
          w: 28,
          h: 40,
          axis: 'y',
          range: 56,
          speed: 1.95,
          phase: 0
        },
        {
          id: 'g5-piston-east',
          label: 'PST-E',
          baseX: 908,
          baseY: 500,
          w: 28,
          h: 40,
          axis: 'y',
          range: 56,
          speed: 1.95,
          phase: Math.PI
        }
      ],
      puzzleNodes: [
        { id: 'emitter-g5', type: 'emitter', x: 236, y: 564, angleDeg: 0, label: 'SRC-A' },
        { id: 'splitter-g5-1', type: 'splitter', x: 454, y: 486, angleDeg: 45, label: 'BS-01' },
        { id: 'mirror-g5-1', type: 'mirror', x: 560, y: 380, angleDeg: 135, label: 'M-01' },
        { id: 'mirror-g5-2', type: 'mirror', x: 720, y: 380, angleDeg: 45, label: 'M-02' },
        { id: 'splitter-g5-2', type: 'splitter', x: 826, y: 486, angleDeg: 45, label: 'BS-02' },
        { id: 'receiver-g5', type: 'receiver', x: 1036, y: 564, angleDeg: 180, label: 'DET-01' }
      ],
      guideLinks: [
        ['emitter-g5', 'splitter-g5-1'],
        ['splitter-g5-1', 'mirror-g5-1'],
        ['mirror-g5-1', 'mirror-g5-2'],
        ['mirror-g5-2', 'splitter-g5-2'],
        ['splitter-g5-1', 'splitter-g5-2'],
        ['splitter-g5-2', 'receiver-g5']
      ],
      channels: [
        {
          id: 'slag-channel-g5-w',
          label: 'CH-01',
          x: 276,
          y: 590,
          w: 112,
          h: 22,
          flowDir: 1,
          phaseOffset: 0,
          waveNumber: 1.0,
          sourceA: { amplitude: 1, direction: 1, phase: 0, propagation: 1 },
          sourceB: { amplitude: 1, direction: 1, phase: 0, propagation: 1 },
          state: 'molten',
          crustProgress: 0,
          controllerNodeId: 'emitter-g5',
          coolingTimer: {
            enabled: true,
            durationSec: 20,
            warningSec: 7,
            criticalSec: 3.5,
            coolingSpeed: 1.05
          }
        },
        {
          id: 'slag-channel-g5-c',
          label: 'CH-02',
          x: 580,
          y: 410,
          w: 120,
          h: 22,
          flowDir: -1,
          phaseOffset: 0,
          waveNumber: 1.12,
          sourceA: { amplitude: 1, direction: -1, phase: Math.PI * 0.5, propagation: 1 },
          sourceB: { amplitude: 1, direction: -1, phase: 0, propagation: 1 },
          state: 'molten',
          crustProgress: 0,
          controllerNodeId: 'mirror-g5-1',
          unstable: {
            enabled: true,
            calmSec: 5.0,
            warningLeadSec: 1.8,
            surgeSec: 2.2
          },
          coolingTimer: {
            enabled: true,
            durationSec: 19,
            warningSec: 7,
            criticalSec: 3.5,
            coolingSpeed: 1.05
          }
        },
        {
          id: 'slag-channel-g5-e',
          label: 'CH-03',
          x: 892,
          y: 590,
          w: 112,
          h: 22,
          flowDir: 1,
          phaseOffset: 0,
          waveNumber: 1.08,
          sourceA: { amplitude: 1, direction: 1, phase: Math.PI, propagation: 1 },
          sourceB: { amplitude: 1, direction: 1, phase: 0, propagation: 1 },
          state: 'molten',
          crustProgress: 0,
          controllerNodeId: 'splitter-g5-2',
          unstable: {
            enabled: true,
            calmSec: 6.0,
            warningLeadSec: 1.8,
            surgeSec: 2.0
          },
          coolingTimer: {
            enabled: true,
            durationSec: 18,
            warningSec: 7,
            criticalSec: 3.5,
            coolingSpeed: 1.05
          }
        }
      ],
      waveSplitters: [
        {
          id: 'wave-splitter-g5-w',
          label: 'WS-01',
          channelId: 'slag-channel-g5-w',
          positionIndex: 0,
          positions: [
            { x: 264, y: 556, flowDir: 1, phaseOffset: 0, modeLabel: 'FWD · 0°' },
            { x: 312, y: 556, flowDir: -1, phaseOffset: Math.PI * 0.5, modeLabel: 'REV · 90°' },
            { x: 360, y: 556, flowDir: 1, phaseOffset: Math.PI * 1.5, modeLabel: 'FWD · 270°' },
            { x: 408, y: 556, flowDir: -1, phaseOffset: Math.PI, modeLabel: 'REV · 180°' }
          ]
        },
        {
          id: 'wave-splitter-g5-c',
          label: 'WS-02',
          channelId: 'slag-channel-g5-c',
          positionIndex: 0,
          positions: [
            { x: 548, y: 374, flowDir: -1, phaseOffset: 0, modeLabel: 'REV · 0°' },
            { x: 604, y: 374, flowDir: 1, phaseOffset: Math.PI * 0.5, modeLabel: 'FWD · 90°' },
            { x: 660, y: 374, flowDir: -1, phaseOffset: Math.PI, modeLabel: 'REV · 180°' },
            { x: 716, y: 374, flowDir: 1, phaseOffset: Math.PI * 1.5, modeLabel: 'FWD · 270°' }
          ]
        },
        {
          id: 'wave-splitter-g5-e',
          label: 'WS-03',
          channelId: 'slag-channel-g5-e',
          positionIndex: 0,
          positions: [
            { x: 860, y: 556, flowDir: 1, phaseOffset: 0, modeLabel: 'FWD · 0°' },
            { x: 906, y: 556, flowDir: -1, phaseOffset: Math.PI * 0.5, modeLabel: 'REV · 90°' },
            { x: 952, y: 556, flowDir: 1, phaseOffset: Math.PI, modeLabel: 'FWD · 180°' },
            { x: 998, y: 556, flowDir: -1, phaseOffset: 0, modeLabel: 'REV · 0°' }
          ]
        }
      ],
      // 4 connected puzzle rings: WS-01(1), WS-02(2), WS-03(1) -> W=3, N=3, S=1, E=3.
      puzzleRings: [
        {
          id: 'ring-g5-w',
          label: 'RNG-W',
          x: 420,
          y: 468,
          radius: 30,
          teeth: 16,
          direction: 1,
          stepCount: 4,
          phaseIndex: 0,
          syncTargetIndex: 3,
          linkedSplitterId: 'wave-splitter-g5-w',
          channelId: 'slag-channel-g5-w',
          coupledTo: [
            { ringId: 'ring-g5-n', splitterId: 'wave-splitter-g5-c', stepDelta: 1 },
            { ringId: 'ring-g5-s', stepDelta: 2 }
          ]
        },
        {
          id: 'ring-g5-n',
          label: 'RNG-N',
          x: 640,
          y: 306,
          radius: 30,
          teeth: 14,
          direction: -1,
          stepCount: 4,
          phaseIndex: 0,
          syncTargetIndex: 3,
          linkedSplitterId: 'wave-splitter-g5-c',
          channelId: 'slag-channel-g5-c',
          coupledTo: [
            { ringId: 'ring-g5-e', splitterId: 'wave-splitter-g5-e', stepDelta: 1 },
            { ringId: 'ring-g5-s', stepDelta: 1 }
          ]
        },
        {
          id: 'ring-g5-s',
          label: 'RNG-S',
          x: 640,
          y: 494,
          radius: 26,
          teeth: 10,
          direction: 1,
          stepCount: 4,
          phaseIndex: 0,
          syncTargetIndex: 1,
          linkedSplitterId: null,
          channelId: null,
          coupledTo: []
        },
        {
          id: 'ring-g5-e',
          label: 'RNG-E',
          x: 860,
          y: 468,
          radius: 30,
          teeth: 12,
          direction: 1,
          stepCount: 4,
          phaseIndex: 0,
          syncTargetIndex: 3,
          linkedSplitterId: 'wave-splitter-g5-e',
          channelId: 'slag-channel-g5-e',
          coupledTo: [
            { ringId: 'ring-g5-w', splitterId: 'wave-splitter-g5-w', stepDelta: 2 },
            { ringId: 'ring-g5-s', stepDelta: 1 }
          ]
        }
      ],
      coupledGears: [
        {
          id: 'gear-g5-1',
          x: 526,
          y: 480,
          size: 'large',
          teeth: 10,
          direction: -1,
          ratio: 1.4,
          driverRingId: 'ring-g5-w'
        },
        {
          id: 'gear-g5-2',
          x: 572,
          y: 348,
          size: 'medium',
          teeth: 8,
          direction: 1,
          ratio: 1.8,
          driverRingId: 'ring-g5-n'
        },
        {
          id: 'gear-g5-3',
          x: 708,
          y: 348,
          size: 'medium',
          teeth: 8,
          direction: -1,
          ratio: 1.8,
          driverRingId: 'ring-g5-s'
        },
        {
          id: 'gear-g5-4',
          x: 754,
          y: 480,
          size: 'small',
          teeth: 6,
          direction: 1,
          ratio: 2.5,
          driverRingId: 'ring-g5-e'
        }
      ],
      puzzleConfig: {
        mode: 'interference',
        targetPhaseShift: Math.PI,
        requiredDetectors: 3,
        requireAllRingsSynced: true,
        coolingSpeed: 1.05,
        penaltySec: 3,
        syncWindowSec: 7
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
