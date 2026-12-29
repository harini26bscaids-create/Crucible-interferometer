/**
 * PlayerModule
 * Manages the Industrial Explorer entity: smooth 2D platformer movement,
 * jumping, gravity, platform collision, interaction state, and reusable
 * animation state variables for the rendering system.
 */
(function (namespace) {
  'use strict';

  const PlayerAnimState = Object.freeze({
    IDLE: 'idle',
    WALKING: 'walking',
    JUMPING: 'jumping',
    INTERACTING: 'interacting'
  });

  function createPlayerModule(options) {
    const collision = options.collision;

    const physics = {
      moveSpeed: 290,
      groundAccel: 2200,
      airAccel: 1550,
      groundFriction: 2100,
      airDrag: 420,
      gravity: 1350,
      maxFallSpeed: 680,
      jumpSpeed: 595,
      coyoteTimeMax: 0.1,
      jumpBufferMax: 0.1,
      interactDuration: 0.36
    };

    const state = {
      x: 356,
      y: 592,
      vx: 0,
      vy: 0,
      width: 24,
      height: 40,
      radius: 16,
      facing: 1, // 1 = right, -1 = left
      angle: 0,
      grounded: true,
      onPlatformId: 'bay-floor',
      isMoving: false,
      collided: false,
      animState: PlayerAnimState.IDLE,
      animTime: 0,
      interactTimer: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      dropThroughTimer: 0
    };

    let wasJumpHeld = false;

    function spawn(point) {
      state.x = point.x;
      state.y = point.y;
      state.vx = 0;
      state.vy = 0;
      state.facing = 1;
      state.angle = 0;
      state.grounded = true;
      state.onPlatformId = 'bay-floor';
      state.isMoving = false;
      state.collided = false;
      state.animState = PlayerAnimState.IDLE;
      state.animTime = 0;
      state.interactTimer = 0;
      state.coyoteTimer = 0;
      state.jumpBufferTimer = 0;
      state.dropThroughTimer = 0;
      wasJumpHeld = false;
    }

    function triggerInteract() {
      state.interactTimer = physics.interactDuration;
      if (state.animState !== PlayerAnimState.INTERACTING) {
        state.animState = PlayerAnimState.INTERACTING;
        state.animTime = 0;
      }
    }

    function moveTowards(current, target, maxDelta) {
      if (Math.abs(target - current) <= maxDelta) return target;
      return current + Math.sign(target - current) * maxDelta;
    }

    function updateAnimationState(dt) {
      let nextAnim = PlayerAnimState.IDLE;
      if (state.interactTimer > 0) {
        nextAnim = PlayerAnimState.INTERACTING;
      } else if (!state.grounded) {
        nextAnim = PlayerAnimState.JUMPING;
      } else if (Math.abs(state.vx) > 18) {
        nextAnim = PlayerAnimState.WALKING;
      }

      if (nextAnim !== state.animState) {
        state.animState = nextAnim;
        state.animTime = 0;
      } else {
        state.animTime += dt;
      }
    }

    function update(dt, input, level) {
      // Timers
      if (state.interactTimer > 0) {
        state.interactTimer = Math.max(0, state.interactTimer - dt);
      }
      if (state.dropThroughTimer > 0) {
        state.dropThroughTimer = Math.max(0, state.dropThroughTimer - dt);
      }

      // Horizontal input (A/D or ArrowLeft/ArrowRight)
      let dirX = 0;
      if (input.isActionHeld('moveLeft')) dirX -= 1;
      if (input.isActionHeld('moveRight')) dirX += 1;

      if (dirX !== 0) {
        state.facing = dirX;
        state.angle = dirX > 0 ? 0 : Math.PI;
      }

      const targetVx = dirX * physics.moveSpeed;
      const accel = dirX !== 0
        ? (state.grounded ? physics.groundAccel : physics.airAccel)
        : (state.grounded ? physics.groundFriction : physics.airDrag);

      state.vx = moveTowards(state.vx, targetVx, accel * dt);
      state.isMoving = Math.abs(state.vx) > 10;

      // Drop through elevated one-way platforms with S / ArrowDown
      if (
        state.grounded &&
        state.onPlatformId &&
        state.onPlatformId !== 'bay-floor' &&
        input.consumeAction('moveDown')
      ) {
        state.dropThroughTimer = 0.16;
        state.grounded = false;
        state.coyoteTimer = 0;
      }

      // Coyote time & jump buffering
      if (state.grounded) {
        state.coyoteTimer = physics.coyoteTimeMax;
      } else {
        state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
      }

      if (input.consumeAction('jump')) {
        state.jumpBufferTimer = physics.jumpBufferMax;
      } else {
        state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
      }

      if (state.jumpBufferTimer > 0 && state.coyoteTimer > 0) {
        state.vy = -physics.jumpSpeed;
        state.grounded = false;
        state.coyoteTimer = 0;
        state.jumpBufferTimer = 0;
      }

      // Variable jump height when jump key is released early
      const jumpHeld = input.isActionHeld('jump');
      if (wasJumpHeld && !jumpHeld && state.vy < -180) {
        state.vy *= 0.52;
      }
      wasJumpHeld = jumpHeld;

      // Apply gravity
      state.vy = Math.min(physics.maxFallSpeed, state.vy + physics.gravity * dt);

      // Integrate & resolve platform/bounds collision
      const prevY = state.y;
      const candidate = {
        x: state.x + state.vx * dt,
        y: state.y + state.vy * dt,
        vx: state.vx,
        vy: state.vy,
        width: state.width,
        height: state.height
      };

      const resolved = collision.resolvePlatformerEntity(candidate, prevY, level, {
        dropThrough: state.dropThroughTimer > 0
      });

      state.x = resolved.x;
      state.y = resolved.y;
      state.vx = resolved.vx;
      state.vy = resolved.vy;
      state.grounded = resolved.grounded;
      state.onPlatformId = resolved.onPlatformId;
      state.collided = resolved.collided;

      updateAnimationState(dt);
    }

    function getState() {
      return { ...state };
    }

    return {
      spawn,
      triggerInteract,
      update,
      getState
    };
  }

  namespace.PlayerAnimState = PlayerAnimState;
  namespace.modules.PlayerModule = { createPlayerModule };
})(window.CrucibleGame);
