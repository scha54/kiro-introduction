# Visual Design Reference

Rendering patterns, colour values, animation algorithms, and Canvas 2D drawing techniques for Flappy Kiro. All coordinates are in reference space (800×600) unless stated otherwise. Multiply by `scaleX`/`scaleY` at draw time.

---

## 1. Colour Palette

```js
const COLOURS = {
  // Background
  SKY:            '#87CEEB',   // light blue sky fill
  TEXTURE_STROKE: 'rgba(100, 149, 237, 0.15)',  // cornflower blue, low opacity

  // Ghost (Ghosty)
  GHOST_BODY:     '#FFFFFF',   // white fill
  GHOST_SHADOW:   'rgba(0, 0, 0, 0.10)',        // subtle drop shadow
  GHOST_EYE:      '#1a1a2e',   // near-black pupils
  GHOST_EYE_SHINE:'#FFFFFF',   // small white highlight dot

  // Pipes / Walls
  PIPE_BODY:      '#4CAF50',   // mid green
  PIPE_HIGHLIGHT: '#66BB6A',   // lighter green — left edge highlight
  PIPE_SHADOW:    '#388E3C',   // darker green — right edge shadow
  PIPE_CAP_TOP:   '#43A047',   // slightly different tone for cap face

  // UI
  SCORE_BAR_BG:   '#1a1a2e',   // dark navy bar
  SCORE_BAR_BORDER: '#2d2d5e', // slightly lighter top border line
  SCORE_TEXT:     '#FFFFFF',
  OVERLAY_BG:     'rgba(0, 0, 0, 0.45)',  // semi-transparent game-over overlay
  OVERLAY_TEXT:   '#FFFFFF',
  OVERLAY_SUBTEXT:'#cccccc',

  // Clouds
  CLOUD_FILL:     '#FFFFFF',   // white; alpha applied per-cloud via globalAlpha
};
```

---

## 2. Ghosty Character Rendering

Ghosty is drawn entirely with Canvas 2D paths — no image assets. All measurements are derived from `ghostHeight = canvas.height * CONFIG.GHOST_SIZE_RATIO`.

### Body Shape

Ghosty has a rounded top (semicircle) and a wavy bottom hem (three downward bumps):

```js
function drawGhost(ctx, ghost, scaleX, scaleY) {
  const x = ghost.x * scaleX;
  const y = ghost.y * scaleY;
  const w = ghost.width  * scaleX;
  const h = ghost.height * scaleY;
  const r = w / 2;   // radius of the rounded top

  ctx.save();

  // Optional: subtle drop shadow
  ctx.shadowColor   = COLOURS.GHOST_SHADOW;
  ctx.shadowBlur    = 4 * scaleY;
  ctx.shadowOffsetY = 2 * scaleY;

  ctx.fillStyle = COLOURS.GHOST_BODY;
  ctx.beginPath();

  // Rounded top — semicircle
  ctx.arc(x + r, y + r, r, Math.PI, 0, false);

  // Right side — straight down to hem start
  ctx.lineTo(x + w, y + h - h * 0.25);

  // Wavy bottom hem — three bumps using quadratic curves
  const bumpW = w / 3;
  ctx.quadraticCurveTo(x + w - bumpW * 0.5, y + h + h * 0.1,  x + w - bumpW,     y + h - h * 0.15);
  ctx.quadraticCurveTo(x + w - bumpW * 1.5, y + h + h * 0.1,  x + w - bumpW * 2, y + h - h * 0.15);
  ctx.quadraticCurveTo(x + w - bumpW * 2.5, y + h + h * 0.1,  x,                 y + h - h * 0.25);

  // Left side — straight back up to arc start
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  // Eyes (drawn after shadow reset)
  drawGhostEyes(ctx, x, y, w, h, scaleX, scaleY);
}
```

### Eyes

Two dark pupils with a small white shine dot each. Eyes are positioned in the upper-centre of the body:

