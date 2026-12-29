/**
 * PlayerModule
 * Manages the calibration probe entity: position, velocity, facing angle,
 * smooth movement physics, and collision delegation.
 */
(function (namespace) {
  'use strict';

  function createPlayerModule(options) {
    const collision = options.collision;

    const state = {
      x: 240,
      y: 368,
      vx: 0,
      vy: 0,
      radius: 17,
      angle: 0,
      speed: 280,
      accel: 1850,
      friction: 9.5,
      isMoving: false,
      collided: false
    };

    function spawn(point) {
      state.x = point.x;
      state.y = point.y;
      state.vx = 0;
      state.vy = 0;
      state.angle = 0;
      state.isMoving = false;
      state.collided = false;
    }

    function update(dt, input, level) {
      const move = input.getMovementVector();
      state.isMoving = move.x !== 0 || move.y !== 0;

      if (state.isMoving) {
        state.vx += move.x * state.accel * dt;
        state.vy += move.y * state.accel * dt;

        const speed = Math.hypot(state.vx, state.vy);
        if (speed > state.speed) {
          const scale = state.speed / speed;
          state.vx *= scale;
          state.vy *= scale;
        }

        state.angle = Math.atan2(move.y, move.x);
      } else {
        const damping = Math.exp(-state.friction * dt);
        state.vx *= damping;
        state.vy *= damping;

        if (Math.hypot(state.vx, state.vy) < 2) {
          state.vx = 0;
          state.vy = 0;
        }
      }

      const candidate = {
        x: state.x + state.vx * dt,
        y: state.y + state.vy * dt,
        radius: state.radius
      };

      const resolved = collision.resolveEntityAgainstLevel(candidate, level);
      state.x = resolved.x;
      state.y = resolved.y;
      state.collided = resolved.collided;
    }

    function getState() {
      return { ...state };
    }

    return {
      spawn,
      update,
      getState
    };
  }

  namespace.modules.PlayerModule = { createPlayerModule };
})(window.CrucibleGame);
