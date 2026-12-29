/**
 * CollisionModule
 * Provides reusable 2D collision helpers for player-vs-wall resolution and
 * future optical ray-segment intersections for interferometer beam tracing.
 */
(function (namespace) {
  'use strict';

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function createCollisionModule() {
    /**
     * Checks overlap between two axis-aligned bounding boxes.
     */
    function aabbOverlap(a, b) {
      return (
        a.x < b.x + b.w &&
        a.x + a.w > b.x &&
        a.y < b.y + b.h &&
        a.y + a.h > b.y
      );
    }

    /**
     * Checks overlap between two circles.
     */
    function circleOverlap(a, b) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const rSum = a.r + b.r;
      return dx * dx + dy * dy <= rSum * rSum;
    }

    /**
     * Resolves a circle entity against an AABB obstacle and returns adjusted position.
     */
    function resolveCircleVsAABB(circle, rect) {
      const closestX = clamp(circle.x, rect.x, rect.x + rect.w);
      const closestY = clamp(circle.y, rect.y, rect.y + rect.h);

      let dx = circle.x - closestX;
      let dy = circle.y - closestY;
      const distSq = dx * dx + dy * dy;

      if (distSq >= circle.r * circle.r) {
        return { x: circle.x, y: circle.y, collided: false };
      }

      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = circle.r - dist;
        return {
          x: circle.x + (dx / dist) * push,
          y: circle.y + (dy / dist) * push,
          collided: true
        };
      }

      // Fallback when circle center sits directly inside the rectangle.
      const leftPen = circle.x - rect.x;
      const rightPen = rect.x + rect.w - circle.x;
      const topPen = circle.y - rect.y;
      const bottomPen = rect.y + rect.h - circle.y;
      const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);

      if (minPen === leftPen) return { x: rect.x - circle.r, y: circle.y, collided: true };
      if (minPen === rightPen) return { x: rect.x + rect.w + circle.r, y: circle.y, collided: true };
      if (minPen === topPen) return { x: circle.x, y: rect.y - circle.r, collided: true };
      return { x: circle.x, y: rect.y + rect.h + circle.r, collided: true };
    }

    /**
     * Resolves a circle entity against world bounds and all solid rectangular walls.
     */
    function resolveEntityAgainstLevel(entity, level) {
      const bounds = level.bounds;
      let x = clamp(entity.x, bounds.x + entity.radius, bounds.x + bounds.w - entity.radius);
      let y = clamp(entity.y, bounds.y + entity.radius, bounds.y + bounds.h - entity.radius);
      let collided = false;

      const walls = level.walls || [];
      for (let i = 0; i < walls.length; i += 1) {
        const result = resolveCircleVsAABB({ x, y, r: entity.radius }, walls[i]);
        x = result.x;
        y = result.y;
        if (result.collided) collided = true;
      }

      // Re-clamp to stay strictly within bay walls.
      x = clamp(x, bounds.x + entity.radius, bounds.x + bounds.w - entity.radius);
      y = clamp(y, bounds.y + entity.radius, bounds.y + bounds.h - entity.radius);

      return { x, y, collided };
    }

    /**
     * Resolves a platformer entity (center x/y, width/height, velocity vx/vy)
     * against the playable bay bounds and elevated platforms.
     */
    function resolvePlatformerEntity(entity, prevY, level, options) {
      const opts = options || {};
      const bounds = level.bounds;
      const halfW = entity.width * 0.5;
      const halfH = entity.height * 0.5;

      let x = entity.x;
      let y = entity.y;
      let vx = entity.vx;
      let vy = entity.vy;
      let grounded = false;
      let onPlatformId = null;
      let collided = false;

      // Keep explorer strictly within horizontal playable walls.
      const minX = bounds.x + halfW;
      const maxX = bounds.x + bounds.w - halfW;
      if (x < minX) {
        x = minX;
        if (vx < 0) vx = 0;
        collided = true;
      } else if (x > maxX) {
        x = maxX;
        if (vx > 0) vx = 0;
        collided = true;
      }

      // Keep explorer below top ceiling of playable bay.
      const minY = bounds.y + halfH;
      if (y < minY) {
        y = minY;
        if (vy < 0) vy = 0;
        collided = true;
      }

      // Check elevated platforms (one-way landing from above unless marked solid).
      const platforms = level.walls || [];
      const prevBottom = prevY + halfH;
      const currBottom = y + halfH;

      if (!opts.dropThrough && vy >= 0) {
        for (let i = 0; i < platforms.length; i += 1) {
          const p = platforms[i];
          const horizOverlap = x + halfW > p.x + 2 && x - halfW < p.x + p.w - 2;
          if (horizOverlap && prevBottom <= p.y + 6 && currBottom >= p.y) {
            y = p.y - halfH;
            vy = 0;
            grounded = true;
            onPlatformId = p.id || 'platform';
            break;
          }
        }
      }

      // Resolve against moving thermal piston obstacles (solid pushback + top landing).
      const moving = level.movingObstacles || [];
      for (let i = 0; i < moving.length; i += 1) {
        const m = moving[i];
        const horizOverlap = x + halfW > m.x + 2 && x - halfW < m.x + m.w - 2;
        if (horizOverlap && vy >= 0 && prevBottom <= m.y + 8 && y + halfH >= m.y) {
          y = m.y - halfH;
          vy = 0;
          grounded = true;
          onPlatformId = m.id || 'moving-obstacle';
          continue;
        }
        const overlapX = x + halfW > m.x && x - halfW < m.x + m.w;
        const overlapY = y + halfH > m.y + 4 && y - halfH < m.y + m.h - 2;
        if (overlapX && overlapY) {
          const pushLeft = x + halfW - m.x;
          const pushRight = m.x + m.w - (x - halfW);
          if (pushLeft < pushRight) {
            x = m.x - halfW;
            if (vx > 0) vx = 0;
          } else {
            x = m.x + m.w + halfW;
            if (vx < 0) vx = 0;
          }
          collided = true;
        }
      }

      // Land on main steel bay floor (dipping slightly into uncrusted molten channels).
      const floorY = bounds.y + bounds.h;
      const channels = level.channels || [];
      let activeChannelDip = 0;
      for (let i = 0; i < channels.length; i += 1) {
        const ch = channels[i];
        if (ch.state !== 'crusted' && x + halfW * 0.55 > ch.x && x - halfW * 0.55 < ch.x + ch.w) {
          activeChannelDip = 8;
          break;
        }
      }

      if (y + halfH >= floorY + activeChannelDip) {
        y = floorY + activeChannelDip - halfH;
        if (vy > 0) vy = 0;
        grounded = true;
        onPlatformId = activeChannelDip > 0 ? 'molten-channel' : 'bay-floor';
      }

      return { x, y, vx, vy, grounded, onPlatformId, collided };
    }

    /**
     * Detects whether a platformer entity's feet/lower body overlap any hazardous molten channel.
     */
    function checkChannelHazard(entity, channels) {
      if (!entity || !channels || channels.length === 0) {
        return { hit: false, channel: null };
      }

      const halfW = (entity.width || 24) * 0.35;
      const halfH = (entity.height || 40) * 0.5;
      const left = entity.x - halfW;
      const right = entity.x + halfW;
      const bottom = entity.y + halfH;
      const top = bottom - 12;

      for (let i = 0; i < channels.length; i += 1) {
        const ch = channels[i];
        const isHazardous = ch.hazardActive !== false && ch.state !== 'crusted';
        if (!isHazardous) continue;

        const overlapX = right > ch.x + 6 && left < ch.x + ch.w - 6;
        const overlapY = bottom >= ch.y + 4 && top <= ch.y + ch.h;
        if (overlapX && overlapY) {
          return { hit: true, channel: ch };
        }
      }

      return { hit: false, channel: null };
    }

    /**
     * Detects when a descending moving thermal piston strikes the explorer's head/body.
     */
    function checkMovingObstacleHazard(entity, obstacles) {
      if (!entity || !obstacles || obstacles.length === 0) {
        return { hit: false, obstacle: null };
      }

      const halfW = (entity.width || 24) * 0.35;
      const halfH = (entity.height || 40) * 0.5;
      const left = entity.x - halfW;
      const right = entity.x + halfW;
      const top = entity.y - halfH;
      const bottom = entity.y + halfH;

      for (let i = 0; i < obstacles.length; i += 1) {
        const m = obstacles[i];
        if ((m.vy || 0) <= 0) continue; // Only hazardous while descending
        const overlapX = right > m.x + 3 && left < m.x + m.w - 3;
        const overlapY = top <= m.y + m.h && bottom >= m.y + m.h - 10;
        if (overlapX && overlapY && entity.grounded) {
          return { hit: true, obstacle: m };
        }
      }

      return { hit: false, obstacle: null };
    }

    /**
     * Ray-segment intersection utility reserved for future laser beam tracing.
     * TODO: Use in PuzzlesModule once active beam reflection gameplay is added.
     */
    function intersectRaySegment(origin, dir, segA, segB) {
      const rx = dir.x;
      const ry = dir.y;
      const sx = segB.x - segA.x;
      const sy = segB.y - segA.y;
      const denom = rx * sy - ry * sx;

      if (Math.abs(denom) < 1e-8) return null;

      const qpx = segA.x - origin.x;
      const qpy = segA.y - origin.y;
      const t = (qpx * sy - qpy * sx) / denom;
      const u = (qpx * ry - qpy * rx) / denom;

      if (t >= 0 && u >= 0 && u <= 1) {
        return {
          distance: t,
          x: origin.x + rx * t,
          y: origin.y + ry * t
        };
      }

      return null;
    }

    return {
      aabbOverlap,
      circleOverlap,
      resolveCircleVsAABB,
      resolveEntityAgainstLevel,
      resolvePlatformerEntity,
      checkChannelHazard,
      checkMovingObstacleHazard,
      intersectRaySegment
    };
  }

  namespace.modules.CollisionModule = { createCollisionModule };
})(window.CrucibleGame);
