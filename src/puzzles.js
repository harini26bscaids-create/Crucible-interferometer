/**
 * PuzzlesModule
 * Manages interferometer optical nodes, reusable molten-slag channels,
 * movable mechanical wave-splitters, coupled multi-size gear trains,
 * puzzle rings, and live two-source wave interference stabilization logic.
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
    let rings = [];
    let gears = [];
    let movingObstacles = [];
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
    let defaultCoolingSpeed = 0.85;
    let penaltySec = 3;
    let syncWindowSec = 0;
    let syncWindowActive = false;
    let syncWindowRemaining = 0;
    let allStabilizedEmitted = false;
    let requireAllRingsSynced = false;
    let sharedSync = {
      totalRings: 0,
      syncedRings: 0,
      allRingsSynced: true,
      ringAdjustments: []
    };
    let failed = false;
    let failReason = '';
    let levelCompleted = false;
    let levelElapsedSec = 0;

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

      if (ch.coolingTimer && ch.coolingTimer.enabled) {
        const dur = Math.max(1, Number(ch.coolingTimer.durationSec || 25));
        const warn = Math.max(1, Math.min(dur, Number(ch.coolingTimer.warningSec || 6)));
        const crit = Math.max(1, Math.min(warn, Number(ch.coolingTimer.criticalSec || 3)));
        ch.coolingTimer = {
          enabled: true,
          durationSec: dur,
          remainingSec: dur,
          warningSec: warn,
          criticalSec: crit,
          coolingSpeed: Number(ch.coolingTimer.coolingSpeed || defaultCoolingSpeed),
          warningActive: false,
          criticalActive: false,
          warningEmitted: false,
          expired: false
        };
      } else {
        ch.coolingTimer = null;
      }

      if (ch.unstable && ch.unstable.enabled) {
        const calmSec = Number(ch.unstable.calmSec || 5.5);
        const warningLeadSec = Number(ch.unstable.warningLeadSec || 2.0);
        const surgeSec = Number(ch.unstable.surgeSec || 2.5);
        ch.baseSourceADir = (ch.sourceA && ch.sourceA.direction === -1) ? -1 : 1;
        ch.unstable = {
          enabled: true,
          calmSec,
          warningLeadSec,
          surgeSec,
          cycleLen: calmSec + surgeSec,
          cycleTimer: 0,
          surgeWarning: false,
          surgeActive: false,
          warnEmitted: false
        };
      } else {
        ch.unstable = null;
      }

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

    function normalizeRing(raw) {
      const stepCount = Math.max(2, raw.stepCount || 3);
      const phaseIndex = ((raw.phaseIndex || 0) % stepCount + stepCount) % stepCount;
      const direction = raw.direction === -1 ? -1 : 1;
      const stepAngle = (Math.PI * 2) / stepCount;
      const angle = phaseIndex * stepAngle * direction;

      return {
        id: raw.id,
        label: raw.label,
        x: raw.x,
        y: raw.y,
        radius: raw.radius || 32,
        teeth: raw.teeth || 12,
        direction,
        stepCount,
        stepAngle,
        phaseIndex,
        syncTargetIndex: typeof raw.syncTargetIndex === 'number' ? raw.syncTargetIndex : 0,
        linkedSplitterId: raw.linkedSplitterId || null,
        channelId: raw.channelId || null,
        coupledTo: (raw.coupledTo || []).map((c) => ({ ...c })),
        angle,
        startAngle: angle,
        targetAngle: angle,
        rotateProgress: 1,
        isRotating: false,
        synced: phaseIndex === (typeof raw.syncTargetIndex === 'number' ? raw.syncTargetIndex : 0),
        pulse: 0
      };
    }

    function normalizeGear(raw) {
      const driver = rings.find((r) => r.id === raw.driverRingId);
      const ratio = typeof raw.ratio === 'number' ? raw.ratio : 1;
      const direction = raw.direction === -1 ? -1 : 1;
      const baseAngle = driver ? driver.angle : 0;

      return {
        id: raw.id,
        x: raw.x,
        y: raw.y,
        size: raw.size || 'medium',
        teeth: raw.teeth || 8,
        direction,
        ratio,
        driverRingId: raw.driverRingId,
        angle: baseAngle * ratio * direction,
        transferPulse: 0
      };
    }

    function normalizeObstacle(raw) {
      return {
        id: raw.id,
        label: raw.label || 'PST',
        baseX: raw.baseX,
        baseY: raw.baseY,
        x: raw.baseX,
        y: raw.baseY,
        w: raw.w || 28,
        h: raw.h || 40,
        axis: raw.axis || 'y',
        range: raw.range || 48,
        speed: raw.speed || 1.5,
        phase: raw.phase || 0,
        vx: 0,
        vy: 0
      };
    }

    function loadLevel(level) {
      activeLevel = level;
      simTime = 0;
      const cfg = level.puzzleConfig || {};
      defaultCoolingSpeed = Number(cfg.coolingSpeed || 0.85);
      penaltySec = Number(cfg.penaltySec || 3);
      syncWindowSec = Number(cfg.syncWindowSec || 0);
      syncWindowActive = false;
      syncWindowRemaining = 0;
      allStabilizedEmitted = false;
      failed = false;
      failReason = '';
      levelCompleted = false;
      levelElapsedSec = 0;

      nodes = (level.puzzleNodes || []).map((node) => ({
        ...node,
        pulse: 0,
        active: node.type === 'emitter'
      }));

      // Keep direct references on activeLevel.channels and movingObstacles so collision & rendering stay synced.
      level.channels = (level.channels || []).map((ch) => normalizeChannel({ ...ch }));
      channels = level.channels;

      level.movingObstacles = (level.movingObstacles || []).map((m) => normalizeObstacle(m));
      movingObstacles = level.movingObstacles;

      splitters = (level.waveSplitters || []).map((sp) => normalizeSplitter(sp));
      rings = (level.puzzleRings || []).map((r) => normalizeRing(r));
      gears = (level.coupledGears || []).map((g) => normalizeGear(g));
      requireAllRingsSynced = Boolean(cfg.requireAllRingsSynced) || rings.length >= 3;
      refreshSharedSync();

      nearbyNode = null;
      nearbySplitter = null;
      stateLabel = 'STANDBY';
      targetsLocked = 0;
      targetsTotal = channels.length > 0 ? channels.length : (cfg.requiredDetectors || 1);
      coolingStatus = cfg.coolingStatus || 'NOMINAL';
      coolingLevel = (cfg.coolingLevel || 'nominal').toLowerCase();
      hazardFlashTimer = 0;
      const hasChannelTimer = channels.some((ch) => ch.coolingTimer && ch.coolingTimer.enabled);
      const limit = Number(cfg.timeLimitSec || 0);
      showTimer = limit > 0 || hasChannelTimer;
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

    function refreshSharedSync() {
      let syncedCount = 0;
      const adjustments = [];
      for (let i = 0; i < rings.length; i += 1) {
        const r = rings[i];
        const isSynced = !r.isRotating && r.phaseIndex === r.syncTargetIndex;
        r.synced = isSynced;
        if (isSynced) syncedCount += 1;
        const stepsNeeded = ((r.syncTargetIndex - r.phaseIndex) % r.stepCount + r.stepCount) % r.stepCount;
        adjustments.push({
          id: r.id,
          label: r.label,
          phaseIndex: r.phaseIndex,
          syncTargetIndex: r.syncTargetIndex,
          stepCount: r.stepCount,
          stepsNeeded,
          synced: isSynced
        });
      }

      sharedSync = {
        totalRings: rings.length,
        syncedRings: syncedCount,
        allRingsSynced: rings.length === 0 || syncedCount === rings.length,
        ringAdjustments: adjustments
      };
    }

    function updateRingsAndGears(dt) {
      const ringMoveDuration = 0.36;

      for (let i = 0; i < rings.length; i += 1) {
        const r = rings[i];
        if (r.pulse > 0) {
          r.pulse = Math.max(0, r.pulse - dt * 2.2);
        }

        if (r.isRotating) {
          r.rotateProgress = Math.min(1, r.rotateProgress + dt / ringMoveDuration);
          const eased = easeInOutCubic(r.rotateProgress);
          r.angle = r.startAngle + (r.targetAngle - r.startAngle) * eased;

          if (r.rotateProgress >= 1) {
            r.angle = r.targetAngle;
            r.isRotating = false;
            r.synced = r.phaseIndex === r.syncTargetIndex;
            if (r.synced && bus) {
              bus.emit('audio:sfx', { cue: 'ring_sync', ringId: r.id, label: r.label });
            }
          }
        } else {
          r.synced = r.phaseIndex === r.syncTargetIndex;
        }
      }

      refreshSharedSync();

      for (let i = 0; i < gears.length; i += 1) {
        const g = gears[i];
        if (g.transferPulse > 0) {
          g.transferPulse = Math.max(0, g.transferPulse - dt * 2.4);
        }
        const driver = rings.find((r) => r.id === g.driverRingId);
        if (levelCompleted) {
          // Balanced harmonic steady-state rotation once the crucible is stabilized.
          g.angle += dt * 0.65 * g.direction * (g.ratio || 1);
        } else if (driver) {
          // Gear rotation transfers proportionally by tooth-ratio and alternating direction.
          g.angle = driver.angle * g.ratio * g.direction;
        }
      }
    }

    function updateMovingObstacles(dt) {
      if (levelCompleted) {
        // Halt all moving thermal pistons safely once bay is stabilized.
        for (let i = 0; i < movingObstacles.length; i += 1) {
          movingObstacles[i].vx = 0;
          movingObstacles[i].vy = 0;
        }
        return;
      }
      for (let i = 0; i < movingObstacles.length; i += 1) {
        const m = movingObstacles[i];
        const prevX = m.x;
        const prevY = m.y;
        const offset = Math.sin(simTime * m.speed + m.phase) * m.range;
        if (m.axis === 'x') {
          m.x = m.baseX + offset;
          m.y = m.baseY;
        } else {
          m.x = m.baseX;
          m.y = m.baseY + offset;
        }
        m.vx = dt > 0 ? (m.x - prevX) / dt : 0;
        m.vy = dt > 0 ? (m.y - prevY) / dt : 0;
      }
    }

    function updateChannels(dt) {
      const propSpeed = 2.6;
      let stabilizedCount = 0;

      for (let i = 0; i < channels.length; i += 1) {
        const ch = channels[i];
        const wasStabilized = Boolean(ch.stabilized);

        // Unstable channel ripple-direction surge cycle (suppressed once channel locks).
        if (ch.unstable && ch.unstable.enabled && !wasStabilized && !failed) {
          const u = ch.unstable;
          u.cycleTimer = (u.cycleTimer + dt) % u.cycleLen;
          const inSurge = u.cycleTimer >= u.calmSec;
          const inWarn = !inSurge && u.cycleTimer >= u.calmSec - u.warningLeadSec;

          if (inWarn && !u.warnEmitted) {
            u.warnEmitted = true;
            if (bus) {
              bus.emit('audio:sfx', { cue: 'surge_warning', channelId: ch.id, label: ch.label });
              bus.emit('puzzle:surgeWarning', {
                channelId: ch.id,
                label: ch.label,
                message: `SURGE INCOMING on ${ch.label} — ripples reversing soon!`
              });
            }
          }
          if (!inWarn && !inSurge) {
            u.warnEmitted = false;
          }

          u.surgeWarning = inWarn;
          u.surgeActive = inSurge;
          ch.sourceA.direction = inSurge ? -ch.baseSourceADir : ch.baseSourceADir;
        } else if (ch.unstable) {
          ch.unstable.surgeWarning = false;
          ch.unstable.surgeActive = false;
          ch.sourceA.direction = ch.baseSourceADir;
        }

        if (ch.sourceA.propagation < 1) {
          ch.sourceA.propagation = Math.min(1, ch.sourceA.propagation + propSpeed * dt);
        }
        if (ch.sourceB.propagation < 1) {
          ch.sourceB.propagation = Math.min(1, ch.sourceB.propagation + propSpeed * dt);
        }

        const evalOpts = typeof ch.waveNumber === 'number' ? { waveNumber: ch.waveNumber } : undefined;
        const evalResult = interference.evaluateChannelInterference(
          ch.sourceA,
          ch.sourceB,
          simTime,
          evalOpts
        );
        ch.interference = evalResult;

        // Coupled mechanical ring(s) must finish rotating and align to lock stabilization!
        const linkedRing = rings.find((r) => r.channelId === ch.id);
        const ringReady = requireAllRingsSynced
          ? sharedSync.allRingsSynced
          : (linkedRing ? linkedRing.synced : true);
        ch.stabilized = Boolean(evalResult.stabilized && ringReady);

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

        const speed = (ch.coolingTimer && ch.coolingTimer.coolingSpeed) || defaultCoolingSpeed;

        // Tick per-channel cooling hazard timer when enabled and not yet stabilized.
        let minChannelTimer = Infinity;
        if (ch.coolingTimer && ch.coolingTimer.enabled && !ch.stabilized && !failed) {
          const ct = ch.coolingTimer;
          ct.remainingSec = Math.max(0, ct.remainingSec - dt);
          ct.warningActive = ct.remainingSec <= ct.warningSec;
          ct.criticalActive = ct.remainingSec <= ct.criticalSec;

          if (ct.warningActive && !ct.warningEmitted) {
            ct.warningEmitted = true;
            if (bus) {
              bus.emit('audio:sfx', {
                cue: 'cooling_warning',
                channelId: ch.id,
                label: ch.label,
                remainingSec: ct.remainingSec
              });
              bus.emit('puzzle:coolingWarning', {
                channelId: ch.id,
                label: ch.label,
                message: `WARNING: ${ch.label} cooling rapidly — stabilize before thermal lockout!`
              });
            }
          }

          // Gradually form unstable crust during warning countdown to telegraph lockout.
          if (ct.warningActive && !ch.manualOverride) {
            const warnRatio = 1 - ct.remainingSec / Math.max(0.1, ct.warningSec);
            ch.crustProgress = Math.max(ch.crustProgress, Math.min(0.65, warnRatio * 0.65));
          }

          if (ct.remainingSec <= 0 && !ct.expired) {
            ct.expired = true;
            triggerLevelFailure(`${ch.label} over-cooled before destructive interference stabilized it.`);
          }

          if (ct.remainingSec < minChannelTimer) {
            minChannelTimer = ct.remainingSec;
          }
        } else if (ch.coolingTimer && ch.coolingTimer.enabled) {
          ch.coolingTimer.warningActive = false;
          ch.coolingTimer.criticalActive = false;
        }

        const target = ch.targetState === 'crusted' ? 1 : 0;
        if (ch.crustProgress < target) {
          ch.crustProgress = Math.min(1, ch.crustProgress + speed * dt);
        } else if (ch.crustProgress > target) {
          ch.crustProgress = Math.max(0, ch.crustProgress - speed * dt);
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

      // Sync HUD timer to lowest active channel cooling timer when no level-wide limit is set.
      const activeTimers = channels.filter(
        (c) => c.coolingTimer && c.coolingTimer.enabled && !c.stabilized
      );
      if (activeTimers.length > 0) {
        showTimer = true;
        timeRemainingSec = Math.min(...activeTimers.map((c) => c.coolingTimer.remainingSec));
      }

      targetsLocked = stabilizedCount;

      // Synchronized ripple timing window when Level 2 has partial lane stabilization.
      if (syncWindowSec > 0 && channels.length > 1 && !failed) {
        if (stabilizedCount > 0 && stabilizedCount < channels.length) {
          if (!syncWindowActive) {
            syncWindowActive = true;
            syncWindowRemaining = syncWindowSec;
            if (bus) {
              bus.emit('audio:sfx', { cue: 'sync_window_open', durationSec: syncWindowSec });
              bus.emit('puzzle:syncWindow', {
                remainingSec: syncWindowRemaining,
                message: `Sync window open (${syncWindowSec}s): stabilize the second lane now!`
              });
            }
          } else {
            syncWindowRemaining = Math.max(0, syncWindowRemaining - dt);
            if (syncWindowRemaining <= 0) {
              syncWindowRemaining = syncWindowSec;
              if (bus) {
                bus.emit('audio:sfx', { cue: 'sync_window_expired' });
              }
              applyCoolingPenalty(
                penaltySec,
                `Sync window expired — stabilize both lanes together (-${penaltySec}s)`
              );
            }
          }
        } else {
          syncWindowActive = false;
          syncWindowRemaining = 0;
        }
      }

      if (channels.length > 0 && stabilizedCount === channels.length) {
        stateLabel = 'RESONANT LOCK';
        if (!allStabilizedEmitted) {
          allStabilizedEmitted = true;
          if (bus) {
            bus.emit('audio:sfx', { cue: 'resonant_lock' });
            bus.emit('puzzle:allStabilized', {
              message: 'RESONANT LOCK! Both lanes stabilized — reach DET-01 to finish the bay.'
            });
          }
        }
      } else {
        allStabilizedEmitted = false;
      }
    }

    function triggerLevelFailure(reason) {
      if (failed) return;
      failed = true;
      failReason = reason || 'Thermal slag lockout triggered.';
      coolingStatus = 'LOCKOUT';
      coolingLevel = 'critical';
      stateLabel = 'FAILED';
      if (bus) {
        bus.emit('audio:sfx', { cue: 'level_failed', reason: failReason });
        bus.emit('puzzle:levelFailed', { reason: failReason });
      }
    }

    function applyCoolingPenalty(seconds, reason) {
      const amount = typeof seconds === 'number' ? seconds : penaltySec;
      let applied = false;
      for (let i = 0; i < channels.length; i += 1) {
        const ch = channels[i];
        if (ch.coolingTimer && ch.coolingTimer.enabled && !ch.stabilized && !ch.coolingTimer.expired) {
          ch.coolingTimer.remainingSec = Math.max(0, ch.coolingTimer.remainingSec - amount);
          applied = true;
        }
      }
      if (applied) {
        hazardFlashTimer = Math.max(hazardFlashTimer, 0.9);
        if (bus) {
          bus.emit('audio:sfx', { cue: 'penalty_hit', amount });
          bus.emit('puzzle:penalty', {
            amount,
            reason: reason || `Incorrect/slow action (-${amount}s cooling timer)`
          });
        }
      }
      return applied;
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
      let anyWarning = false;
      for (let i = 0; i < channels.length; i += 1) {
        const ch = channels[i];
        if (ch.state === 'cooling') anyCooling = true;
        if (ch.coolingTimer && ch.coolingTimer.warningActive && !ch.stabilized) {
          anyWarning = true;
        }
        if (!ch.hazardActive) continue;

        const cx = Math.max(ch.x, Math.min(player.x, ch.x + ch.w));
        const cy = Math.max(ch.y, Math.min(player.y + (player.height || 40) * 0.5, ch.y + ch.h));
        const dist = Math.hypot(player.x - cx, player.y + (player.height || 40) * 0.5 - cy);
        if (dist <= 76) {
          nearMolten = true;
          break;
        }
      }

      if (anyWarning) {
        coolingStatus = 'WARNING';
        coolingLevel = 'critical';
      } else if (nearMolten) {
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
      if (player && !failed && !levelCompleted) {
        levelElapsedSec += dt;
      }

      for (let i = 0; i < nodes.length; i += 1) {
        if (nodes[i].pulse > 0) {
          nodes[i].pulse = Math.max(0, nodes[i].pulse - dt * 2.4);
        }
      }

      if (hazardFlashTimer > 0) {
        hazardFlashTimer = Math.max(0, hazardFlashTimer - dt);
      }

      updateSplitters(dt);
      updateRingsAndGears(dt);
      updateMovingObstacles(dt);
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

      // Complete the bay once all channels are stabilized and explorer reaches the detector.
      if (
        !failed &&
        !levelCompleted &&
        channels.length > 0 &&
        targetsLocked >= targetsTotal
      ) {
        const detector = nodes.find((n) => n.type === 'receiver');
        if (detector && Math.hypot(player.x - detector.x, player.y - detector.y) <= INTERACT_RADIUS) {
          levelCompleted = true;
          stateLabel = 'BAY COMPLETE';
          if (bus) {
            bus.emit('audio:sfx', { cue: 'level_complete', levelId: activeLevel && activeLevel.id });
            bus.emit('puzzle:levelCompleted', {
              levelId: activeLevel && activeLevel.id,
              levelName: activeLevel && activeLevel.subtitle,
              completionTimeSec: levelElapsedSec
            });
          }
        }
      }
    }

    function notifyObstacleHit(obstacle) {
      hazardFlashTimer = 1.0;
      coolingStatus = 'CRITICAL';
      coolingLevel = 'critical';
      if (bus) {
        bus.emit('audio:sfx', {
          cue: 'piston_strike',
          obstacleId: obstacle ? obstacle.id : null
        });
        if (obstacle) {
          bus.emit('puzzle:hazardHit', {
            channelId: obstacle.id,
            label: obstacle.label,
            message: `Thermal piston ${obstacle.label} impact! Explorer returned to safe bay.`
          });
        }
      }
      applyCoolingPenalty(2, `Piston ${obstacle ? obstacle.label : ''} impact (-2s cooling time)`);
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
      applyCoolingPenalty(penaltySec, `Molten hazard contact (-${penaltySec}s cooling time)`);
    }

    function rotateRingBySteps(ring, stepDelta) {
      if (!ring || !stepDelta) return;
      ring.phaseIndex = ((ring.phaseIndex + stepDelta) % ring.stepCount + ring.stepCount) % ring.stepCount;
      ring.startAngle = ring.angle;
      ring.targetAngle = ring.targetAngle + stepDelta * ring.stepAngle * ring.direction;
      ring.rotateProgress = 0;
      ring.isRotating = true;
      ring.synced = false;
      ring.pulse = 1;
    }

    function shiftSplitter(sp, stepDelta, isCoupled) {
      if (!sp.positions || sp.positions.length === 0) return null;
      const targetCh = channels.find((item) => item.id === sp.channelId);
      const wasStabilized = Boolean(targetCh && targetCh.stabilized);

      const delta = typeof stepDelta === 'number' ? stepDelta : 1;
      const count = sp.positions.length;
      sp.positionIndex = ((sp.positionIndex + delta) % count + count) % count;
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

      if (!isCoupled && wasStabilized) {
        applyCoolingPenalty(penaltySec, `Disrupted ${targetCh.label} lock (-${penaltySec}s cooling time)`);
      }

      // Rotate linked puzzle ring and transfer torque through coupled gear train!
      const linkedRing = rings.find((r) => r.linkedSplitterId === sp.id);
      if (linkedRing) {
        rotateRingBySteps(linkedRing, delta);

        if (!isCoupled && linkedRing.coupledTo && linkedRing.coupledTo.length > 0) {
          for (let g = 0; g < gears.length; g += 1) {
            gears[g].transferPulse = 1;
          }

          for (let c = 0; c < linkedRing.coupledTo.length; c += 1) {
            const link = linkedRing.coupledTo[c];
            const targetSplitter = splitters.find((s) => s.id === link.splitterId);
            if (targetSplitter) {
              shiftSplitter(targetSplitter, link.stepDelta, true);
            } else {
              const targetRing = rings.find((r) => r.id === link.ringId);
              if (targetRing) rotateRingBySteps(targetRing, link.stepDelta);
            }
            if (bus) {
              bus.emit('ring:coupledTransfer', {
                fromRingId: linkedRing.id,
                toRingId: link.ringId,
                toSplitterId: link.splitterId,
                stepDelta: link.stepDelta
              });
            }
          }
        }
      }

      if (!isCoupled) {
        const hasCoupled = linkedRing && linkedRing.coupledTo && linkedRing.coupledTo.length > 0;
        const message = hasCoupled
          ? `${sp.label} shifted to ${sp.modeLabel} — gear train rotated neighboring ring.`
          : `${sp.label} shifted to Stop ${sp.positionIndex + 1}/${sp.positions.length} (${sp.modeLabel}).`;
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
      }

      return { interacted: true, splitter: { ...sp }, node: null, channel: null };
    }

    function interactNear(x, y) {
      const hit = findNearestInteractable(x, y, INTERACT_RADIUS);
      if (!hit) {
        return { interacted: false, node: null, splitter: null };
      }

      if (hit.kind === 'splitter') {
        return shiftSplitter(hit.target, 1, false);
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
        syncWindowSec,
        syncWindowActive,
        syncWindowRemaining,
        failed,
        failReason,
        levelCompleted,
        completionTimeSec: levelElapsedSec,
        lastInteractionTime,
        nodes: nodes.map((node) => ({ ...node })),
        channels: channels.map((ch) => ({ ...ch })),
        splitters: splitters.map((sp) => ({
          ...sp,
          positions: sp.positions.map((p) => ({ ...p }))
        })),
        rings: rings.map((r) => ({ ...r })),
        gears: gears.map((g) => ({ ...g })),
        movingObstacles: movingObstacles.map((m) => ({ ...m })),
        sharedSync: {
          ...sharedSync,
          ringAdjustments: sharedSync.ringAdjustments.map((a) => ({ ...a }))
        }
      };
    }

    return {
      loadLevel,
      update,
      notifyHazardHit,
      notifyObstacleHit,
      applyCoolingPenalty,
      interactNear,
      interactAtPoint,
      reset,
      getState
    };
  }

  namespace.modules.PuzzlesModule = { createPuzzlesModule };
})(window.CrucibleGame);
