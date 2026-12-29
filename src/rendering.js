/**
 * RenderingModule
 * Renders G0514: Crucible Interferometer into a crisp 640x360 pixel-art buffer
 * (exact 2x integer ratio of the 1280x720 virtual world) and upscales it with
 * nearest-neighbor sharpness onto the high-DPI viewport canvas.
 *
 * Visual Layers (back to front):
 *  0. Distant vaulted foundry cavern & smokestacks (subtle parallax)
 *  1. Billowing background smoke plumes
 *  2. Towering arched furnaces, spinning gears, chains, gauges & pouring magma chutes
 *  3. Animated molten-lava rivers with drifting dark slag crusts
 *  4. Horizontal/vertical iron & copper pipe networks + catwalk support arches
 *  5. Elevated steel platform deck (cast-iron plates, glowing grates, brass runic channels)
 *  6. Heavy 2.5D perimeter walls, buttresses, thermal baffles & corner braziers
 *  7. Pixel-art interferometer pedestals, guide beams & hovering calibration probe
 *  8. Stepped warm-orange glow pools, pipe steam puffs, layered embers & foreground framing
 */
(function (namespace) {
  'use strict';

  const WORLD_W = namespace.Config.WORLD_WIDTH;
  const WORLD_H = namespace.Config.WORLD_HEIGHT;
  const PIXEL_SCALE = 2;
  const PW = WORLD_W / PIXEL_SCALE; // 640
  const PH = WORLD_H / PIXEL_SCALE; // 360

  function px(c, x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
  }

  function createRenderingModule(options) {
    const canvas = options.canvas;
    const ctx = canvas.getContext('2d');
    const atlas = options.sprites.atlas;

    // Dedicated crisp pixel-art offscreen canvas.
    const buffer = document.createElement('canvas');
    buffer.width = PW;
    buffer.height = PH;
    const bctx = buffer.getContext('2d');
    bctx.imageSmoothingEnabled = false;

    const viewport = {
      width: window.innerWidth,
      height: window.innerHeight,
      dpr: 1,
      scale: 1,
      offsetX: 0,
      offsetY: 0
    };

    // Background rising smoke puffs.
    const smokePuffs = Array.from({ length: 18 }, (_, i) => ({
      x: 42 + ((i * 39) % (PW - 84)),
      y: 8 + ((i * 19) % 108),
      radius: 10 + (i % 4) * 5,
      speedY: 4.5 + (i % 4) * 1.8,
      drift: (i % 2 === 0 ? 1 : -1) * (2.5 + (i % 3) * 1.2),
      warm: i % 3 !== 0,
      phase: i * 1.1
    }));

    // Pipe steam vent particles.
    const steamPuffs = Array.from({ length: 10 }, (_, i) => ({
      side: i % 2 === 0 ? 'left' : 'right',
      x: i % 2 === 0 ? 84 : PW - 84,
      y: 120 + (i % 5) * 42,
      life: (i * 0.27) % 1.4,
      maxLife: 1.4
    }));

    // Layered floating embers (far dim, mid orange, foreground bright gold).
    const embers = Array.from({ length: 58 }, (_, i) => {
      const layer = i < 20 ? 0 : i < 44 ? 1 : 2;
      return {
        layer,
        x: (i * 47 + 19) % PW,
        y: (i * 31 + 11) % PH,
        speedY: layer === 0 ? 7 + (i % 4) * 2 : layer === 1 ? 14 + (i % 5) * 3 : 24 + (i % 4) * 5,
        driftPhase: i * 0.77,
        driftAmp: layer === 2 ? 12 : 7,
        size: layer === 0 ? 1 : layer === 1 ? (i % 3 === 0 ? 2 : 1) : 2,
        flickerPhase: i * 1.9
      };
    });

    // Deterministic drifting dark slag crust chunks inside molten-lava rivers.
    const slagLeft = Array.from({ length: 14 }, (_, i) => ({
      x: 24 + ((i * 17) % 44),
      y: (i * 29) % PH,
      w: 8 + (i % 4) * 4,
      h: 5 + (i % 3) * 3,
      speed: 14 + (i % 3) * 4
    }));
    const slagRight = Array.from({ length: 14 }, (_, i) => ({
      x: PW - 74 + ((i * 19) % 42),
      y: (i * 33) % PH,
      w: 8 + (i % 4) * 4,
      h: 5 + (i % 3) * 3,
      speed: 13 + (i % 3) * 4
    }));
    const slagBottom = Array.from({ length: 16 }, (_, i) => ({
      x: (i * 44) % PW,
      y: 318 + ((i * 11) % 24),
      w: 12 + (i % 4) * 5,
      h: 5 + (i % 2) * 3,
      speed: 18 + (i % 3) * 4
    }));

    function resize() {
      const parent = canvas.parentElement;
      const width = parent ? parent.clientWidth : window.innerWidth;
      const height = parent ? parent.clientHeight : window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      viewport.width = width;
      viewport.height = height;
      viewport.dpr = dpr;

      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));

      const scaleX = width / WORLD_W;
      const scaleY = height / WORLD_H;
      viewport.scale = Math.min(scaleX, scaleY);
      viewport.offsetX = Math.floor((width - WORLD_W * viewport.scale) * 0.5);
      viewport.offsetY = Math.floor((height - WORLD_H * viewport.scale) * 0.5);
    }

    function screenToWorld(screenX, screenY) {
      const x = (screenX - viewport.offsetX) / viewport.scale;
      const y = (screenY - viewport.offsetY) / viewport.scale;
      if (x < 0 || x > WORLD_W || y < 0 || y > WORLD_H) {
        return null;
      }
      return { x: Math.round(x), y: Math.round(y) };
    }

    function updateParticles(dt) {
      for (let i = 0; i < smokePuffs.length; i += 1) {
        const s = smokePuffs[i];
        s.y -= s.speedY * dt;
        s.x += Math.sin(s.phase + s.y * 0.04) * s.drift * dt;
        if (s.y < -22) {
          s.y = 104 + (i % 3) * 8;
          s.x = 58 + ((i * 39) % (PW - 116));
        }
      }

      for (let i = 0; i < steamPuffs.length; i += 1) {
        const p = steamPuffs[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.life = 0;
        }
      }

      for (let i = 0; i < embers.length; i += 1) {
        const e = embers[i];
        e.y -= e.speedY * dt;
        e.x += Math.sin(e.driftPhase + e.y * 0.03) * e.driftAmp * dt;
        if (e.y < -4) {
          e.y = PH + 4;
          e.x = (i * 53 + Math.floor(e.driftPhase * 17)) % PW;
        }
        if (e.x < 0) e.x += PW;
        if (e.x >= PW) e.x -= PW;
      }

      for (let i = 0; i < slagLeft.length; i += 1) {
        slagLeft[i].y = (slagLeft[i].y + slagLeft[i].speed * dt) % (PH + 24);
      }
      for (let i = 0; i < slagRight.length; i += 1) {
        slagRight[i].y = (slagRight[i].y + slagRight[i].speed * dt) % (PH + 24);
      }
      for (let i = 0; i < slagBottom.length; i += 1) {
        slagBottom[i].x = (slagBottom[i].x + slagBottom[i].speed * dt) % (PW + 32);
      }
    }

    /**
     * Pixel-stepped concentric glow helper for crisp warm lighting.
     */
    function drawSteppedGlow(x, y, maxR, rgb, alphaMax, steps) {
      const cx = Math.floor(x);
      const cy = Math.floor(y);
      const count = steps || 4;
      bctx.save();
      bctx.globalCompositeOperation = 'lighter';
      for (let i = count; i >= 1; i -= 1) {
        const r = Math.floor((maxR * i) / count);
        const a = (alphaMax * (count - i + 1)) / (count * 1.9);
        bctx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
        bctx.beginPath();
        bctx.arc(cx, cy, r, 0, Math.PI * 2);
        bctx.fill();
      }
      bctx.restore();
    }

    function drawPixelCircle(cx, cy, r, color) {
      bctx.fillStyle = color;
      const ri = Math.floor(r);
      for (let dy = -ri; dy <= ri; dy += 1) {
        const span = Math.floor(Math.sqrt(ri * ri - dy * dy));
        bctx.fillRect(Math.floor(cx - span), Math.floor(cy + dy), span * 2, 1);
      }
    }

    function drawGear(sprite, cx, cy, angle) {
      bctx.save();
      bctx.translate(Math.floor(cx), Math.floor(cy));
      bctx.rotate(angle);
      bctx.drawImage(sprite, -Math.floor(sprite.width / 2), -Math.floor(sprite.height / 2));
      bctx.restore();
    }

    // -----------------------------------------------------------------------
    // Layer 0: Distant Vaulted Foundry Cavern & Silhouetted Industrial Arches
    // -----------------------------------------------------------------------
    function drawCavernBackdrop(parallaxX) {
      // Base cavern twilight-to-ember gradient bands (pixel-stepped).
      const bands = [
        [0, 32, '#0a090e'],
        [32, 34, '#110d13'],
        [66, 26, '#1a1114'],
        [92, 46, '#271311'],
        [138, 120, '#1f0e0d'],
        [258, 102, '#2d110d']
      ];
      for (const [y, h, col] of bands) {
        px(bctx, 0, y, PW, h, col);
      }

      // Tiled iron-stone rear wall shifted slightly for parallax depth.
      const tile = atlas.backWallTile;
      const startX = -64 + Math.floor(parallaxX * 0.4) % 64;
      for (let y = 0; y < 128; y += 64) {
        for (let x = startX; x < PW + 64; x += 64) {
          bctx.drawImage(tile, x, y);
        }
      }

      // Warm horizon bounce along lower back wall.
      px(bctx, 0, 86, PW, 16, 'rgba(180, 62, 18, 0.14)');
      px(bctx, 0, 96, PW, 8, 'rgba(240, 118, 28, 0.18)');

      // Distant cathedral-like iron vaulted ribs & recessed smokestacks.
      const pxFar = Math.floor(parallaxX * 0.6);
      const ribPositions = [64, 184, 320, 456, 576];
      for (const base of ribPositions) {
        const rx = base + pxFar;
        px(bctx, rx - 10, 0, 20, 112, '#0f0e14');
        px(bctx, rx - 8, 0, 3, 112, '#1f1d28');
        px(bctx, rx + 5, 0, 2, 112, '#08070b');
        // Arched crown bracing.
        px(bctx, rx - 18, 0, 36, 12, '#14131b');
        px(bctx, rx - 14, 12, 28, 4, '#24212e');
      }

      // Distant hanging steel chains silhouetted in the upper chasm.
      const chains = [46, 108, 224, 416, 532, 594];
      for (let i = 0; i < chains.length; i += 1) {
        const cx = chains[i] + Math.floor(parallaxX * 0.3);
        const len = 54 + (i % 3) * 18;
        for (let y = 0; y < len; y += 6) {
          px(bctx, cx, y, 2, 4, '#1b1c26');
          px(bctx, cx + 1, y + 3, 1, 2, '#302c36');
        }
        // Small iron hook or crane shackle.
        px(bctx, cx - 2, len, 6, 4, '#24212c');
        px(bctx, cx - 1, len + 4, 4, 2, '#141318');
      }
    }

    // -----------------------------------------------------------------------
    // Layer 1: Background Rising Smoke Plumes
    // -----------------------------------------------------------------------
    function drawBackgroundSmoke(parallaxX) {
      for (let i = 0; i < smokePuffs.length; i += 1) {
        const s = smokePuffs[i];
        const sx = s.x + parallaxX * 0.5;
        const fade = Math.max(0, Math.min(1, s.y / 84));
        const col = s.warm
          ? `rgba(74, 42, 34, ${(0.22 + fade * 0.14).toFixed(3)})`
          : `rgba(30, 27, 38, ${(0.28 + fade * 0.12).toFixed(3)})`;
        drawPixelCircle(sx, s.y, s.radius, col);
        if (s.warm && s.y > 42) {
          drawPixelCircle(sx, s.y + 3, s.radius * 0.55, 'rgba(130, 62, 30, 0.14)');
        }
      }
    }

    // -----------------------------------------------------------------------
    // Layer 2: Giant Crucible Furnaces, Rotating Gears & Pouring Lava Chutes
    // -----------------------------------------------------------------------
    function drawFurnaceMouth(cx, baseY, width, height, timeSec, isMain) {
      const halfW = Math.floor(width / 2);
      const topY = baseY - height;

      // Towering smokestack chimney rising behind furnace crown.
      const stackW = Math.floor(width * 0.58);
      px(bctx, cx - stackW / 2, 0, stackW, topY + 6, '#13151d');
      px(bctx, cx - stackW / 2 + 2, 0, 5, topY + 6, '#232836');
      px(bctx, cx + stackW / 2 - 6, 0, 4, topY + 6, '#0b0c12');
      // Brass collar bands on smokestack.
      px(bctx, cx - stackW / 2 - 3, topY - 26, stackW + 6, 5, '#4c351e');
      px(bctx, cx - stackW / 2 - 3, topY - 26, stackW + 6, 1, '#9c6e38');
      px(bctx, cx - stackW / 2 - 3, topY - 12, stackW + 6, 4, '#4c351e');

      // Outer heavy cast-iron furnace housing.
      px(bctx, cx - halfW - 6, topY - 2, width + 12, height + 6, '#0e1017');
      px(bctx, cx - halfW - 4, topY, width + 8, height + 2, '#202430');
      px(bctx, cx - halfW - 4, topY, width + 8, 2, '#3c4456');
      px(bctx, cx - halfW - 4, topY, 3, height + 2, '#2e3544');
      px(bctx, cx + halfW + 1, topY, 3, height + 2, '#13161e');

      // Stepped arched upper crown + brass rivets.
      px(bctx, cx - halfW + 2, topY - 6, width - 4, 6, '#292f3e');
      px(bctx, cx - halfW + 8, topY - 10, width - 16, 4, '#363e50');
      px(bctx, cx - halfW + 8, topY - 10, width - 16, 1, '#c58a42');
      px(bctx, cx - halfW - 2, topY + 6, width + 4, 3, '#5c4124');
      px(bctx, cx - halfW - 2, topY + 6, width + 4, 1, '#a9773c');

      // Rivets down the housing cheeks.
      for (let ry = topY + 14; ry < baseY - 4; ry += 10) {
        px(bctx, cx - halfW - 2, ry, 2, 2, '#4a5366');
        px(bctx, cx + halfW, ry, 2, 2, '#373e4d');
      }

      // Recessed arched furnace mouth with animated roaring magma interior.
      const mouthW = width - 18;
      const mouthH = height - 18;
      const mx = cx - Math.floor(mouthW / 2);
      const my = baseY - mouthH - 4;

      // Arched dark bevel lip.
      px(bctx, mx - 3, my - 3, mouthW + 6, mouthH + 7, '#111015');
      px(bctx, mx - 2, my - 2, mouthW + 4, mouthH + 4, '#5e2c14');

      // Magma layered interior.
      px(bctx, mx, my, mouthW, mouthH, '#8c1d0d');
      px(bctx, mx + 2, my + 4, mouthW - 4, mouthH - 4, '#cf3e12');
      px(bctx, mx + 4, my + 10, mouthW - 8, mouthH - 10, '#f47a1c');

      // Flickering flame tongues & bright white-gold core.
      const flick = Math.sin(timeSec * 8 + cx * 0.1) * 2;
      const coreH = Math.max(8, Math.floor(mouthH * 0.54 + flick));
      px(bctx, mx + 6, my + mouthH - coreH, mouthW - 12, coreH, '#ffbe38');
      px(bctx, mx + Math.floor(mouthW * 0.22), my + mouthH - Math.floor(coreH * 0.65), Math.floor(mouthW * 0.56), Math.floor(coreH * 0.62), '#fff1a6');

      // Pixel magma flicker notches.
      for (let i = 0; i < mouthW - 8; i += 6) {
        const wave = Math.floor(Math.sin(timeSec * 7 + i * 0.7 + cx) * 3);
        px(bctx, mx + 4 + i, my + 6 + wave, 3, 4, '#ffd966');
      }

      // Iron furnace grate bars silhouetted over the glowing fire.
      const barStep = isMain ? 12 : 9;
      for (let bx = mx + 6; bx < mx + mouthW - 4; bx += barStep) {
        px(bctx, bx, my, 2, mouthH, '#1b1414');
        px(bctx, bx + 2, my, 1, mouthH, 'rgba(255, 190, 90, 0.25)');
      }
      // Horizontal crossbar.
      px(bctx, mx, my + Math.floor(mouthH * 0.48), mouthW, 2, '#1d1616');

      // Brass nameplate emblem above main crucible.
      if (isMain) {
        px(bctx, cx - 18, topY - 1, 36, 9, '#3e2b18');
        px(bctx, cx - 16, topY, 32, 7, '#7d5628');
        px(bctx, cx - 14, topY + 2, 28, 3, '#221b16');
        // Glowing cyan-amber rune ticks in centerpiece nameplate.
        px(bctx, cx - 11, topY + 3, 4, 1, '#f7b94a');
        px(bctx, cx - 4, topY + 3, 8, 1, '#3ad1c8');
        px(bctx, cx + 7, topY + 3, 4, 1, '#f7b94a');
      }

      // Furnace warm spout / hearth lip casting bright bounce light.
      px(bctx, cx - halfW - 1, baseY - 2, width + 2, 4, '#362319');
      px(bctx, mx - 2, baseY - 1, mouthW + 4, 2, '#d85c18');

      // Side pressure gauge on furnace cheek.
      bctx.drawImage(atlas.gauge, cx - halfW - 16, baseY - 28);
      if (isMain) {
        bctx.drawImage(atlas.gauge, cx + halfW + 2, baseY - 28);
      }
    }

    function drawLavaFall(cx, startY, endY, width, timeSec) {
      const x = Math.floor(cx - width / 2);
      const h = endY - startY;

      // Cast-iron pouring chute mouth.
      px(bctx, x - 3, startY - 4, width + 6, 8, '#262c38');
      px(bctx, x - 2, startY - 3, width + 4, 2, '#5e4326');
      px(bctx, x - 1, startY, width + 2, 4, '#111015');

      // Animated pouring magma stream.
      px(bctx, x, startY + 2, width, h, '#a82a10');
      px(bctx, x + 2, startY + 2, width - 4, h, '#f06c18');
      px(bctx, x + Math.floor(width / 2) - 2, startY + 2, 4, h, '#ffd566');

      // Falling hot droplets/streaks.
      const offset = Math.floor(timeSec * 48) % 16;
      for (let sy = startY + offset; sy < endY; sy += 16) {
        px(bctx, x + 1, sy, 2, 6, '#ffbe3b');
        px(bctx, x + width - 3, (sy + 8 - startY) % h + startY, 2, 5, '#ffbe3b');
        px(bctx, x + Math.floor(width / 2) - 1, sy + 2, 2, 7, '#fff5b8');
      }

      // Splash foam pool at chute bottom.
      const pulse = Math.floor(Math.sin(timeSec * 11 + cx) * 2);
      px(bctx, x - 5 - pulse, endY - 4, width + 10 + pulse * 2, 6, '#f47b1e');
      px(bctx, x - 2, endY - 3, width + 4, 4, '#ffe17a');
    }

    function drawFurnaceGallery(timeSec) {
      // Heavy upper steel gantry beam across the foundry wall.
      px(bctx, 0, 14, PW, 8, '#171a24');
      px(bctx, 0, 14, PW, 2, '#2d3345');
      px(bctx, 0, 21, PW, 2, '#090a0f');

      // Rotating interlocking gears behind & flanking the main crucible!
      drawGear(atlas.gearLargeBrass, 226, 62, timeSec * 0.42);
      drawGear(atlas.gearMedIron, 256, 82, -timeSec * 0.58);
      drawGear(atlas.gearLargeBrass, 414, 62, -timeSec * 0.42);
      drawGear(atlas.gearSmallCopper, 386, 84, timeSec * 0.72);
      drawGear(atlas.gearMedIron, 198, 86, -timeSec * 0.5);
      drawGear(atlas.gearMedIron, 442, 86, timeSec * 0.5);

      // Left, Center (Main Crucible), and Right towering furnaces.
      drawFurnaceMouth(134, 98, 56, 66, timeSec, false);
      drawFurnaceMouth(320, 98, 108, 76, timeSec, true);
      drawFurnaceMouth(506, 98, 56, 66, timeSec, false);

      // Massive pouring magma spouts feeding the flanking molten rivers.
      drawLavaFall(62, 74, 114, 18, timeSec);
      drawLavaFall(PW - 62, 74, 114, 18, timeSec);

      // Small overflow crucible drips beneath main furnace arch corners.
      drawLavaFall(286, 94, 106, 6, timeSec);
      drawLavaFall(354, 94, 106, 6, timeSec);

      // Horizontal steel catwalk sill beneath furnace gallery.
      px(bctx, 0, 98, PW, 6, '#232836');
      px(bctx, 0, 98, PW, 1, '#58412a');
      px(bctx, 0, 103, PW, 2, '#0d0f15');
    }

    // -----------------------------------------------------------------------
    // Layer 3: Flowing Molten-Lava Rivers & Dark Basalt Slag Crusts
    // -----------------------------------------------------------------------
    function drawLavaRiverVertical(rx, ry, rw, rh, slagList, timeSec) {
      // Deep crimson magma base.
      px(bctx, rx, ry, rw, rh, '#781a0e');
      // Brighter inner channels.
      px(bctx, rx + 5, ry, rw - 10, rh, '#bd3110');
      px(bctx, rx + 11, ry, rw - 22, rh, '#e86218');

      // Flowing bright molten veins.
      const scroll = Math.floor(timeSec * 26) % 24;
      for (let y = ry - 24 + scroll; y < ry + rh; y += 24) {
        const wave = Math.floor(Math.sin(y * 0.08 + timeSec * 1.4) * 5);
        px(bctx, rx + Math.floor(rw * 0.34) + wave, y, 5, 16, '#ffae2e');
        px(bctx, rx + Math.floor(rw * 0.56) - wave, y + 8, 4, 13, '#ffe17a');
        px(bctx, rx + Math.floor(rw * 0.25) - wave, y + 12, 3, 8, '#f07820');
      }

      // Drifting dark cooling slag/basalt islands with bright glowing rims.
      for (let i = 0; i < slagList.length; i += 1) {
        const s = slagList[i];
        const sy = ry + (s.y % (rh + 16)) - 8;
        if (sy > ry + rh || sy + s.h < ry) continue;
        px(bctx, s.x - 1, sy - 1, s.w + 2, s.h + 2, '#ff9c2c');
        px(bctx, s.x, sy, s.w, s.h, '#3b1a14');
        px(bctx, s.x + 1, sy + 1, Math.max(2, s.w - 2), Math.max(2, s.h - 2), '#1f0e0d');
      }

      // Dark stone riverbank lip shadows.
      px(bctx, rx, ry, 3, rh, '#4a120b');
      px(bctx, rx + rw - 3, ry, 3, rh, '#4a120b');
    }

    function drawLavaRiverHorizontal(rx, ry, rw, rh, slagList, timeSec) {
      px(bctx, rx, ry, rw, rh, '#781a0e');
      px(bctx, rx, ry + 5, rw, rh - 10, '#c23410');
      px(bctx, rx, ry + 11, rw, rh - 22, '#f06a1a');

      const scroll = Math.floor(timeSec * 30) % 36;
      for (let x = rx - 36 + scroll; x < rx + rw; x += 36) {
        const wave = Math.floor(Math.sin(x * 0.05 + timeSec * 1.6) * 3);
        px(bctx, x, ry + Math.floor(rh * 0.36) + wave, 18, 4, '#ffba38');
        px(bctx, x + 12, ry + Math.floor(rh * 0.54) - wave, 14, 3, '#ffe484');
      }

      for (let i = 0; i < slagList.length; i += 1) {
        const s = slagList[i];
        const sx = rx + (s.x % (rw + 24)) - 12;
        px(bctx, sx - 1, s.y - 1, s.w + 2, s.h + 2, '#ffa42e');
        px(bctx, sx, s.y, s.w, s.h, '#3b1914');
        px(bctx, sx + 1, s.y + 1, Math.max(2, s.w - 2), Math.max(2, s.h - 2), '#1e0e0e');
      }

      px(bctx, rx, ry, rw, 3, '#49120b');
      px(bctx, rx, ry + rh - 3, rw, 3, '#3b0d09');
    }

    function drawMoltenRivers(timeSec) {
      // Flanking vertical molten channels & south spill canal.
      drawLavaRiverVertical(18, 104, 80, 224, slagLeft, timeSec);
      drawLavaRiverVertical(PW - 98, 104, 80, 224, slagRight, timeSec);
      drawLavaRiverHorizontal(18, 314, PW - 36, 46, slagBottom, timeSec);

      // Towering outer foundry retaining walls framing the lava rivers.
      const drawRetainingWall = (x, isLeft) => {
        px(bctx, x, 0, 18, PH, '#14171f');
        px(bctx, isLeft ? x + 14 : x, 0, 4, PH, '#2f2321');
        // Molten orange rim reflection along river-facing edge.
        px(bctx, isLeft ? x + 17 : x, 104, 1, PH - 104, '#d96926');
        // Riveted horizontal buttress ribs.
        for (let y = 112; y < PH; y += 36) {
          px(bctx, x, y, 18, 8, '#232836');
          px(bctx, x, y, 18, 1, '#4c5568');
          px(bctx, x + 3, y + 3, 2, 2, '#5e4326');
          px(bctx, x + 13, y + 3, 2, 2, '#5e4326');
        }
      };
      drawRetainingWall(0, true);
      drawRetainingWall(PW - 18, false);
    }

    // -----------------------------------------------------------------------
    // Layer 4: Industrial Pipes, Flanges, Valves & Steel Bridge Struts
    // -----------------------------------------------------------------------
    function drawHorizontalPipe(x, y, w, style) {
      const dark = style === 'copper' ? '#4a2315' : style === 'brass' ? '#4c361d' : '#1b2029';
      const mid = style === 'copper' ? '#8c4424' : style === 'brass' ? '#8f6230' : '#303847';
      const hi = style === 'copper' ? '#d47c44' : style === 'brass' ? '#cfa052' : '#535f75';

      px(bctx, x, y + 7, w, 2, 'rgba(0, 0, 0, 0.45)');
      px(bctx, x, y, w, 7, dark);
      px(bctx, x, y + 1, w, 4, mid);
      px(bctx, x, y + 1, w, 1, hi);

      // Bolted flange collars every 44px.
      for (let fx = x + 12; fx < x + w - 10; fx += 44) {
        px(bctx, fx, y - 1, 5, 9, dark);
        px(bctx, fx + 1, y, 3, 7, hi);
        px(bctx, fx + 1, y + 1, 1, 1, '#181312');
        px(bctx, fx + 1, y + 5, 1, 1, '#181312');
      }
    }

    function drawVerticalPipe(x, y, h, style) {
      const dark = style === 'copper' ? '#4a2315' : '#191d26';
      const mid = style === 'copper' ? '#8c4424' : '#2f3645';
      const hi = style === 'copper' ? '#d47c44' : '#505b70';

      px(bctx, x, y, 7, h, dark);
      px(bctx, x + 1, y, 4, h, mid);
      px(bctx, x + 1, y, 1, h, hi);
      for (let fy = y + 14; fy < y + h - 8; fy += 34) {
        px(bctx, x - 1, fy, 9, 4, dark);
        px(bctx, x, fy + 1, 7, 2, hi);
      }
    }

    function drawPipesAndBridges(timeSec) {
      // Heavy steel truss bridges spanning the flanking lava rivers supporting the platform.
      const bridgeRows = [148, 224, 286];
      for (const by of bridgeRows) {
        // Left span.
        px(bctx, 18, by, 80, 12, '#181c24');
        px(bctx, 18, by, 80, 2, '#444e60');
        px(bctx, 18, by + 10, 80, 2, '#0e1016');
        // Truss cutouts showing magma flicker through girders.
        for (let tx = 24; tx < 92; tx += 12) {
          px(bctx, tx, by + 3, 6, 6, '#3b150e');
          px(bctx, tx + 1, by + 5, 4, 3, '#c94c18');
        }
        // Right span.
        px(bctx, PW - 98, by, 80, 12, '#181c24');
        px(bctx, PW - 98, by, 80, 2, '#444e60');
        px(bctx, PW - 98, by + 10, 80, 2, '#0e1016');
        for (let tx = PW - 92; tx < PW - 22; tx += 12) {
          px(bctx, tx, by + 3, 6, 6, '#3b150e');
          px(bctx, tx + 1, by + 5, 4, 3, '#c94c18');
        }
      }

      // Vertical thermal conduit pipes running beside the lava channels.
      drawVerticalPipe(84, 102, 214, 'copper');
      drawVerticalPipe(PW - 91, 102, 214, 'copper');
      drawVerticalPipe(14, 102, 240, 'iron');
      drawVerticalPipe(PW - 21, 102, 240, 'iron');

      // Horizontal overhead pipe manifolds above the platform.
      drawHorizontalPipe(18, 106, 78, 'iron');
      drawHorizontalPipe(PW - 96, 106, 78, 'iron');

      // Glowing thermal sight-glass windows pulsing orange on vertical copper pipes.
      const glowAlpha = 0.72 + Math.sin(timeSec * 4) * 0.2;
      for (const gy of [136, 198, 258]) {
        px(bctx, 86, gy, 3, 10, `rgba(255, 190, 68, ${glowAlpha.toFixed(2)})`);
        px(bctx, PW - 89, gy, 3, 10, `rgba(255, 190, 68, ${glowAlpha.toFixed(2)})`);
      }

      // Red industrial valve wheels mounted on pipe banks.
      bctx.drawImage(atlas.valve, 78, 168);
      bctx.drawImage(atlas.valve, PW - 90, 168);
      bctx.drawImage(atlas.valve, 78, 244);
      bctx.drawImage(atlas.valve, PW - 90, 244);
    }

    // -----------------------------------------------------------------------
    // Layer 5: Elevated Steel Platform Deck, Floor Tiles, Grates & Runic Channels
    // -----------------------------------------------------------------------
    function drawPlatformDeck(level, timeSec) {
      const bx = Math.floor(level.bounds.x / PIXEL_SCALE);
      const by = Math.floor(level.bounds.y / PIXEL_SCALE);
      const bw = Math.floor(level.bounds.w / PIXEL_SCALE);
      const bh = Math.floor(level.bounds.h / PIXEL_SCALE);

      // Thick 2.5D steel platform underbelly / cliff skirt hovering over south molten river.
      px(bctx, bx - 6, by + bh, bw + 12, 22, '#0c0e13');
      px(bctx, bx - 4, by + bh + 2, bw + 8, 16, '#1c202a');
      px(bctx, bx - 4, by + bh + 2, bw + 8, 2, '#3a4254');
      // Bottom molten rim reflection along deck skirt.
      px(bctx, bx - 4, by + bh + 18, bw + 8, 2, '#c8581e');

      // Arch drainage vents glowing orange along platform skirt.
      for (let vx = bx + 20; vx < bx + bw - 30; vx += 48) {
        px(bctx, vx, by + bh + 6, 22, 12, '#140c0c');
        px(bctx, vx + 2, by + bh + 8, 18, 9, '#7a2210');
        px(bctx, vx + 4, by + bh + 10, 14, 7, '#df5c1a');
        px(bctx, vx + 10, by + bh + 6, 2, 12, '#1c202a');
      }

      // Main tiled cast-iron floor deck.
      bctx.save();
      bctx.beginPath();
      bctx.rect(bx, by, bw, bh);
      bctx.clip();

      for (let y = by; y < by + bh; y += 32) {
        for (let x = bx; x < bx + bw; x += 32) {
          const ix = Math.floor((x - bx) / 32);
          const iy = Math.floor((y - by) / 32);
          const isGrate =
            (iy === 1 || iy === 5) && (ix === 2 || ix === 3 || ix === 10 || ix === 11);

          if (isGrate) {
            bctx.drawImage(atlas.grateTile, x, y);
            // Subtle flickering magma glow under grate bars.
            const flicker = 0.08 + Math.sin(timeSec * 5 + ix * 1.4 + iy) * 0.05;
            px(bctx, x + 2, y + 2, 28, 28, `rgba(255, 118, 28, ${flicker.toFixed(3)})`);
          } else {
            const variant = (ix * 3 + iy * 7) % atlas.floorPlates.length;
            bctx.drawImage(atlas.floorPlates[variant], x, y);
          }
        }
      }

      // Warm molten rim-bounce wash on floor edges nearest the lava rivers.
      px(bctx, bx, by, 10, bh, 'rgba(240, 106, 26, 0.11)');
      px(bctx, bx + bw - 10, by, 10, bh, 'rgba(240, 106, 26, 0.11)');
      px(bctx, bx, by + bh - 8, bw, 8, 'rgba(240, 106, 26, 0.10)');

      // Ornate central interferometer turntable inlaid into the deck beneath BS-01.
      const cx = 320;
      const cy = 218;
      drawPixelCircle(cx, cy, 46, '#13161d');
      drawPixelCircle(cx, cy, 43, '#523a22');
      drawPixelCircle(cx, cy, 40, '#1d222c');
      drawPixelCircle(cx, cy, 31, '#2a3140');
      drawPixelCircle(cx, cy, 29, '#191e27');
      // Brass compass ticks.
      px(bctx, cx - 44, cy - 1, 88, 2, '#7d5628');
      px(bctx, cx - 1, cy - 44, 2, 88, '#7d5628');
      drawPixelCircle(cx, cy, 18, '#17282b');

      // Subtle animated coherent cyan standing-wave ring.
      const ringR = 16 + ((timeSec * 12) % 24);
      const ringA = Math.max(0, 1 - (ringR - 16) / 24) * 0.45;
      bctx.strokeStyle = `rgba(58, 209, 200, ${ringA.toFixed(3)})`;
      bctx.lineWidth = 1;
      bctx.beginPath();
      bctx.arc(cx, cy, Math.floor(ringR), 0, Math.PI * 2);
      bctx.stroke();

      // Recessed brass optical deck channels matching node layout.
      const drawChannel = (x1, y1, x2, y2) => {
        const minX = Math.min(x1, x2);
        const minY = Math.min(y1, y2);
        const w = Math.abs(x2 - x1) || 6;
        const h = Math.abs(y2 - y1) || 6;
        const ox = x1 === x2 ? minX - 3 : minX;
        const oy = y1 === y2 ? minY - 3 : minY;
        px(bctx, ox - 1, oy - 1, w + 2, h + 2, '#5c4124');
        px(bctx, ox, oy, w, h, '#141c20');
      };
      drawChannel(138, 172, 320, 172);
      drawChannel(320, 172, 320, 218);
      drawChannel(320, 218, 502, 218);

      bctx.restore();

      // Thick dark metal perimeter parapet walls framing the calibration bay.
      px(bctx, bx - 6, by - 8, bw + 12, 8, '#282e3b');
      px(bctx, bx - 6, by - 8, bw + 12, 2, '#4c566b');
      px(bctx, bx - 6, by - 1, bw + 12, 2, '#10131a');

      px(bctx, bx - 6, by + bh, bw + 12, 4, '#363e4f');
      px(bctx, bx - 6, by + bh, bw + 12, 1, '#684e2e');

      px(bctx, bx - 6, by - 8, 6, bh + 12, '#242936');
      px(bctx, bx - 6, by - 8, 1, bh + 12, '#d8762c');
      px(bctx, bx + bw, by - 8, 6, bh + 12, '#242936');
      px(bctx, bx + bw + 5, by - 8, 1, bh + 12, '#d8762c');

      // Hazard yellow-black foundry trim strips at north entrance & east/west corners.
      for (let hx = bx + 8; hx < bx + 64; hx += 8) {
        px(bctx, hx, by - 5, 4, 3, '#c88b2e');
        px(bctx, hx + 4, by - 5, 4, 3, '#171920');
      }
      for (let hx = bx + bw - 64; hx < bx + bw - 8; hx += 8) {
        px(bctx, hx, by - 5, 4, 3, '#c88b2e');
        px(bctx, hx + 4, by - 5, 4, 3, '#171920');
      }

      // Corner heavy brass-capped bastion pillars + braziers!
      const corners = [
        [bx - 8, by - 14],
        [bx + bw - 8, by - 14],
        [bx - 8, by + bh - 12],
        [bx + bw - 8, by + bh - 12]
      ];
      for (const [cxp, cyp] of corners) {
        bctx.drawImage(atlas.brazier, cxp, cyp - 4);
        // Animated flickering pixel-art flame.
        const f = Math.floor(Math.sin(timeSec * 12 + cxp) * 1.5);
        px(bctx, cxp + 5, cyp - 1 + f, 6, 3, '#ff9824');
        px(bctx, cxp + 6, cyp - 3 + f, 4, 3, '#ffe278');
        px(bctx, cxp + 7, cyp - 4 + f, 2, 2, '#fff8c4');
      }

      // Foreground copper conduit running along the bottom chasm wall.
      drawHorizontalPipe(18, 344, PW - 36, 'copper');
    }

    // -----------------------------------------------------------------------
    // Layer 6: Thermal Baffle Obstacles & Optical Pedestal Nodes
    // -----------------------------------------------------------------------
    function drawWalls(level, timeSec) {
      const walls = level.walls || [];
      for (let i = 0; i < walls.length; i += 1) {
        const w = walls[i];
        const x = Math.floor(w.x / PIXEL_SCALE);
        const y = Math.floor(w.y / PIXEL_SCALE);
        const rw = Math.floor(w.w / PIXEL_SCALE);
        const rh = Math.floor(w.h / PIXEL_SCALE);

        // Grounded drop shadow onto metal deck.
        px(bctx, x + 2, y + 4, rw, rh + 1, 'rgba(0, 0, 0, 0.5)');

        // Main dark iron casing with brass trim & raised bevel top.
        px(bctx, x, y, rw, rh, '#151922');
        px(bctx, x + 1, y + 1, rw - 2, rh - 5, '#2b3242');
        px(bctx, x + 1, y + 1, rw - 2, 2, '#4a5469');
        // Front vertical face showing 2.5D thickness.
        px(bctx, x + 1, y + rh - 4, rw - 2, 3, '#1e232e');

        // Brass anchor clamps on left & right ends.
        px(bctx, x - 2, y + 2, 5, rh - 3, '#4c341d');
        px(bctx, x - 1, y + 3, 3, rh - 5, '#a87638');
        px(bctx, x + rw - 3, y + 2, 5, rh - 3, '#4c341d');
        px(bctx, x + rw - 2, y + 3, 3, rh - 5, '#a87638');

        // Glowing internal heat-vent slots across baffle top.
        const pulse = 0.72 + Math.sin(timeSec * 4.5 + i) * 0.2;
        for (let vx = x + 10; vx < x + rw - 14; vx += 14) {
          px(bctx, vx, y + 5, 9, 4, '#1a1110');
          px(bctx, vx + 1, y + 6, 7, 2, `rgba(244, 122, 28, ${pulse.toFixed(2)})`);
        }

        // Rivet highlights.
        for (let rx = x + 8; rx < x + rw - 6; rx += 18) {
          px(bctx, rx, y + rh - 3, 1, 1, '#68738a');
        }
      }
    }

    function drawGuideBeams(nodes, timeSec) {
      if (!nodes || nodes.length < 2) return;
      const byId = Object.create(null);
      for (let i = 0; i < nodes.length; i += 1) {
        byId[nodes[i].id] = nodes[i];
      }

      const links = [
        ['emitter-alpha', 'mirror-north'],
        ['mirror-north', 'splitter-main'],
        ['splitter-main', 'receiver-core']
      ];

      bctx.save();
      bctx.setLineDash([4, 5]);
      bctx.lineDashOffset = -timeSec * 16;
      bctx.strokeStyle = 'rgba(58, 209, 200, 0.55)';
      bctx.lineWidth = 1;
      for (const [aId, bId] of links) {
        const a = byId[aId];
        const b = byId[bId];
        if (!a || !b) continue;
        bctx.beginPath();
        bctx.moveTo(Math.floor(a.x / PIXEL_SCALE), Math.floor(a.y / PIXEL_SCALE));
        bctx.lineTo(Math.floor(b.x / PIXEL_SCALE), Math.floor(b.y / PIXEL_SCALE));
        bctx.stroke();
      }
      bctx.restore();
    }

    function drawPuzzleNodes(puzzleState, timeSec) {
      const nodes = puzzleState.nodes || [];
      drawGuideBeams(nodes, timeSec);

      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        const x = Math.floor(node.x / PIXEL_SCALE);
        const y = Math.floor(node.y / PIXEL_SCALE);
        const isNearby = puzzleState.nearbyNodeId === node.id;

        // Node ping ripple.
        if (node.pulse > 0) {
          const r = 13 + (1 - node.pulse) * 24;
          bctx.strokeStyle = `rgba(255, 224, 130, ${(node.pulse * 0.85).toFixed(3)})`;
          bctx.lineWidth = 1;
          bctx.beginPath();
          bctx.arc(x, y, Math.floor(r), 0, Math.PI * 2);
          bctx.stroke();
        }

        // Nearby interaction highlight ring.
        if (isNearby) {
          bctx.strokeStyle = '#3ad1c8';
          bctx.lineWidth = 1;
          bctx.beginPath();
          bctx.arc(x, y, 16 + Math.floor(Math.sin(timeSec * 6) * 1.2), 0, Math.PI * 2);
          bctx.stroke();
        }

        // Pedestal drop shadow & octagonal cast-iron mount.
        px(bctx, x - 9, y + 6, 18, 5, 'rgba(0, 0, 0, 0.5)');
        drawPixelCircle(x, y, 11, '#0f1218');
        drawPixelCircle(x, y, 10, isNearby ? '#326a6b' : '#2a303d');
        drawPixelCircle(x, y, 8, '#171b23');

        // Brass anchor corners.
        px(bctx, x - 8, y - 8, 2, 2, '#9c6e38');
        px(bctx, x + 6, y - 8, 2, 2, '#9c6e38');
        px(bctx, x - 8, y + 6, 2, 2, '#9c6e38');
        px(bctx, x + 6, y + 6, 2, 2, '#9c6e38');

        // Specific pixel-art optical assembly.
        if (node.type === 'emitter') {
          px(bctx, x - 4, y - 4, 8, 8, '#7c5328');
          px(bctx, x - 2, y - 2, 4, 4, '#ffd46b');
          px(bctx, x + 3, y - 2, 7, 4, '#4c351e');
          px(bctx, x + 4, y - 1, 6, 2, '#ffae34');
        } else if (node.type === 'mirror') {
          bctx.save();
          bctx.translate(x, y);
          bctx.rotate((node.angleDeg * Math.PI) / 180);
          px(bctx, -7, -2, 14, 4, '#5e4124');
          px(bctx, -6, -1, 12, 2, '#8ef4ee');
          bctx.restore();
        } else if (node.type === 'splitter') {
          // Ornate diamond crystal prism core.
          px(bctx, x - 5, y - 1, 10, 2, '#289c9a');
          px(bctx, x - 3, y - 3, 6, 6, '#3ad1c8');
          px(bctx, x - 1, y - 5, 2, 10, '#3ad1c8');
          px(bctx, x - 1, y - 2, 3, 4, '#d9fffc');
        } else {
          // Detector aperture dish.
          drawPixelCircle(x, y, 6, '#4c341d');
          drawPixelCircle(x, y, 4, '#102426');
          px(bctx, x - 2, y - 2, 4, 4, '#3ad1c8');
          px(bctx, x - 1, y - 1, 2, 2, '#c8fffb');
        }

        // Crisp mini pixel label.
        bctx.font = 'bold 6px "Cascadia Code", Consolas, monospace';
        bctx.textAlign = 'center';
        bctx.textBaseline = 'top';
        bctx.fillStyle = '#090a0f';
        bctx.fillText(node.label, x + 1, y + 14);
        bctx.fillStyle = isNearby ? '#8bfaf3' : '#b8c0cf';
        bctx.fillText(node.label, x, y + 13);

        if (isNearby) {
          px(bctx, x - 19, y - 24, 38, 9, 'rgba(12, 16, 22, 0.92)');
          px(bctx, x - 19, y - 24, 38, 1, '#3ad1c8');
          bctx.fillStyle = '#ffd978';
          bctx.fillText('[E] PING', x, y - 22);
        }
      }
    }

    function drawPlayerProbe(player, timeSec) {
      const x = Math.floor(player.x / PIXEL_SCALE);
      const bob = Math.round(Math.sin(timeSec * 5) * 1.2);
      const y = Math.floor(player.y / PIXEL_SCALE) + bob;
      const baseY = Math.floor(player.y / PIXEL_SCALE);

      // Soft shadow on metal deck.
      px(bctx, x - 6, baseY + 6, 12, 4, 'rgba(0, 0, 0, 0.45)');
      px(bctx, x - 4, baseY + 7, 8, 2, 'rgba(0, 0, 0, 0.3)');

      // Hover thruster flicker underneath drone.
      const jet = Math.floor(Math.sin(timeSec * 24) * 1) + 2;
      px(bctx, x - 2, y + 6, 4, jet, '#3ad1c8');
      px(bctx, x - 1, y + 6, 2, Math.max(1, jet - 1), '#d6fffc');

      // Outer dark iron shell & brass shoulder trim.
      drawPixelCircle(x, y, 8, '#0c0f14');
      drawPixelCircle(x, y, 7, player.collided ? '#9c4330' : '#2d3545');
      px(bctx, x - 6, y - 2, 12, 4, '#6e4e2a');
      px(bctx, x - 5, y - 1, 10, 2, '#b88340');

      // Top highlight specular.
      px(bctx, x - 3, y - 6, 6, 1, '#687690');

      // Glowing molten furnace core center.
      px(bctx, x - 2, y - 2, 4, 4, '#f07b1c');
      px(bctx, x - 1, y - 1, 2, 2, '#ffe894');

      // Directional teal optical visor lens aligned to movement angle.
      const lx = x + Math.round(Math.cos(player.angle) * 5);
      const ly = y + Math.round(Math.sin(player.angle) * 5);
      px(bctx, lx - 1, ly - 1, 3, 3, '#102426');
      px(bctx, lx - 1, ly - 1, 2, 2, '#56f5ec');
    }

    // -----------------------------------------------------------------------
    // Layer 8: Orange Glow Pools, Steam Puffs, Layered Embers & Foreground Frame
    // -----------------------------------------------------------------------
    function drawLightingAndAtmosphere(player, timeSec) {
      const flicker = 0.92 + Math.sin(timeSec * 7.5) * 0.08;

      // Furnace giant molten glow halos.
      drawSteppedGlow(320, 74, 118, '248, 112, 24', 0.24 * flicker, 5);
      drawSteppedGlow(134, 72, 74, '240, 102, 22', 0.21 * flicker, 4);
      drawSteppedGlow(506, 72, 74, '240, 102, 22', 0.21 * flicker, 4);

      // Flanking molten river glows washing over the iron bridge struts & deck edges.
      drawSteppedGlow(58, 190, 88, '232, 86, 18', 0.14, 3);
      drawSteppedGlow(PW - 58, 190, 88, '232, 86, 18', 0.14, 3);
      drawSteppedGlow(320, 336, 150, '240, 96, 20', 0.12, 3);

      // Corner brazier warm light pools (aligned to brazier flame centers).
      drawSteppedGlow(98, 86, 38, '255, 162, 52', 0.24 * flicker, 3);
      drawSteppedGlow(542, 86, 38, '255, 162, 52', 0.24 * flicker, 3);
      drawSteppedGlow(98, 292, 38, '255, 162, 52', 0.24 * flicker, 3);
      drawSteppedGlow(542, 292, 38, '255, 162, 52', 0.24 * flicker, 3);

      // Cool cyan interferometer focal glow contrasting the warm orange foundry!
      drawSteppedGlow(320, 218, 48, '48, 214, 206', 0.16, 4);

      // Subtle warm aura around player probe.
      drawSteppedGlow(player.x / PIXEL_SCALE, player.y / PIXEL_SCALE, 26, '245, 148, 52', 0.16, 3);

      // Pipe valve steam puffs.
      for (let i = 0; i < steamPuffs.length; i += 1) {
        const p = steamPuffs[i];
        const t = p.life / p.maxLife;
        const dir = p.side === 'left' ? -1 : 1;
        const sx = p.x + dir * t * 18;
        const sy = p.y - t * 16;
        const r = 3 + t * 7;
        const a = Math.sin(t * Math.PI) * 0.28;
        drawPixelCircle(sx, sy, r, `rgba(218, 206, 198, ${a.toFixed(3)})`);
      }

      // Layered floating embers.
      for (let i = 0; i < embers.length; i += 1) {
        const e = embers[i];
        const pulse = 0.55 + Math.sin(timeSec * 6 + e.flickerPhase) * 0.45;
        let col;
        if (e.layer === 0) {
          col = `rgba(200, 92, 28, ${(0.28 + pulse * 0.24).toFixed(2)})`;
        } else if (e.layer === 1) {
          col = `rgba(255, 152, 42, ${(0.45 + pulse * 0.35).toFixed(2)})`;
        } else {
          col = `rgba(255, 224, 120, ${(0.6 + pulse * 0.38).toFixed(2)})`;
        }
        px(bctx, e.x, e.y, e.size, e.size, col);
        if (e.layer === 2 && pulse > 0.72) {
          px(bctx, e.x - 1, e.y, 1, 1, 'rgba(255, 140, 32, 0.45)');
          px(bctx, e.x + 2, e.y, 1, 1, 'rgba(255, 140, 32, 0.45)');
        }
      }

      // Subtle foreground corner industrial girders for cinematic frame depth.
      px(bctx, 0, 0, 32, 6, '#090a0e');
      px(bctx, 0, 0, 6, 40, '#090a0e');
      px(bctx, PW - 32, 0, 32, 6, '#090a0e');
      px(bctx, PW - 6, 0, 6, 40, '#090a0e');
      px(bctx, 0, PH - 8, 38, 8, '#090a0e');
      px(bctx, PW - 38, PH - 8, 38, 8, '#090a0e');
    }

    function render(scene, dt, timeSec) {
      updateParticles(dt);

      const parallaxX = ((scene.player.x - WORLD_W * 0.5) / WORLD_W) * -14;

      // Render crisp layered scene onto 640x360 pixel-art buffer.
      bctx.imageSmoothingEnabled = false;
      drawCavernBackdrop(parallaxX);
      drawBackgroundSmoke(parallaxX);
      drawFurnaceGallery(timeSec);
      drawMoltenRivers(timeSec);
      drawPipesAndBridges(timeSec);
      drawPlatformDeck(scene.level, timeSec);
      drawWalls(scene.level, timeSec);
      drawPuzzleNodes(scene.puzzleState, timeSec);
      drawPlayerProbe(scene.player, timeSec);
      drawLightingAndAtmosphere(scene.player, timeSec);

      // Blit pixel-art buffer onto high-DPI display canvas with nearest-neighbor scaling.
      ctx.save();
      ctx.setTransform(viewport.dpr, 0, 0, viewport.dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#07060a';
      ctx.fillRect(0, 0, viewport.width, viewport.height);
      ctx.drawImage(
        buffer,
        0,
        0,
        PW,
        PH,
        viewport.offsetX,
        viewport.offsetY,
        Math.floor(WORLD_W * viewport.scale),
        Math.floor(WORLD_H * viewport.scale)
      );
      ctx.restore();
    }

    return {
      resize,
      screenToWorld,
      render,
      getViewport: () => ({ ...viewport })
    };
  }

  namespace.modules.RenderingModule = { createRenderingModule };
})(window.CrucibleGame);
