/**
 * TutorialModule
 * Progressive, non-intrusive interactive tutorial for guided levels (Level 1).
 * Teaches basic movement, approaching a wave-splitter, [E] interaction,
 * ripple phase/direction change, and destructive interference stabilization.
 */
(function (namespace) {
  'use strict';

  const TutorialStage = Object.freeze({
    INACTIVE: 'inactive',
    MOVE: 'move',
    APPROACH_SPLITTER: 'approach_splitter',
    INTERACT_SPLITTER: 'interact_splitter',
    OBSERVE_INTERFERENCE: 'observe_interference',
    COMPLETED: 'completed'
  });

  const STAGE_META = Object.freeze({
    [TutorialStage.MOVE]: {
      step: 1,
      total: 4,
      prompt: 'Use [A]/[D] or Arrow Keys to move right toward Wave-Splitter WS-01.',
      highlightType: 'splitter',
      highlightId: 'wave-splitter-init'
    },
    [TutorialStage.APPROACH_SPLITTER]: {
      step: 2,
      total: 4,
      prompt: 'Approach WS-01 beside the molten channel until it highlights.',
      highlightType: 'splitter',
      highlightId: 'wave-splitter-init'
    },
    [TutorialStage.INTERACT_SPLITTER]: {
      step: 3,
      total: 4,
      prompt: 'Press [E] to shift WS-01 — this reverses its ripple to 180°.',
      highlightType: 'splitter',
      highlightId: 'wave-splitter-init'
    },
    [TutorialStage.OBSERVE_INTERFERENCE]: {
      step: 4,
      total: 4,
      prompt: 'Opposing 180° ripples cancel out! Watch CH-01 cool into solid slag.',
      highlightType: 'channel',
      highlightId: 'slag-channel-init'
    }
  });

  function createTutorialModule(options) {
    const bus = options && options.bus;

    let active = false;
    let stage = TutorialStage.INACTIVE;
    let completed = false;
    let spawnX = 0;
    let shiftedSplitter = false;

    function setStage(nextStage) {
      if (stage === nextStage) return;
      stage = nextStage;
      if (bus) {
        bus.emit('tutorial:stageChanged', { stage, state: getState() });
      }
    }

    function loadLevel(level) {
      active = Boolean(level && level.isGuided);
      completed = false;
      shiftedSplitter = false;
      spawnX = level && level.spawn ? level.spawn.x : 0;
      stage = active ? TutorialStage.MOVE : TutorialStage.INACTIVE;
    }

    function onSplitterMoved(payload) {
      if (!active || completed) return;
      if (payload && payload.positionIndex === 1) {
        shiftedSplitter = true;
      }
    }

    function update(player, puzzleState) {
      if (!active || completed || !player || !puzzleState) return;

      if (stage === TutorialStage.MOVE) {
        if (Math.abs(player.x - spawnX) >= 36) {
          setStage(TutorialStage.APPROACH_SPLITTER);
        }
      }

      if (stage === TutorialStage.APPROACH_SPLITTER) {
        if (puzzleState.nearbySplitterId) {
          setStage(TutorialStage.INTERACT_SPLITTER);
        }
      }

      if (stage === TutorialStage.INTERACT_SPLITTER) {
        const sp = (puzzleState.splitters || [])[0];
        if (shiftedSplitter || (sp && sp.positionIndex === 1)) {
          setStage(TutorialStage.OBSERVE_INTERFERENCE);
        } else if (!puzzleState.nearbySplitterId) {
          setStage(TutorialStage.APPROACH_SPLITTER);
        }
      }

      if (stage === TutorialStage.OBSERVE_INTERFERENCE) {
        const ch = (puzzleState.channels || [])[0];
        if (ch && ch.stabilized && ch.state === 'crusted') {
          completed = true;
          setStage(TutorialStage.COMPLETED);
          if (bus) {
            bus.emit('tutorial:completed', {
              message: 'Initiation complete! CH-01 stabilized — cross the cooled slag bridge.'
            });
          }
        }
      }
    }

    function getState() {
      const meta = STAGE_META[stage] || null;
      return {
        active,
        stage,
        completed,
        step: meta ? meta.step : 0,
        total: meta ? meta.total : 0,
        prompt: meta ? meta.prompt : '',
        highlightType: meta ? meta.highlightType : null,
        highlightId: meta ? meta.highlightId : null
      };
    }

    return {
      loadLevel,
      onSplitterMoved,
      update,
      getState
    };
  }

  namespace.TutorialStage = TutorialStage;
  namespace.modules.TutorialModule = { createTutorialModule };
})(window.CrucibleGame);
