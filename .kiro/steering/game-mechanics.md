# Game Mechanics Reference

Concrete mechanics, algorithms, and patterns for Flappy Kiro. All values reference the `CONFIG` object defined in `game-coding-standards.md`. Use this document as the authoritative source when implementing or modifying gameplay behaviour.

---

## 1. Ghosty (Ghost) Movement Physics

### Entity Shape

Ghosty is a plain object in reference coordinates. The horizontal position is fixed; only `y` and `vy` change during gameplay.

```js
const ghost = {
  x:      100,                                        // fixed horizontal position
  y:      CONFIG.REFERENCE_HEIGHT / 2,                // starts vertically centred
  vy:     0,                                          // vertical velocity (ref units/tick)
  width:  CONFIG.REFERENCE_HEIGHT * CONFIG.GHOST_SIZE_RATIO,      // ~39px at 600h
  height: CONFIG.REFERENCE_HEIGHT * CONFIG.GHOST_SIZE_RATIO,
};
```

### Physics Pipeline (per tick, PLAYING state only)

Apply in this exact order each tick:

```
1. applyGravity   → increases vy, caps at TERMINAL_VEL
2. moveGhost      → adds vy to y
3. clampGhostTop  → prevents y going above 0
4. checkCollision → triggers GAME_OVER if true
```

```js
function applyGravity(ghost) {
  return { ...ghost, vy: Math.min(ghost.vy + CONFIG.GRAVITY, CONFIG.TERMINAL_VEL) };
}

function moveGhost(ghost) {
  return { ...ghost, y: ghost.y + ghost.vy };
}

function clampGhostTop(ghost) {
  if (ghost.y < 0) return { ...ghost, y: 0, vy: 0 };
  return ghost;
}
```

### Flap Impulse

A flap unconditionally overwrites `vy` — it does not add to it. This gives consistent, predictable jump height regardless of current fall speed.

```js
function applyFlap(ghost) {
  return { ...ghost, vy: CONFIG.FLAP_VEL };  // -8 units/tick upward
}
```

### Physics Constants

| Constant | Value | Effect |
|---|---|---|
| `GRAVITY` | `0.5` units/tick² | Downward acceleration per tick |
| `TERMINAL_VEL` | `10` units/tick | Maximum downward speed |
| `FLAP_VEL` | `-8` units/tick | Upward velocity on flap |

**Tuning guidance:**
- Increasing `GRAVITY` makes the game harder (faster fall, less reaction time)
- Increasing `FLAP_VEL` magnitude (e.g. `-10`) gives more height per flap
- `TERMINAL_VEL` prevents the ghost from becoming uncontrollably fast in a long dive
- The ratio `FLAP_VEL / GRAVITY` (~16 ticks to apex) determines the feel of the jump arc

### Idle Bob Animation

In IDLE state, Ghosty bobs vertically using a sine wave. No physics are applied.

```js
const BOB_AMPLITUDE = 7;                          // pixels (ref coords), within 5–10px spec
const BOB_SPEED     = (2 * Math.PI) / 90;         // period = 90 ticks = 1.5s at 60fps

// Each idle tick:
state.bobPhase += BOB_SPEED;
ghost.y = GHOST_BASE_Y + BOB_AMPLITUDE * Math.sin(state.bobPhase);
```

`GHOST_BASE_Y` is the vertical centre of the canvas minus half the ghost height.

---

## 2. Wall (Pipe) Generation Algorithm

### Pipe Data Model

```js
// Created by spawnPipe()
const pipe = {
  x:         canvasW,   // spawns at right edge of canvas (reference coords)
  gapTop:    number,    // y-coordinate of top of the gap
  gapBottom: number,    // gapTop + GAP_HEIGHT (always exactly 120px)
  scored:    false,     // becomes true once ghost passes this pipe
};
```

### Spawn Algorithm

```js
function spawnPipe(canvasW, canvasH, rng = Math.random) {
  const minGapTop = CONFIG.GAP_MARGIN;                                          // 50px from top
  const maxGapTop = canvasH
    - CONFIG.SCORE_BAR_HEIGHT
    - CONFIG.GAP_MARGIN
    - CONFIG.GAP_HEIGHT;                                                         // 50px from bottom

  const gapTop    = minGapTop + rng() * (maxGapTop - minGapTop);               // uniform random
  const gapBottom = gapTop + CONFIG.GAP_HEIGHT;                                 // always 120px

  return { x: canvasW, gapTop, gapBottom, scored: false };
}
```

