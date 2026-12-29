/**
 * SpritesModule
 * Procedural pixel-art texture, tile, mechanical prop, and entity sprite generator.
 * Pre-renders crisp offscreen pixel-art canvases (at 1x native pixel resolution)
 * for high FPS and consistent industrial-fantasy aesthetics across the entire game.
 */
(function (namespace) {
  'use strict';

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function px(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
  }

  /**
   * Builds a deterministic pseudo-random helper so metal grime and stone cracks
   * look handcrafted and never flicker between reloads.
   */
  function createRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /**
   * 32x32 dark cast-iron floor plate tile with rivets, edge bevels, and micro-wear.
   */
  function buildFloorPlateTile(variant) {
    const c = makeCanvas(32, 32);
    const ctx = c.getContext('2d');
    const rng = createRng(101 + variant * 73);

    // Base dark steel slab.
    px(ctx, 0, 0, 32, 32, '#1c2029');
    // Subtle inner plate shading.
    px(ctx, 1, 1, 30, 30, variant % 2 === 0 ? '#232833' : '#202530');
    // Top-left bevel highlight.
    px(ctx, 1, 1, 30, 1, '#343b49');
    px(ctx, 1, 1, 1, 30, '#2e3542');
    // Bottom-right bevel shadow.
    px(ctx, 1, 30, 30, 1, '#12151c');
    px(ctx, 30, 1, 1, 30, '#141820');
    // Recessed outer mortar/seam groove.
    px(ctx, 0, 0, 32, 1, '#0e1116');
    px(ctx, 0, 0, 1, 32, '#0e1116');

    // Subtle metallic wear speckles & scratches.
    for (let i = 0; i < 16; i += 1) {
      const sx = 3 + Math.floor(rng() * 26);
      const sy = 3 + Math.floor(rng() * 26);
      px(ctx, sx, sy, 1, 1, rng() > 0.55 ? '#2b3240' : '#1a1e27');
    }
    if (variant === 1) {
      px(ctx, 9, 14, 7, 1, '#2f3644');
      px(ctx, 10, 15, 5, 1, '#181c24');
    } else if (variant === 2) {
      px(ctx, 14, 8, 1, 8, '#171b22');
      px(ctx, 15, 9, 1, 6, '#2d3442');
      // Small brass plate patch detail.
      px(ctx, 19, 19, 6, 4, '#4e3b28');
      px(ctx, 20, 20, 4, 2, '#6d5030');
      px(ctx, 19, 19, 1, 1, '#946e3c');
    }

    // Corner iron rivets.
    const rivets = [
      [3, 3],
      [27, 3],
      [3, 27],
      [27, 27]
    ];
    for (const [rx, ry] of rivets) {
      px(ctx, rx, ry + 1, 2, 1, '#11141a');
      px(ctx, rx, ry, 2, 1, '#3d4555');
      px(ctx, rx, ry, 1, 1, '#545e70');
    }

    return c;
  }

  /**
   * 32x32 perforated industrial steel grating allowing molten orange under-glow to peek through.
   */
  function buildGrateTile() {
    const c = makeCanvas(32, 32);
    const ctx = c.getContext('2d');

    // Deep recessed molten shadow behind grate.
    px(ctx, 0, 0, 32, 32, '#1d0d0b');

    // Subtle warm magma reflection spots inside slots.
    for (let y = 2; y < 30; y += 4) {
      for (let x = 2; x < 30; x += 6) {
        const glow = (x + y) % 12 === 0 ? '#5e2112' : '#3a140e';
        px(ctx, x, y, 4, 2, glow);
      }
    }

    // Steel cross-bars.
    for (let y = 0; y < 32; y += 4) {
      px(ctx, 0, y, 32, 2, '#282e39');
      px(ctx, 0, y, 32, 1, '#38404f');
    }
    for (let x = 0; x < 32; x += 8) {
      px(ctx, x, 0, 2, 32, '#232833');
      px(ctx, x, 0, 1, 32, '#343c4b');
    }

    // Border frame.
    px(ctx, 0, 0, 32, 1, '#4c5566');
    px(ctx, 0, 31, 32, 1, '#101319');
    px(ctx, 0, 0, 1, 32, '#434b5b');
    px(ctx, 31, 0, 1, 32, '#101319');
    return c;
  }

  /**
   * Generates a tileable 64x64 pixel-art stone/iron cavern wall panel for background depth.
   */
  function buildBackWallTile() {
    const c = makeCanvas(64, 64);
    const ctx = c.getContext('2d');
    const rng = createRng(404);

    px(ctx, 0, 0, 64, 64, '#111118');
    for (let row = 0; row < 4; row += 1) {
      const y = row * 16;
      const offset = (row % 2) * 16;
      for (let col = -1; col < 3; col += 1) {
        const x = col * 32 + offset;
        const shade = rng() > 0.5 ? '#181822' : '#15151e';
        px(ctx, x + 1, y + 1, 30, 14, shade);
        px(ctx, x + 1, y + 1, 30, 1, '#232330');
        px(ctx, x + 1, y + 14, 30, 1, '#0d0d13');
        if (rng() > 0.65) {
          px(ctx, x + 4 + Math.floor(rng() * 18), y + 4, 2, 1, '#2a2835');
        }
        // Subtle rivet dots on bolted iron wall plates.
        px(ctx, x + 3, y + 3, 1, 1, '#2d2e3d');
        px(ctx, x + 28, y + 3, 1, 1, '#2d2e3d');
        px(ctx, x + 3, y + 12, 1, 1, '#1f202c');
        px(ctx, x + 28, y + 12, 1, 1, '#1f202c');
      }
    }
    return c;
  }

  /**
   * 32x32 brass-and-iron cogwheel sprite (drawn pre-baked for crisp pixel-art rotation).
   */
  function buildGearSprite(radius, fillDark, fillMid, fillHi) {
    const size = radius * 2 + 12;
    const cx = Math.floor(size / 2);
    const cy = Math.floor(size / 2);
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const teeth = radius >= 18 ? 10 : 8;

    // Draw gear teeth.
    for (let i = 0; i < teeth; i += 1) {
      const angle = (i / teeth) * Math.PI * 2;
      const tx = cx + Math.cos(angle) * (radius + 1.5);
      const ty = cy + Math.sin(angle) * (radius + 1.5);
      px(ctx, tx - 3, ty - 3, 6, 6, fillDark);
      px(ctx, tx - 2, ty - 2, 4, 4, fillHi);
    }

    // Main circular rim.
    for (let y = -radius; y <= radius; y += 1) {
      for (let x = -radius; x <= radius; x += 1) {
        const d = Math.hypot(x, y);
        if (d <= radius && d >= radius * 0.62) {
          let col = fillMid;
          if (y < -radius * 0.35 && x < radius * 0.35) col = fillHi;
          else if (y > radius * 0.35 || d > radius - 1.2) col = fillDark;
          px(ctx, cx + x, cy + y, 1, 1, col);
        }
      }
    }

    // Cross spokes.
    px(ctx, cx - radius * 0.7, cy - 2, radius * 1.4, 4, fillMid);
    px(ctx, cx - radius * 0.7, cy - 2, radius * 1.4, 1, fillHi);
    px(ctx, cx - 2, cy - radius * 0.7, 4, radius * 1.4, fillMid);
    px(ctx, cx - 2, cy - radius * 0.7, 1, radius * 1.4, fillHi);

    // Central axle hub.
    for (let y = -6; y <= 6; y += 1) {
      for (let x = -6; x <= 6; x += 1) {
        const d = Math.hypot(x, y);
        if (d <= 6) {
          px(ctx, cx + x, cy + y, 1, 1, d < 2.2 ? '#121218' : d < 4.5 ? fillHi : fillDark);
        }
      }
    }

    return c;
  }

  /**
   * Generates a 16x16 foundry lantern / brazier pylon sprite (base frame).
   */
  function buildBrazierSprite() {
    const c = makeCanvas(16, 22);
    const ctx = c.getContext('2d');
    // Iron pedestal base.
    px(ctx, 2, 17, 12, 4, '#14171f');
    px(ctx, 3, 16, 10, 4, '#292f3b');
    px(ctx, 4, 16, 8, 1, '#444e60');
    // Tapered column.
    px(ctx, 5, 11, 6, 6, '#1f242e');
    px(ctx, 6, 11, 2, 6, '#394150');
    // Brass bowl.
    px(ctx, 2, 8, 12, 4, '#4c341d');
    px(ctx, 3, 7, 10, 4, '#7d5428');
    px(ctx, 3, 7, 10, 1, '#c99344');
    // Hot coal rim.
    px(ctx, 4, 6, 8, 2, '#992812');
    px(ctx, 5, 5, 6, 2, '#f0711c');
    return c;
  }

  /**
   * Builds a crisp pixel-art brass pressure gauge with dial needle.
   */
  function buildGaugeSprite() {
    const c = makeCanvas(14, 14);
    const ctx = c.getContext('2d');
    px(ctx, 3, 1, 8, 12, '#3d2a18');
    px(ctx, 1, 3, 12, 8, '#3d2a18');
    px(ctx, 2, 2, 10, 10, '#8d6232');
    px(ctx, 3, 3, 8, 8, '#1a1816');
    px(ctx, 4, 4, 6, 6, '#dfd0b0');
    px(ctx, 7, 5, 1, 3, '#b82a1a');
    px(ctx, 6, 6, 2, 2, '#2d241b');
    px(ctx, 8, 5, 2, 1, '#d95b20');
    return c;
  }

  /**
   * Builds a reusable pixel-art valve wheel (red/rust foundry wheel).
   */
  function buildValveSprite() {
    const c = makeCanvas(12, 12);
    const ctx = c.getContext('2d');
    px(ctx, 3, 1, 6, 10, '#4f1b16');
    px(ctx, 1, 3, 10, 6, '#4f1b16');
    px(ctx, 3, 2, 6, 8, '#a63322');
    px(ctx, 2, 3, 8, 6, '#a63322');
    px(ctx, 4, 4, 4, 4, '#1b1414');
    px(ctx, 5, 2, 2, 8, '#c94c2c');
    px(ctx, 2, 5, 8, 2, '#c94c2c');
    px(ctx, 5, 5, 2, 2, '#e89d58');
    return c;
  }

  /**
   * Pre-builds the static pixel-art sprite atlas once on startup.
   */
  function createSpritesModule() {
    const atlas = {
      floorPlates: [
        buildFloorPlateTile(0),
        buildFloorPlateTile(1),
        buildFloorPlateTile(2)
      ],
      grateTile: buildGrateTile(),
      backWallTile: buildBackWallTile(),
      gearLargeBrass: buildGearSprite(22, '#3c2816', '#7b5327', '#c58f44'),
      gearMedIron: buildGearSprite(16, '#151922', '#2c3342', '#4c566b'),
      gearSmallCopper: buildGearSprite(12, '#3e1e15', '#874325', '#d47c3c'),
      brazier: buildBrazierSprite(),
      gauge: buildGaugeSprite(),
      valve: buildValveSprite()
    };

    return { atlas };
  }

  namespace.modules.SpritesModule = { createSpritesModule };
})(window.CrucibleGame);