```js
function drawGhostEyes(ctx, x, y, w, h, scaleX, scaleY) {
  const eyeR      = w * 0.10;          // pupil radius
  const shineR    = eyeR * 0.35;       // shine dot radius
  const eyeY      = y + h * 0.38;      // vertical position (upper third of body)
  const leftEyeX  = x + w * 0.32;
  const rightEyeX = x + w * 0.68;

  [leftEyeX, rightEyeX].forEach(eyeX => {
    // Pupil
    ctx.fillStyle = COLOURS.GHOST_EYE;
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, eyeR, 0, Math.PI * 2);
    ctx.fill();

    // Shine
    ctx.fillStyle = COLOURS.GHOST_EYE_SHINE;
    ctx.beginPath();
    ctx.arc(eyeX - eyeR * 0.3, eyeY - eyeR * 0.3, shineR, 0, Math.PI * 2);
    ctx.fill();
  });
}
```

### Idle Bob

In IDLE state, offset the ghost's draw position by the bob value. Do not modify `ghost.y` in the state — apply the offset only at render time:

```js
// In render(), IDLE mode only:
const bobOffset = state.bobAmplitude * Math.sin(state.bobPhase);  // ±7px reference
const renderY   = ghost.y + bobOffset;
drawGhost(ctx, { ...ghost, y: renderY }, scaleX, scaleY);
```

### Rotation During Play

Tilt Ghosty to reflect vertical velocity — nose up when rising, nose down when falling:

```js
function drawGhostWithTilt(ctx, ghost, scaleX, scaleY) {
  const cx = (ghost.x + ghost.width  / 2) * scaleX;
  const cy = (ghost.y + ghost.height / 2) * scaleY;

  // Map vy to rotation: -8 (full flap) → -25°, +10 (terminal) → +90°
  const maxUpAngle   = -25 * (Math.PI / 180);
  const maxDownAngle =  90 * (Math.PI / 180);
  const t     = (ghost.vy - CONFIG.FLAP_VEL) / (CONFIG.TERMINAL_VEL - CONFIG.FLAP_VEL);
  const angle = maxUpAngle + t * (maxDownAngle - maxUpAngle);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.max(maxUpAngle, Math.min(maxDownAngle, angle)));
  ctx.translate(-cx, -cy);
  drawGhost(ctx, ghost, scaleX, scaleY);
  ctx.restore();
}
```

---

## 3. Pipe (Wall) Rendering

Pipes use a three-tone vertical gradient to give a cylindrical feel without actual gradients (which are expensive to recreate each frame). Use flat fills with highlight/shadow strips instead.

### Pipe Body

```js
function drawPipeBody(ctx, rx, ry, rw, rh, scaleX, scaleY) {
  const x = rx * scaleX, y = ry * scaleY;
  const w = rw * scaleX, h = rh * scaleY;
  const hl = w * 0.12;   // highlight strip width (left edge)
  const sh = w * 0.12;   // shadow strip width (right edge)

  // Main body
  ctx.fillStyle = COLOURS.PIPE_BODY;
  ctx.fillRect(x, y, w, h);

  // Left highlight strip
  ctx.fillStyle = COLOURS.PIPE_HIGHLIGHT;
  ctx.fillRect(x, y, hl, h);

  // Right shadow strip
  ctx.fillStyle = COLOURS.PIPE_SHADOW;
  ctx.fillRect(x + w - sh, y, sh, h);
}
```

### Pipe Cap

The cap is wider than the body by `CAP_OVERHANG` on each side and has a distinct face colour:

```js
function drawPipeCap(ctx, rx, ry, rw, rh, scaleX, scaleY) {
  const x = rx * scaleX, y = ry * scaleY;
  const w = rw * scaleX, h = rh * scaleY;

  // Cap face
  ctx.fillStyle = COLOURS.PIPE_CAP_TOP;
  ctx.fillRect(x, y, w, h);

  // Highlight and shadow strips (same proportions as body)
  const hl = w * 0.10;
  const sh = w * 0.10;
  ctx.fillStyle = COLOURS.PIPE_HIGHLIGHT;
  ctx.fillRect(x, y, hl, h);
  ctx.fillStyle = COLOURS.PIPE_SHADOW;
  ctx.fillRect(x + w - sh, y, sh, h);
}
```

### Full Pipe Pair Draw Call

