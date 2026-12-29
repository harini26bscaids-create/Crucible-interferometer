/**
 * InputModule
 * Handles keyboard and pointer input, maps keys to logical actions,
 * and converts screen pointer positions to world-space coordinates.
 */
(function (namespace) {
  'use strict';

  const ACTION_KEYS = Object.freeze({
    moveUp: ['KeyW', 'ArrowUp'],
    moveDown: ['KeyS', 'ArrowDown'],
    moveLeft: ['KeyA', 'ArrowLeft'],
    moveRight: ['KeyD', 'ArrowRight'],
    jump: ['KeyW', 'ArrowUp', 'Space'],
    interact: ['KeyE'],
    reset: ['KeyR'],
    pause: ['KeyP', 'Escape'],
    confirm: ['Enter', 'Space']
  });

  const PREVENT_DEFAULT_CODES = new Set([
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Space'
  ]);

  function createInputModule(options) {
    const canvas = options.canvas;
    const screenToWorld = options.screenToWorld;
    const bus = options.bus;

    const pressedCodes = new Set();
    const justPressedActions = new Set();
    const pointer = {
      screenX: 0,
      screenY: 0,
      worldX: null,
      worldY: null,
      isInside: false,
      isDown: false
    };

    let bound = false;

    function getActionsForCode(code) {
      const matched = [];
      for (const action of Object.keys(ACTION_KEYS)) {
        if (ACTION_KEYS[action].includes(code)) {
          matched.push(action);
        }
      }
      return matched;
    }

    function handleKeyDown(event) {
      if (PREVENT_DEFAULT_CODES.has(event.code)) {
        event.preventDefault();
      }

      if (!pressedCodes.has(event.code)) {
        const actions = getActionsForCode(event.code);
        for (const action of actions) {
          justPressedActions.add(action);
          if (bus) {
            bus.emit('input:action', { action, code: event.code });
          }
        }
      }

      pressedCodes.add(event.code);
    }

    function handleKeyUp(event) {
      pressedCodes.delete(event.code);
    }

    function updatePointerPosition(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      pointer.screenX = clientX - rect.left;
      pointer.screenY = clientY - rect.top;
      pointer.isInside =
        pointer.screenX >= 0 &&
        pointer.screenY >= 0 &&
        pointer.screenX <= rect.width &&
        pointer.screenY <= rect.height;

      if (typeof screenToWorld === 'function') {
        const worldPos = screenToWorld(pointer.screenX, pointer.screenY);
        pointer.worldX = worldPos ? worldPos.x : null;
        pointer.worldY = worldPos ? worldPos.y : null;
      }
    }

    function handlePointerMove(event) {
      updatePointerPosition(event.clientX, event.clientY);
    }

    function handlePointerDown(event) {
      if (event.button !== 0) return;
      updatePointerPosition(event.clientX, event.clientY);
      pointer.isDown = true;
      if (bus) {
        bus.emit('input:click', {
          worldX: pointer.worldX,
          worldY: pointer.worldY
        });
      }
    }

    function handlePointerUp() {
      pointer.isDown = false;
    }

    function handlePointerLeave() {
      pointer.isInside = false;
      pointer.isDown = false;
      pointer.worldX = null;
      pointer.worldY = null;
    }

    function handleBlur() {
      pressedCodes.clear();
      justPressedActions.clear();
      pointer.isDown = false;
    }

    function bind() {
      if (bound) return;
      window.addEventListener('keydown', handleKeyDown, { passive: false });
      window.addEventListener('keyup', handleKeyUp);
      window.addEventListener('blur', handleBlur);
      canvas.addEventListener('pointermove', handlePointerMove);
      canvas.addEventListener('pointerdown', handlePointerDown);
      window.addEventListener('pointerup', handlePointerUp);
      canvas.addEventListener('pointerleave', handlePointerLeave);
      bound = true;
    }

    function destroy() {
      if (!bound) return;
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      canvas.removeEventListener('pointerleave', handlePointerLeave);
      bound = false;
    }

    function isActionHeld(action) {
      const codes = ACTION_KEYS[action];
      if (!codes) return false;
      return codes.some((code) => pressedCodes.has(code));
    }

    function consumeAction(action) {
      if (justPressedActions.has(action)) {
        justPressedActions.delete(action);
        return true;
      }
      return false;
    }

    function getMovementVector() {
      let x = 0;
      let y = 0;
      if (isActionHeld('moveLeft')) x -= 1;
      if (isActionHeld('moveRight')) x += 1;
      if (isActionHeld('moveUp')) y -= 1;
      if (isActionHeld('moveDown')) y += 1;

      const length = Math.hypot(x, y);
      if (length > 1) {
        x /= length;
        y /= length;
      }

      return { x, y };
    }

    function endFrame() {
      justPressedActions.clear();
    }

    return {
      bind,
      destroy,
      isActionHeld,
      consumeAction,
      getMovementVector,
      getPointer: () => ({ ...pointer }),
      endFrame
    };
  }

  namespace.modules.InputModule = { createInputModule };
})(window.CrucibleGame);
