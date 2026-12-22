(() => {
  "use strict";

  const canvas = document.getElementById("canvas");
  const ctx = canvas.getContext("2d", { alpha: false });

  // HUD & controls
  const loader = document.getElementById("loader");
  const statsText = document.getElementById("statsText");
  const zoomLabel = document.getElementById("zoomLabel");
  const heroAnimateBtn = document.getElementById("heroAnimateBtn");
  const heartsBtn = document.getElementById("heartsBtn");
  const replayBtn = document.getElementById("replayBtn");
  const saveBtn = document.getElementById("saveBtn");
  const hugActions = document.getElementById("hugActions");
  const exportVideoBtn = document.getElementById("exportVideoBtn");
  const exportOverlay = document.getElementById("exportOverlay");
  const exportTitle = document.getElementById("exportTitle");
  const exportPct = document.getElementById("exportPct");
  const exportFill = document.getElementById("exportFill");
  const exportMeta = document.getElementById("exportMeta");
  const exportCancelBtn = document.getElementById("exportCancelBtn");
  const loveNote = document.getElementById("loveNote");
  const loveNoteText = document.getElementById("loveNoteText");
  const hudTl = document.getElementById("hudTl");
  const hudTr = document.getElementById("hudTr");
  const controlDock = document.getElementById("controlDock");
  const hugBackBtn = document.getElementById("hugBackBtn");
  const hoverReadout = document.getElementById("hoverReadout");
  const hrDot = document.getElementById("hrDot");
  const hrNative = document.getElementById("hrNative");
  const hrLang = document.getElementById("hrLang");
  const hrRoman = document.getElementById("hrRoman");

  const createPanel = document.getElementById("createPanel");
  const playPauseBtn = document.getElementById("playPauseBtn");
  const playPauseIcon = document.getElementById("playPauseIcon");
  const playPauseLabel = document.getElementById("playPauseLabel");
  const animTrack = document.getElementById("animTrack");
  const animFill = document.getElementById("animFill");
  const animThumb = document.getElementById("animThumb");
  const createPct = document.getElementById("createPct");
  const createPrompt = document.getElementById("createPrompt");

  const zoomPanel = document.getElementById("zoomPanel");
  const zoomSlider = document.getElementById("zoomSlider");
  const zoomInBtn = document.getElementById("zoomInBtn");
  const zoomOutBtn = document.getElementById("zoomOutBtn");
  const resetZoomBtn = document.getElementById("resetZoomBtn");

  const CODE_FONT_STACK = `"IBM Plex Mono", Consolas, "Cascadia Mono", "Noto Sans Bengali", "Noto Sans Devanagari", "Noto Sans Arabic", "Noto Sans JP", "Noto Sans KR", "Noto Sans SC", "Nirmala UI", "Yu Gothic", "Malgun Gothic", "Microsoft YaHei", monospace`;

  // World & layout constants (100% texts only, optimized for locked 60+ FPS!)
  let WORLD_W = 1403;
  let WORLD_H = 1012;
  const ROW_H = 5.8;       // ~175 dense rows -> ~4,800 crisp phrases
  const FONT_SIZE = 6.3;   // dense bold typography => unmistakably photorealistic from texts alone
  const WORD_GAP = 1.4;
  const MIN_ZOOM = 0.85;
  const MAX_ZOOM = 28.0;
  const START_ZOOM = 20.0;
  const BASE_SCALE = 1.6;  // 2245 x 1619 fast GPU texture!
  const VECTOR_THRESHOLD = 2.4;

  // Verified exact pixel center of her eye (start) & smile (Hey Wifey finale)!
  const EYE_X_NORM = 0.645;
  const EYE_Y_NORM = 0.405;
  const WIFEY_X_NORM = 0.568;
  const WIFEY_Y_NORM = 0.525;

  // Viewport & DPR (capped at 1.5 for rock-solid 60+ FPS on all displays)
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

  let fitScale = 1;
  let zoom = START_ZOOM;
  let targetZoom = START_ZOOM;
  let camX = 0;
  let camY = 0;
  let targetCamX = 0;
  let targetCamY = 0;

  // Creation progress state (0 = Bengali only at her eye, 1 = complete pure-text portrait)
  let creationProgress = 0;
  let targetProgress = 0;
  let isCreated = false;
  let animationStarted = false;
  let autoAnimating = false;
  let autoPaused = false;
  let autoStage = "idle"; // "create" -> "holdPortrait" -> "zoomWifey"
  let autoStageElapsedMs = 0;
  let drawnCount = 0;
  let targetRevealCount = 2;
  let lastFrameTime = performance.now();

  // Romantic celebration hearts & embers (triggered on completion)
  let heartsActive = false;
  const floatingHearts = [];
  const exportHearts = [];
  let wifeyPhrase = null;
  let wifeyHidden = false;

  // Triple-click secret hug animation state
  let clickTimes = [];
  let hugActive = false;
  let hugStartTime = 0;
  let hugExportRevealed = false;
  const hugHearts = [];

  // Mouse & hover state
  let mouseX = -9999;
  let mouseY = -9999;
  let mouseInside = false;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let hoveredPhrase = null;
  let hoverLift = 0;
  let lastLiftTarget = null;

  // DOM change-tracking caches (avoid DOM thrashing inside rAF)
  let lastZoomTxt = "";
  let lastStatsTxt = "";
  let lastHoveredPhrase = null;

  // Offscreen canvases (zero per-frame shadowBlur or blur filters!)
  let photoCanvas = null;
  let photoData = null;
  let origColorData = null;
  let mosaicCanvas = null;   // Pre-baked complete 100%-text portrait
  let revealCanvas = null;   // Incremental progressive reveal buffer (0.3ms drawImage!)
  let revealCtx = null;

  let rows = [];
  let allPhrases = [];       // Row-major layout
  let orderedPhrases = [];   // Sorted radially outward from her eye (0 = Bengali "আমি তোমায় ভালোবাসি")
  let uniqueLangCount = 0;

  function mulberry32(seed) {
    return function () {
      let t = (seed += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function zoomToSlider(z) {
    return clamp((Math.log(z / MIN_ZOOM) / Math.log(MAX_ZOOM / MIN_ZOOM)) * 100, 0, 100);
  }

  function sliderToZoom(val) {
    return MIN_ZOOM * Math.pow(MAX_ZOOM / MIN_ZOOM, clamp(val / 100, 0, 1));
  }

  function loadPortrait() {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = window.PORTRAIT_DATA_URI;
    });
  }

  function preparePhotoCanvas(img) {
    WORLD_W = img.naturalWidth || 1403;
    WORLD_H = img.naturalHeight || 1012;

    camX = targetCamX = WORLD_W * EYE_X_NORM;
    camY = targetCamY = WORLD_H * EYE_Y_NORM;

    photoCanvas = document.createElement("canvas");
    photoCanvas.width = WORLD_W;
    photoCanvas.height = WORLD_H;
    const pCtx = photoCanvas.getContext("2d");
    pCtx.drawImage(img, 0, 0, WORLD_W, WORLD_H);

    const imgData = pCtx.getImageData(0, 0, WORLD_W, WORLD_H);
    const d = imgData.data;
    origColorData = new Uint8ClampedArray(d);

    // Pure monochrome ASCII-art luminance shading (zero color!)
    for (let i = 0; i < d.length; i += 4) {
      const lum0 = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;

      // High-contrast ASCII S-curve so face, eyes, bindi, bracelet & jhumka pop sharply in B&W
      let l = lum0 < 0.5
        ? 0.5 * Math.pow(lum0 * 2, 1.38)
        : 1 - 0.5 * Math.pow((1 - lum0) * 2, 1.22);

      // Keep dark hair & shadows subtly legible as dim ASCII glyphs
      l = 0.06 + clamp(l, 0, 1) * 0.94;
      const v = clamp(Math.round(l * 255), 0, 255);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
    }

    pCtx.putImageData(imgData, 0, 0);
    photoData = d;
  }

  function sampleColor(x, y, w, h) {
    const x0 = clamp(Math.floor(x), 0, WORLD_W - 1);
    const y0 = clamp(Math.floor(y), 0, WORLD_H - 1);
    const x1 = clamp(Math.floor(x + w), x0 + 1, WORLD_W);
    const y1 = clamp(Math.floor(y + h), y0 + 1, WORLD_H);
    const stepX = Math.max(1, Math.floor((x1 - x0) / 3));
    const stepY = Math.max(1, Math.floor((y1 - y0) / 2));

    let gs = 0, cr = 0, cg = 0, cb = 0, n = 0;
    for (let py = y0; py < y1; py += stepY) {
      const off = py * WORLD_W * 4;
      for (let px = x0; px < x1; px += stepX) {
        const i = off + px * 4;
        gs += photoData[i];
        cr += origColorData[i];
        cg += origColorData[i + 1];
        cb += origColorData[i + 2];
        n++;
      }
    }
    if (!n) return { v: 220, hoverColor: "#ff8ab8" };
    const v = Math.round(gs / n);

    // Compute vivid, bright, super-readable hover color from the photo pixel
    let r = cr / (n * 255);
    let g = cg / (n * 255);
    let b = cb / (n * 255);
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC - minC;

    if (sat < 0.08) {
      // Neutral gray/black areas (hair, pupils) get a readable warm rose-gold tint
      return { v, hoverColor: "#ff85b3" };
    }

    // Boost saturation & normalize brightness so even dark saree blue or deep lips read vibrantly
    const avg = (r + g + b) / 3;
    r = clamp(avg + (r - avg) * 1.9, 0, 1);
    g = clamp(avg + (g - avg) * 1.9, 0, 1);
    b = clamp(avg + (b - avg) * 1.9, 0, 1);
    const peak = Math.max(r, g, b, 0.001);
    const gain = 1.0 / peak;
    r = clamp(Math.round((0.28 + 0.72 * r * gain) * 255), 80, 255);
    g = clamp(Math.round((0.28 + 0.72 * g * gain) * 255), 80, 255);
    b = clamp(Math.round((0.28 + 0.72 * b * gain) * 255), 80, 255);
    return { v, hoverColor: `rgb(${r},${g},${b})` };
  }

  function buildLayout() {
    const phrases = window.LOVE_PHRASES || [];
    const rng = mulberry32(20261222);

    const langSet = new Set();
    for (let i = 0; i < phrases.length; i++) langSet.add(phrases[i][1].toLowerCase());
    uniqueLangCount = langSet.size;

    const mc = document.createElement("canvas").getContext("2d");
    mc.direction = "ltr";
    mc.font = `600 ${FONT_SIZE}px ${CODE_FONT_STACK}`;

    const widthCache = new Float32Array(phrases.length);
    for (let i = 0; i < phrases.length; i++) {
      widthCache[i] = Math.max(10, mc.measureText(phrases[i][0]).width);
    }

    let deck = [];
    function nextIdx() {
      if (deck.length === 0) {
        deck = phrases.map((_, i) => i);
        for (let i = deck.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [deck[i], deck[j]] = [deck[j], deck[i]];
        }
      }
      return deck.pop();
    }

    rows = [];
    allPhrases = [];

    const eyeX = WORLD_W * EYE_X_NORM;
    const eyeY = WORLD_H * EYE_Y_NORM;
    const eyeRow = Math.floor(eyeY / ROW_H);
    const bengaliText = "আমি তোমায় ভালোবাসি";
    const bengaliW = mc.measureText(bengaliText).width;

    const wifeyX = WORLD_W * WIFEY_X_NORM;
    const wifeyY = WORLD_H * WIFEY_Y_NORM;
    const wifeyRow = Math.floor(wifeyY / ROW_H);
    const wifeyText = "Hey Wifey";
    const wifeyW = mc.measureText(wifeyText).width;

    const totalRows = Math.ceil(WORLD_H / ROW_H);
    for (let r = 0; r < totalRows; r++) {
      const y = r * ROW_H + ROW_H * 0.5;
      let x = -rng() * 30;
      const rowList = [];
      let placedBengali = false;
      let placedWifey = false;

      while (x < WORLD_W + 20) {
        let idx = nextIdx();
        let text = phrases[idx][0];
        let lang = phrases[idx][1];
        let roman = phrases[idx][2] || "";
        let w = widthCache[idx];
        let isStartBengali = false;
        let isWifey = false;

        // Guarantee Bengali "আমি তোমায় ভালোবাসি" is placed dead-center on her eye as phrase #0!
        if (r === eyeRow && !placedBengali && x + w + 4 >= eyeX - bengaliW * 0.5) {
          placedBengali = true;
          text = bengaliText;
          lang = "Bengali";
          roman = "Ami tomay bhalobashi";
          w = bengaliW;
          x = Math.max(x, eyeX - bengaliW * 0.5);
          isStartBengali = true;
        } else if (r === wifeyRow && !placedWifey && x + w + 4 >= wifeyX - wifeyW * 0.5) {
          // Guarantee "Hey Wifey" is present at her smile from the very beginning!
          placedWifey = true;
          text = wifeyText;
          lang = "English (Special)";
          roman = "Forever yours ♥";
          w = wifeyW;
          x = Math.max(x, wifeyX - wifeyW * 0.5);
          isWifey = true;
        }

        const c = sampleColor(Math.max(0, x), Math.max(0, y - ROW_H * 0.5), w, ROW_H);
        const distEye = Math.hypot((x + w * 0.5 - eyeX) * 0.92, (y - eyeY) * 1.15);

        const v = clamp(c.v + 18, 45, 255);
        const item = {
          text,
          lang,
          roman,
          x,
          y,
          w,
          cx: x + w * 0.5,
          cy: y,
          r: v,
          g: v,
          b: v,
          fillCss: `rgb(${v},${v},${v})`,
          hoverColorCss: isWifey ? "#ff8fb8" : c.hoverColor,
          isStartBengali,
          isWifey,
          distEye: isStartBengali ? -2 : isWifey ? -1 : distEye + (rng() - 0.5) * 26,
          order: 0,
          phase: rng() * Math.PI * 2
        };

        if (isWifey) wifeyPhrase = item;
        rowList.push(item);
        allPhrases.push(item);
        x += w + WORD_GAP + rng() * 0.6;
      }
      rows.push(rowList);
    }

    // Sort radially outward from her eye:
    // order 0 = Bengali "আমি তোমায় ভালোবাসি" (eye)
    // order 1 = "Hey Wifey" (smile - present from the very beginning!)
    orderedPhrases = allPhrases.slice().sort((a, b) => a.distEye - b.distEye);
    for (let i = 0; i < orderedPhrases.length; i++) {
      orderedPhrases[i].order = i;
    }
    if (orderedPhrases[0]) {
      camX = targetCamX = orderedPhrases[0].cx;
      camY = targetCamY = orderedPhrases[0].cy;
    }
  }

  // Bake complete 100%-TEXT mosaic ONCE at startup (ZERO photo backing!)
  function bakePureTextMosaic() {
    const bw = Math.round(WORLD_W * BASE_SCALE);
    const bh = Math.round(WORLD_H * BASE_SCALE);

    mosaicCanvas = document.createElement("canvas");
    mosaicCanvas.width = bw;
    mosaicCanvas.height = bh;
    const g = mosaicCanvas.getContext("2d");

    g.save();
    g.scale(BASE_SCALE, BASE_SCALE);
    g.direction = "ltr";
    g.textBaseline = "middle";
    g.textAlign = "left";
    g.fillStyle = "#ffffff";
    g.font = `600 ${FONT_SIZE}px ${CODE_FONT_STACK}`;

    for (let i = 0; i < allPhrases.length; i++) {
      const p = allPhrases[i];
      g.fillText(p.text, p.x, p.y);
    }
    g.restore();

    // Composite exact photograph colors strictly inside the letters (100% pure text!)
    g.globalCompositeOperation = "source-in";
    g.drawImage(photoCanvas, 0, 0, bw, bh);
    g.globalCompositeOperation = "source-over";

    // Prepare incremental reveal buffer
    revealCanvas = document.createElement("canvas");
    revealCanvas.width = bw;
    revealCanvas.height = bh;
    revealCtx = revealCanvas.getContext("2d");

    // Start with Bengali at eye (0) + Hey Wifey at smile (1) already present from the beginning!
    drawnCount = 0;
    syncRevealBuffer(2);
  }

  // Ultra-fast O(delta) reveal sync: smoothly advances or rewinds revealCanvas without frame spikes
  function syncRevealBuffer(nextCount) {
    nextCount = clamp(nextCount, 1, orderedPhrases.length);
    if (nextCount === drawnCount) return;

    const padX = 1.2;
    const padY = 0.9;

    if (nextCount < drawnCount) {
      // Fast local erase of removed phrases + re-stamp immediate frontier band to keep edges crisp
      for (let i = nextCount; i < drawnCount; i++) {
        const p = orderedPhrases[i];
        const sx = Math.max(0, Math.floor((p.x - padX * 0.4) * BASE_SCALE));
        const sy = Math.max(0, Math.floor((p.y - ROW_H * 0.48) * BASE_SCALE));
        const sw = Math.ceil((p.w + padX * 0.8) * BASE_SCALE);
        const sh = Math.ceil(ROW_H * 0.96 * BASE_SCALE);
        revealCtx.clearRect(sx, sy, sw, sh);
      }
      drawnCount = Math.max(0, nextCount - 90);
    }

    for (let i = drawnCount; i < nextCount; i++) {
      const p = orderedPhrases[i];
      const sx = Math.max(0, Math.floor((p.x - padX) * BASE_SCALE));
      const sy = Math.max(0, Math.floor((p.y - ROW_H * 0.5 - padY) * BASE_SCALE));
      const ex = Math.min(mosaicCanvas.width, Math.ceil((p.x + p.w + padX) * BASE_SCALE));
      const ey = Math.min(mosaicCanvas.height, Math.ceil((p.y + ROW_H * 0.5 + padY) * BASE_SCALE));
      const sw = ex - sx;
      const sh = ey - sy;
      if (sw > 0 && sh > 0) {
        revealCtx.drawImage(mosaicCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
      }
    }

    drawnCount = nextCount;
  }

  function computeFitScale() {
    const padX = Math.max(16, viewW * 0.025);
    const padY = Math.max(84, viewH * 0.08);
    fitScale = Math.min((viewW - padX * 2) / WORLD_W, (viewH - padY * 2) / WORLD_H);
  }

  function resize() {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    canvas.style.width = `${viewW}px`;
    canvas.style.height = `${viewH}px`;

    computeFitScale();
  }

  function worldToScreen(wx, wy) {
    const s = fitScale * zoom;
    return {
      x: viewW * 0.5 + (wx - camX) * s,
      y: viewH * 0.5 + (wy - camY) * s
    };
  }

  function screenToWorld(sx, sy) {
    const s = fitScale * zoom;
    return {
      x: camX + (sx - viewW * 0.5) / s,
      y: camY + (sy - viewH * 0.5) / s
    };
  }

  function clampCamera(tx, ty, tz) {
    const s = fitScale * tz;
    const hw = (viewW * 0.5) / s;
    const hh = (viewH * 0.5) / s;
    const mx = WORLD_W * 0.14;
    const my = WORLD_H * 0.14;
    tx = hw * 2 >= WORLD_W + mx * 2 ? WORLD_W * 0.5 : clamp(tx, hw - mx, WORLD_W - hw + mx);
    ty = hh * 2 >= WORLD_H + my * 2 ? WORLD_H * 0.5 : clamp(ty, hh - my, WORLD_H - hh + my);
    return { x: tx, y: ty };
  }

  function zoomAtScreenPoint(newZoom, sx, sy) {
    newZoom = clamp(newZoom, MIN_ZOOM, MAX_ZOOM);
    const sOld = fitScale * targetZoom;
    const sNew = fitScale * newZoom;
    const wx = targetCamX + (sx - viewW * 0.5) / sOld;
    const wy = targetCamY + (sy - viewH * 0.5) / sOld;
    const c = clampCamera(wx - (sx - viewW * 0.5) / sNew, wy - (sy - viewH * 0.5) / sNew, newZoom);
    targetZoom = newZoom;
    targetCamX = c.x;
    targetCamY = c.y;
    zoomSlider.value = zoomToSlider(targetZoom).toFixed(1);
  }

  function hitTestPhrase(sx, sy) {
    if (!mouseInside || !rows.length) return null;
    const w = screenToWorld(sx, sy);
    if (w.x < -10 || w.x > WORLD_W + 10 || w.y < 0 || w.y > WORLD_H) return null;
    const rIdx = Math.floor(w.y / ROW_H);
    if (rIdx < 0 || rIdx >= rows.length) return null;
    const list = rows[rIdx];
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p.order >= targetRevealCount) continue;
      if (w.x >= p.x - 1.5 && w.x <= p.x + p.w + 1.5) return p;
    }
    return null;
  }

  function computeCameraForProgress(p) {
    const rev = p <= 0.001
      ? 2
      : Math.max(2, Math.round(2 + Math.pow(p, 1.45) * (orderedPhrases.length - 2)));
    const z = Math.pow(START_ZOOM, Math.pow(1 - p, 1.8));
    const tCenter = clamp(p * 1.35, 0, 1);
    const easeCenter = tCenter * tCenter * (3 - 2 * tCenter);
    const startX = orderedPhrases[0] ? orderedPhrases[0].cx : WORLD_W * EYE_X_NORM;
    const startY = orderedPhrases[0] ? orderedPhrases[0].cy : WORLD_H * EYE_Y_NORM;
    return {
      rev,
      z,
      cx: lerp(startX, WORLD_W * 0.5, easeCenter),
      cy: lerp(startY, WORLD_H * 0.5, easeCenter)
    };
  }

  // Trigger romantic floating hearts + warm love note on completion
  function triggerRomanticCelebration(message) {
    heartsActive = true;
    heartsBtn.classList.remove("hidden");
    heartsBtn.classList.add("active");
    loveNote.classList.remove("is-hint");
    if (message) loveNoteText.textContent = message;
    loveNote.classList.remove("hidden");
    for (let i = 0; i < 18; i++) {
      spawnRomanticHeart(floatingHearts, viewW, viewH, true);
    }
  }

  function finishWifeyLoadingHint() {
    if (!loveNote.classList.contains("is-hint")) return;
    loveNote.classList.remove("is-hint");
    loveNoteText.textContent = "Every language in the world, all for you — Hey Wifey ♥";
  }

  function spawnRomanticHeart(pool, w, h, initialSpread = false) {
    if (pool.length > 36) return;
    const colors = ["#ff8fb8", "#ffd49e", "#ffb3d1", "#ffe6ef"];
    pool.push({
      x: Math.random() * w,
      y: initialSpread ? h * (0.25 + Math.random() * 0.72) : h + 16 + Math.random() * 40,
      vy: 28 + Math.random() * 42,
      vx: (Math.random() - 0.5) * 16,
      size: 6 + Math.random() * 9,
      rot: (Math.random() - 0.5) * 0.45,
      alpha: 0.32 + Math.random() * 0.45,
      color: colors[Math.floor(Math.random() * colors.length)],
      swayPhase: Math.random() * Math.PI * 2,
      isSpark: Math.random() < 0.32
    });
  }

  function drawHeartShape(c, x, y, s, rot) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.beginPath();
    c.moveTo(0, s * 0.32);
    c.bezierCurveTo(-s * 0.55, -s * 0.28, -s * 1.15, s * 0.3, 0, s * 1.05);
    c.bezierCurveTo(s * 1.15, s * 0.3, s * 0.55, -s * 0.28, 0, s * 0.32);
    c.closePath();
    c.fill();
    c.restore();
  }

  function renderHeartsLayer(targetCtx, pool, w, h, outDpr, dt, time, active) {
    if (active && pool.length < 24 && Math.random() < dt * 4.5) {
      spawnRomanticHeart(pool, w, h, false);
    }
    if (pool.length === 0) return;

    targetCtx.save();
    targetCtx.setTransform(outDpr, 0, 0, outDpr, 0, 0);
    for (let i = pool.length - 1; i >= 0; i--) {
      const p = pool[i];
      p.y -= p.vy * dt;
      p.x += (p.vx + Math.sin(time * 0.0018 + p.swayPhase) * 14) * dt;
      if (p.y < -30) {
        pool.splice(i, 1);
        continue;
      }
      const edgeFade = clamp(p.y / (h * 0.22), 0, 1) * clamp((h - p.y) / 60, 0.2, 1);
      targetCtx.globalAlpha = p.alpha * edgeFade;
      targetCtx.fillStyle = p.color;
      if (p.isSpark) {
        targetCtx.beginPath();
        targetCtx.arc(p.x, p.y, p.size * 0.22, 0, Math.PI * 2);
        targetCtx.fill();
      } else {
        drawHeartShape(targetCtx, p.x, p.y, p.size, p.rot + Math.sin(time * 0.002 + p.swayPhase) * 0.14);
      }
    }
    targetCtx.restore();
  }

  // Animated couple (man + woman) walking toward each other and hugging on a pure black screen
  function updatePlayPauseUI() {
    playPauseIcon.textContent = autoPaused ? "▶" : "⏸";
    playPauseLabel.textContent = autoPaused ? "Play" : "Pause";
    playPauseBtn.classList.toggle("paused", autoPaused);
  }

  function renderCoupleHugScene(targetCtx, w, h, outDpr, dt, elapsed, time, heartsPool = hugHearts) {
    const fadeIn = clamp((elapsed - 0.35) / 0.85, 0, 1);
    if (fadeIn <= 0.01) return;

    const u = clamp(Math.min(w, h) * 0.0022, 0.9, 1.95);
    const centerX = w * 0.5;
    const groundY = h * 0.67;

    // 0.35s..3.35s: Walk toward each other
    const walkRaw = clamp((elapsed - 0.35) / 3.0, 0, 1);
    const walkEase = walkRaw < 0.5 ? 2 * walkRaw * walkRaw : 1 - Math.pow(-2 * walkRaw + 2, 2) / 2;

    // 3.15s..4.35s: Transition smoothly into warm embrace
    const hugRaw = clamp((elapsed - 3.15) / 1.15, 0, 1);
    const hugEase = hugRaw < 0.5 ? 2 * hugRaw * hugRaw : 1 - Math.pow(-2 * hugRaw + 2, 2) / 2;

    const startOffset = Math.min(w * 0.32, 240 * u);
    const meetOffset = lerp(22 * u, 13.5 * u, hugEase);
    const manX = centerX - lerp(startOffset, meetOffset, walkEase);
    const womanX = centerX + lerp(startOffset, meetOffset, walkEase);

    // Natural stride fades gently to zero as they stop to hug
    const walkAmp = Math.sin(walkRaw * Math.PI) * (1 - hugEase);
    const stride = Math.sin(elapsed * 5.6) * walkAmp;
    const manBob = Math.abs(Math.sin(elapsed * 5.6)) * 3.5 * u * walkAmp;
    const womanBob = Math.abs(Math.cos(elapsed * 5.6)) * 3.2 * u * walkAmp;
    const hugSway = hugEase * Math.sin(elapsed * 1.5) * 0.014;

    targetCtx.save();
    targetCtx.setTransform(outDpr, 0, 0, outDpr, 0, 0);
    targetCtx.globalAlpha = fadeIn;

    // Soft moonlight floor reflection glow
    targetCtx.save();
    targetCtx.translate(centerX, groundY + 4 * u);
    targetCtx.scale(1.8, 0.32);
    const floorGrad = targetCtx.createRadialGradient(0, 0, 4, 0, 0, 130 * u);
    floorGrad.addColorStop(0, `rgba(255, 165, 200, ${0.14 + 0.14 * hugEase})`);
    floorGrad.addColorStop(0.55, "rgba(255, 225, 210, 0.06)");
    floorGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    targetCtx.fillStyle = floorGrad;
    targetCtx.beginPath();
    targetCtx.arc(0, 0, 130 * u, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.restore();

    function drawLeg(hipX, hipY, stepPhase, len, thick, color) {
      const thighA = stepPhase * 0.42;
      const kneeX = hipX + Math.sin(thighA) * (len * 0.52);
      const kneeY = hipY + Math.cos(thighA) * (len * 0.52);
      const shinA = thighA - Math.max(0, -stepPhase) * 0.38;
      const footX = kneeX + Math.sin(shinA) * (len * 0.48);
      const footY = kneeY + Math.cos(shinA) * (len * 0.48);
      targetCtx.strokeStyle = color;
      targetCtx.lineCap = "round";
      targetCtx.lineJoin = "round";
      targetCtx.lineWidth = thick;
      targetCtx.beginPath();
      targetCtx.moveTo(hipX, hipY);
      targetCtx.lineTo(kneeX, kneeY);
      targetCtx.lineTo(footX, footY);
      targetCtx.stroke();
    }

    // --- 1. WOMAN (Right -> Center, warm rose-pearl silhouette) ---
    {
      const wx = womanX;
      const wy = groundY - womanBob;
      const lean = -0.075 * hugEase + hugSway;
      const wColor = "#ffe3ee";
      const wRim = "#ff9ec4";

      targetCtx.save();
      targetCtx.translate(wx, wy);
      targetCtx.rotate(lean);

      drawLeg(-2.5 * u, -52 * u, -stride, 52 * u, 6.2 * u, "#e8c4d4");
      drawLeg(2.5 * u, -52 * u, stride, 52 * u, 6.4 * u, wColor);

      targetCtx.strokeStyle = "#e8c4d4";
      targetCtx.lineWidth = 4.6 * u;
      targetCtx.lineCap = "round";
      targetCtx.beginPath();
      targetCtx.moveTo(-2 * u, -104 * u);
      if (hugEase > 0.1) {
        targetCtx.quadraticCurveTo(
          lerp(6 * u, -10 * u, hugEase),
          lerp(-84 * u, -112 * u, hugEase),
          lerp(8 * u, -18 * u, hugEase),
          lerp(-68 * u, -118 * u, hugEase)
        );
      } else {
        targetCtx.lineTo(-stride * 18 * u, -68 * u);
      }
      targetCtx.stroke();

      const hairSway = (1 - hugEase) * (8 * u + Math.sin(elapsed * 4.5) * 4 * u);
      targetCtx.fillStyle = "#ffc7de";
      targetCtx.beginPath();
      targetCtx.moveTo(4 * u, -135 * u);
      targetCtx.quadraticCurveTo(18 * u + hairSway, -118 * u, 16 * u + hairSway * 1.4, -84 * u);
      targetCtx.quadraticCurveTo(9 * u + hairSway * 0.5, -88 * u, 2 * u, -106 * u);
      targetCtx.closePath();
      targetCtx.fill();

      const hemSway = stride * 5 * u;
      targetCtx.fillStyle = wColor;
      targetCtx.beginPath();
      targetCtx.moveTo(-6 * u, -108 * u);
      targetCtx.quadraticCurveTo(-8 * u, -88 * u, -5.5 * u, -78 * u);
      targetCtx.quadraticCurveTo(-15 * u + hemSway * 0.5, -44 * u, -20 * u + hemSway, -12 * u);
      targetCtx.quadraticCurveTo(0, -8 * u, 20 * u + hemSway, -12 * u);
      targetCtx.quadraticCurveTo(13 * u + hemSway * 0.5, -44 * u, 5.5 * u, -78 * u);
      targetCtx.quadraticCurveTo(8 * u, -90 * u, 6 * u, -108 * u);
      targetCtx.closePath();
      targetCtx.fill();

      targetCtx.strokeStyle = wRim;
      targetCtx.lineWidth = 1.1 * u;
      targetCtx.stroke();

      targetCtx.fillStyle = wColor;
      targetCtx.fillRect(-2.6 * u, -115 * u, 5.2 * u, 10 * u);

      targetCtx.save();
      targetCtx.translate(-1 * u, -124 * u);
      targetCtx.rotate(-0.15 * hugEase);
      targetCtx.fillStyle = wColor;
      targetCtx.beginPath();
      targetCtx.arc(0, 0, 11.2 * u, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.fillStyle = "#ff5c93";
      targetCtx.beginPath();
      targetCtx.arc(-8.2 * u, -2.5 * u, 1.3 * u, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.restore();

      targetCtx.restore();
    }

    // --- 2. MAN (Left -> Center, warm ivory-champagne silhouette) ---
    {
      const mx = manX;
      const my = groundY - manBob;
      const lean = 0.065 * hugEase + hugSway;
      const mColor = "#f4efe9";

      targetCtx.save();
      targetCtx.translate(mx, my);
      targetCtx.rotate(lean);

      drawLeg(-3 * u, -62 * u, -stride, 62 * u, 7.2 * u, "#cfc8c0");
      drawLeg(3 * u, -62 * u, stride, 62 * u, 7.6 * u, mColor);

      targetCtx.fillStyle = mColor;
      targetCtx.beginPath();
      targetCtx.moveTo(-11 * u, -112 * u);
      targetCtx.quadraticCurveTo(-11 * u, -120 * u, 0, -120 * u);
      targetCtx.quadraticCurveTo(11 * u, -120 * u, 11 * u, -112 * u);
      targetCtx.lineTo(8.5 * u, -60 * u);
      targetCtx.lineTo(-8.5 * u, -60 * u);
      targetCtx.closePath();
      targetCtx.fill();

      targetCtx.fillRect(-3.2 * u, -126 * u, 6.4 * u, 10 * u);

      targetCtx.save();
      targetCtx.translate(1.5 * u, -135 * u);
      targetCtx.rotate(0.14 * hugEase);
      targetCtx.fillStyle = mColor;
      targetCtx.beginPath();
      targetCtx.arc(0, 0, 12.2 * u, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.fillStyle = "#dfd7cf";
      targetCtx.beginPath();
      targetCtx.arc(-1.5 * u, -3.5 * u, 11.4 * u, Math.PI * 0.92, Math.PI * 2.05);
      targetCtx.fill();
      targetCtx.restore();

      targetCtx.strokeStyle = mColor;
      targetCtx.lineWidth = 5.6 * u;
      targetCtx.lineCap = "round";
      targetCtx.beginPath();
      targetCtx.moveTo(4 * u, -112 * u);
      if (hugEase > 0.05) {
        targetCtx.quadraticCurveTo(
          lerp(-2 * u, 12 * u, hugEase),
          lerp(-88 * u, -94 * u, hugEase),
          lerp(-stride * 20 * u, 21 * u, hugEase),
          lerp(-70 * u, -90 * u, hugEase)
        );
      } else {
        targetCtx.lineTo(stride * 20 * u, -72 * u);
      }
      targetCtx.stroke();

      targetCtx.restore();
    }

    // --- 3. WOMAN'S FOREGROUND ARM WRAPPING GENTLY AROUND HIS SHOULDER/NECK ---
    if (hugEase > 0.12) {
      targetCtx.save();
      targetCtx.translate(womanX, groundY - womanBob);
      targetCtx.rotate(-0.075 * hugEase + hugSway);
      targetCtx.strokeStyle = "#ffe3ee";
      targetCtx.lineWidth = 4.6 * u;
      targetCtx.lineCap = "round";
      targetCtx.globalAlpha = fadeIn * clamp((hugEase - 0.1) * 1.4, 0, 1);
      targetCtx.beginPath();
      targetCtx.moveTo(-2 * u, -104 * u);
      targetCtx.quadraticCurveTo(-11 * u, -112 * u, -18 * u, -118 * u);
      targetCtx.stroke();
      targetCtx.restore();
    }

    // --- 4. GLOWING HEARTBEAT & FLOATING HEARTS ONCE EMBRACED ---
    if (hugEase > 0.45) {
      if (heartsPool.length === 0) {
        for (let i = 0; i < 16; i++) spawnRomanticHeart(heartsPool, w, h, true);
      }
      const heartPop = clamp((hugEase - 0.45) / 0.55, 0, 1);
      const pulse = 1 + Math.sin(elapsed * 4.2) * 0.09;
      const hx = centerX;
      const hy = groundY - 166 * u;

      const glowR = 46 * u * heartPop * pulse;
      const hg = targetCtx.createRadialGradient(hx, hy + 6 * u, 0, hx, hy + 6 * u, glowR);
      hg.addColorStop(0, `rgba(255, 130, 178, ${0.42 * heartPop})`);
      hg.addColorStop(0.55, `rgba(255, 180, 205, ${0.15 * heartPop})`);
      hg.addColorStop(1, "rgba(0, 0, 0, 0)");
      targetCtx.fillStyle = hg;
      targetCtx.beginPath();
      targetCtx.arc(hx, hy + 6 * u, glowR, 0, Math.PI * 2);
      targetCtx.fill();

      targetCtx.globalAlpha = fadeIn * heartPop;
      targetCtx.fillStyle = "#ff8fb8";
      drawHeartShape(targetCtx, hx, hy - 8 * u, 16 * u * heartPop * pulse, 0);

      renderHeartsLayer(targetCtx, heartsPool, w, h, outDpr, dt, time, true);

      const textAlpha = clamp((elapsed - 4.3) / 1.0, 0, 1);
      if (textAlpha > 0.01) {
        targetCtx.globalAlpha = fadeIn * textAlpha * 0.92;
        targetCtx.fillStyle = "#ffdbe9";
        targetCtx.font = `italic 500 ${Math.round(clamp(16 * u, 15, 24))}px "Playfair Display", Georgia, serif`;
        targetCtx.textAlign = "center";
        targetCtx.textBaseline = "middle";
        targetCtx.fillText("Always & forever ♥", centerX, groundY + 42 * u);
      }
    }

    targetCtx.restore();
  }

  // Apply creation progress (0..1): gradually writes phrases from Bengali eye outward while zooming out!
  function setCreationProgress(p) {
    targetProgress = clamp(p, 0, 1);
    const pct = Math.round(targetProgress * 100);
    createPct.textContent = `${pct}%`;
    animFill.style.width = `${pct}%`;
    animThumb.style.left = `${pct}%`;
    animTrack.setAttribute("aria-valuenow", String(pct));

    const state = computeCameraForProgress(targetProgress);
    targetRevealCount = state.rev;
    targetZoom = state.z;
    targetCamX = state.cx;
    targetCamY = state.cy;

    if (targetProgress >= 0.998 && !isCreated) {
      isCreated = true;
      createPrompt.innerHTML = `Portrait created with <em>“I Love You”</em> in ${uniqueLangCount} languages!`;
      replayBtn.classList.remove("hidden");
    } else if (targetProgress < 0.995 && isCreated) {
      isCreated = false;
      createPrompt.innerHTML = `Writing <em>“I Love You”</em> across the world…`;
      zoomPanel.classList.add("hidden");
      createPanel.classList.remove("hidden");
      loveNote.classList.remove("is-hint");
      loveNote.classList.add("hidden");
    }
  }

  // Shared vector renderer usable on both live viewport and 1080p offscreen video exporter
  function renderVectorScene(targetCtx, outW, outH, outDpr, cx, cy, zScale, revealLimit, alpha, activeHover, liftAmt, highlightWifey = false, suppressWifey = false) {
    if (alpha <= 0.01) return;

    const minWX = cx - (outW * 0.5) / zScale - 40;
    const maxWX = cx + (outW * 0.5) / zScale + 40;
    const minWY = cy - (outH * 0.5) / zScale - ROW_H * 2;
    const maxWY = cy + (outH * 0.5) / zScale + ROW_H * 2;

    const startRow = clamp(Math.floor(minWY / ROW_H), 0, rows.length - 1);
    const endRow = clamp(Math.ceil(maxWY / ROW_H), 0, rows.length - 1);

    targetCtx.save();
    targetCtx.setTransform(outDpr, 0, 0, outDpr, 0, 0);
    targetCtx.globalAlpha = alpha;
    targetCtx.translate(outW * 0.5 - cx * zScale, outH * 0.5 - cy * zScale);
    targetCtx.scale(zScale, zScale);
    targetCtx.direction = "ltr";
    targetCtx.textBaseline = "middle";
    targetCtx.textAlign = "left";
    targetCtx.font = `600 ${FONT_SIZE}px ${CODE_FONT_STACK}`;

    const liftOffsetW = (-8.5 / zScale) * liftAmt;

    for (let r = startRow; r <= endRow; r++) {
      const list = rows[r];
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (p.x + p.w < minWX) continue;
        if (p.x > maxWX) break;
        if (p.order >= revealLimit) continue;
        if (p.isWifey && (wifeyHidden || suppressWifey)) continue;
        if (p === activeHover) continue;

        // Soft graceful fade-in for the newest frontier words instead of abrupt pop
        const frontierDist = revealLimit - 1 - p.order;
        const wordAlpha = frontierDist < 18 && revealLimit > 3 ? clamp((frontierDist + 1) / 18, 0.1, 1) : 1;
        if (wordAlpha < 0.99) targetCtx.globalAlpha = alpha * wordAlpha;
        else if (targetCtx.globalAlpha !== alpha) targetCtx.globalAlpha = alpha;

        // Highlight "Hey Wifey" ONLY at the end / when explicitly allowed (never while zooming out!)
        if (p.isWifey && highlightWifey && zScale > 2.6) {
          targetCtx.fillStyle = "#ff9ec4";
        } else if (p.isStartBengali && (zScale > 2.6 || revealLimit < 150)) {
          targetCtx.fillStyle = "#f5f5f5";
        } else {
          targetCtx.fillStyle = p.fillCss;
        }
        targetCtx.fillText(p.text, p.x, p.y);
      }
    }
    targetCtx.globalAlpha = alpha;

    if (activeHover && !isDragging && activeHover.order < revealLimit && !(activeHover.isWifey && wifeyHidden)) {
      const p = activeHover;
      if (p.x + p.w >= minWX && p.x <= maxWX) {
        const yLifted = p.y + liftOffsetW;
        targetCtx.lineJoin = "round";
        targetCtx.lineWidth = 3.2 / zScale;
        targetCtx.strokeStyle = "rgba(0,0,0,0.9)";
        targetCtx.strokeText(p.text, p.x, yLifted);
        targetCtx.fillStyle = p.hoverColorCss;
        targetCtx.fillText(p.text, p.x, yLifted);
      }
    }

    targetCtx.restore();
  }

  function renderVectorView(scale, alpha) {
    renderVectorScene(ctx, viewW, viewH, dpr, camX, camY, scale, targetRevealCount, alpha, hoveredPhrase, hoverLift);
  }

  // Lift ONLY the single hovered phrase directly under the mouse pointer when zoomed OUT
  // Scaled up cleanly with a crisp dark backing so the colored text is immediately readable!
  function renderHoveredWordLift(scale, mosaicAlpha) {
    if (!hoveredPhrase || isDragging || mosaicAlpha < 0.15) return;

    const p = hoveredPhrase;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = mosaicAlpha;

    // Mask only this single phrase's original slot in world space
    const spSlot = worldToScreen(p.x, p.y - ROW_H * 0.5);
    ctx.fillStyle = "#000000";
    ctx.fillRect(spSlot.x - 1, spSlot.y - 1, p.w * scale + 2, ROW_H * scale + 2);

    // Draw the single lifted phrase in screen space at a readable size in vivid color
    const spCenter = worldToScreen(p.cx, p.cy);
    const readablePx = Math.max(16, FONT_SIZE * scale * 1.35);
    const liftScreenY = spCenter.y - 12 * hoverLift;

    ctx.direction = "ltr";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.font = `700 ${readablePx}px ${CODE_FONT_STACK}`;

    const tw = ctx.measureText(p.text).width;
    const padX = 8;
    const padY = 4;
    const bx = clamp(spCenter.x, tw * 0.5 + padX + 8, viewW - tw * 0.5 - padX - 8);
    const by = clamp(liftScreenY, readablePx * 0.5 + padY + 8, viewH - readablePx * 0.5 - padY - 8);

    ctx.fillStyle = "rgba(0, 0, 0, 0.88)";
    ctx.beginPath();
    ctx.roundRect(bx - tw * 0.5 - padX, by - readablePx * 0.5 - padY, tw + padX * 2, readablePx + padY * 2, 6);
    ctx.fill();

    ctx.fillStyle = p.hoverColorCss;
    ctx.fillText(p.text, bx, by + 0.5);

    ctx.restore();
  }

  function renderFrame(time) {
    const dt = clamp((time - lastFrameTime) / 1000, 0.001, 0.05);
    lastFrameTime = time;

    // Frame-rate independent smooth, snappy auto-animation with Pause / Play support:
    // "create" -> "holdPortrait" -> "zoomWifey" ending on "Hey Wifey"!
    if (autoAnimating && !autoPaused) {
      autoStageElapsedMs += dt * 1000;
      if (autoStage === "create") {
        if (autoStageElapsedMs >= 350) {
          const rate = 0.048 + 0.068 * targetProgress;
          const nextP = targetProgress + dt * rate;
          if (nextP >= 1) {
            setCreationProgress(1);
            autoStage = "holdPortrait";
            autoStageElapsedMs = 0;
            triggerRomanticCelebration("Every word in the world… till the portrait became you ♥");
          } else {
            setCreationProgress(nextP);
          }
        }
      } else if (autoStage === "holdPortrait") {
        if (autoStageElapsedMs >= 1300) {
          autoStage = "zoomWifey";
          autoStageElapsedMs = 0;
          createPrompt.innerHTML = `Finding <em>“Hey Wifey”</em>…`;
          loveNote.classList.add("is-hint");
          loveNoteText.textContent = "psst… a secret sleeps beneath three gentle taps on Hey Wifey…";
        }
      } else if (autoStage === "zoomWifey") {
        const dur = 2900;
        const k = clamp(autoStageElapsedMs / dur, 0, 1);
        const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        const wx = wifeyPhrase ? wifeyPhrase.cx : WORLD_W * WIFEY_X_NORM;
        const wy = wifeyPhrase ? wifeyPhrase.cy : WORLD_H * WIFEY_Y_NORM;
        targetZoom = Math.exp(lerp(Math.log(1.0), Math.log(20.0), ease));
        targetCamX = lerp(WORLD_W * 0.5, wx, ease);
        targetCamY = lerp(WORLD_H * 0.5, wy, ease);
        zoomSlider.value = zoomToSlider(targetZoom).toFixed(1);
        if (k >= 1) {
          autoAnimating = false;
          autoPaused = false;
          autoStage = "idle";
          createPanel.classList.add("hidden");
          zoomPanel.classList.remove("hidden");
          finishWifeyLoadingHint();
        }
      }
    }

    // Frame-rate independent exponential smoothing keeps progress + zoom 100% in sync!
    if (!autoPaused) {
      const progEase = 1 - Math.exp(-dt * 12);
      creationProgress = lerp(creationProgress, targetProgress, progEase);
      if (Math.abs(creationProgress - targetProgress) < 0.0002) creationProgress = targetProgress;
    }

    let activeRevealCount = targetRevealCount;
    if (!isCreated || autoStage === "create" || Math.abs(creationProgress - targetProgress) > 0.001) {
      const smoothState = computeCameraForProgress(creationProgress);
      activeRevealCount = smoothState.rev;
      zoom = smoothState.z;
      camX = smoothState.cx;
      camY = smoothState.cy;
    } else if (!autoPaused) {
      const camEase = 1 - Math.exp(-dt * 13);
      zoom = Math.exp(lerp(Math.log(zoom), Math.log(targetZoom), camEase));
      camX = lerp(camX, targetCamX, camEase);
      camY = lerp(camY, targetCamY, camEase);
      if (Math.abs(zoom - targetZoom) < 0.002) zoom = targetZoom;
    }

    syncRevealBuffer(activeRevealCount);

    const scale = fitScale * zoom;
    const tl = worldToScreen(0, 0);
    const pw = WORLD_W * scale;
    const ph = WORLD_H * scale;

    // Determine single phrase under mouse pointer and smooth lift interpolation
    hoveredPhrase = !isDragging ? hitTestPhrase(mouseX, mouseY) : null;
    if (hoveredPhrase !== lastLiftTarget) {
      lastLiftTarget = hoveredPhrase;
      hoverLift = 0;
    }
    hoverLift = lerp(hoverLift, hoveredPhrase ? 1 : 0, 1 - Math.exp(-dt * 18));

    // 1. Solid pure #000000 canvas
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // If triple-click secret hug animation is active, fade out portrait & play couple embrace!
    if (hugActive) {
      const hugElapsed = (time - hugStartTime) / 1000;
      const portraitFade = clamp(1 - hugElapsed / 0.75, 0, 1);

      if (portraitFade > 0.01) {
        const vectorAlphaP = clamp((zoom - 2.2) / 0.65, 0, 1) * portraitFade;
        const mosaicAlphaP = (1 - clamp((zoom - 2.2) / 0.65, 0, 1)) * portraitFade;
        if (mosaicAlphaP > 0.01) {
          ctx.save();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.globalAlpha = mosaicAlphaP;
          ctx.drawImage(revealCanvas, tl.x, tl.y, pw, ph);
          ctx.restore();
        }
        if (vectorAlphaP > 0.01) {
          renderVectorScene(ctx, viewW, viewH, dpr, camX, camY, scale, activeRevealCount, vectorAlphaP, null, 0, false);
        }
      }

      renderCoupleHugScene(ctx, viewW, viewH, dpr, dt, hugElapsed, time);

      // Reveal the 1080p video export button ONLY after the hug animation completes
      if (!hugExportRevealed && hugElapsed >= 5.3) {
        hugExportRevealed = true;
        exportVideoBtn.classList.remove("hidden");
      }

      requestAnimationFrame(renderFrame);
      return;
    }

    // 2. Smooth tight crossfade between pre-baked pixel-accurate text mosaic & live crisp vector text
    const vectorAlpha = clamp((zoom - 2.2) / 0.65, 0, 1);
    const mosaicAlpha = 1 - vectorAlpha;

    if (mosaicAlpha > 0.01) {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = mosaicAlpha;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "medium";
      ctx.drawImage(revealCanvas, tl.x, tl.y, pw, ph);
      ctx.restore();

      renderHoveredWordLift(scale, mosaicAlpha);
    }

    if (vectorAlpha > 0.01) {
      // Only highlight "Hey Wifey" at the end (zoomWifey / after creation, never while zooming out!)
      const allowWifeyHighlight = !wifeyHidden && isCreated && autoStage !== "create";
      renderVectorScene(ctx, viewW, viewH, dpr, camX, camY, scale, activeRevealCount, vectorAlpha, hoveredPhrase, hoverLift, allowWifeyHighlight);
    }

    // Romantic celebration floating hearts & embers after completion
    renderHeartsLayer(ctx, floatingHearts, viewW, viewH, dpr, dt, time, heartsActive);

    // 3. Lightweight DOM HUD updates (only when changed!)
    const zTxt = `zoom ${zoom.toFixed(1)}×`;
    if (zTxt !== lastZoomTxt) {
      lastZoomTxt = zTxt;
      zoomLabel.textContent = zTxt;
    }

    const sTxt = `${drawnCount.toLocaleString()} / ${orderedPhrases.length.toLocaleString()} phrases · ${uniqueLangCount} languages`;
    if (sTxt !== lastStatsTxt) {
      lastStatsTxt = sTxt;
      statsText.textContent = sTxt;
    }

    if (hoveredPhrase !== lastHoveredPhrase) {
      lastHoveredPhrase = hoveredPhrase;
      if (hoveredPhrase && !isDragging) {
        hrDot.style.background = hoveredPhrase.hoverColorCss;
        hrNative.textContent = hoveredPhrase.text;
        hrNative.style.color = hoveredPhrase.hoverColorCss;
        hrLang.textContent = hoveredPhrase.lang;
        hrRoman.textContent = hoveredPhrase.roman ? `(${hoveredPhrase.roman})` : "";
        hoverReadout.classList.remove("hidden");
      } else {
        hoverReadout.classList.add("hidden");
      }
    }

    requestAnimationFrame(renderFrame);
  }

  function bindEvents() {
    window.addEventListener("resize", () => {
      resize();
      const c = clampCamera(targetCamX, targetCamY, targetZoom);
      targetCamX = c.x;
      targetCamY = c.y;
    });

    // Post-creation zoom only (manual creation sliding removed)
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (hugActive || !isCreated || autoAnimating) return;
      const factor = Math.exp(-e.deltaY * 0.002);
      zoomAtScreenPoint(targetZoom * factor, e.clientX, e.clientY);
    }, { passive: false });

    canvas.addEventListener("pointermove", (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      mouseInside = true;

      if (isDragging && isCreated) {
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        const s = fitScale * targetZoom;
        const c = clampCamera(targetCamX - dx / s, targetCamY - dy / s, targetZoom);
        targetCamX = c.x;
        targetCamY = c.y;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
      }
    });

    // Secret triple-click hug scene trigger & control
    function startHugScene() {
      hugActive = true;
      hugStartTime = performance.now();
      hugExportRevealed = false;
      wifeyHidden = true;
      autoAnimating = false;
      autoPaused = false;
      autoStage = "idle";
      hugHearts.length = 0;

      // Also erase "Hey Wifey" cleanly from revealCanvas so it disappears completely
      if (wifeyPhrase) {
        const sx = Math.max(0, Math.floor((wifeyPhrase.x - 1.5) * BASE_SCALE));
        const sy = Math.max(0, Math.floor((wifeyPhrase.y - ROW_H * 0.5) * BASE_SCALE));
        const sw = Math.ceil((wifeyPhrase.w + 3) * BASE_SCALE);
        const sh = Math.ceil(ROW_H * BASE_SCALE);
        revealCtx.clearRect(sx, sy, sw, sh);
      }

      hudTl.classList.add("hidden");
      hudTr.classList.add("hidden");
      heroAnimateBtn.classList.add("hidden");
      controlDock.classList.add("hidden");
      hoverReadout.classList.add("hidden");
      loveNote.classList.remove("is-hint");
      loveNote.classList.add("hidden");
      exportVideoBtn.classList.add("hidden");
      hugActions.classList.remove("hidden");
    }

    function stopHugScene() {
      hugActive = false;
      hugExportRevealed = false;
      wifeyHidden = false;
      // Restore "Hey Wifey" onto revealCanvas if already revealed
      if (wifeyPhrase && wifeyPhrase.order < drawnCount) {
        const sx = Math.max(0, Math.floor((wifeyPhrase.x - 1.2) * BASE_SCALE));
        const sy = Math.max(0, Math.floor((wifeyPhrase.y - ROW_H * 0.5 - 0.9) * BASE_SCALE));
        const sw = Math.ceil((wifeyPhrase.w + 2.4) * BASE_SCALE);
        const sh = Math.ceil((ROW_H + 1.8) * BASE_SCALE);
        revealCtx.drawImage(mosaicCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
      }
      hudTl.classList.remove("hidden");
      hudTr.classList.remove("hidden");
      if (animationStarted) controlDock.classList.remove("hidden");
      exportVideoBtn.classList.add("hidden");
      hugActions.classList.add("hidden");
    }

    hugBackBtn.addEventListener("click", stopHugScene);
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && hugActive) stopHugScene();
    });

    canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      if (hugActive) return;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      if (!isCreated) return;
      isDragging = true;
      canvas.classList.add("panning");
      canvas.setPointerCapture(e.pointerId);
    });

    function isClickOnWifey(sx, sy) {
      if (!wifeyPhrase || wifeyHidden || wifeyPhrase.order >= drawnCount) return false;
      const scale = fitScale * zoom;
      const sp = worldToScreen(wifeyPhrase.cx, wifeyPhrase.cy);
      const halfW = Math.max(46, wifeyPhrase.w * scale * 0.58 + 16);
      const halfH = Math.max(24, ROW_H * scale * 0.9 + 12);
      return Math.abs(sx - sp.x) <= halfW && Math.abs(sy - sp.y) <= halfH;
    }

    canvas.addEventListener("pointerup", (e) => {
      if (e.button !== 0) return;
      const distMoved = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);
      if (isDragging) {
        isDragging = false;
        canvas.classList.remove("panning");
        canvas.releasePointerCapture(e.pointerId);
      }

      if (!hugActive && distMoved < 8 && isClickOnWifey(e.clientX, e.clientY)) {
        const now = performance.now();
        clickTimes.push(now);
        while (clickTimes.length > 0 && now - clickTimes[0] > 850) {
          clickTimes.shift();
        }
        if (clickTimes.length >= 3) {
          clickTimes.length = 0;
          startHugScene();
        }
      } else if (distMoved < 8) {
        clickTimes.length = 0;
      }
    });

    canvas.addEventListener("pointerleave", () => {
      mouseInside = false;
      hoveredPhrase = null;
    });

    // Pinch-to-zoom after creation
    let lastDist = null;
    canvas.addEventListener("touchstart", (e) => {
      if (e.touches.length === 2 && isCreated) {
        lastDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
      }
    }, { passive: true });
    canvas.addEventListener("touchmove", (e) => {
      if (e.touches.length === 2 && lastDist && isCreated) {
        e.preventDefault();
        const d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const mx = (e.touches[0].clientX + e.touches[1].clientX) * 0.5;
        const my = (e.touches[0].clientY + e.touches[1].clientY) * 0.5;
        zoomAtScreenPoint(targetZoom * (d / lastDist), mx, my);
        lastDist = d;
      }
    }, { passive: false });
    canvas.addEventListener("touchend", () => { lastDist = null; }, { passive: true });

    // Post-creation zoom controls
    zoomSlider.addEventListener("input", () => {
      zoomAtScreenPoint(sliderToZoom(parseFloat(zoomSlider.value)), viewW * 0.5, viewH * 0.5);
    });
    zoomInBtn.addEventListener("click", () => {
      zoomAtScreenPoint(targetZoom * 1.45, viewW * 0.5, viewH * 0.5);
    });
    zoomOutBtn.addEventListener("click", () => {
      zoomAtScreenPoint(targetZoom / 1.45, viewW * 0.5, viewH * 0.5);
    });
    resetZoomBtn.addEventListener("click", () => {
      targetZoom = 1.0;
      targetCamX = WORLD_W * 0.5;
      targetCamY = WORLD_H * 0.5;
      zoomSlider.value = zoomToSlider(1.0).toFixed(1);
    });

    // Hero Animate button under first Bengali text -> vanishes & reveals Play/Pause progress bar
    heroAnimateBtn.addEventListener("click", () => {
      animationStarted = true;
      autoAnimating = true;
      autoPaused = false;
      autoStage = "create";
      autoStageElapsedMs = 0;
      heroAnimateBtn.classList.add("hidden");
      createPanel.classList.remove("hidden");
      zoomPanel.classList.add("hidden");
      controlDock.classList.remove("hidden");
      updatePlayPauseUI();
    });

    playPauseBtn.addEventListener("click", () => {
      if (!autoAnimating) return;
      autoPaused = !autoPaused;
      updatePlayPauseUI();
    });

    heartsBtn.addEventListener("click", () => {
      heartsActive = !heartsActive;
      heartsBtn.classList.toggle("active", heartsActive);
      loveNote.classList.toggle("hidden", !heartsActive);
    });

    replayBtn.addEventListener("click", () => {
      animationStarted = false;
      autoAnimating = false;
      autoPaused = false;
      autoStage = "idle";
      autoStageElapsedMs = 0;
      hugActive = false;
      hugExportRevealed = false;
      wifeyHidden = false;
      heartsActive = false;
      heartsBtn.classList.remove("active");
      heartsBtn.classList.add("hidden");
      replayBtn.classList.add("hidden");
      loveNote.classList.remove("is-hint");
      loveNote.classList.add("hidden");
      controlDock.classList.add("hidden");
      exportVideoBtn.classList.add("hidden");
      hugActions.classList.add("hidden");
      heroAnimateBtn.classList.remove("hidden");
      updatePlayPauseUI();
      createPrompt.innerHTML = `Writing <em>“I Love You”</em> across the world…`;
      setCreationProgress(0);
    });

    saveBtn.addEventListener("click", () => {
      try {
        const a = document.createElement("a");
        a.download = `i-love-you-portrait.png`;
        a.href = canvas.toDataURL("image/png");
        a.click();
      } catch {}
    });

    exportVideoBtn.addEventListener("click", startVideoExport1080p60);
  }

  // 1920x1080 @ 60fps Deterministic Frame-by-Frame Video Exporter
  // Uses WebCodecs VideoEncoder + SimpleWebMMuxer for zero frame drops & zero glitches!
  let isExportingVideo = false;

  async function pickVideoEncoderConfig(w, h, fps) {
    if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") return null;
    const candidates = [
      { codec: "vp09.00.41.08", muxCodec: "V_VP9", label: "WebM VP9 · 1080p60" },
      { codec: "vp09.00.31.08", muxCodec: "V_VP9", label: "WebM VP9 · 1080p60" },
      { codec: "vp8",           muxCodec: "V_VP8", label: "WebM VP8 · 1080p60" }
    ];
    for (const c of candidates) {
      try {
        const cfg = {
          codec: c.codec,
          width: w,
          height: h,
          bitrate: 18_000_000,
          framerate: fps,
          latencyMode: "quality"
        };
        const res = await VideoEncoder.isConfigSupported(cfg);
        if (res && res.supported) return { cfg, muxCodec: c.muxCodec, label: c.label };
      } catch {}
    }
    return null;
  }

  async function startVideoExport1080p60() {
    if (isExportingVideo) return;
    isExportingVideo = true;
    let cancelled = false;

    const EXP_W = 1920;
    const EXP_H = 1080;
    const FPS = 60;
    const DURATION_SEC = 27;
    const TOTAL_FRAMES = DURATION_SEC * FPS; // 1,620 frames @ 60fps: eye -> portrait -> Hey Wifey (3 blinks) -> couple walk & hug!
    const FRAME_US = Math.round(1_000_000 / FPS);
    const expFitScale = Math.min((EXP_W - 88) / WORLD_W, (EXP_H - 88) / WORLD_H);

    // Timeline milestones in seconds
    const T_EYE_HOLD = 0.7;
    const T_CREATE_END = 12.7;
    const T_PORTRAIT_HOLD_END = 14.3;
    const T_WIFEY_ZOOM_END = 17.3;
    const T_WIFEY_HOLD_END = 17.9;
    const T_BLINK_END = 19.7; // 3 blinks of 0.60s each before hug finale

    const encChoice = await pickVideoEncoderConfig(EXP_W, EXP_H, FPS);
    if (!encChoice || typeof window.SimpleWebMMuxer === "undefined") {
      startMediaRecorderFallback();
      return;
    }

    const expCanvas = document.createElement("canvas");
    expCanvas.width = EXP_W;
    expCanvas.height = EXP_H;
    const expCtx = expCanvas.getContext("2d", { alpha: false });

    // Clean glyph-exact mask buffer (zero bounding-box clipping of tall Bengali/Hindi ascenders!)
    const expMask = document.createElement("canvas");
    expMask.width = mosaicCanvas.width;
    expMask.height = mosaicCanvas.height;
    const expMaskCtx = expMask.getContext("2d");

    const expComp = document.createElement("canvas");
    expComp.width = mosaicCanvas.width;
    expComp.height = mosaicCanvas.height;
    const expCompCtx = expComp.getContext("2d");

    let expDrawn = 0;
    function syncExpGlyphReveal(nextCount) {
      nextCount = clamp(nextCount, 1, orderedPhrases.length);
      if (nextCount <= expDrawn) return;

      expMaskCtx.save();
      expMaskCtx.scale(BASE_SCALE, BASE_SCALE);
      expMaskCtx.direction = "ltr";
      expMaskCtx.textBaseline = "middle";
      expMaskCtx.textAlign = "left";
      expMaskCtx.fillStyle = "#ffffff";
      expMaskCtx.font = `600 ${FONT_SIZE}px ${CODE_FONT_STACK}`;
      for (let i = expDrawn; i < nextCount; i++) {
        const p = orderedPhrases[i];
        expMaskCtx.fillText(p.text, p.x, p.y);
      }
      expMaskCtx.restore();
      expDrawn = nextCount;

      expCompCtx.globalCompositeOperation = "source-over";
      expCompCtx.clearRect(0, 0, expComp.width, expComp.height);
      expCompCtx.drawImage(expMask, 0, 0);
      expCompCtx.globalCompositeOperation = "source-in";
      expCompCtx.drawImage(photoCanvas, 0, 0, expComp.width, expComp.height);
      expCompCtx.globalCompositeOperation = "source-over";
    }

    syncExpGlyphReveal(1);

    const startX = orderedPhrases[0] ? orderedPhrases[0].cx : WORLD_W * EYE_X_NORM;
    const startY = orderedPhrases[0] ? orderedPhrases[0].cy : WORLD_H * EYE_Y_NORM;
    const wifeyX = wifeyPhrase ? wifeyPhrase.cx : WORLD_W * WIFEY_X_NORM;
    const wifeyY = wifeyPhrase ? wifeyPhrase.cy : WORLD_H * WIFEY_Y_NORM;
    exportHearts.length = 0;
    const expHugHearts = [];

    const muxer = new window.SimpleWebMMuxer({
      width: EXP_W,
      height: EXP_H,
      fps: FPS,
      codec: encChoice.muxCodec
    });

    let encoderError = null;
    const encoder = new VideoEncoder({
      output: (chunk) => muxer.addFrame(chunk),
      error: (err) => { encoderError = err; }
    });
    encoder.configure(encChoice.cfg);

    const onCancel = () => { cancelled = true; };
    exportCancelBtn.addEventListener("click", onCancel, { once: true });

    exportTitle.textContent = "Rendering smooth 1080p 60fps video…";
    exportMeta.textContent = `${encChoice.label} · ${TOTAL_FRAMES} frames (${DURATION_SEC}s)`;
    exportPct.textContent = "0%";
    exportFill.style.width = "0%";
    exportOverlay.classList.remove("hidden");

    try {
      for (let f = 0; f < TOTAL_FRAMES; f++) {
        if (cancelled || encoderError) break;

        const tSec = (f / (TOTAL_FRAMES - 1)) * DURATION_SEC;
        let p = 0;
        let z = START_ZOOM;
        let cx = startX;
        let cy = startY;

        if (tSec <= T_EYE_HOLD) {
          p = 0;
          z = START_ZOOM;
          cx = startX;
          cy = startY;
        } else if (tSec < T_CREATE_END) {
          const k = (tSec - T_EYE_HOLD) / (T_CREATE_END - T_EYE_HOLD);
          p = k * k * (3 - 2 * k);
          const st = computeCameraForProgress(p);
          z = st.z;
          cx = st.cx;
          cy = st.cy;
        } else if (tSec < T_PORTRAIT_HOLD_END) {
          p = 1;
          z = 1.0;
          cx = WORLD_W * 0.5;
          cy = WORLD_H * 0.5;
        } else if (tSec < T_WIFEY_ZOOM_END) {
          p = 1;
          const k = clamp((tSec - T_PORTRAIT_HOLD_END) / (T_WIFEY_ZOOM_END - T_PORTRAIT_HOLD_END), 0, 1);
          const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
          z = Math.exp(lerp(Math.log(1.0), Math.log(22.0), ease));
          cx = lerp(WORLD_W * 0.5, wifeyX, ease);
          cy = lerp(WORLD_H * 0.5, wifeyY, ease);
        } else {
          p = 1;
          z = 22.0;
          cx = wifeyX;
          cy = wifeyY;
        }

        const revCount = p <= 0.001
          ? 2
          : Math.max(2, Math.round(2 + Math.pow(p, 1.45) * (orderedPhrases.length - 2)));

        const scale = expFitScale * z;
        const tlx = EXP_W * 0.5 - cx * scale;
        const tly = EXP_H * 0.5 - cy * scale;
        const pw = WORLD_W * scale;
        const ph = WORLD_H * scale;

        expCtx.setTransform(1, 0, 0, 1, 0, 0);
        expCtx.fillStyle = "#000000";
        expCtx.fillRect(0, 0, EXP_W, EXP_H);

        if (tSec < T_BLINK_END) {
          const vectorAlpha = clamp((z - 2.2) / 1.2, 0, 1);
          const mosaicAlpha = 1 - vectorAlpha;

          if (mosaicAlpha > 0.01) {
            syncExpGlyphReveal(revCount);
            expCtx.save();
            expCtx.globalAlpha = mosaicAlpha;
            expCtx.imageSmoothingEnabled = true;
            expCtx.imageSmoothingQuality = "high";
            expCtx.drawImage(expComp, tlx, tly, pw, ph);
            expCtx.restore();
          }

          // Compute 3 visible blink/tap pulses during [T_WIFEY_HOLD_END .. T_BLINK_END]
          let blinkPulse = 0;
          let inBlink = false;
          let hideWifeyBlink = false;
          let beatProg = 0;
          if (tSec >= T_WIFEY_HOLD_END) {
            inBlink = true;
            const blinkWin = (T_BLINK_END - T_WIFEY_HOLD_END) / 3;
            const localT = tSec - T_WIFEY_HOLD_END;
            const beatF = clamp(localT / blinkWin, 0, 2.9999);
            beatProg = beatF - Math.floor(beatF); // 0..1 cleanly three times
            if (beatProg < 0.28) {
              hideWifeyBlink = true;
            }
            blinkPulse = Math.sin(clamp(beatProg / 0.85, 0, 1) * Math.PI);
          }

          if (vectorAlpha > 0.01) {
            // Only highlight "Hey Wifey" during the ending zoom-in, NEVER while zooming out!
            const allowWifeyHighlight = tSec >= T_PORTRAIT_HOLD_END;
            renderVectorScene(expCtx, EXP_W, EXP_H, 1, cx, cy, scale, revCount, vectorAlpha, null, 0, allowWifeyHighlight, hideWifeyBlink);
          }

          // Draw crisp triple-tap flash & expanding ring centered right on "Hey Wifey"
          if (inBlink && wifeyPhrase && blinkPulse > 0.02) {
            const sx = EXP_W * 0.5 + (wifeyPhrase.cx - cx) * scale;
            const sy = EXP_H * 0.5 + (wifeyPhrase.cy - cy) * scale;

            expCtx.save();
            // Expanding click ripple ring around "Hey Wifey"
            const ringR = lerp(18, 125, beatProg);
            expCtx.strokeStyle = `rgba(255, 170, 206, ${(1 - beatProg) * 0.85})`;
            expCtx.lineWidth = 3 * (1 - beatProg * 0.5);
            expCtx.beginPath();
            expCtx.arc(sx, sy, ringR, 0, Math.PI * 2);
            expCtx.stroke();

            // Crisp radiant flash of "Hey Wifey" on the rebound of each blink
            if (!hideWifeyBlink) {
              expCtx.translate(EXP_W * 0.5 - cx * scale, EXP_H * 0.5 - cy * scale);
              expCtx.scale(scale, scale);
              expCtx.direction = "ltr";
              expCtx.textBaseline = "middle";
              expCtx.textAlign = "left";
              expCtx.font = `600 ${FONT_SIZE}px ${CODE_FONT_STACK}`;
              expCtx.globalAlpha = blinkPulse * 0.95;
              expCtx.fillStyle = "#ffffff";
              expCtx.fillText(wifeyPhrase.text, wifeyPhrase.x, wifeyPhrase.y);
            }
            expCtx.restore();
          }

          if (tSec >= T_PORTRAIT_HOLD_END) {
            renderHeartsLayer(expCtx, exportHearts, EXP_W, EXP_H, 1, 1 / FPS, (f / FPS) * 1000, true);
          }
        } else {
          // Couple walk & hug finale: hide "Hey Wifey", fade portrait to #000000, play full embrace!
          const hugElapsed = tSec - T_BLINK_END;
          const portraitFade = clamp(1 - hugElapsed / 0.72, 0, 1);
          if (portraitFade > 0.01) {
            renderVectorScene(expCtx, EXP_W, EXP_H, 1, cx, cy, scale, revCount, portraitFade, null, 0, false, true);
          }
          renderCoupleHugScene(expCtx, EXP_W, EXP_H, 1, 1 / FPS, hugElapsed, (f / FPS) * 1000, expHugHearts);
        }

        // Backpressure so VideoEncoder never overflows or drops frames
        while (encoder.encodeQueueSize > 6 && !cancelled && !encoderError) {
          await new Promise((r) => setTimeout(r, 4));
        }
        if (cancelled || encoderError) break;

        const vf = new VideoFrame(expCanvas, {
          timestamp: f * FRAME_US,
          duration: FRAME_US
        });
        encoder.encode(vf, { keyFrame: f % 60 === 0 });
        vf.close();

        if (f % 4 === 0 || f === TOTAL_FRAMES - 1) {
          const pct = Math.round(((f + 1) / TOTAL_FRAMES) * 100);
          exportPct.textContent = `${pct}%`;
          exportFill.style.width = `${pct}%`;
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      if (!cancelled && !encoderError) {
        exportTitle.textContent = "Finalizing video…";
        await encoder.flush();
        const blob = muxer.finish(DURATION_SEC * 1000);
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "i-love-you-ascii-1080p60.webm";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        if (!hugActive) {
          triggerRomanticCelebration("1080p 60fps video exported ♥ Hey Wifey");
        }
      } else if (encoderError) {
        console.error("VideoEncoder error:", encoderError);
        alert("Video encoding failed: " + encoderError.message);
      }
    } finally {
      try { encoder.close(); } catch {}
      exportCancelBtn.removeEventListener("click", onCancel);
      exportOverlay.classList.add("hidden");
      isExportingVideo = false;
    }
  }

  // Fallback for browsers without WebCodecs VideoEncoder
  function startMediaRecorderFallback() {
    if (typeof MediaRecorder === "undefined") {
      isExportingVideo = false;
      alert("Video export requires Chrome or Edge.");
      return;
    }
    const mime = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((m) =>
      MediaRecorder.isTypeSupported(m)
    );
    if (!mime) {
      isExportingVideo = false;
      alert("MediaRecorder WebM is not supported in this browser.");
      return;
    }

    let cancelled = false;
    const EXP_W = 1920;
    const EXP_H = 1080;
    const expFitScale = Math.min((EXP_W - 88) / WORLD_W, (EXP_H - 88) / WORLD_H);
    const DURATION_MS = 18000;

    const expCanvas = document.createElement("canvas");
    expCanvas.width = EXP_W;
    expCanvas.height = EXP_H;
    const expCtx = expCanvas.getContext("2d", { alpha: false });

    const startX = orderedPhrases[0] ? orderedPhrases[0].cx : WORLD_W * EYE_X_NORM;
    const startY = orderedPhrases[0] ? orderedPhrases[0].cy : WORLD_H * EYE_Y_NORM;

    const stream = expCanvas.captureStream(30);
    const chunks = [];
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 14_000_000 });
    recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };

    const onCancel = () => {
      cancelled = true;
      if (recorder.state !== "inactive") recorder.stop();
    };
    exportCancelBtn.addEventListener("click", onCancel, { once: true });

    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      exportOverlay.classList.add("hidden");
      isExportingVideo = false;
      exportCancelBtn.removeEventListener("click", onCancel);
      if (!cancelled && chunks.length > 0) {
        const blob = new Blob(chunks, { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "i-love-you-ascii-1080p.webm";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
    };

    exportTitle.textContent = "Creating 1080p video…";
    exportMeta.textContent = "1920×1080 · WebM";
    exportPct.textContent = "0%";
    exportFill.style.width = "0%";
    exportOverlay.classList.remove("hidden");

    const startTime = performance.now();
    recorder.start(200);

    function step() {
      if (cancelled) return;
      const tNorm = clamp((performance.now() - startTime) / DURATION_MS, 0, 1);
      let p = 0;
      if (tNorm > 0.12 && tNorm < 0.84) {
        const k = (tNorm - 0.12) / 0.72;
        p = k * k * (3 - 2 * k);
      } else if (tNorm >= 0.84) {
        p = 1;
      }
      const revCount = p <= 0.002 ? 1 : Math.max(1, Math.round(1 + Math.pow(p, 1.45) * (orderedPhrases.length - 1)));
      const z = Math.pow(START_ZOOM, Math.pow(1 - p, 1.8));
      const tCenter = clamp(p * 1.35, 0, 1);
      const easeC = tCenter * tCenter * (3 - 2 * tCenter);
      const cx = lerp(startX, WORLD_W * 0.5, easeC);
      const cy = lerp(startY, WORLD_H * 0.5, easeC);
      const scale = expFitScale * z;

      expCtx.setTransform(1, 0, 0, 1, 0, 0);
      expCtx.fillStyle = "#000000";
      expCtx.fillRect(0, 0, EXP_W, EXP_H);
      renderVectorScene(expCtx, EXP_W, EXP_H, 1, cx, cy, scale, revCount, 1, null, 0);

      const pct = Math.round(tNorm * 100);
      exportPct.textContent = `${pct}%`;
      exportFill.style.width = `${pct}%`;

      if (tNorm < 1) requestAnimationFrame(step);
      else setTimeout(() => { if (recorder.state !== "inactive") recorder.stop(); }, 180);
    }
    requestAnimationFrame(step);
  }

  async function init() {
    try {
      const img = await loadPortrait();
      preparePhotoCanvas(img);
      resize();

      // Wait for fonts BEFORE measuring layout & baking mosaic so all phrases align & render cleanly!
      if (document.fonts && document.fonts.ready) {
        await Promise.race([
          document.fonts.ready,
          new Promise((res) => setTimeout(res, 1800))
        ]);
      }

      buildLayout();
      bakePureTextMosaic();
      bindEvents();

      // Pre-warm mosaic & reveal textures on the GPU before revealing UI
      ctx.drawImage(mosaicCanvas, 0, 0, 1, 1);
      ctx.drawImage(revealCanvas, 0, 0, 1, 1);
      const hashStr = window.location.hash || "";
      const hashP = hashStr.match(/p=(\d+)/);
      if (hashStr.includes("hugwalk")) {
        setCreationProgress(1);
        creationProgress = 1;
        syncRevealBuffer(orderedPhrases.length);
        hugActive = true;
        hugStartTime = performance.now() - 2350;
        hugExportRevealed = false;
        wifeyHidden = true;
        hudTl.classList.add("hidden");
        hudTr.classList.add("hidden");
        heroAnimateBtn.classList.add("hidden");
        controlDock.classList.add("hidden");
        loveNote.classList.add("hidden");
        exportVideoBtn.classList.add("hidden");
        hugActions.classList.remove("hidden");
      } else if (hashStr.includes("hugdone") || hashStr.includes("hug")) {
        setCreationProgress(1);
        creationProgress = 1;
        syncRevealBuffer(orderedPhrases.length);
        hugActive = true;
        hugStartTime = performance.now() - (hashStr.includes("hugdone") ? 5800 : 4800);
        hugExportRevealed = hashStr.includes("hugdone");
        wifeyHidden = true;
        hudTl.classList.add("hidden");
        hudTr.classList.add("hidden");
        heroAnimateBtn.classList.add("hidden");
        controlDock.classList.add("hidden");
        loveNote.classList.add("hidden");
        exportVideoBtn.classList.toggle("hidden", !hugExportRevealed);
        hugActions.classList.remove("hidden");
      } else if (hashStr.includes("wifey")) {
        animationStarted = true;
        setCreationProgress(1);
        creationProgress = 1;
        syncRevealBuffer(orderedPhrases.length);
        heroAnimateBtn.classList.add("hidden");
        createPanel.classList.add("hidden");
        zoomPanel.classList.remove("hidden");
        controlDock.classList.remove("hidden");
        zoom = targetZoom = 20.0;
        camX = targetCamX = wifeyPhrase ? wifeyPhrase.cx : WORLD_W * WIFEY_X_NORM;
        camY = targetCamY = wifeyPhrase ? wifeyPhrase.cy : WORLD_H * WIFEY_Y_NORM;
        triggerRomanticCelebration("Every language in the world, all for you — Hey Wifey ♥");
      } else if (hashP) {
        animationStarted = true;
        const pv = clamp(parseInt(hashP[1], 10) / 100, 0, 1);
        setCreationProgress(pv);
        creationProgress = pv;
        heroAnimateBtn.classList.add("hidden");
        controlDock.classList.remove("hidden");
        if (pv >= 0.998) {
          createPanel.classList.add("hidden");
          zoomPanel.classList.remove("hidden");
        }
        zoom = targetZoom;
        camX = targetCamX;
        camY = targetCamY;
        syncRevealBuffer(targetRevealCount);
      } else {
        setCreationProgress(0);
      }

      requestAnimationFrame(renderFrame);
      setTimeout(() => loader.classList.add("hidden"), 180);
    } catch (err) {
      console.error("Failed to initialize:", err);
      loader.querySelector("p").textContent = "Could not load portrait.";
    }
  }

  init();
})();
