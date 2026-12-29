/**
 * PuzzlesModule
 * Manages interferometer optical nodes, reusable molten-slag channels,
 * movable mechanical wave-splitters, and live two-source wave interference
 * stabilization logic.
 */
(function (namespace) {
  'use strict';

  const INTERACT_RADIUS = namespace.Config.INTERACT_RADIUS;

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function createPuzzlesModule(options) {
    const bus = options.bus;
    const interference =
      options.interference || namespace.modules.InterferenceModule.createInterferenceModule();

    let activeLevel = null;
    let nodes = [];
    let channels = [];
    let splitters = [];
    let nearbyNode = null;
    let nearbySplitter = null;
    let stateLabel = 'STANDBY';
    let lastInteractionTime = 0;
    let simTime = 0;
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
      ch.manualOverride = false;
      ch.targetState = state === 'crusted' ? 'crusted' : 'molten';
      ch.crustProgress = progress;
      ch.phaseOffset = typeof ch.phaseOffset === 'number' ? ch.phaseOffset : 0;
      ch.flowDir = ch.flowDir === -1 ? -1 : 1;

      ch.sourceA = {
        amplitude: 1,
        direction: 1,
        phase: 0,
        propagation: 1,
        ...(ch.sourceA || {})
      };
      ch.sourceB = {
        amplitude: 1,
        direction: ch.flowDir,
        phase: ch.phaseOffset,
        propagation: 1,
        ...(ch.sourceB || {})
      };

      ch.interference = interference.evaluateChannelInterference(ch.sourceA, ch.sourceB, simTime);
      ch.stabilized = Boolean(ch.interference.stabilized);
      ch.hazardActive = progress < 0.85;
      return ch;
    }

    function applySplitterToChannel(sp, restartPropagation) {
      const pos = sp.positions[sp.positionIndex];
      if (!pos) return;
      sp.flowDir = pos.flowDir;
      sp.phaseOffset = pos.phaseOffset;
      sp.modeLabel = pos.modeLabel || `POS-${sp.positionIndex + 1}`;

      const ch = channels.find((item) => item.id === sp.channelId);
      if (ch) {
        ch.flowDir = pos.flowDir;
        ch.phaseOffset = pos.phaseOffset;
        ch.manualOverride = false;
        ch.sourceB.direction = pos.flowDir;
        ch.sourceB.phase = pos.phaseOffset;
        ch.sourceB.amplitude = typeof pos.amplitude === 'number' ? pos.amplitude : 1;
        if (restartPropagation) {
          ch.sourceB.propagation = 0.12;
        }
      }
    }

    function normalizeSplitter(raw) {
      const positions = (raw.positions || []).map((p) => ({ ...p }));
      const idx = Math.max(0, Math.min(positions.length - 1, raw.positionIndex || 0));
      const startPos = positions[idx] || { x: 0, y: 0, flowDir: 1, phaseOffset: 0, modeLabel: 'POS-1' };
      const sp = {
        id: raw.id,
        label: raw.label,
        channelId: raw.channelId,
        positions,
        positionIndex: idx,
        x: startPos.x,
        y: startPos.y,
        startX: startPos.x,
        startY: startPos.y,
        targetX: startPos.x,
        targetY: startPos.y,
        moveProgress: 1,
        isMoving: false,
        pulse: 0,
        gearPhase: 0,
        flowDir: startPos.flowDir,
        phaseOffset: startPos.phaseOffset,
        modeLabel: startPos.modeLabel || `POS-${idx + 1}`
      };
      applySplitterToChannel(sp, false);
      return sp;
    }

    function loadLevel(level) {
      activeLevel = level;
      simTime = 0;
      nodes = (level.puzzleNodes || []).map((node) => ({
        ...node,
        pulse: 0,
        active: node.type === 'emitter'
      }));

      // Keep direct references on activeLevel.channels so collision & rendering stay synced.
      level.channels = (level.channels || []).map((ch) => normalizeChannel({ ...ch }));
      channels = level.channels;

      splitters = (level.waveSplitters || []).map((sp) => normalizeSplitter(sp));

      nearbyNode = null;
      nearbySplitter = null;
      stateLabel = 'STANDBY';
      const cfg = level.puzzleConfig || {};
      targetsLocked = 0;
      targetsTotal = channels.length > 0 ? channels.length : (cfg.requiredDetectors || 1);
      coolingStatus = cfg.coolingStatus || 'NOMINAL';
      coolingLevel = (cfg.coolingLevel || 'nominal').toLowerCase();
      hazardFlashTimer = 0;
      const limit = Number(cfg.timeLimitSec || 0);
      showTimer = limit > 0;
      timeRemainingSec = limit;
    }

    function findNearestInteractable(x, y, maxRadius) {
      const limit = typeof maxRadius === 'number' ? maxRadius : INTERACT_RADIUS;
      let bestNode = null;
      let bestNodeDist = limit;
      let bestSplitter = null;
      let bestSplitterDist = limit;

      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        const dist = Math.hypot(node.x - x, node.y - y);
        if (dist <= bestNodeDist) {
          bestNodeDist = dist;
          bestNode = node;
        }
      }

      for (let i = 0; i < splitters.length; i += 1) {
        const sp = splitters[i];
        const dist = Math.hypot(sp.x - x, sp.y - y);
        if (dist <= bestSplitterDist) {
          bestSplitterDist = dist;
          bestSplitter = sp;
        }
      }

      if (bestSplitter && (!bestNode || bestSplitterDist <= bestNodeDist)) {
        return { kind: 'splitter', target: bestSplitter, distance: bestSplitterDist };
      }
      if (bestNode) {
        return { kind: 'node', target: bestNode, distance: bestNodeDist };
      }
      return null;
    }

    function updateChannels(dt) {
      const crustRate = 0.85;
      const propSpeed = 2.6;
      let stabilizedCount = 0;

      for (let i = 0; i < channels.length; i += 1) {
        const ch = channels[i];
        const wasStabilized = Boolean(ch.stabilized);

        // Advance wave propagation fronts across the channel.
        if (ch.sourceA.propagation < 1) {
          ch.sourceA.propagation = Math.min(1, ch.sourceA.propagation + propSpeed * dt);
        }
        if (ch.sourceB.propagation < 1) {
          ch.sourceB.propagation = Math.min(1, ch.sourceB.propagation + propSpeed * dt);
        }

        const evalResult = interference.evaluateChannelInterference(
          ch.sourceA,
          ch.sourceB,
          simTime
        );
        ch.interference = evalResult;
        ch.stabilized = evalResult.stabilized;

        if (!ch.manualOverride) {
          ch.targetState = ch.stabilized ? 'crusted' : 'molten';
        }

        if (ch.stabilized && !wasStabilized) {
          stateLabel = 'STABILIZED';
          if (bus) {
            bus.emit('audio:sfx', {
              cue: 'channel_stabilized',
              channelId: ch.id,
              label: ch.label
            });
            bus.emit('puzzle:channelStabilized', {
              channelId: ch.id,
              label: ch.label,
              score: evalResult.stabilizationScore,
              message: `${ch.label} destructive interference locked — slag cooling into bridge!`
            });
          }
        }

        const target = ch.targetState === 'crusted' ? 1 : 0;
        if (ch.crustProgress < target) {
          ch.crustProgress = Math.min(1, ch.crustProgress + crustRate * dt);
        } else if (ch.crustProgress > target) {
          ch.crustProgress = Math.max(0, ch.crustProgress - crustRate * dt);
        }

        if (ch.crustProgress >= 0.99) {
          ch.state = 'crusted';
        } else if (ch.crustProgress <= 0.01) {
          ch.state = 'molten';
        } else {
          ch.state = 'cooling';
        }

        ch.hazardActive = ch.crustProgress < 0.85;

        if (ch.stabilized || ch.state === 'crusted') {
          stabilizedCount += 1;
        }
      }

      targetsLocked = stabilizedCount;
      if (channels.length > 0 && stabilizedCount === channels.length) {
        stateLabel = 'RESONANT LOCK';
      }
    }

    function updateSplitters(dt) {
      const moveDuration = 0.34;
      for (let i = 0; i < splitters.length; i += 1) {
        const sp = splitters[i];
        if (sp.pulse > 0) {
          sp.pulse = Math.max(0, sp.pulse - dt * 2.5);
        }

        if (sp.isMoving) {
          sp.moveProgress = Math.min(1, sp.moveProgress + dt / moveDuration);
          const eased = easeInOutCubic(sp.moveProgress);
          sp.x = sp.startX + (sp.targetX - sp.startX) * eased;
          sp.y = sp.startY + (sp.targetY - sp.startY) * eased;
          sp.gearPhase += dt * 11 * (sp.flowDir || 1);

          if (sp.moveProgress >= 1) {
            sp.x = sp.targetX;
            sp.y = sp.targetY;
            sp.isMoving = false;
            if (bus) {
              bus.emit('audio:sfx', {
                cue: 'splitter_lock',
                id: sp.id,
                positionIndex: sp.positionIndex
              });
            }
          }
        } else {
          sp.gearPhase += dt * 1.4 * (sp.flowDir || 1);
        }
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
      simTime += dt;

      for (let i = 0; i < nodes.length; i += 1) {
        if (nodes[i].pulse > 0) {
          nodes[i].pulse = Math.max(0, nodes[i].pulse - dt * 2.4);
        }
      }

      if (hazardFlashTimer > 0) {
        hazardFlashTimer = Math.max(0, hazardFlashTimer - dt);
      }

      updateSplitters(dt);
      updateChannels(dt);

      if (showTimer && player) {
        timeRemainingSec = Math.max(0, timeRemainingSec - dt);
      }

      if (!player) {
        nearbyNode = null;
        nearbySplitter = null;
        return;
      }

      const nearest = findNearestInteractable(player.x, player.y, INTERACT_RADIUS);
      if (nearest && nearest.kind === 'splitter') {
        nearbySplitter = {
          id: nearest.target.id,
          label: nearest.target.label,
          modeLabel: nearest.target.modeLabel
        };
        nearbyNode = null;
      } else if (nearest && nearest.kind === 'node') {
        nearbyNode = {
          id: nearest.target.id,
          label: nearest.target.label,
          type: nearest.target.type
        };
        nearbySplitter = null;
      } else {
        nearbyNode = null;
        nearbySplitter = null;
      }

      updateHazardTelemetry(player);
    }

    function notifyHazardHit(channel) {
      hazardFlashTimer = 1.1;
      coolingStatus = 'CRITICAL';
      coolingLevel = 'critical';
      if (bus) {
        bus.emit('audio:sfx', {
          cue: 'hazard_burn',
          channelId: channel ? channel.id : null
        });
        if (channel) {
          bus.emit('puzzle:hazardHit', {
            channelId: channel.id,
            label: channel.label,
            message: `Molten hazard in ${channel.label}! Explorer returned to safe bay.`
          });
        }
      }
    }

    function shiftSplitter(sp) {
      if (!sp.positions || sp.positions.length === 0) return null;
      sp.positionIndex = (sp.positionIndex + 1) % sp.positions.length;
      const nextPos = sp.positions[sp.positionIndex];

      sp.startX = sp.x;
      sp.startY = sp.y;
      sp.targetX = nextPos.x;
      sp.targetY = nextPos.y;
      sp.moveProgress = 0;
      sp.isMoving = true;
      sp.pulse = 1;
      applySplitterToChannel(sp, true);
      lastInteractionTime = performance.now();
      stateLabel = 'ALIGNING';

      const message = `${sp.label} shifted to Stop ${sp.positionIndex + 1}/${sp.positions.length} (${sp.modeLabel}).`;
      if (bus) {
        bus.emit('audio:sfx', {
          cue: 'splitter_shift',
          id: sp.id,
          label: sp.label,
          positionIndex: sp.positionIndex,
          flowDir: sp.flowDir,
          phaseOffset: sp.phaseOffset
        });
        bus.emit('splitter:moved', {
          id: sp.id,
          label: sp.label,
          positionIndex: sp.positionIndex,
          totalPositions: sp.positions.length,
          modeLabel: sp.modeLabel,
          channelId: sp.channelId,
          flowDir: sp.flowDir,
          phaseOffset: sp.phaseOffset
        });
        bus.emit('puzzle:nodePinged', {
          nodeId: sp.id,
          label: sp.label,
          type: 'wave-splitter',
          message
        });
      }

      return { interacted: true, splitter: { ...sp }, node: null, channel: null };
    }

    function interactNear(x, y) {
      const hit = findNearestInteractable(x, y, INTERACT_RADIUS);
      if (!hit) {
        return { interacted: false, node: null, splitter: null };
      }

      if (hit.kind === 'splitter') {
        return shiftSplitter(hit.target);
      }

      const node = hit.target;
      node.pulse = 1;
      lastInteractionTime = performance.now();
      stateLabel = 'CALIBRATING';

      let message = `${node.label} (${node.type}) ready — optical beam mechanics pending.`;
      const linkedChannel = channels.find((ch) => ch.controllerNodeId === node.id);
      if (linkedChannel) {
        linkedChannel.manualOverride = true;
        linkedChannel.targetState = linkedChannel.targetState === 'crusted' ? 'molten' : 'crusted';
        linkedChannel.state = 'cooling';
        message =
          linkedChannel.targetState === 'crusted'
            ? `${node.label}: Cooling ${linkedChannel.label} into solid slag crust.`
            : `${node.label}: Reheating ${linkedChannel.label} to molten flow.`;
      }

      if (bus) {
        bus.emit('audio:sfx', {
          cue: linkedChannel ? 'channel_valve' : 'node_ping',
          nodeId: node.id
        });
        bus.emit('puzzle:nodePinged', {
          nodeId: node.id,
          label: node.label,
          type: node.type,
          channelId: linkedChannel ? linkedChannel.id : null,
          message
        });
      }

      return { interacted: true, node, splitter: null, channel: linkedChannel || null };
    }

    function interactAtPoint(worldX, worldY) {
      if (worldX === null || worldY === null) return { interacted: false, node: null, splitter: null };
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
        nearbySplitterId: nearbySplitter ? nearbySplitter.id : null,
        nearbySplitter: nearbySplitter ? { ...nearbySplitter } : null,
        targetsLocked,
        targetsTotal,
        coolingStatus,
        coolingLevel,
        showTimer,
        timeRemainingSec,
        lastInteractionTime,
        nodes: nodes.map((node) => ({ ...node })),
        channels: channels.map((ch) => ({ ...ch })),
        splitters: splitters.map((sp) => ({
          ...sp,
          positions: sp.positions.map((p) => ({ ...p }))
        }))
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