**Gap constraints (all must hold):**
- `gapBottom - gapTop === GAP_HEIGHT` (exactly 120px)
- `gapTop >= GAP_MARGIN` (≥ 50px from top)
- `gapBottom <= canvasH - SCORE_BAR_HEIGHT - GAP_MARGIN` (≥ 50px from playable bottom)

The `rng` parameter defaults to `Math.random` but accepts any `() → [0,1)` function, enabling deterministic tests.

### Spawn Timing

A new pipe is spawned when `tickCount % PIPE_INTERVAL === 0 && tickCount > 0`:

```js
function updatePlaying(state) {
  state.tickCount++;
  if (state.tickCount % CONFIG.PIPE_INTERVAL === 0) {
    state.pipes.push(spawnPipe(CONFIG.REFERENCE_WIDTH, canvasH));
  }
  // ...
}
```

At `PIPE_INTERVAL = 90` ticks and `60` ticks/second, a new pipe appears every **1.5 seconds**.

### Scrolling

Every tick in PLAYING state, all pipes move left by `PIPE_SPEED`:

```js
function scrollPipes(pipes) {
  return pipes.map(pipe => ({ ...pipe, x: pipe.x - CONFIG.PIPE_SPEED }));
}
```

### Culling

Remove pipes that have fully scrolled off the left edge:

```js
function cullPipes(pipes) {
  return pipes.filter(pipe => pipe.x + CONFIG.PIPE_WIDTH >= 0);
}
```

A pipe is off-screen when its right edge (`x + PIPE_WIDTH`) is less than 0.

### Pipe Geometry for Rendering and Collision

Derive all rectangles from the pipe data model at the point of use — never store them:

```js
// Top pipe body
{ x: pipe.x,                   y: 0,                          w: CONFIG.PIPE_WIDTH, h: pipe.gapTop }

// Bottom pipe body
{ x: pipe.x,                   y: pipe.gapBottom,             w: CONFIG.PIPE_WIDTH, h: canvasH - pipe.gapBottom - CONFIG.SCORE_BAR_HEIGHT }

// Top pipe cap (wider, at open end of top pipe)
{ x: pipe.x - CONFIG.CAP_OVERHANG, y: pipe.gapTop - CAP_HEIGHT,  w: CONFIG.PIPE_WIDTH + 2 * CONFIG.CAP_OVERHANG, h: CAP_HEIGHT }

// Bottom pipe cap (wider, at open end of bottom pipe)
{ x: pipe.x - CONFIG.CAP_OVERHANG, y: pipe.gapBottom,            w: CONFIG.PIPE_WIDTH + 2 * CONFIG.CAP_OVERHANG, h: CAP_HEIGHT }
```

`CAP_HEIGHT` is a local constant (e.g. `12` reference pixels). `CAP_OVERHANG = 6` makes each cap 12px wider total than the pipe body.

---

## 3. Collision Detection

### AABB Overlap Test

All collision uses axis-aligned bounding boxes. This is the single overlap primitive — use it for every ghost/pipe rectangle pair:

```js
function aabbOverlap(a, b) {
  return a.x         < b.x + b.w &&
         a.x + a.w   > b.x       &&
         a.y         < b.y + b.h &&
         a.y + a.h   > b.y;
}
```

### Full Collision Check

```js
function checkCollision(ghost, pipes, canvasH, scoreBarH) {
  const ghostBox = { x: ghost.x, y: ghost.y, w: ghost.width, h: ghost.height };

  // Boundary: top of canvas
  if (ghost.y < 0) return true;

  // Boundary: top of score bar (bottom of playable area)
  if (ghost.y + ghost.height >= canvasH - scoreBarH) return true;

  // Pipe rectangles
  for (const pipe of pipes) {
    const rects = getPipeRects(pipe, canvasH, scoreBarH);  // returns array of {x,y,w,h}
    for (const rect of rects) {
      if (aabbOverlap(ghostBox, rect)) return true;
    }
  }

  return false;
}
```

**What triggers GAME_OVER:**
- Ghost `y < 0` (above canvas top)
- Ghost `y + height >= canvasH - SCORE_BAR_HEIGHT` (hits score bar)
- Ghost bounding box overlaps any pipe body or cap rectangle

---

## 4. Scoring System

### Score Increment Rule

The score increments by exactly 1 when the ghost's horizontal centre passes the right edge of a pipe, and only if that pipe has not already been scored:

```js
function updateScore(ghost, pipes, score) {
  const ghostCentreX = ghost.x + ghost.width / 2;
  let newScore = score;

  const updatedPipes = pipes.map(pipe => {
    if (!pipe.scored && ghostCentreX > pipe.x + CONFIG.PIPE_WIDTH) {
      newScore++;
      return { ...pipe, scored: true };
    }
    return pipe;
  });

  return { score: newScore, pipes: updatedPipes };
}
```

