/**
 * PuzzlesModule
 * Manages interferometer optical nodes and reusable molten-slag channels:
 * cooling-slag crust transitions, hazard proximity telemetry, and node interaction.
 */
(function (namespace) {
  'use strict';

  const INTERACT_RADIUS = namespace.Config.INTERACT_RADIUS;

  function createPuzzlesModule(options) {
    const bus = options.bus;

    let activeLevel = null;
    let nodes = [];
    let channels = [];
    let nearbyNode = null;
    let stateLabel = 'STANDBY';
    let lastInteractionTime = 0;
    let targetsLocked = 0;
    let targetsTotal = 1;
    let coolingStatus = 'NOMINAL';
    let coolingLevel = 'nominal';
    let hazardFlashTimer = 0;
    let showTimer = false;
    let timeRemainingSec = 0;

    function normalizeChannel(ch) {
      const state = ch.state || 'molten';
      const progress = typeof ch.crustProgress === 'number'
        ? ch.crustProgress
        : (state === 'crusted' ? 1 : 0);
      ch.state = state;
      ch.targetState = state === 'crusted' ? 'crusted' : 'molten';
      ch.crustProgress = progress;
      ch.hazardActive = progress < 0.85;
      return ch;
    }

    function loadLevel(level) {
      activeLevel = level;
      nodes = (level.puzzleNodes || []).map((node) => ({
        ...node,
        pulse: 0,
        active: node.type === 'emitter'
      }));
      // Keep direct references on activeLevel.channels so collision & rendering stay synced.
      level.channels = (level.channels || []).map((ch) => normalizeChannel({ ...ch }));
      channels = level.channels;

      nearbyNode = null;
      stateLabel = 'STANDBY';
      const cfg = level.puzzleConfig || {};
      targetsLocked = 0;
      targetsTotal = cfg.requiredDetectors || 1;
      coolingStatus = cfg.coolingStatus || 'NOMINAL';
      coolingLevel = (cfg.coolingLevel || 'nominal').toLowerCase();
      hazardFlashTimer = 0;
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

    function updateChannels(dt) {
      const rate = 0.85;
      for (let i = 0; i < channels.length; i += 1) {
        const ch = channels[i];
        const target = ch.targetState === 'crusted' ? 1 : 0;
        if (ch.crustProgress < target) {
          ch.crustProgress = Math.min(1, ch.crustProgress + rate * dt);
        } else if (ch.crustProgress > target) {
          ch.crustProgress = Math.max(0, ch.crustProgress - rate * dt);
        }

        if (ch.crustProgress >= 0.99) {
          ch.state = 'crusted';
        } else if (ch.crustProgress <= 0.01) {
          ch.state = 'molten';
        } else {
          ch.state = 'cooling';
        }

        ch.hazardActive = ch.crustProgress < 0.85;
      }
    }

    function updateHazardTelemetry(player) {
      if (hazardFlashTimer > 0) {
        coolingStatus = 'CRITICAL';
        coolingLevel = 'critical';
        return;
      }

      if (!player || channels.length === 0) {
        coolingStatus = 'NOMINAL';
        coolingLevel = 'nominal';
        return;
      }

      let nearMolten = false;
      let anyCooling = false;
      for (let i = 0; i < channels.length; i += 1) {
        const ch = channels[i];
        if (ch.state === 'cooling') anyCooling = true;
        if (!ch.hazardActive) continue;

        const cx = Math.max(ch.x, Math.min(player.x, ch.x + ch.w));
        const cy = Math.max(ch.y, Math.min(player.y + (player.height || 40) * 0.5, ch.y + ch.h));
        const dist = Math.hypot(player.x - cx, player.y + (player.height || 40) * 0.5 - cy);
        if (dist <= 76) {
          nearMolten = true;
          break;
        }
      }

      if (nearMolten) {
        coolingStatus = 'ELEVATED';
        coolingLevel = 'elevated';
      } else if (anyCooling) {
        coolingStatus = 'COOLING';
        coolingLevel = 'elevated';
      } else {
        coolingStatus = 'NOMINAL';
        coolingLevel = 'nominal';
      }
    }

    function update(dt, player) {
      for (let i = 0; i < nodes.length; i += 1) {
        if (nodes[i].pulse > 0) {
          nodes[i].pulse = Math.max(0, nodes[i].pulse - dt * 2.4);
        }
      }

      if (hazardFlashTimer > 0) {
        hazardFlashTimer = Math.max(0, hazardFlashTimer - dt);
      }

      updateChannels(dt);

      if (showTimer && player) {
        timeRemainingSec = Math.max(0, timeRemainingSec - dt);
      }

      if (!player) {
        nearbyNode = null;
        return;
      }

      const nearest = findNearestNode(player.x, player.y, INTERACT_RADIUS);
      nearbyNode = nearest ? { id: nearest.id, label: nearest.label, type: nearest.type } : null;
      updateHazardTelemetry(player);
    }

    function notifyHazardHit(channel) {
      hazardFlashTimer = 1.1;
      coolingStatus = 'CRITICAL';
      coolingLevel = 'critical';
      if (bus && channel) {
        bus.emit('puzzle:hazardHit', {
          channelId: channel.id,
          label: channel.label,
          message: `Molten hazard in ${channel.label}! Explorer returned to safe bay.`
        });
      }
    }

    function interactNear(x, y) {
      const node = findNearestNode(x, y, INTERACT_RADIUS);
      if (!node) {
        return { interacted: false, node: null };
      }

      node.pulse = 1;
      lastInteractionTime = performance.now();
      stateLabel = 'CALIBRATING';

      let message = `${node.label} (${node.type}) ready — optical beam mechanics pending.`;
      const linkedChannel = channels.find((ch) => ch.controllerNodeId === node.id);
      if (linkedChannel) {
        linkedChannel.targetState = linkedChannel.targetState === 'crusted' ? 'molten' : 'crusted';
        linkedChannel.state = 'cooling';
        message =
          linkedChannel.targetState === 'crusted'
            ? `${node.label}: Cooling ${linkedChannel.label} into solid slag crust.`
            : `${node.label}: Reheating ${linkedChannel.label} to molten flow.`;
      }

      if (bus) {
        bus.emit('puzzle:nodePinged', {
          nodeId: node.id,
          label: node.label,
          type: node.type,
          channelId: linkedChannel ? linkedChannel.id : null,
          message
        });
      }

      return { interacted: true, node, channel: linkedChannel || null };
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
        nodes: nodes.map((node) => ({ ...node })),
        channels: channels.map((ch) => ({ ...ch }))
      };
    }

    return {
      loadLevel,
      update,
      notifyHazardHit,
      interactNear,
      interactAtPoint,
      reset,
      getState
    };
  }

  namespace.modules.PuzzlesModule = { createPuzzlesModule };
})(window.CrucibleGame);