```js
function drawPipe(ctx, pipe, canvasH, scaleX, scaleY) {
  const { x, gapTop, gapBottom } = pipe;
  const capH = 12;   // CAP_HEIGHT in reference pixels
  const capX = x - CONFIG.CAP_OVERHANG;
  const capW = CONFIG.PIPE_WIDTH + 2 * CONFIG.CAP_OVERHANG;
  const scoreBarH = CONFIG.SCORE_BAR_HEIGHT;

  // Top pipe body
  drawPipeBody(ctx, x, 0, CONFIG.PIPE_WIDTH, gapTop - capH, scaleX, scaleY);
  // Top pipe cap
  drawPipeCap(ctx,  capX, gapTop - capH, capW, capH, scaleX, scaleY);

  // Bottom pipe cap
  drawPipeCap(ctx,  capX, gapBottom, capW, capH, scaleX, scaleY);
  // Bottom pipe body
  drawPipeBody(ctx, x, gapBottom + capH, CONFIG.PIPE_WIDTH,
    canvasH - (gapBottom + capH) - scoreBarH, scaleX, scaleY);
}
```

---

## 4. Background and Sketchy Texture

### Sky Fill

Fill the entire canvas with the sky colour first, before drawing the texture pattern:

```js
ctx.fillStyle = COLOURS.SKY;
ctx.fillRect(0, 0, canvas.width, canvas.height);
```

### Sketchy Texture — Generate Once at Startup

Create an offscreen canvas at reference resolution. Draw short, slightly-rotated, low-opacity strokes to simulate a hand-drawn texture. Store as a repeating pattern:

```js
function createSketchTexture() {
  const oc  = new OffscreenCanvas(CONFIG.REFERENCE_WIDTH, CONFIG.REFERENCE_HEIGHT);
  const octx = oc.getContext('2d');

  octx.strokeStyle = COLOURS.TEXTURE_STROKE;
  octx.lineWidth   = 1.5;
  octx.lineCap     = 'round';

  const strokeCount = 400;
  for (let i = 0; i < strokeCount; i++) {
    const sx  = Math.random() * CONFIG.REFERENCE_WIDTH;
    const sy  = Math.random() * CONFIG.REFERENCE_HEIGHT;
    const len = 8 + Math.random() * 18;          // 8–26px strokes
    const ang = (Math.random() - 0.5) * 0.6;     // ±~34° rotation

    octx.save();
    octx.translate(sx, sy);
    octx.rotate(ang);
    octx.beginPath();
    octx.moveTo(-len / 2, 0);
    octx.lineTo( len / 2, 0);
    octx.stroke();
    octx.restore();
  }

  return octx.createPattern(oc, 'repeat');
}

// Call once:
const sketchPattern = createSketchTexture();
```

### Apply Texture Each Frame

After the sky fill, overlay the texture pattern at low opacity:

```js
ctx.save();
ctx.globalAlpha = 0.6;   // blend texture over sky
ctx.fillStyle   = sketchPattern;
ctx.fillRect(0, 0, canvas.width, canvas.height);
ctx.restore();
```

---

## 5. Parallax Cloud Rendering

Clouds are semi-transparent white rounded rectangles. Draw them between the background texture and the pipes so they appear behind all game objects.

### Draw a Single Cloud

```js
function drawCloud(ctx, cloud, scaleX, scaleY) {
  const x = cloud.x * scaleX;
  const y = cloud.y * scaleY;
  const w = cloud.width  * scaleX;
  const h = cloud.height * scaleY;
  const r = h * 0.45;   // corner radius — nearly pill-shaped

  ctx.save();
  ctx.globalAlpha = cloud.alpha;
  ctx.fillStyle   = COLOURS.CLOUD_FILL;

  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, r);
  ctx.fill();

  ctx.restore();
}
```

`ctx.roundRect` is available in all modern browsers. For older targets, substitute with a manual arc-based rounded rect path.

### Draw All Clouds

```js
function drawClouds(ctx, clouds, scaleX, scaleY) {
  for (const cloud of clouds) {
    drawCloud(ctx, cloud, scaleX, scaleY);
  }
}
```

Clouds are drawn in array order. Since they have varying `alpha` values they naturally layer without needing explicit z-sorting.