**Key invariants:**
- `pipe.scored` is set to `true` atomically with the increment — never increments twice
- Score is checked every tick in PLAYING state, before collision detection
- The score bar must reflect the new score in the same render frame as the increment

### High Score Logic

```js
// On GAME_OVER transition:
if (state.score > state.highScore) {
  state.highScore = state.score;
  writeHighScore(state.highScore);   // persists to localStorage
}

// On reset (GAME_OVER → IDLE):
state.score    = 0;
state.pipes    = [];
state.tickCount = 0;
// state.highScore is NOT reset — preserved across sessions
```

### Score Bar Display Format

Always render as: `Score: X | High: X`

```js
ctx.font      = `${Math.max(14, 18 * scaleY)}px monospace`;
ctx.fillStyle = '#ffffff';
ctx.textAlign = 'center';
ctx.fillText(
  `Score: ${state.score} | High: ${state.highScore}`,
  canvas.width / 2,
  canvas.height - (CONFIG.SCORE_BAR_HEIGHT * scaleY / 2)
);
```

---

## 5. Update Order (Full Tick Sequence)

The order of operations within a single `update(state)` call in PLAYING mode matters. Always follow this sequence:

```
1. Consume inputThisFrame flag
2. Apply flap (if input consumed)
3. Apply gravity
4. Move ghost
5. Clamp ghost to top boundary
6. Scroll pipes
7. Cull off-screen pipes
8. Spawn new pipe (if tickCount % PIPE_INTERVAL === 0)
9. Update score
10. Check collision → if true, transition to GAME_OVER
11. Increment tickCount
```

Scoring before collision ensures the player gets credit for passing a pipe even if they simultaneously clip the edge.

---

## 6. Difficulty Tuning

All difficulty parameters are in `CONFIG` and can be overridden via URL query parameters. Common tuning combinations:

| Difficulty | `GRAVITY` | `FLAP_VEL` | `PIPE_INTERVAL` | `GAP_HEIGHT` |
|---|---|---|---|---|
| Easy | `0.3` | `-9` | `110` | `150` |
| Default | `0.5` | `-8` | `90` | `120` |
| Hard | `0.6` | `-7` | `75` | `100` |
| Extreme | `0.8` | `-7` | `60` | `85` |

Example URL: `index.html?GRAVITY=0.6&PIPE_INTERVAL=75&GAP_HEIGHT=100`

**Constraints to maintain regardless of tuning:**
- `GAP_HEIGHT` must be ≥ `ghost.height * 2` to keep the game physically passable
- `GAP_MARGIN` must be ≥ `ghost.height` to prevent impossible spawns near boundaries
- `PIPE_INTERVAL` should be ≥ `REFERENCE_WIDTH / PIPE_SPEED` to avoid pipes spawning on top of each other (~400 ticks minimum for default speed)

---

## 7. Parallax Cloud System

Clouds are decorative only — they never interact with collision or scoring. They scroll continuously regardless of game state (IDLE, PLAYING, GAME_OVER).

### Initialisation

```js
function initClouds() {
  const count = randInt(CONFIG.CLOUD_COUNT_MIN, CONFIG.CLOUD_COUNT_MAX);  // 5–10
  return Array.from({ length: count }, () => ({
    x:      Math.random() * CONFIG.REFERENCE_WIDTH,
    y:      Math.random() * (CONFIG.REFERENCE_HEIGHT - CONFIG.SCORE_BAR_HEIGHT),
    width:  40 + Math.random() * 80,    // 40–120px reference width
    height: 20 + Math.random() * 30,    // 20–50px reference height
    speed:  CONFIG.PIPE_SPEED * (0.05 + Math.random() * 0.15),  // 5%–20% of pipe speed
    alpha:  0.3 + Math.random() * 0.4,  // 0.3–0.7 opacity
  }));
}
```

### Per-Tick Update (always runs)

```js
function updateClouds(clouds) {
  return clouds.map(cloud => {
    let x = cloud.x - cloud.speed;
    let y = cloud.y;
    if (x + cloud.width / 2 < 0) {
      x = CONFIG.REFERENCE_WIDTH + cloud.width / 2;
      y = Math.random() * (CONFIG.REFERENCE_HEIGHT - CONFIG.SCORE_BAR_HEIGHT);
    }
    return { ...cloud, x, y };
  });
}
```

Clouds wrap to the right edge when their centre passes off the left edge. This avoids object allocation while maintaining a continuous parallax effect.
