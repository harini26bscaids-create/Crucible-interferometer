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
      intersectRaySegment
    };
  }

  namespace.modules.CollisionModule = { createCollisionModule };
})(window.CrucibleGame);
