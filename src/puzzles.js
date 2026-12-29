/**
 * PuzzlesModule
 * Scaffold for interferometer puzzle logic: optical nodes, interaction hooks,
 * beam-path evaluation stubs, and future phase-interference win conditions.
 */
(function (namespace) {
  'use strict';

  const INTERACT_RADIUS = namespace.Config.INTERACT_RADIUS;

  function createPuzzlesModule(options) {
    const bus = options.bus;

    let activeLevel = null;
    let nodes = [];
    let nearbyNode = null;
    let stateLabel = 'STANDBY';
    let lastInteractionTime = 0;
    let targetsLocked = 0;
    let targetsTotal = 1;
    let coolingStatus = 'NOMINAL';
    let coolingLevel = 'nominal';
    let showTimer = false;
    let timeRemainingSec = 0;

    function loadLevel(level) {
      activeLevel = level;
      nodes = (level.puzzleNodes || []).map((node) => ({
        ...node,
        pulse: 0,
        active: node.type === 'emitter'
      }));
      nearbyNode = null;
      stateLabel = 'STANDBY';
      const cfg = level.puzzleConfig || {};
      targetsLocked = 0;
      targetsTotal = cfg.requiredDetectors || 1;
      coolingStatus = cfg.coolingStatus || 'NOMINAL';
      coolingLevel = (cfg.coolingLevel || 'nominal').toLowerCase();
      const limit = Number(cfg.timeLimitSec || 0);
      showTimer = limit > 0;
      timeRemainingSec = limit;
    }

    function findNearestNode(x, y, maxRadius) {
      const limit = typeof maxRadius === 'number' ? maxRadius : INTERACT_RADIUS;
      let best = null;
      let bestDist = limit;

      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        const dist = Math.hypot(node.x - x, node.y - y);
        if (dist <= bestDist) {
          bestDist = dist;
          best = node;
        }
      }

      return best;
    }

    function update(dt, player) {
      // Decay visual feedback pulses on optical nodes.
      for (let i = 0; i < nodes.length; i += 1) {
        if (nodes[i].pulse > 0) {
          nodes[i].pulse = Math.max(0, nodes[i].pulse - dt * 2.4);
        }
      }

      if (showTimer && player) {
        timeRemainingSec = Math.max(0, timeRemainingSec - dt);
      }

      if (!player) {
        nearbyNode = null;
        return;
      }

      const nearest = findNearestNode(player.x, player.y, INTERACT_RADIUS);
      nearbyNode = nearest ? { id: nearest.id, label: nearest.label, type: nearest.type } : null;

      // TODO: Implement coherent beam ray-casting, mirror reflection,
      // phase-shift accumulation, and detector lock-on evaluation here.
    }

    function interactNear(x, y) {
      const node = findNearestNode(x, y, INTERACT_RADIUS);
      if (!node) {
        return { interacted: false, node: null };
      }

      node.pulse = 1;
      lastInteractionTime = performance.now();
      stateLabel = 'CALIBRATING';

      if (bus) {
        bus.emit('puzzle:nodePinged', {
          nodeId: node.id,
          label: node.label,
          type: node.type,
          message: `${node.label} (${node.type}) ready — puzzle mechanics not implemented yet.`
        });
      }

      return { interacted: true, node };
    }

    function interactAtPoint(worldX, worldY) {
      if (worldX === null || worldY === null) return { interacted: false, node: null };
      return interactNear(worldX, worldY);
    }

    function reset() {
      if (activeLevel) {
        loadLevel(activeLevel);
      }
    }

    function getState() {
      return {
        label: stateLabel,
        nearbyNodeId: nearbyNode ? nearbyNode.id : null,
        nearbyNode: nearbyNode ? { ...nearbyNode } : null,
        targetsLocked,
        targetsTotal,
        coolingStatus,
        coolingLevel,
        showTimer,
        timeRemainingSec,
        lastInteractionTime,
        nodes: nodes.map((node) => ({ ...node }))
      };
    }

    return {
      loadLevel,
      update,
      interactNear,
      interactAtPoint,
      reset,
      getState
    };
  }

  namespace.modules.PuzzlesModule = { createPuzzlesModule };
})(window.CrucibleGame);