---

## 6. Score Bar

The score bar is a fixed dark strip anchored to the bottom of the canvas. Draw it last in the render pass so it always appears on top.

```js
function drawScoreBar(ctx, score, highScore, canvas, scaleX, scaleY) {
  const barH = CONFIG.SCORE_BAR_HEIGHT * scaleY;
  const barY = canvas.height - barH;

  // Background
  ctx.fillStyle = COLOURS.SCORE_BAR_BG;
  ctx.fillRect(0, barY, canvas.width, barH);

  // Top border line
  ctx.fillStyle = COLOURS.SCORE_BAR_BORDER;
  ctx.fillRect(0, barY, canvas.width, 2);

  // Score text
  const fontSize = Math.max(14, Math.round(18 * scaleY));
  ctx.font        = `bold ${fontSize}px monospace`;
  ctx.fillStyle   = COLOURS.SCORE_TEXT;
  ctx.textAlign   = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `Score: ${score} | High: ${highScore}`,
    canvas.width / 2,
    barY + barH / 2
  );
}
```

---

## 7. Overlay Screens

Both the IDLE prompt and GAME_OVER screen use the same overlay pattern: a semi-transparent dark rectangle, a large title, and a smaller subtitle.

### Shared Overlay Helper

```js
function drawOverlay(ctx, canvas, titleText, subtitleText, scaleY) {
  const midX = canvas.width  / 2;
  const midY = (canvas.height - CONFIG.SCORE_BAR_HEIGHT * scaleY) / 2;

  // Dim background
  ctx.fillStyle = COLOURS.OVERLAY_BG;
  ctx.fillRect(0, 0, canvas.width, canvas.height - CONFIG.SCORE_BAR_HEIGHT * scaleY);

  // Title
  const titleSize = Math.max(24, Math.round(42 * scaleY));
  ctx.font         = `bold ${titleSize}px monospace`;
  ctx.fillStyle    = COLOURS.OVERLAY_TEXT;
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(titleText, midX, midY - titleSize * 0.8);

  // Subtitle
  const subSize = Math.max(14, Math.round(20 * scaleY));
  ctx.font       = `${subSize}px monospace`;
  ctx.fillStyle  = COLOURS.OVERLAY_SUBTEXT;
  ctx.fillText(subtitleText, midX, midY + subSize * 0.8);
}
```

### IDLE Screen

```js
drawOverlay(ctx, canvas,
  '',                               // no title in idle — ghost is visible
  'Click or press Space to start',
  scaleY
);
```

### GAME_OVER Screen

```js
drawOverlay(ctx, canvas,
  'Game Over',
  'Click or press Space to restart',
  scaleY
);
```

---

## 8. Render Pass Order

Always draw layers in this order to get correct visual stacking:

```
1. Sky fill          (ctx.fillRect — full canvas)
2. Sketch texture    (pattern overlay, globalAlpha 0.6)
3. Clouds            (semi-transparent, behind everything)
4. Pipes             (body + caps, both top and bottom)
5. Ghosty            (with tilt in PLAYING, bob offset in IDLE)
6. Score bar         (always on top of game world)
7. Overlay           (IDLE prompt or GAME_OVER screen, if applicable)
```

Never skip the sky fill — it clears the previous frame. Do not use `ctx.clearRect` separately; the sky fill serves as the clear.

---

## 9. Performance Notes

- **Sketch texture**: generated once into an `OffscreenCanvas`, reused as a `CanvasPattern` every frame. Never regenerate per frame.
- **Clouds**: drawn with `globalAlpha` per cloud. Batch all cloud draws together to minimise state changes on the context.
- **Pipes**: use flat `fillRect` calls with colour strips rather than `createLinearGradient` — gradients require recreation on every resize.
- **Text**: cache the formatted score string only when the score changes, not every frame.
- **`ctx.save()` / `ctx.restore()`**: use sparingly. Wrap only the sections that need isolated state (rotation, globalAlpha). Avoid nesting more than two levels deep.
- **`roundRect`**: available in Chrome 99+, Firefox 112+, Edge 99+. No polyfill needed for the target browsers (latest stable Chrome, Firefox, Edge).
