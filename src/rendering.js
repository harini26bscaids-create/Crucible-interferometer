/**
 * RenderingModule
 * Responsive 16:9 single-screen 2D canvas rendering system.
 * Renders the world into a crisp 640x360 pixel-art offscreen buffer
 * (exact 2x integer ratio of the 1280x720 virtual coordinate space) and
 * composites it uniformly onto the high-DPI viewport without stretching.
 *
 * Updates (`update(dt)`) are strictly separated from pure rendering (`render(scene, timeSec)`).
 * Rendering executes across 6 explicit layers:
 *   1. Background  — cavern depth, parallax ribs, chains, rising background smoke
 *   2. Environment — furnaces, gears, lava rivers, pipes, cached deck, baffles, braziers
 *   3. Puzzle      — optical guide paths, pedestals (emitter/mirror/splitter/receiver)
 *   4. Player      — hovering calibration probe, thruster, shadow, directional lens
 *   5. Particles   — stepped orange glow pools, pipe steam, layered embers, frame girders
 *   6. HUD         — 16:9 stage calibration brackets and world-space pointer reticle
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

    // Dedicated crisp pixel-art offscreen frame buffer.
    const buffer = document.createElement('canvas');
    buffer.width = PW;
    buffer.height = PH;
    const bctx = buffer.getContext('2d');
    bctx.imageSmoothingEnabled = false;

    // Cached static platform deck layer (rebuilt only when a level loads).
    const staticDeckCanvas = document.createElement('canvas');
    staticDeckCanvas.width = PW;
    staticDeckCanvas.height = PH;
    const deckCtx = staticDeckCanvas.getContext('2d');
    deckCtx.imageSmoothingEnabled = false;
    let cachedLevelId = null;

    const viewport = {
      width: window.innerWidth,
      height: window.innerHeight,
      dpr: 1,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      renderWidth: WORLD_W,
      renderHeight: WORLD_H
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

    function drawPixelCircle(targetCtx, cx, cy, r, color) {
      targetCtx.fillStyle = color;
      const ri = Math.floor(r);
      for (let dy = -ri; dy <= ri; dy += 1) {
        const span = Math.floor(Math.sqrt(ri * ri - dy * dy));
        targetCtx.fillRect(Math.floor(cx - span), Math.floor(cy + dy), span * 2, 1);
      }
    }

    /**
     * Pre-bakes static floor plates, grates, optical brass channels, parapet walls,
     * and hazard strips onto staticDeckCanvas once per level for smooth 60 FPS rendering.
     */
    function prepareLevel(level) {
      if (!level || cachedLevelId === level.id) return;
      cachedLevelId = level.id;
      deckCtx.clearRect(0, 0, PW, PH);

      const bx = Math.floor(level.bounds.x / PIXEL_SCALE);
      const by = Math.floor(level.bounds.y / PIXEL_SCALE);
      const bw = Math.floor(level.bounds.w / PIXEL_SCALE);
      const bh = Math.floor(level.bounds.h / PIXEL_SCALE);

      // Thick 2.5D steel platform underbelly hovering above the south lava canal.
      px(deckCtx, bx - 6, by + bh, bw + 12, 22, '#0c0e13');
      px(deckCtx, bx - 4, by + bh + 2, bw + 8, 16, '#1c202a');
      px(deckCtx, bx - 4, by + bh + 2, bw + 8, 2, '#3a4254');
      px(deckCtx, bx - 4, by + bh + 18, bw + 8, 2, '#c8581e');

      // Arch drainage vents along platform skirt.
      for (let vx = bx + 20; vx < bx + bw - 30; vx += 48) {
        px(deckCtx, vx, by + bh + 6, 22, 12, '#140c0c');
        px(deckCtx, vx + 2, by + bh + 8, 18, 9, '#7a2210');
        px(deckCtx, vx + 4, by + bh + 10, 14, 7, '#df5c1a');
        px(deckCtx, vx + 10, by + bh + 6, 2, 12, '#1c202a');
      }

      // Clipped cast-iron deck tiles, grates, turntable, and optical channels.
      deckCtx.save();
      deckCtx.beginPath();
      deckCtx.rect(bx, by, bw, bh);
      deckCtx.clip();

      for (let y = by; y < by + bh; y += 32) {
        for (let x = bx; x < bx + bw; x += 32) {
          const ix = Math.floor((x - bx) / 32);
          const iy = Math.floor((y - by) / 32);
          const isGrate =
            (iy === 1 || iy === 5) && (ix === 2 || ix === 3 || ix === 10 || ix === 11);

          if (isGrate) {
            deckCtx.drawImage(atlas.grateTile, x, y);
          } else {
            const variant = (ix * 3 + iy * 7) % atlas.floorPlates.length;
            deckCtx.drawImage(atlas.floorPlates[variant], x, y);
          }
        }
      }

      // Warm molten rim-bounce wash along floor edges nearest the lava rivers.
      px(deckCtx, bx, by, 10, bh, 'rgba(240, 106, 26, 0.11)');
      px(deckCtx, bx + bw - 10, by, 10, bh, 'rgba(240, 106, 26, 0.11)');
      px(deckCtx, bx, by + bh - 8, bw, 8, 'rgba(240, 106, 26, 0.10)');

      // Ornate central interferometer turntable inlaid beneath BS-01.
      const cx = 320;
      const cy = 218;
      drawPixelCircle(deckCtx, cx, cy, 46, '#13161d');
      drawPixelCircle(deckCtx, cx, cy, 43, '#523a22');
      drawPixelCircle(deckCtx, cx, cy, 40, '#1d222c');
      drawPixelCircle(deckCtx, cx, cy, 31, '#2a3140');
      drawPixelCircle(deckCtx, cx, cy, 29, '#191e27');
      px(deckCtx, cx - 44, cy - 1, 88, 2, '#7d5628');
      px(deckCtx, cx - 1, cy - 44, 2, 88, '#7d5628');
      drawPixelCircle(deckCtx, cx, cy, 18, '#17282b');

      // Recessed brass optical deck channels.
      const drawChannel = (x1, y1, x2, y2) => {
        const minX = Math.min(x1, x2);
        const minY = Math.min(y1, y2);
        const w = Math.abs(x2 - x1) || 6;
        const h = Math.abs(y2 - y1) || 6;
        const ox = x1 === x2 ? minX - 3 : minX;
        const oy = y1 === y2 ? minY - 3 : minY;
        px(deckCtx, ox - 1, oy - 1, w + 2, h + 2, '#5c4124');
        px(deckCtx, ox, oy, w, h, '#141c20');
      };
      drawChannel(138, 282, 502, 282);
      drawChannel(320, 187, 320, 282);

      deckCtx.restore();

      // Thick dark metal perimeter parapet walls framing the calibration bay.
      px(deckCtx, bx - 6, by - 8, bw + 12, 8, '#282e3b');
      px(deckCtx, bx - 6, by - 8, bw + 12, 2, '#4c566b');
      px(deckCtx, bx - 6, by - 1, bw + 12, 2, '#10131a');

      px(deckCtx, bx - 6, by + bh, bw + 12, 4, '#363e4f');
      px(deckCtx, bx - 6, by + bh, bw + 12, 1, '#684e2e');

      px(deckCtx, bx - 6, by - 8, 6, bh + 12, '#242936');
      px(deckCtx, bx - 6, by - 8, 1, bh + 12, '#d8762c');
      px(deckCtx, bx + bw, by - 8, 6, bh + 12, '#242936');
      px(deckCtx, bx + bw + 5, by - 8, 1, bh + 12, '#d8762c');

      // Hazard yellow-black foundry trim strips.
      for (let hx = bx + 8; hx < bx + 64; hx += 8) {
        px(deckCtx, hx, by - 5, 4, 3, '#c88b2e');
        px(deckCtx, hx + 4, by - 5, 4, 3, '#171920');
      }
      for (let hx = bx + bw - 64; hx < bx + bw - 8; hx += 8) {
        px(deckCtx, hx, by - 5, 4, 3, '#c88b2e');
        px(deckCtx, hx + 4, by - 5, 4, 3, '#171920');
      }
    }

    /**
     * Responsive single-screen resize preserving exact 16:9 aspect ratio
     * without stretching or coordinate drift.
     */
    function resize() {
      const rect = canvas.getBoundingClientRect();
      const parent = canvas.parentElement;
      const width = Math.max(1, rect.width || (parent ? parent.clientWidth : window.innerWidth));
      const height = Math.max(1, rect.height || (parent ? parent.clientHeight : window.innerHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      viewport.width = width;
      viewport.height = height;
      viewport.dpr = dpr;

      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));

      const scaleX = width / WORLD_W;
      const scaleY = height / WORLD_H;
      viewport.scale = Math.min(scaleX, scaleY);
      viewport.renderWidth = Math.floor(WORLD_W * viewport.scale);
      viewport.renderHeight = Math.floor(WORLD_H * viewport.scale);
      viewport.offsetX = Math.floor((width - viewport.renderWidth) * 0.5);
      viewport.offsetY = Math.floor((height - viewport.renderHeight) * 0.5);
    }

    function screenToWorld(screenX, screenY) {
      const x = (screenX - viewport.offsetX) / viewport.scale;
      const y = (screenY - viewport.offsetY) / viewport.scale;
      if (x < 0 || x > WORLD_W || y < 0 || y > WORLD_H) {
        return null;
      }
      return { x: Math.round(x), y: Math.round(y) };
    }

    /**
     * Pure animation/particle state update (kept strictly separate from rendering).
     */
    function update(dt) {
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

    function drawGear(sprite, cx, cy, angle) {
      bctx.save();
      bctx.translate(Math.floor(cx), Math.floor(cy));
      bctx.rotate(angle);
      bctx.drawImage(sprite, -Math.floor(sprite.width / 2), -Math.floor(sprite.height / 2));
      bctx.restore();
    }

    // -----------------------------------------------------------------------
    // LAYER 1: BACKGROUND (Cavern, Parallax Arches, Chains, Rising Smoke)
    // -----------------------------------------------------------------------
    function renderBackgroundLayer(scene) {
      const parallaxX = ((scene.player.x - WORLD_W * 0.5) / WORLD_W) * -14;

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

      const tile = atlas.backWallTile;
      const startX = -64 + (Math.floor(parallaxX * 0.4) % 64);
      for (let y = 0; y < 128; y += 64) {
        for (let x = startX; x < PW + 64; x += 64) {
          bctx.drawImage(tile, x, y);
        }
      }

      px(bctx, 0, 86, PW, 16, 'rgba(180, 62, 18, 0.14)');
      px(bctx, 0, 96, PW, 8, 'rgba(240, 118, 28, 0.18)');

      const pxFar = Math.floor(parallaxX * 0.6);
      const ribPositions = [64, 184, 320, 456, 576];
      for (const base of ribPositions) {
        const rx = base + pxFar;
        px(bctx, rx - 10, 0, 20, 112, '#0f0e14');
        px(bctx, rx - 8, 0, 3, 112, '#1f1d28');
        px(bctx, rx + 5, 0, 2, 112, '#08070b');
        px(bctx, rx - 18, 0, 36, 12, '#14131b');
        px(bctx, rx - 14, 12, 28, 4, '#24212e');
      }

      const chains = [46, 108, 224, 416, 532, 594];
      for (let i = 0; i < chains.length; i += 1) {
        const cx = chains[i] + Math.floor(parallaxX * 0.3);
        const len = 54 + (i % 3) * 18;
        for (let y = 0; y < len; y += 6) {
          px(bctx, cx, y, 2, 4, '#1b1c26');
          px(bctx, cx + 1, y + 3, 1, 2, '#302c36');
        }
        px(bctx, cx - 2, len, 6, 4, '#24212c');
        px(bctx, cx - 1, len + 4, 4, 2, '#141318');
      }

      // Billowing smoke behind the furnace crowns.
      for (let i = 0; i < smokePuffs.length; i += 1) {
        const s = smokePuffs[i];
        const sx = s.x + parallaxX * 0.5;
        const fade = Math.max(0, Math.min(1, s.y / 84));
        const col = s.warm
          ? `rgba(74, 42, 34, ${(0.22 + fade * 0.14).toFixed(3)})`
          : `rgba(30, 27, 38, ${(0.28 + fade * 0.12).toFixed(3)})`;
        drawPixelCircle(bctx, sx, s.y, s.radius, col);
        if (s.warm && s.y > 42) {
          drawPixelCircle(bctx, sx, s.y + 3, s.radius * 0.55, 'rgba(130, 62, 30, 0.14)');
        }
      }
    }

    // -----------------------------------------------------------------------
    // LAYER 2: ENVIRONMENT (Furnaces, Lava Rivers, Pipes, Deck, Baffles)
    // -----------------------------------------------------------------------
    function drawFurnaceMouth(cx, baseY, width, height, timeSec, isMain) {
      const halfW = Math.floor(width / 2);
      const topY = baseY - height;

      const stackW = Math.floor(width * 0.58);
      px(bctx, cx - stackW / 2, 0, stackW, topY + 6, '#13151d');
      px(bctx, cx - stackW / 2 + 2, 0, 5, topY + 6, '#232836');
      px(bctx, cx + stackW / 2 - 6, 0, 4, topY + 6, '#0b0c12');
      px(bctx, cx - stackW / 2 - 3, topY - 26, stackW + 6, 5, '#4c351e');
      px(bctx, cx - stackW / 2 - 3, topY - 26, stackW + 6, 1, '#9c6e38');
      px(bctx, cx - stackW / 2 - 3, topY - 12, stackW + 6, 4, '#4c351e');

      px(bctx, cx - halfW - 6, topY - 2, width + 12, height + 6, '#0e1017');
      px(bctx, cx - halfW - 4, topY, width + 8, height + 2, '#202430');
      px(bctx, cx - halfW - 4, topY, width + 8, 2, '#3c4456');
      px(bctx, cx - halfW - 4, topY, 3, height + 2, '#2e3544');
      px(bctx, cx + halfW + 1, topY, 3, height + 2, '#13161e');

      px(bctx, cx - halfW + 2, topY - 6, width - 4, 6, '#292f3e');
      px(bctx, cx - halfW + 8, topY - 10, width - 16, 4, '#363e50');
      px(bctx, cx - halfW + 8, topY - 10, width - 16, 1, '#c58a42');
      px(bctx, cx - halfW - 2, topY + 6, width + 4, 3, '#5c4124');
      px(bctx, cx - halfW - 2, topY + 6, width + 4, 1, '#a9773c');

      for (let ry = topY + 14; ry < baseY - 4; ry += 10) {
        px(bctx, cx - halfW - 2, ry, 2, 2, '#4a5366');
        px(bctx, cx + halfW, ry, 2, 2, '#373e4d');
      }

      const mouthW = width - 18;
      const mouthH = height - 18;
      const mx = cx - Math.floor(mouthW / 2);
      const my = baseY - mouthH - 4;

      px(bctx, mx - 3, my - 3, mouthW + 6, mouthH + 7, '#111015');
      px(bctx, mx - 2, my - 2, mouthW + 4, mouthH + 4, '#5e2c14');
      px(bctx, mx, my, mouthW, mouthH, '#8c1d0d');
      px(bctx, mx + 2, my + 4, mouthW - 4, mouthH - 4, '#cf3e12');
      px(bctx, mx + 4, my + 10, mouthW - 8, mouthH - 10, '#f47a1c');

      const flick = Math.sin(timeSec * 8 + cx * 0.1) * 2;
      const coreH = Math.max(8, Math.floor(mouthH * 0.54 + flick));
      px(bctx, mx + 6, my + mouthH - coreH, mouthW - 12, coreH, '#ffbe38');
      px(bctx, mx + Math.floor(mouthW * 0.22), my + mouthH - Math.floor(coreH * 0.65), Math.floor(mouthW * 0.56), Math.floor(coreH * 0.62), '#fff1a6');

      for (let i = 0; i < mouthW - 8; i += 6) {
        const wave = Math.floor(Math.sin(timeSec * 7 + i * 0.7 + cx) * 3);
        px(bctx, mx + 4 + i, my + 6 + wave, 3, 4, '#ffd966');
      }

      const barStep = isMain ? 12 : 9;
      for (let bx = mx + 6; bx < mx + mouthW - 4; bx += barStep) {
        px(bctx, bx, my, 2, mouthH, '#1b1414');
        px(bctx, bx + 2, my, 1, mouthH, 'rgba(255, 190, 90, 0.25)');
      }
      px(bctx, mx, my + Math.floor(mouthH * 0.48), mouthW, 2, '#1d1616');

      if (isMain) {
        px(bctx, cx - 18, topY - 1, 36, 9, '#3e2b18');
        px(bctx, cx - 16, topY, 32, 7, '#7d5628');
        px(bctx, cx - 14, topY + 2, 28, 3, '#221b16');
        px(bctx, cx - 11, topY + 3, 4, 1, '#f7b94a');
        px(bctx, cx - 4, topY + 3, 8, 1, '#3ad1c8');
        px(bctx, cx + 7, topY + 3, 4, 1, '#f7b94a');
      }

      px(bctx, cx - halfW - 1, baseY - 2, width + 2, 4, '#362319');
      px(bctx, mx - 2, baseY - 1, mouthW + 4, 2, '#d85c18');

      bctx.drawImage(atlas.gauge, cx - halfW - 16, baseY - 28);
      if (isMain) {
        bctx.drawImage(atlas.gauge, cx + halfW + 2, baseY - 28);
      }
    }

    function drawLavaFall(cx, startY, endY, width, timeSec) {
      const x = Math.floor(cx - width / 2);
      const h = endY - startY;

      px(bctx, x - 3, startY - 4, width + 6, 8, '#262c38');
      px(bctx, x - 2, startY - 3, width + 4, 2, '#5e4326');
      px(bctx, x - 1, startY, width + 2, 4, '#111015');

      px(bctx, x, startY + 2, width, h, '#a82a10');
      px(bctx, x + 2, startY + 2, width - 4, h, '#f06c18');
      px(bctx, x + Math.floor(width / 2) - 2, startY + 2, 4, h, '#ffd566');

      const offset = Math.floor(timeSec * 48) % 16;
      for (let sy = startY + offset; sy < endY; sy += 16) {
        px(bctx, x + 1, sy, 2, 6, '#ffbe3b');
        px(bctx, x + width - 3, ((sy + 8 - startY) % h) + startY, 2, 5, '#ffbe3b');
        px(bctx, x + Math.floor(width / 2) - 1, sy + 2, 2, 7, '#fff5b8');
      }

      const pulse = Math.floor(Math.sin(timeSec * 11 + cx) * 2);
      px(bctx, x - 5 - pulse, endY - 4, width + 10 + pulse * 2, 6, '#f47b1e');
      px(bctx, x - 2, endY - 3, width + 4, 4, '#ffe17a');
    }

    function drawLavaRiverVertical(rx, ry, rw, rh, slagList, timeSec) {
      px(bctx, rx, ry, rw, rh, '#781a0e');
      px(bctx, rx + 5, ry, rw - 10, rh, '#bd3110');
      px(bctx, rx + 11, ry, rw - 22, rh, '#e86218');

      const scroll = Math.floor(timeSec * 26) % 24;
      for (let y = ry - 24 + scroll; y < ry + rh; y += 24) {
        const wave = Math.floor(Math.sin(y * 0.08 + timeSec * 1.4) * 5);
        px(bctx, rx + Math.floor(rw * 0.34) + wave, y, 5, 16, '#ffae2e');
        px(bctx, rx + Math.floor(rw * 0.56) - wave, y + 8, 4, 13, '#ffe17a');
        px(bctx, rx + Math.floor(rw * 0.25) - wave, y + 12, 3, 8, '#f07820');
      }

      for (let i = 0; i < slagList.length; i += 1) {
        const s = slagList[i];
        const sy = ry + (s.y % (rh + 16)) - 8;
        if (sy > ry + rh || sy + s.h < ry) continue;
        px(bctx, s.x - 1, sy - 1, s.w + 2, s.h + 2, '#ff9c2c');
        px(bctx, s.x, sy, s.w, s.h, '#3b1a14');
        px(bctx, s.x + 1, sy + 1, Math.max(2, s.w - 2), Math.max(2, s.h - 2), '#1f0e0d');
      }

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

    function drawHorizontalPipe(x, y, w, style) {
      const dark = style === 'copper' ? '#4a2315' : style === 'brass' ? '#4c361d' : '#1b2029';
      const mid = style === 'copper' ? '#8c4424' : style === 'brass' ? '#8f6230' : '#303847';
      const hi = style === 'copper' ? '#d47c44' : style === 'brass' ? '#cfa052' : '#535f75';

      px(bctx, x, y + 7, w, 2, 'rgba(0, 0, 0, 0.45)');
      px(bctx, x, y, w, 7, dark);
      px(bctx, x, y + 1, w, 4, mid);
      px(bctx, x, y + 1, w, 1, hi);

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

    function renderEnvironmentLayer(scene, timeSec) {
      const level = scene.level;
      prepareLevel(level);

      // Upper gantry, gears, furnaces & pouring lava chutes.
      px(bctx, 0, 14, PW, 8, '#171a24');
      px(bctx, 0, 14, PW, 2, '#2d3345');
      px(bctx, 0, 21, PW, 2, '#090a0f');

      drawGear(atlas.gearLargeBrass, 226, 62, timeSec * 0.42);
      drawGear(atlas.gearMedIron, 256, 82, -timeSec * 0.58);
      drawGear(atlas.gearLargeBrass, 414, 62, -timeSec * 0.42);
      drawGear(atlas.gearSmallCopper, 386, 84, timeSec * 0.72);
      drawGear(atlas.gearMedIron, 198, 86, -timeSec * 0.5);
      drawGear(atlas.gearMedIron, 442, 86, timeSec * 0.5);

      drawFurnaceMouth(134, 98, 56, 66, timeSec, false);
      drawFurnaceMouth(320, 98, 108, 76, timeSec, true);
      drawFurnaceMouth(506, 98, 56, 66, timeSec, false);

      drawLavaFall(62, 74, 114, 18, timeSec);
      drawLavaFall(PW - 62, 74, 114, 18, timeSec);
      drawLavaFall(286, 94, 106, 6, timeSec);
      drawLavaFall(354, 94, 106, 6, timeSec);

      px(bctx, 0, 98, PW, 6, '#232836');
      px(bctx, 0, 98, PW, 1, '#58412a');
      px(bctx, 0, 103, PW, 2, '#0d0f15');

      // Molten-lava rivers & outer retaining walls.
      drawLavaRiverVertical(18, 104, 80, 224, slagLeft, timeSec);
      drawLavaRiverVertical(PW - 98, 104, 80, 224, slagRight, timeSec);
      drawLavaRiverHorizontal(18, 314, PW - 36, 46, slagBottom, timeSec);

      const drawRetainingWall = (x, isLeft) => {
        px(bctx, x, 0, 18, PH, '#14171f');
        px(bctx, isLeft ? x + 14 : x, 0, 4, PH, '#2f2321');
        px(bctx, isLeft ? x + 17 : x, 104, 1, PH - 104, '#d96926');
        for (let y = 112; y < PH; y += 36) {
          px(bctx, x, y, 18, 8, '#232836');
          px(bctx, x, y, 18, 1, '#4c5568');
          px(bctx, x + 3, y + 3, 2, 2, '#5e4326');
          px(bctx, x + 13, y + 3, 2, 2, '#5e4326');
        }
      };
      drawRetainingWall(0, true);
      drawRetainingWall(PW - 18, false);

      // Bridge trusses & pipe networks.
      for (const by of [148, 224, 286]) {
        px(bctx, 18, by, 80, 12, '#181c24');
        px(bctx, 18, by, 80, 2, '#444e60');
        px(bctx, 18, by + 10, 80, 2, '#0e1016');
        for (let tx = 24; tx < 92; tx += 12) {
          px(bctx, tx, by + 3, 6, 6, '#3b150e');
          px(bctx, tx + 1, by + 5, 4, 3, '#c94c18');
        }
        px(bctx, PW - 98, by, 80, 12, '#181c24');
        px(bctx, PW - 98, by, 80, 2, '#444e60');
        px(bctx, PW - 98, by + 10, 80, 2, '#0e1016');
        for (let tx = PW - 92; tx < PW - 22; tx += 12) {
          px(bctx, tx, by + 3, 6, 6, '#3b150e');
          px(bctx, tx + 1, by + 5, 4, 3, '#c94c18');
        }
      }

      drawVerticalPipe(84, 102, 214, 'copper');
      drawVerticalPipe(PW - 91, 102, 214, 'copper');
      drawVerticalPipe(14, 102, 240, 'iron');
      drawVerticalPipe(PW - 21, 102, 240, 'iron');
      drawHorizontalPipe(18, 106, 78, 'iron');
      drawHorizontalPipe(PW - 96, 106, 78, 'iron');

      const glowAlpha = 0.72 + Math.sin(timeSec * 4) * 0.2;
      for (const gy of [136, 198, 258]) {
        px(bctx, 86, gy, 3, 10, `rgba(255, 190, 68, ${glowAlpha.toFixed(2)})`);
        px(bctx, PW - 89, gy, 3, 10, `rgba(255, 190, 68, ${glowAlpha.toFixed(2)})`);
      }

      bctx.drawImage(atlas.valve, 78, 168);
      bctx.drawImage(atlas.valve, PW - 90, 168);
      bctx.drawImage(atlas.valve, 78, 244);
      bctx.drawImage(atlas.valve, PW - 90, 244);

      // Stamp cached static steel platform deck in a single fast draw call.
      bctx.drawImage(staticDeckCanvas, 0, 0);

      // Animated grate under-glow & central interferometer turntable pulse.
      const bx = Math.floor(level.bounds.x / PIXEL_SCALE);
      const by = Math.floor(level.bounds.y / PIXEL_SCALE);
      const bw = Math.floor(level.bounds.w / PIXEL_SCALE);
      const bh = Math.floor(level.bounds.h / PIXEL_SCALE);

      for (const gy of [1, 5]) {
        for (const gx of [2, 3, 10, 11]) {
          const tx = bx + gx * 32;
          const ty = by + gy * 32;
          const flicker = 0.08 + Math.sin(timeSec * 5 + gx * 1.4 + gy) * 0.05;
          px(bctx, tx + 2, ty + 2, 28, 28, `rgba(255, 118, 28, ${flicker.toFixed(3)})`);
        }
      }

      const ringR = 16 + ((timeSec * 12) % 24);
      const ringA = Math.max(0, 1 - (ringR - 16) / 24) * 0.45;
      bctx.strokeStyle = `rgba(58, 209, 200, ${ringA.toFixed(3)})`;
      bctx.lineWidth = 1;
      bctx.beginPath();
      bctx.arc(320, 218, Math.floor(ringR), 0, Math.PI * 2);
      bctx.stroke();

      // Corner braziers with flickering pixel flames.
      const corners = [
        [bx - 8, by - 14],
        [bx + bw - 8, by - 14],
        [bx - 8, by + bh - 12],
        [bx + bw - 8, by + bh - 12]
      ];
      for (const [cxp, cyp] of corners) {
        bctx.drawImage(atlas.brazier, cxp, cyp - 4);
        const f = Math.floor(Math.sin(timeSec * 12 + cxp) * 1.5);
        px(bctx, cxp + 5, cyp - 1 + f, 6, 3, '#ff9824');
        px(bctx, cxp + 6, cyp - 3 + f, 4, 3, '#ffe278');
        px(bctx, cxp + 7, cyp - 4 + f, 2, 2, '#fff8c4');
      }

      // Foreground south conduit pipe.
      drawHorizontalPipe(18, 344, PW - 36, 'copper');

      // Solid thermal baffle obstacles.
      const walls = level.walls || [];
      for (let i = 0; i < walls.length; i += 1) {
        const w = walls[i];
        const x = Math.floor(w.x / PIXEL_SCALE);
        const y = Math.floor(w.y / PIXEL_SCALE);
        const rw = Math.floor(w.w / PIXEL_SCALE);
        const rh = Math.floor(w.h / PIXEL_SCALE);

        px(bctx, x + 2, y + 4, rw, rh + 1, 'rgba(0, 0, 0, 0.5)');
        px(bctx, x, y, rw, rh, '#151922');
        px(bctx, x + 1, y + 1, rw - 2, rh - 5, '#2b3242');
        px(bctx, x + 1, y + 1, rw - 2, 2, '#4a5469');
        px(bctx, x + 1, y + rh - 4, rw - 2, 3, '#1e232e');

        px(bctx, x - 2, y + 2, 5, rh - 3, '#4c341d');
        px(bctx, x - 1, y + 3, 3, rh - 5, '#a87638');
        px(bctx, x + rw - 3, y + 2, 5, rh - 3, '#4c341d');
        px(bctx, x + rw - 2, y + 3, 3, rh - 5, '#a87638');

        const pulse = 0.72 + Math.sin(timeSec * 4.5 + i) * 0.2;
        for (let vx = x + 10; vx < x + rw - 14; vx += 14) {
          px(bctx, vx, y + 5, 9, 4, '#1a1110');
          px(bctx, vx + 1, y + 6, 7, 2, `rgba(244, 122, 28, ${pulse.toFixed(2)})`);
        }

        for (let rx = x + 8; rx < x + rw - 6; rx += 18) {
          px(bctx, rx, y + rh - 3, 1, 1, '#68738a');
        }
      }

      // Narrow molten-lava / cooling-slag deck channels (central hazard & bridge mechanic).
      drawMoltenChannels(level.channels || [], timeSec);

      // Moving thermal piston obstacles & warning beacons.
      drawMovingObstacles(level.movingObstacles || [], timeSec);
      drawWarningBeacons(level.channels || [], timeSec);
    }

    function drawMovingObstacles(obstacles, timeSec) {
      for (let i = 0; i < obstacles.length; i += 1) {
        const m = obstacles[i];
        const x = Math.floor(m.x / PIXEL_SCALE);
        const y = Math.floor(m.y / PIXEL_SCALE);
        const w = Math.floor(m.w / PIXEL_SCALE);
        const h = Math.floor(m.h / PIXEL_SCALE);
        const minY = Math.floor((m.baseY - m.range) / PIXEL_SCALE);
        const maxY = Math.floor((m.baseY + m.range) / PIXEL_SCALE) + h;

        // Vertical guide rail track.
        px(bctx, x + Math.floor(w * 0.5) - 2, minY, 4, maxY - minY, '#101319');
        px(bctx, x + Math.floor(w * 0.5) - 1, minY, 2, maxY - minY, '#3a4254');

        // Shadow & heavy iron piston block.
        px(bctx, x + 2, y + 2, w, h, 'rgba(0, 0, 0, 0.45)');
        px(bctx, x, y, w, h, '#141820');
        px(bctx, x + 1, y + 1, w - 2, h - 2, '#2a3140');
        px(bctx, x + 1, y + 1, w - 2, 2, '#58647c');

        // Brass collar & glowing molten core slit.
        px(bctx, x, y + Math.floor(h * 0.5) - 2, w, 4, '#6b4824');
        const glow = 0.65 + Math.sin(timeSec * 8 + i) * 0.35;
        px(bctx, x + 3, y + Math.floor(h * 0.5) - 1, w - 6, 2, `rgba(255, 136, 36, ${glow.toFixed(2)})`);

        // Hazard bottom crusher teeth when descending.
        const descending = (m.vy || 0) > 0;
        const tipCol = descending ? '#ff6464' : '#c88b2e';
        for (let tx = x + 1; tx < x + w - 2; tx += 4) {
          px(bctx, tx, y + h - 2, 2, 2, tipCol);
        }

        bctx.font = 'bold 5px "Cascadia Code", Consolas, monospace';
        bctx.textAlign = 'center';
        bctx.textBaseline = 'bottom';
        bctx.fillStyle = descending ? '#ff9c9c' : '#ffd478';
        bctx.fillText(m.label, x + w * 0.5, y - 2);
      }
    }

    function drawWarningBeacons(channels, timeSec) {
      let anyWarn = false;
      let anyCrit = false;
      for (let i = 0; i < channels.length; i += 1) {
        const ch = channels[i];
        if (ch.stabilized) continue;
        if (ch.coolingTimer && (ch.coolingTimer.criticalActive || (ch.unstable && ch.unstable.surgeActive))) {
          anyCrit = true;
        } else if ((ch.coolingTimer && ch.coolingTimer.warningActive) || (ch.unstable && ch.unstable.surgeWarning)) {
          anyWarn = true;
        }
      }
      if (!anyWarn && !anyCrit) return;

      const flash = Math.sin(timeSec * (anyCrit ? 16 : 9)) > 0;
      const col = anyCrit ? (flash ? '#ff4d4d' : '#9c1c1c') : (flash ? '#ffbe38' : '#8c5318');
      const beacons = [
        [106, 98],
        [534, 98]
      ];
      for (const [bx, by] of beacons) {
        px(bctx, bx - 3, by - 3, 6, 6, '#101319');
        px(bctx, bx - 2, by - 2, 4, 4, col);
        if (flash) {
          drawSteppedGlow(bx, by, 18, anyCrit ? '255, 77, 77' : '255, 180, 48', 0.25, 3);
        }
      }
    }

    function drawMoltenChannels(channels, timeSec) {
      for (let i = 0; i < channels.length; i += 1) {
        const ch = channels[i];
        const x = Math.floor(ch.x / PIXEL_SCALE);
        const y = Math.floor(ch.y / PIXEL_SCALE);
        const w = Math.floor(ch.w / PIXEL_SCALE);
        const h = Math.floor(ch.h / PIXEL_SCALE);
        const crust = Math.max(0, Math.min(1, ch.crustProgress || 0));
        const flowDir = ch.flowDir || 1;
        const phase = ch.phaseOffset || 0;

        // Cast-iron recessed trough border.
        px(bctx, x - 3, y - 2, w + 6, h + 4, '#0d1016');
        px(bctx, x - 2, y - 1, w + 4, h + 2, '#282e3b');
        px(bctx, x - 2, y - 1, w + 4, 1, ch.hazardActive ? '#d96a26' : '#3ad1c8');

        // Glowing orange-yellow molten lava gradient inside channel.
        const grad = bctx.createLinearGradient(x, y, x, y + h);
        grad.addColorStop(0, '#a8260c');
        grad.addColorStop(0.35, '#f06b18');
        grad.addColorStop(0.65, '#ffbe38');
        grad.addColorStop(1, '#9c200b');
        bctx.fillStyle = grad;
        bctx.fillRect(x, y, w, h);

        // Flowing molten material & phase-shifted animated surface ripples.
        if (crust < 0.98) {
          const scroll = Math.floor(timeSec * 24 * flowDir);
          bctx.save();
          bctx.beginPath();
          bctx.rect(x, y, w, h);
          bctx.clip();

          for (let sx = -16; sx < w + 16; sx += 12) {
            const rx = x + ((sx + scroll) % (w + 16) + (w + 16)) % (w + 16) - 8;
            const waveY = Math.floor(Math.sin(timeSec * 6 * flowDir + sx * 0.4 + phase) * 1.5);
            px(bctx, rx, y + 3 + waveY, 6, 2, '#ffda6b');
            px(bctx, rx + 2, y + 6 - waveY, 5, 1, '#fff6bd');
          }

          // Surface ripple crests along top edge.
          for (let bx = x + 3; bx < x + w - 4; bx += 9) {
            const rip = Math.floor(Math.sin(timeSec * 7 * flowDir + bx * 0.35 + phase) * 1.4);
            px(bctx, bx, y + 1 + Math.max(0, rip), 3, 1, '#ffe98a');
          }
          bctx.restore();
        }

        // Cooling-slag crust overlay spreading inward from banks as crustProgress -> 1.
        if (crust > 0.02) {
          const bankW = Math.floor((w * 0.5) * crust);
          // Left & right cooling basalt plates.
          px(bctx, x, y, bankW, h, '#2c2529');
          px(bctx, x + w - bankW, y, bankW, h, '#2c2529');
          px(bctx, x, y, bankW, 2, '#4a4046');
          px(bctx, x + w - bankW, y, bankW, 2, '#4a4046');

          // Glowing orange fissure seams when still cooling, or faint hairline cracks when solid.
          const seamCol = ch.state === 'crusted' ? '#4f2b1c' : '#ff9824';
          for (let fx = x + 5; fx < x + bankW - 2; fx += 8) {
            px(bctx, fx, y + 2, 1, h - 4, seamCol);
          }
          for (let fx = x + w - bankW + 3; fx < x + w - 3; fx += 8) {
            px(bctx, fx, y + 2, 1, h - 4, seamCol);
          }
          if (ch.state === 'crusted') {
            px(bctx, x, y, w, 1, '#586278');
          }
        }

        // Dangerous zone hazard chevrons on left & right lips when hazardous.
        if (ch.hazardActive) {
          const warnPulse = Math.sin(timeSec * 8 + i) > 0 ? '#ff9d2e' : '#b83214';
          px(bctx, x - 4, y, 2, h, warnPulse);
          px(bctx, x + w + 2, y, 2, h, warnPulse);
        }

        // Visualize two-source wave interference, cancellation points, and stabilization.
        const sim = ch.interference;
        if (sim && sim.samples && sim.samples.length > 1) {
          const samples = sim.samples;
          const midY = y + Math.floor(h * 0.5);

          // Source A (amber) and Source B (cyan) active ripple traces above/inside channel.
          if (crust < 0.92) {
            for (let s = 0; s < samples.length; s += 1) {
              const smp = samples[s];
              const sx = x + Math.floor(smp.u * (w - 2));
              const ay = midY + Math.round(smp.waveA * 2.5);
              const by = midY + Math.round(smp.waveB * 2.5);
              const ny = midY + Math.round(smp.netWave * 1.8);

              px(bctx, sx, ay, 2, 1, 'rgba(255, 200, 90, 0.72)');
              px(bctx, sx, by, 2, 1, 'rgba(86, 245, 236, 0.78)');
              px(bctx, sx, ny, 2, 1, ch.stabilized ? '#b8fffb' : '#fff7c8');
            }
          }

          // Cancellation points (destructive interference nodes).
          const nodesList = sim.cancellationPoints || [];
          for (let n = 0; n < nodesList.length; n += 1) {
            const pt = nodesList[n];
            const nx = x + Math.floor(pt.u * (w - 2));
            const pulse = Math.sin(timeSec * 9 + n) > 0 ? '#ffffff' : '#56f5ec';
            px(bctx, nx, midY - 2, 1, 5, 'rgba(58, 209, 200, 0.65)');
            px(bctx, nx - 1, midY - 1, 3, 3, pulse);
          }

          // Stabilization progress meter & lock status below channel.
          const barW = Math.min(28, Math.floor(w * 0.55));
          const barX = x + Math.floor((w - barW) * 0.5);
          const barY = y + h + 8;
          const fillW = Math.round(barW * (sim.stabilizationScore || 0));
          px(bctx, barX - 1, barY - 1, barW + 2, 4, '#0c0f14');
          px(bctx, barX, barY, barW, 2, '#1d222c');
          px(bctx, barX, barY, fillW, 2, ch.stabilized ? '#56f5ec' : '#f09436');
        }

        // Compact channel ID, surge warning, & stabilization tag below trough.
        bctx.font = 'bold 5px "Cascadia Code", Consolas, monospace';
        bctx.textAlign = 'center';
        bctx.textBaseline = 'top';
        bctx.fillStyle = ch.stabilized ? '#8bfaf3' : (ch.hazardActive ? '#ffbe6b' : '#7cfbf3');
        let statusTag = ch.stabilized ? `${ch.label} · STABLE` : ch.label;
        if (!ch.stabilized && ch.unstable && ch.unstable.surgeActive) {
          const arcX = x + Math.floor(((timeSec * 48) % Math.max(8, w - 8)));
          px(bctx, arcX, y + 2, 5, 2, '#fff5b8');
          px(bctx, x - 3, y - 2, w + 6, 1, '#ff4d4d');
          statusTag = `${ch.label} · SURGE!`;
          bctx.fillStyle = '#ff6b6b';
        } else if (!ch.stabilized && ch.unstable && ch.unstable.surgeWarning) {
          const flash = Math.sin(timeSec * 14) > 0;
          px(bctx, x - 3, y - 2, w + 6, 1, flash ? '#ffbe38' : '#b83214');
          statusTag = `${ch.label} · SURGE WARN`;
          bctx.fillStyle = flash ? '#ffd478' : '#ff9d2e';
        } else if (!ch.stabilized && ch.coolingTimer && ch.coolingTimer.enabled) {
          const secs = Math.max(0, Math.ceil(ch.coolingTimer.remainingSec));
          statusTag = `${ch.label} · ${secs}s`;
          if (ch.coolingTimer.warningActive) {
            const flash = Math.sin(timeSec * 14) > 0;
            bctx.fillStyle = flash ? '#ff6464' : '#ffd478';
            px(bctx, x - 3, y - 2, w + 6, 1, flash ? '#ff6464' : '#ff9d2e');
          }
        }
        bctx.fillText(statusTag, x + w * 0.5, y + h + 2);
      }
    }

    // -----------------------------------------------------------------------
    // LAYER 3: PUZZLE OBJECTS (Optical Nodes & Guide Beams)
    // -----------------------------------------------------------------------
    function renderPuzzleLayer(scene, timeSec) {
      const puzzleState = scene.puzzleState;
      const nodes = puzzleState.nodes || [];

      if (nodes.length >= 2) {
        const byId = Object.create(null);
        for (let i = 0; i < nodes.length; i += 1) {
          byId[nodes[i].id] = nodes[i];
        }
        const links = (scene.level && scene.level.guideLinks) || [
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

      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        const x = Math.floor(node.x / PIXEL_SCALE);
        const y = Math.floor(node.y / PIXEL_SCALE);
        const isNearby = puzzleState.nearbyNodeId === node.id;

        if (node.pulse > 0) {
          const r = 13 + (1 - node.pulse) * 24;
          bctx.strokeStyle = `rgba(255, 224, 130, ${(node.pulse * 0.85).toFixed(3)})`;
          bctx.lineWidth = 1;
          bctx.beginPath();
          bctx.arc(x, y, Math.floor(r), 0, Math.PI * 2);
          bctx.stroke();
        }

        if (isNearby) {
          bctx.strokeStyle = '#3ad1c8';
          bctx.lineWidth = 1;
          bctx.beginPath();
          bctx.arc(x, y, 16 + Math.floor(Math.sin(timeSec * 6) * 1.2), 0, Math.PI * 2);
          bctx.stroke();
        }

        px(bctx, x - 9, y + 6, 18, 5, 'rgba(0, 0, 0, 0.5)');
        drawPixelCircle(bctx, x, y, 11, '#0f1218');
        drawPixelCircle(bctx, x, y, 10, isNearby ? '#326a6b' : '#2a303d');
        drawPixelCircle(bctx, x, y, 8, '#171b23');

        px(bctx, x - 8, y - 8, 2, 2, '#9c6e38');
        px(bctx, x + 6, y - 8, 2, 2, '#9c6e38');
        px(bctx, x - 8, y + 6, 2, 2, '#9c6e38');
        px(bctx, x + 6, y + 6, 2, 2, '#9c6e38');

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
          px(bctx, x - 5, y - 1, 10, 2, '#289c9a');
          px(bctx, x - 3, y - 3, 6, 6, '#3ad1c8');
          px(bctx, x - 1, y - 5, 2, 10, '#3ad1c8');
          px(bctx, x - 1, y - 2, 3, 4, '#d9fffc');
        } else {
          drawPixelCircle(bctx, x, y, 6, '#4c341d');
          drawPixelCircle(bctx, x, y, 4, '#102426');
          px(bctx, x - 2, y - 2, 4, 4, '#3ad1c8');
          px(bctx, x - 1, y - 1, 2, 2, '#c8fffb');
        }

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

      drawCoupledGearTrain(puzzleState, timeSec);
      drawPuzzleRings(puzzleState, timeSec);
      drawWaveSplitters(puzzleState, timeSec);
    }

    function drawCoupledGearTrain(puzzleState, timeSec) {
      const gears = puzzleState.gears || [];
      const rings = puzzleState.rings || [];
      if (gears.length === 0) return;

      // Cast-iron torque transmission bar behind the meshing gear train.
      if (rings.length >= 2) {
        const x1 = Math.floor(rings[0].x / PIXEL_SCALE);
        const y1 = Math.floor(rings[0].y / PIXEL_SCALE);
        const x2 = Math.floor(rings[rings.length - 1].x / PIXEL_SCALE);
        const minX = Math.min(x1, x2);
        const spanW = Math.abs(x2 - x1);
        px(bctx, minX, y1 - 3, spanW, 6, '#131720');
        px(bctx, minX, y1 - 2, spanW, 4, '#242b38');
        px(bctx, minX, y1 - 1, spanW, 2, '#5c4124');

        // Synchronized ripple adjustment window meter above gear train.
        if (puzzleState.syncWindowActive && puzzleState.syncWindowSec > 0) {
          const ratio = Math.max(
            0,
            Math.min(1, (puzzleState.syncWindowRemaining || 0) / puzzleState.syncWindowSec)
          );
          const barW = 56;
          const barX = Math.floor((x1 + x2) * 0.5 - barW * 0.5);
          const barY = y1 - 26;
          px(bctx, barX - 1, barY - 1, barW + 2, 5, '#0b0e14');
          px(bctx, barX, barY, barW, 3, '#1d222c');
          px(bctx, barX, barY, Math.round(barW * ratio), 3, ratio < 0.35 ? '#ff6464' : '#56f5ec');

          bctx.font = 'bold 5px "Cascadia Code", Consolas, monospace';
          bctx.textAlign = 'center';
          bctx.textBaseline = 'bottom';
          bctx.fillStyle = ratio < 0.35 ? '#ff8b8b' : '#8bfaf3';
          bctx.fillText(`SYNC ${Math.ceil(puzzleState.syncWindowRemaining || 0)}s`, barX + barW * 0.5, barY - 2);
        }
      }

      for (let i = 0; i < gears.length; i += 1) {
        const g = gears[i];
        const gx = Math.floor(g.x / PIXEL_SCALE);
        const gy = Math.floor(g.y / PIXEL_SCALE);
        const sprite =
          g.size === 'large'
            ? atlas.gearLargeBrass
            : g.size === 'small'
            ? atlas.gearSmallCopper
            : atlas.gearMedIron;

        if (g.transferPulse > 0) {
          const glowR = (g.size === 'large' ? 18 : g.size === 'small' ? 12 : 15) + (1 - g.transferPulse) * 8;
          bctx.strokeStyle = `rgba(255, 212, 118, ${(g.transferPulse * 0.7).toFixed(3)})`;
          bctx.lineWidth = 1;
          bctx.beginPath();
          bctx.arc(gx, gy, Math.floor(glowR), 0, Math.PI * 2);
          bctx.stroke();
        }

        // Axle mount plate.
        drawPixelCircle(bctx, gx, gy, 5, '#0f1218');
        drawGear(sprite, gx, gy, g.angle || 0);
        px(bctx, gx - 1, gy - 1, 2, 2, g.transferPulse > 0.2 ? '#ffe894' : '#7d5628');

        // Subtle rotation direction indicator pip on top of axle.
        const arrowCol = g.direction > 0 ? '#ffd478' : '#56f5ec';
        const offset = Math.floor(Math.sin(timeSec * 4 + i) * 1);
        px(bctx, gx + g.direction * (2 + offset), gy - 1, 1, 1, arrowCol);
      }
    }

    function drawPuzzleRings(puzzleState, timeSec) {
      const rings = puzzleState.rings || [];
      const splitters = puzzleState.splitters || [];
      const sharedSync = puzzleState.sharedSync || {};
      const adjList = sharedSync.ringAdjustments || [];

      // Draw mechanical coupling struts between connected rings (supports 3+ ring networks).
      for (let i = 0; i < rings.length; i += 1) {
        const r = rings[i];
        const links = r.coupledTo || [];
        const rx = Math.floor(r.x / PIXEL_SCALE);
        const ry = Math.floor(r.y / PIXEL_SCALE);
        for (let c = 0; c < links.length; c += 1) {
          const target = rings.find((other) => other.id === links[c].ringId);
          if (!target) continue;
          const tx = Math.floor(target.x / PIXEL_SCALE);
          const ty = Math.floor(target.y / PIXEL_SCALE);
          bctx.strokeStyle =
            r.synced && target.synced ? 'rgba(86, 245, 236, 0.5)' : 'rgba(156, 110, 56, 0.45)';
          bctx.lineWidth = 2;
          bctx.beginPath();
          bctx.moveTo(rx, ry);
          bctx.lineTo(tx, ty);
          bctx.stroke();
        }
      }

      for (let i = 0; i < rings.length; i += 1) {
        const r = rings[i];
        const rx = Math.floor(r.x / PIXEL_SCALE);
        const ry = Math.floor(r.y / PIXEL_SCALE);
        const rad = Math.floor(r.radius / PIXEL_SCALE);

        // Mechanical linkage rod down to its paired wave-splitter.
        const sp = splitters.find((s) => s.id === r.linkedSplitterId);
        if (sp) {
          const sx = Math.floor(sp.x / PIXEL_SCALE);
          const sy = Math.floor(sp.y / PIXEL_SCALE) - 6;
          bctx.strokeStyle = r.synced ? 'rgba(86, 245, 236, 0.75)' : 'rgba(200, 130, 56, 0.65)';
          bctx.lineWidth = 1.5;
          bctx.beginPath();
          bctx.moveTo(rx, ry + rad - 2);
          bctx.lineTo(sx, sy);
          bctx.stroke();
        }

        if (r.pulse > 0) {
          const pr = rad + 3 + (1 - r.pulse) * 10;
          bctx.strokeStyle = `rgba(255, 212, 120, ${(r.pulse * 0.75).toFixed(3)})`;
          bctx.lineWidth = 1;
          bctx.beginPath();
          bctx.arc(rx, ry, Math.floor(pr), 0, Math.PI * 2);
          bctx.stroke();
        }

        // Recessed iron housing cradle.
        drawPixelCircle(bctx, rx, ry, rad + 3, '#0e1118');
        drawPixelCircle(bctx, rx, ry, rad + 1, r.synced ? '#1f4e52' : '#262d3b');
        drawPixelCircle(bctx, rx, ry, rad - 3, '#141820');

        // Rotating toothed brass/iron puzzle ring & active phase marker.
        bctx.save();
        bctx.translate(rx, ry);
        bctx.rotate(r.angle || 0);

        for (let t = 0; t < r.teeth; t += 1) {
          const a = (t / r.teeth) * Math.PI * 2;
          const tx = Math.round(Math.cos(a) * rad);
          const ty = Math.round(Math.sin(a) * rad);
          px(bctx, tx - 1, ty - 1, 3, 3, r.synced ? '#56f5ec' : '#9c6e38');
        }

        // Inner spoke crosshairs.
        px(bctx, -rad + 4, -1, (rad - 4) * 2, 2, '#3c4558');
        px(bctx, -1, -rad + 4, 2, (rad - 4) * 2, '#3c4558');

        // Active phase pointer notch (must align with target sensor).
        px(bctx, rad - 5, -2, 6, 4, r.synced ? '#8bfaf3' : '#ffbe3b');
        bctx.restore();

        // Fixed target synchronization sensor at the ring's target angle.
        const targetAngle = r.syncTargetIndex * r.stepAngle * r.direction;
        const sx = rx + Math.round(Math.cos(targetAngle) * (rad + 4));
        const sy = ry + Math.round(Math.sin(targetAngle) * (rad + 4));
        px(bctx, sx - 2, sy - 2, 4, 4, '#0c1016');
        px(bctx, sx - 1, sy - 1, 2, 2, r.synced ? '#56f5ec' : '#ff6b4a');

        // Center hub & sync status indicator.
        drawPixelCircle(bctx, rx, ry, 5, '#0f1218');
        drawPixelCircle(bctx, rx, ry, 3, r.synced ? '#56f5ec' : (r.isRotating ? '#ffd478' : '#d96a26'));

        bctx.font = 'bold 5px "Cascadia Code", Consolas, monospace';
        bctx.textAlign = 'center';
        bctx.textBaseline = 'bottom';
        bctx.fillStyle = r.synced ? '#7cfbf3' : '#ffd978';
        const adj = adjList.find((a) => a.id === r.id);
        const syncText = r.synced
          ? `${r.label} · SYNC`
          : `${r.label} · +${adj ? adj.stepsNeeded : '?'} STEP`;
        bctx.fillText(syncText, rx, ry - rad - 5);
      }
    }

    function drawWaveSplitters(puzzleState, timeSec) {
      const splitters = puzzleState.splitters || [];
      for (let i = 0; i < splitters.length; i += 1) {
        const sp = splitters[i];
        const stops = sp.positions || [];
        if (stops.length === 0) continue;

        // Compute rail span across predefined stop positions.
        let minX = stops[0].x;
        let maxX = stops[0].x;
        for (let s = 1; s < stops.length; s += 1) {
          if (stops[s].x < minX) minX = stops[s].x;
          if (stops[s].x > maxX) maxX = stops[s].x;
        }
        const railStartX = Math.floor(minX / PIXEL_SCALE) - 8;
        const railEndX = Math.floor(maxX / PIXEL_SCALE) + 8;
        const railY = Math.floor(sp.y / PIXEL_SCALE) - 6;

        // Overhead steel & brass track rail.
        px(bctx, railStartX, railY, railEndX - railStartX, 3, '#171b24');
        px(bctx, railStartX, railY + 1, railEndX - railStartX, 1, '#4e586e');
        px(bctx, railStartX - 2, railY - 1, 3, 5, '#684a28');
        px(bctx, railEndX - 1, railY - 1, 3, 5, '#684a28');

        // Predefined stop notches along the rail.
        for (let s = 0; s < stops.length; s += 1) {
          const sx = Math.floor(stops[s].x / PIXEL_SCALE);
          const isCurrent = s === sp.positionIndex;
          px(bctx, sx - 2, railY - 1, 4, 5, '#0f1218');
          px(bctx, sx - 1, railY, 2, 3, isCurrent ? '#56f5ec' : '#7d5628');
        }

        // Smoothly animated carriage position.
        const x = Math.floor(sp.x / PIXEL_SCALE);
        const y = Math.floor(sp.y / PIXEL_SCALE);
        const isNearby = puzzleState.nearbySplitterId === sp.id;

        if (sp.pulse > 0) {
          const pr = 11 + (1 - sp.pulse) * 18;
          bctx.strokeStyle = `rgba(86, 245, 236, ${(sp.pulse * 0.85).toFixed(3)})`;
          bctx.lineWidth = 1;
          bctx.beginPath();
          bctx.arc(x, y, Math.floor(pr), 0, Math.PI * 2);
          bctx.stroke();
        }

        if (isNearby) {
          bctx.strokeStyle = '#ffd478';
          bctx.lineWidth = 1;
          bctx.beginPath();
          bctx.arc(x, y, 14 + Math.floor(Math.sin(timeSec * 6) * 1.2), 0, Math.PI * 2);
          bctx.stroke();
        }

        // Rail trolley rollers.
        px(bctx, x - 6, railY - 1, 4, 4, '#8f6230');
        px(bctx, x + 2, railY - 1, 4, 4, '#8f6230');

        // Cast-iron wave-splitter housing & brass trim.
        px(bctx, x - 8, y - 4, 16, 11, '#141820');
        px(bctx, x - 7, y - 3, 14, 9, isNearby ? '#2b4752' : '#262d3b');
        px(bctx, x - 7, y - 3, 14, 1, '#58647c');
        px(bctx, x - 8, y + 6, 16, 2, '#6b4926');

        // Rotating harmonic gear wheel driven by sp.gearPhase.
        drawGear(atlas.gearSmallCopper, x, y + 1, sp.gearPhase || 0);

        // Phase-shifted cyan resonator core + twin emitter prongs dipping toward channel.
        const coreGlow = 0.65 + Math.sin(timeSec * 6 + (sp.phaseOffset || 0)) * 0.35;
        px(bctx, x - 2, y - 1, 4, 4, `rgba(86, 245, 236, ${coreGlow.toFixed(2)})`);
        px(bctx, x - 5, y + 7, 2, 5, '#4c351e');
        px(bctx, x + 3, y + 7, 2, 5, '#4c351e');
        px(bctx, x - 5, y + 11, 2, 2, '#56f5ec');
        px(bctx, x + 3, y + 11, 2, 2, '#56f5ec');

        // Label & active mode tag.
        bctx.font = 'bold 5px "Cascadia Code", Consolas, monospace';
        bctx.textAlign = 'center';
        bctx.textBaseline = 'bottom';
        bctx.fillStyle = isNearby ? '#ffd978' : '#9eeae5';
        bctx.fillText(sp.label, x, railY - 3);

        if (isNearby) {
          px(bctx, x - 21, railY - 19, 42, 9, 'rgba(12, 16, 22, 0.92)');
          px(bctx, x - 21, railY - 19, 42, 1, '#ffd478');
          bctx.textBaseline = 'top';
          bctx.fillStyle = '#ffd978';
          bctx.fillText('[E] SHIFT', x, railY - 17);
        }
      }
    }

    // -----------------------------------------------------------------------
    // LAYER 4: PLAYER (Animated Pixel-Art Industrial Explorer)
    // -----------------------------------------------------------------------
    function renderPlayerLayer(scene, timeSec) {
      const player = scene.player;
      const x = Math.floor(player.x / PIXEL_SCALE);
      const y = Math.floor(player.y / PIXEL_SCALE);
      const footY = y + Math.floor((player.height * 0.5) / PIXEL_SCALE); // y + 10
      const anim = player.animState || 'idle';
      const t = player.animTime || 0;
      const facing = player.facing || 1;

      // Grounded shadow (scales subtly when airborne).
      if (player.grounded) {
        px(bctx, x - 6, footY - 1, 12, 3, 'rgba(0, 0, 0, 0.48)');
      } else {
        px(bctx, x - 4, footY - 1, 8, 2, 'rgba(0, 0, 0, 0.25)');
      }

      // Animation frame offsets.
      let bobY = 0;
      let leftLegX = -3;
      let leftLegY = 5;
      let rightLegX = 1;
      let rightLegY = 5;
      let armAngle = 0;
      let coatFlare = 0;

      if (anim === 'idle') {
        bobY = Math.round(Math.sin(t * 3.5) * 0.6);
      } else if (anim === 'walking') {
        const frame = Math.floor(t * 11) % 4;
        if (frame === 0) {
          bobY = -1;
          leftLegX = -4;
          rightLegX = 2;
          armAngle = -1;
        } else if (frame === 1) {
          bobY = 0;
          leftLegX = -2;
          rightLegX = 0;
          armAngle = 0;
        } else if (frame === 2) {
          bobY = -1;
          leftLegX = 1;
          rightLegX = -3;
          armAngle = 1;
        } else {
          bobY = 0;
          leftLegX = -1;
          rightLegX = 1;
          armAngle = 0;
        }
      } else if (anim === 'jumping') {
        const rising = player.vy < 0;
        bobY = rising ? -1 : 1;
        leftLegX = -4;
        leftLegY = rising ? 4 : 5;
        rightLegX = 1;
        rightLegY = rising ? 3 : 5;
        coatFlare = rising ? 1 : -1;
      } else if (anim === 'interacting') {
        bobY = 1;
        leftLegX = -3;
        rightLegX = 2;
        armAngle = 2;
      }

      bctx.save();
      bctx.translate(x, y + bobY);
      bctx.scale(facing, 1);

      // Crucible steam/ember backpack behind torso.
      px(bctx, -6, -4, 4, 9, '#3d2817');
      px(bctx, -5, -3, 3, 7, '#7c5228');
      px(bctx, -5, -2, 2, 3, '#f07c1c');
      px(bctx, -5, -1, 1, 2, '#ffe588');
      // Small thruster/steam puff when jumping upward.
      if (anim === 'jumping' && player.vy < 0) {
        const flame = Math.floor(Math.sin(timeSec * 28) * 1) + 2;
        px(bctx, -5, 5, 2, flame, '#ff9d2e');
        px(bctx, -5, 5, 1, Math.max(1, flame - 1), '#fff0a8');
      }

      // Boots / legs.
      px(bctx, leftLegX, leftLegY, 3, 5, '#191d26');
      px(bctx, leftLegX, leftLegY + 3, 4, 2, '#3d2d20');
      px(bctx, rightLegX, rightLegY, 3, 5, '#252c38');
      px(bctx, rightLegX, rightLegY + 3, 4, 2, '#594028');

      // Heavy industrial foundry coat & torso.
      px(bctx, -4, -4, 8, 10, '#222834');
      px(bctx, -3, -3, 6, 8, '#364052');
      // Coat hem flare during jump.
      if (coatFlare !== 0) {
        px(bctx, -5, 4 + coatFlare, 2, 2, '#2b3342');
      }
      // Brass belt & chest buckle.
      px(bctx, -4, 2, 8, 2, '#6b4824');
      px(bctx, 0, 2, 2, 2, '#d49c48');

      // Brass-trimmed foundry helmet & glowing cyan optical goggles.
      px(bctx, -4, -10, 8, 6, '#5c3f22');
      px(bctx, -3, -10, 6, 2, '#9e7038');
      px(bctx, -2, -9, 4, 1, '#cfa154');
      // Helmet brim & dark face shadow.
      px(bctx, -3, -7, 7, 3, '#171b22');
      // Glowing cyan goggle visor.
      px(bctx, 0, -7, 4, 2, '#229e98');
      px(bctx, 1, -7, 3, 1, '#7cfbf3');

      // Front arm + tool during interaction!
      if (anim === 'interacting') {
        // Extended arm reaching forward with brass calibration wrench/scanner.
        px(bctx, 2, -2, 6, 2, '#4a5568');
        px(bctx, 7, -3, 5, 3, '#b88340');
        px(bctx, 10, -2, 3, 2, '#56f5ec');
        // Spark pulse at tool tip.
        const spark = Math.floor(Math.sin(t * 28) * 1.5);
        px(bctx, 12 + spark, -3, 2, 2, '#ffe894');
        px(bctx, 11, -1 + spark, 2, 2, '#3ad1c8');
      } else {
        const armY = -2 + (armAngle > 0 ? 1 : armAngle < 0 ? -1 : 0);
        const armX = armAngle > 0 ? 2 : armAngle < 0 ? 0 : 1;
        px(bctx, armX, armY, 3, 5, '#424c5e');
        px(bctx, armX, armY + 4, 3, 2, '#9e7038');
      }

      bctx.restore();
    }

    // -----------------------------------------------------------------------
    // LAYER 5: PARTICLES & LIGHTING (Glow Pools, Steam, Embers, Girders)
    // -----------------------------------------------------------------------
    function renderParticlesLayer(scene, timeSec) {
      const flicker = 0.92 + Math.sin(timeSec * 7.5) * 0.08;

      drawSteppedGlow(320, 74, 118, '248, 112, 24', 0.24 * flicker, 5);
      drawSteppedGlow(134, 72, 74, '240, 102, 22', 0.21 * flicker, 4);
      drawSteppedGlow(506, 72, 74, '240, 102, 22', 0.21 * flicker, 4);

      drawSteppedGlow(58, 190, 88, '232, 86, 18', 0.14, 3);
      drawSteppedGlow(PW - 58, 190, 88, '232, 86, 18', 0.14, 3);
      drawSteppedGlow(320, 336, 150, '240, 96, 20', 0.12, 3);

      drawSteppedGlow(98, 86, 38, '255, 162, 52', 0.24 * flicker, 3);
      drawSteppedGlow(542, 86, 38, '255, 162, 52', 0.24 * flicker, 3);
      drawSteppedGlow(98, 292, 38, '255, 162, 52', 0.24 * flicker, 3);
      drawSteppedGlow(542, 292, 38, '255, 162, 52', 0.24 * flicker, 3);

      drawSteppedGlow(320, 218, 48, '48, 214, 206', 0.16, 4);

      // Molten channel radiant glow & cooling steam wisps.
      const channels = (scene.level && scene.level.channels) || [];
      for (let i = 0; i < channels.length; i += 1) {
        const ch = channels[i];
        const cx = (ch.x + ch.w * 0.5) / PIXEL_SCALE;
        const cy = ch.y / PIXEL_SCALE;
        if (ch.hazardActive) {
          const intensity = (1 - (ch.crustProgress || 0) * 0.5) * 0.22 * flicker;
          drawSteppedGlow(cx, cy + 4, 34, '255, 134, 28', intensity, 4);
        }
        if (ch.state === 'cooling') {
          const steamY = cy - ((timeSec * 14 + i * 7) % 12);
          drawPixelCircle(bctx, cx - 8 + ((i * 5) % 16), steamY, 3, 'rgba(220, 212, 204, 0.28)');
        }
      }

      drawSteppedGlow(
        scene.player.x / PIXEL_SCALE,
        scene.player.y / PIXEL_SCALE,
        26,
        '245, 148, 52',
        0.16,
        3
      );

      for (let i = 0; i < steamPuffs.length; i += 1) {
        const p = steamPuffs[i];
        const t = p.life / p.maxLife;
        const dir = p.side === 'left' ? -1 : 1;
        const sx = p.x + dir * t * 18;
        const sy = p.y - t * 16;
        const r = 3 + t * 7;
        const a = Math.sin(t * Math.PI) * 0.28;
        drawPixelCircle(bctx, sx, sy, r, `rgba(218, 206, 198, ${a.toFixed(3)})`);
      }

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

      px(bctx, 0, 0, 32, 6, '#090a0e');
      px(bctx, 0, 0, 6, 40, '#090a0e');
      px(bctx, PW - 32, 0, 32, 6, '#090a0e');
      px(bctx, PW - 6, 0, 6, 40, '#090a0e');
      px(bctx, 0, PH - 8, 38, 8, '#090a0e');
      px(bctx, PW - 38, PH - 8, 38, 8, '#090a0e');
    }

    // -----------------------------------------------------------------------
    // LAYER 6: CANVAS HUD LAYER (16:9 Stage Brackets & Pointer Reticle)
    // -----------------------------------------------------------------------
    function renderHudLayer(scene, timeSec) {
      // Crisp 16:9 optical frame brackets anchoring the single-screen viewport.
      const bracketCol = 'rgba(240, 148, 54, 0.42)';
      px(bctx, 8, 8, 14, 1, bracketCol);
      px(bctx, 8, 8, 1, 14, bracketCol);
      px(bctx, PW - 22, 8, 14, 1, bracketCol);
      px(bctx, PW - 9, 8, 1, 14, bracketCol);
      px(bctx, 8, PH - 9, 14, 1, bracketCol);
      px(bctx, 8, PH - 22, 1, 14, bracketCol);
      px(bctx, PW - 22, PH - 9, 14, 1, bracketCol);
      px(bctx, PW - 9, PH - 22, 1, 14, bracketCol);

      // Contextual tutorial object highlights (non-blocking, disappears when completed).
      drawTutorialHighlights(scene, timeSec);

      // Subtle world-space pointer reticle during active play.
      const ptr = scene.pointer;
      if (
        scene.state === namespace.GameState.PLAYING &&
        ptr &&
        ptr.isInside &&
        ptr.worldX !== null &&
        ptr.worldY !== null
      ) {
        const rx = Math.floor(ptr.worldX / PIXEL_SCALE);
        const ry = Math.floor(ptr.worldY / PIXEL_SCALE);
        const col = 'rgba(58, 209, 200, 0.65)';
        px(bctx, rx - 4, ry, 2, 1, col);
        px(bctx, rx + 3, ry, 2, 1, col);
        px(bctx, rx, ry - 4, 1, 2, col);
        px(bctx, rx, ry + 3, 1, 2, col);
      }
    }

    function drawTutorialHighlights(scene, timeSec) {
      const tut = scene.tutorialState;
      if (!tut || !tut.active || tut.completed || scene.state !== namespace.GameState.PLAYING) {
        return;
      }

      const bob = Math.round(Math.sin(timeSec * 6) * 2);
      const pulseCol = Math.sin(timeSec * 8) > 0 ? '#ffd478' : '#56f5ec';

      if (tut.highlightType === 'splitter' && scene.puzzleState) {
        const sp = (scene.puzzleState.splitters || []).find((s) => s.id === tut.highlightId);
        if (!sp) return;
        const x = Math.floor(sp.x / PIXEL_SCALE);
        const y = Math.floor(sp.y / PIXEL_SCALE);

        // Pulsing bracket & downward pointer arrow above WS-01.
        bctx.strokeStyle = pulseCol;
        bctx.lineWidth = 1;
        bctx.strokeRect(x - 12, y - 10, 24, 22);

        const ay = y - 22 + bob;
        px(bctx, x - 1, ay - 6, 2, 5, '#ffd478');
        px(bctx, x - 3, ay - 2, 6, 1, '#ffd478');
        px(bctx, x - 2, ay - 1, 4, 1, '#ffd478');
        px(bctx, x - 1, ay, 2, 1, '#fff3b8');
      } else if (tut.highlightType === 'channel' && scene.puzzleState) {
        const ch = (scene.puzzleState.channels || []).find((c) => c.id === tut.highlightId);
        if (!ch) return;
        const x = Math.floor(ch.x / PIXEL_SCALE);
        const y = Math.floor(ch.y / PIXEL_SCALE);
        const w = Math.floor(ch.w / PIXEL_SCALE);
        const h = Math.floor(ch.h / PIXEL_SCALE);

        // Pulsing cyan highlight frame around CH-01 while ripples cancel & crust forms.
        bctx.strokeStyle = '#56f5ec';
        bctx.lineWidth = 1;
        bctx.strokeRect(x - 5, y - 4, w + 10, h + 8);
      }
    }

    /**
     * Pure render pass executing all 6 layers and blitting uniformly onto the viewport.
     */
    function render(scene, timeSec) {
      bctx.imageSmoothingEnabled = false;

      renderBackgroundLayer(scene, timeSec);
      renderEnvironmentLayer(scene, timeSec);
      renderPuzzleLayer(scene, timeSec);
      renderPlayerLayer(scene, timeSec);
      renderParticlesLayer(scene, timeSec);
      renderHudLayer(scene, timeSec);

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
        viewport.renderWidth,
        viewport.renderHeight
      );
      ctx.restore();
    }

    return {
      prepareLevel,
      resize,
      screenToWorld,
      update,
      render,
      getViewport: () => ({ ...viewport })
    };
  }

  namespace.modules.RenderingModule = { createRenderingModule };
})(window.CrucibleGame);
