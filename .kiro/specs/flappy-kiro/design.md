# Design Document: Flappy Kiro

## Overview

Flappy Kiro is a self-contained, browser-based endless scroller game delivered as a single HTML file with no external dependencies. The player controls a ghost character (the Kiro mascot) through an infinite series of pipe obstacles using gravity and flap physics. The entire game — rendering, physics, input handling, scoring, and persistence — runs client-side using HTML5 Canvas and vanilla JavaScript.

### Key Design Goals

- **Zero-dependency delivery**: One HTML file, works via `file://` protocol in Chrome, Firefox, and Edge.
- **Deterministic physics**: Fixed-timestep game loop with well-defined constants for gravity, terminal velocity, and flap impulse.
- **Responsive scaling**: All game coordinates are expressed in a 800×600 reference space and scaled to the actual canvas at render time.
- **Testable core logic**: Physics, collision, and scoring are pure functions that can be exercised by property-based tests without a DOM.
- **Easily tunable parameters**: All game constants are grouped in a single `CONFIG` object. Any value can be overridden via URL query parameters (e.g., `?gravity=0.4&flapVel=-9`) without modifying the file.

---

## Architecture

The game is structured as a single HTML file with three logical layers embedded inline:

1. **Presentation layer** — CSS resets and canvas styling (inline `<style>`)
2. **Game engine** — JavaScript game loop, state machine, physics, rendering (inline `<script>`)
3. **Persistence layer** — `localStorage` read/write for high score (part of the game engine)

### Game Loop

The engine uses `requestAnimationFrame` for rendering and a fixed-timestep accumulator for physics updates. This decouples the render rate from the physics rate, ensuring deterministic physics regardless of display refresh rate.

```
requestAnimationFrame callback
  └─ accumulate elapsed time
  └─ while (accumulator >= TICK_MS):
       update(state)          // fixed-timestep physics + logic
       accumulator -= TICK_MS
  └─ render(state, canvas)    // interpolated draw
```

`TICK_MS` is set to `1000 / 60 ≈ 16.67ms`, targeting 60 physics ticks per second.

### State Machine

The game has exactly three states:

```
┌─────────┐  flap input   ┌─────────┐  collision   ┌──────────┐
│  IDLE   │──────────────▶│ PLAYING │─────────────▶│ GAME_OVER│
└─────────┘               └─────────┘              └──────────┘
     ▲                                                    │
     └────────────────────flap input──────────────────────┘
```

- **IDLE**: Ghost bobs, no pipes scroll, no gravity applied. Prompt displayed.
- **PLAYING**: Full physics, pipe scrolling, collision detection, scoring active.
- **GAME_OVER**: All updates halted. Overlay displayed. Awaiting restart input.

### Coordinate System

All game logic operates in **reference coordinates** (800×600). A `scale` factor is computed on canvas resize:

```
scaleX = canvas.width  / REFERENCE_WIDTH   // 800
scaleY = canvas.height / REFERENCE_HEIGHT  // 600
```

Rendering transforms reference coordinates to canvas pixels. Physics and collision detection always use reference coordinates, making them independent of the actual canvas size.

---

## Components and Interfaces

### GameState Object

The entire mutable game state is held in a single plain object. This makes state transitions explicit and the logic easy to test.

```js
{
  mode: 'idle' | 'playing' | 'gameover',

  ghost: {
    x: number,        // reference x (fixed at ~100)
    y: number,        // reference y (varies)
    vy: number,       // vertical velocity (ref units/tick)
    width: number,    // reference width
    height: number,   // reference height
  },

  pipes: Pipe[],      // active pipe pairs
  tickCount: number,  // ticks elapsed since Playing started
  score: number,      // current session score
  highScore: number,  // persisted high score

  clouds: Cloud[],    // decorative background clouds
  bobPhase: number,   // idle bob animation phase (radians)

  inputThisFrame: boolean,  // flap consumed flag
}
```

### Pipe Object

```js
{
  x: number,          // left edge in reference coords
  gapTop: number,     // y of top of gap
  gapBottom: number,  // y of bottom of gap (gapTop + GAP_HEIGHT)
  scored: boolean,    // true once ghost has passed this pipe
}
```

Derived pipe rectangles (for rendering and collision) are computed from `x`, `gapTop`, `gapBottom`, and the canvas height. The pipe body width is a constant (`PIPE_WIDTH = 52`). The cap extends 6px on each side (`CAP_OVERHANG = 6`), making cap width `PIPE_WIDTH + 12`.

### Cloud Object

```js
{
  x: number,       // reference x of cloud center
  y: number,       // reference y of cloud center
  width: number,   // reference width
  height: number,  // reference height
  speed: number,   // drift speed in ref units/tick (5%–20% of PIPE_SPEED)
  alpha: number,   // opacity 0.3–0.7
}
```

### Configuration

All tunable game constants are grouped into a single `CONFIG` object at the top of the script. This replaces the previous flat `const` declarations and makes it easy to locate and adjust any parameter.

```js
const CONFIG = {
  // Reference dimensions
  REFERENCE_WIDTH:  800,
  REFERENCE_HEIGHT: 600,
  MIN_WIDTH:        320,
  MIN_HEIGHT:       480,

  // Physics
  GRAVITY:       0.5,   // units/tick²
  TERMINAL_VEL:  10,    // units/tick (downward)
  FLAP_VEL:      -8,    // units/tick (upward)

  // Pipes
  PIPE_SPEED:    2,     // units/tick
  PIPE_INTERVAL: 90,    // ticks between spawns
  GAP_HEIGHT:    120,   // reference pixels
  GAP_MARGIN:    50,    // min distance from top/bottom edge
  PIPE_WIDTH:    52,    // reference pixels
  CAP_OVERHANG:  6,     // reference pixels each side

  // Scoring / UI
  SCORE_BAR_HEIGHT: 40,    // reference pixels
  GHOST_SIZE_RATIO: 0.065, // ghost height as fraction of canvas height

  // Clouds
  CLOUD_COUNT_MIN: 5,
  CLOUD_COUNT_MAX: 10,

  // Timing
  TICK_MS: 1000 / 60,

  // Storage
  LS_KEY: 'flappyKiroHighScore',
};
```

`CLOUD_SPEED_MIN` and `CLOUD_SPEED_MAX` are derived at runtime as `CONFIG.PIPE_SPEED * 0.05` and `CONFIG.PIPE_SPEED * 0.20` respectively, so they automatically reflect any override to `PIPE_SPEED`.

#### URL Query Parameter Overrides

Immediately after the `CONFIG` declaration, the following block applies any URL query parameter overrides:

```js
const params = new URLSearchParams(window.location.search);
for (const key of Object.keys(CONFIG)) {
  if (params.has(key)) {
    const val = parseFloat(params.get(key));
    if (!isNaN(val)) CONFIG[key] = val;
  }
}
```

- Only **numeric** keys are overridable this way. String-valued keys such as `LS_KEY` are skipped because `parseFloat('flappyKiroHighScore')` returns `NaN` and the guard `!isNaN(val)` prevents the assignment.
- If a query parameter is absent or its value is not a valid finite number, the `CONFIG` default is preserved unchanged.
- Example usage: `index.html?GRAVITY=0.4&FLAP_VEL=-9&GAP_HEIGHT=150`

All other code throughout the script references `CONFIG.GRAVITY`, `CONFIG.PIPE_SPEED`, `CONFIG.FLAP_VEL`, etc. instead of bare constants.

### Core Functions (Pure)

These functions contain no DOM or canvas references and are fully unit/property testable:

| Function | Signature | Description |
|---|---|---|
| `applyGravity` | `(ghost) → ghost` | Adds GRAVITY to vy, clamps to TERMINAL_VEL |
| `applyFlap` | `(ghost) → ghost` | Sets vy to FLAP_VEL |
| `moveGhost` | `(ghost) → ghost` | Adds vy to y |
| `clampGhostTop` | `(ghost) → ghost` | Clamps y to top boundary, sets vy=0 |
| `scrollPipes` | `(pipes) → pipes` | Subtracts PIPE_SPEED from each pipe's x |
| `cullPipes` | `(pipes, canvasW) → pipes` | Removes pipes scrolled off left edge |
| `spawnPipe` | `(canvasW, canvasH, rng) → Pipe` | Creates a new pipe with random gap position |
| `checkCollision` | `(ghost, pipes, canvasH, scoreBarH) → boolean` | AABB collision test |
| `updateScore` | `(ghost, pipes, score) → {score, pipes}` | Increments score when ghost passes pipe center |
| `readHighScore` | `(storage) → number` | Reads and validates high score from storage |
| `writeHighScore` | `(storage, score) → void` | Writes high score to storage |

---

## Data Models

### AABB Collision Rectangles

Collision is axis-aligned bounding box (AABB). All rectangles are expressed as `{x, y, w, h}` in reference coordinates.

**Ghost bounding box:**
```
{ x: ghost.x, y: ghost.y, w: ghost.width, h: ghost.height }
```

**Pipe body rectangles** (per pipe pair):
```
// Top pipe body
{ x: pipe.x, y: 0, w: PIPE_WIDTH, h: pipe.gapTop }

// Bottom pipe body
{ x: pipe.x, y: pipe.gapBottom, w: PIPE_WIDTH, h: canvasH - pipe.gapBottom - SCORE_BAR_HEIGHT }

// Top pipe cap (at the bottom of the top pipe)
{ x: pipe.x - CAP_OVERHANG, y: pipe.gapTop - CAP_HEIGHT, w: PIPE_WIDTH + 2*CAP_OVERHANG, h: CAP_HEIGHT }

// Bottom pipe cap (at the top of the bottom pipe)
{ x: pipe.x - CAP_OVERHANG, y: pipe.gapBottom, w: PIPE_WIDTH + 2*CAP_OVERHANG, h: CAP_HEIGHT }
```

**Boundary collision:**
- Top: `ghost.y < 0`
- Bottom (score bar): `ghost.y + ghost.height >= canvasH - SCORE_BAR_HEIGHT`

### AABB Overlap Test

```js
function aabbOverlap(a, b) {
  return a.x < b.x + b.w &&
         a.x + a.w > b.x &&
         a.y < b.y + b.h &&
         a.y + a.h > b.y;
}
```

### High Score Persistence

- **Storage key**: `'flappyKiroHighScore'`
- **Read**: `parseInt(localStorage.getItem(LS_KEY), 10)` — if `NaN` or missing, treat as `0`
- **Write**: `localStorage.setItem(LS_KEY, String(newScore))` — wrapped in `try/catch` to handle unavailable storage silently
- **In-memory fallback**: If `localStorage` throws, the high score is maintained in the `GameState` object for the session

### Responsive Scaling Model

```
effectiveWidth  = Math.max(window.innerWidth,  MIN_WIDTH)
effectiveHeight = Math.max(window.innerHeight, MIN_HEIGHT)

canvas.width  = effectiveWidth
canvas.height = effectiveHeight

scaleX = effectiveWidth  / REFERENCE_WIDTH
scaleY = effectiveHeight / REFERENCE_HEIGHT
```

On resize, the canvas dimensions are updated and `scaleX`/`scaleY` are recomputed. All pipe positions, ghost positions, and cloud positions are stored in reference coordinates and multiplied by the scale factors only at render time.

### Parallax Cloud Model

Clouds are initialized once at game start with random positions, sizes, speeds, and opacities. They wrap around: when a cloud's right edge scrolls off the left edge of the canvas, it is repositioned to the right edge with a new random y position. This creates a continuous parallax background without allocating new objects.

```
cloud.x -= cloud.speed  // each tick (always, regardless of game state)
if (cloud.x + cloud.width/2 < 0):
    cloud.x = REFERENCE_WIDTH + cloud.width/2
    cloud.y = random(cloud.height/2, REFERENCE_HEIGHT - SCORE_BAR_HEIGHT - cloud.height/2)
```

### Sketchy Background Texture

The sketchy texture is generated once at startup by drawing a set of short, slightly-rotated, low-opacity strokes onto an offscreen canvas. This offscreen canvas is then used as a pattern fill on the main canvas background each frame, avoiding per-frame stroke recalculation.

```
offscreenCanvas = new OffscreenCanvas(REFERENCE_WIDTH, REFERENCE_HEIGHT)
// draw N random short strokes with ctx.strokeStyle = 'rgba(100,149,237,0.15)'
// store as ImageBitmap or use as pattern
```

### Idle Bob Animation

The ghost's y position during IDLE state is computed from a sine wave:

```
ghost.y = GHOST_BASE_Y + BOB_AMPLITUDE * Math.sin(bobPhase)
bobPhase += BOB_SPEED  // BOB_SPEED chosen so period ≈ 1.5s at 60fps
```

`BOB_AMPLITUDE = 7` (within the 5–10px requirement), `BOB_SPEED = (2 * Math.PI) / 90` (period = 90 ticks = 1.5s at 60fps).

---


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The following properties are derived from the acceptance criteria. They are universally quantified statements suitable for property-based testing using a library such as [fast-check](https://github.com/dubzzz/fast-check) (JavaScript).

---

### Property 1: Gravity increases velocity and respects terminal velocity

*For any* ghost with any vertical velocity `vy`, after applying `applyGravity`, the resulting velocity `vy'` satisfies:
- If `vy + GRAVITY <= TERMINAL_VEL`, then `vy' = vy + GRAVITY`
- In all cases, `vy' <= TERMINAL_VEL`

**Validates: Requirements 3.1, 3.3**

---

### Property 2: Ghost position updates by current velocity

*For any* ghost with any position `y` and any velocity `vy`, after applying `moveGhost`, the resulting position `y'` satisfies `y' = y + vy`.

**Validates: Requirements 3.2**

---

### Property 3: Flap always sets velocity to FLAP_VEL

*For any* ghost with any vertical velocity `vy`, after applying `applyFlap`, the resulting velocity is always exactly `FLAP_VEL` (−8), regardless of the prior velocity.

**Validates: Requirements 3.4, 2.1, 2.2**

---

### Property 4: Top-boundary clamp prevents ghost from going above canvas

*For any* ghost position where `y + FLAP_VEL < 0` (i.e., a flap would push the ghost above the top), after applying `clampGhostTop`, the ghost's `y` is clamped to `0` and `vy` is set to `0`.

**Validates: Requirements 2.6**

---

### Property 5: Multiple flap inputs in one frame are treated as one

*For any* ghost state in PLAYING mode, applying N ≥ 1 flap inputs within a single frame produces the same result as applying exactly one flap: `vy = FLAP_VEL`.

**Validates: Requirements 2.5**

---

### Property 6: Pipe scrolling decreases all pipe x-positions by PIPE_SPEED

*For any* non-empty array of pipes, after applying `scrollPipes`, each pipe's `x` decreases by exactly `PIPE_SPEED` (2). The number of pipes in the array is unchanged by scrolling alone.

**Validates: Requirements 4.2**

---

### Property 7: Pipe culling removes exactly the off-screen pipes

*For any* array of pipes, after applying `cullPipes`, the resulting array contains exactly those pipes whose `x + PIPE_WIDTH >= 0` (i.e., still at least partially on screen). No pipe that is still on screen is removed.

**Validates: Requirements 4.5**

---

### Property 8: Spawned pipe gap satisfies all positional constraints

*For any* random value used to position a newly spawned pipe on a canvas of height `H`, the resulting pipe satisfies all of:
- `gapBottom - gapTop == GAP_HEIGHT` (gap is exactly 120px)
- `gapTop >= GAP_MARGIN` (top of gap at least 50px from top)
- `gapBottom <= H - SCORE_BAR_HEIGHT - GAP_MARGIN` (bottom of gap at least 50px from playable bottom)

**Validates: Requirements 4.3**

---

### Property 9: Pipe spawn occurs at exactly every PIPE_INTERVAL ticks

*For any* tick count `t`, a pipe is spawned if and only if `t % PIPE_INTERVAL == 0` (and `t > 0`). For all other tick counts, no pipe is spawned.

**Validates: Requirements 4.1**

---

### Property 10: AABB collision is detected for any overlapping ghost/pipe configuration

*For any* ghost bounding box and any pipe rectangle that geometrically overlap (i.e., their x-ranges and y-ranges both intersect), `checkCollision` returns `true`. Conversely, for any ghost bounding box and pipe rectangle that do not overlap, `checkCollision` returns `false`.

**Validates: Requirements 5.1**

---

### Property 11: Boundary collision is detected for any out-of-bounds ghost position

*For any* ghost whose bounding box extends above the top boundary (`y < 0`) or reaches/exceeds the score bar top (`y + height >= canvasH - SCORE_BAR_HEIGHT`), `checkCollision` returns `true`.

**Validates: Requirements 5.2, 5.3**

---

### Property 12: Inactive game states preserve all game data

*For any* game state in IDLE or GAME_OVER mode, applying one or more update ticks leaves ghost position, ghost velocity, pipe positions, and score all unchanged.

**Validates: Requirements 1.5, 5.4**

---

### Property 13: Score increments exactly once per pipe passage

*For any* ghost/pipe configuration where the ghost's horizontal center has passed the pipe's right edge and `pipe.scored == false`, `updateScore` increments the score by exactly 1 and sets `pipe.scored = true`. Calling `updateScore` again on the same pipe (with `pipe.scored == true`) does not increment the score again.

**Validates: Requirements 6.1**

---

### Property 14: High score updates when current score exceeds it

*For any* current score `s` and stored high score `h` where `s > h`, the high score update logic produces a new high score equal to `s`. For any `s <= h`, the high score remains `h`.

**Validates: Requirements 6.4**

---

### Property 15: Game reset preserves high score and zeroes session score

*For any* GAME_OVER state with any score `s` and high score `h`, after resetting to IDLE, the new state has `score = 0` and `highScore = h` (unchanged).

**Validates: Requirements 6.5**

---

### Property 16: readHighScore is robust to any storage content

*For any* value stored under the high score key — including valid integers, floating-point strings, non-numeric strings, empty strings, `null`, and `undefined` — `readHighScore` returns a non-negative integer: the stored value if it is a valid non-negative integer, or `0` otherwise. If storage throws an exception, `readHighScore` returns `0` without propagating the error.

**Validates: Requirements 1.2, 7.2, 7.3, 7.5**

---

### Property 17: Canvas scaling factors are correct for any viewport size

*For any* canvas dimensions `(w, h)` where `w >= MIN_WIDTH` and `h >= MIN_HEIGHT`, the computed scale factors satisfy `scaleX = w / REFERENCE_WIDTH` and `scaleY = h / REFERENCE_HEIGHT`.

**Validates: Requirements 9.3**

---

### Property 18: Canvas dimensions are clamped to minimum size

*For any* viewport dimensions `(vw, vh)`, the effective canvas dimensions satisfy `canvasW = max(vw, MIN_WIDTH)` and `canvasH = max(vh, MIN_HEIGHT)`.

**Validates: Requirements 9.4**

---

### Property 19: Cloud initialization produces valid count and speed range

*For any* cloud initialization, the resulting cloud array has between `CLOUD_COUNT_MIN` (5) and `CLOUD_COUNT_MAX` (10) clouds, and each cloud's speed is in the range `[CLOUD_SPEED_MIN, CLOUD_SPEED_MAX]` (i.e., 5%–20% of `PIPE_SPEED`).

**Validates: Requirements 8.2**

---

### Property 20: Ghost size is within the required fraction of canvas height

*For any* canvas height `h`, the ghost's rendered height satisfies `0.05 * h <= ghostHeight <= 0.08 * h`.

**Validates: Requirements 8.3**

---

### Property 21: URL parameter overrides replace CONFIG defaults for any valid numeric key

*For any* key `K` in `CONFIG` whose default value is a number `D`, if the URL contains the query parameter `?K=V` where `V` parses to a valid finite number, then after initialization `CONFIG[K] === V`. If `V` is not a valid number (e.g., empty string, non-numeric text, `NaN`) or the parameter `K` is absent from the URL, then `CONFIG[K] === D` (the default is preserved unchanged). String-valued keys (such as `LS_KEY`) are never overwritten by this mechanism.

**Validates: Configuration system requirement**

---

## Error Handling

### localStorage Unavailability

`localStorage` may be unavailable in private browsing mode or when storage quota is exceeded. All reads and writes are wrapped in `try/catch`:

```js
function readHighScore() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw === null) return 0;
    const parsed = parseInt(raw, 10);
    return isNaN(parsed) || parsed < 0 ? 0 : parsed;
  } catch {
    return 0;
  }
}

function writeHighScore(score) {
  try {
    localStorage.setItem(LS_KEY, String(score));
  } catch {
    // silently ignore — high score maintained in memory
  }
}
```

### Canvas Resize Race Condition

The `resize` event is debounced with a 100ms delay to avoid excessive recalculations during continuous window dragging. The debounce uses `clearTimeout`/`setTimeout`.

### requestAnimationFrame Timing

If a frame takes longer than expected (e.g., tab is backgrounded), the accumulator is capped at `MAX_ACCUMULATED_MS = 5 * TICK_MS` to prevent a "spiral of death" where the game tries to catch up with too many physics ticks at once.

### Invalid Random Values

`spawnPipe` uses `Math.random()` internally. The gap position calculation clamps the result to the valid range even if floating-point arithmetic produces edge values:

```js
const minGapTop = GAP_MARGIN;
const maxGapTop = REFERENCE_HEIGHT - SCORE_BAR_HEIGHT - GAP_MARGIN - GAP_HEIGHT;
const gapTop = minGapTop + Math.random() * (maxGapTop - minGapTop);
```

This guarantees the gap constraints are always satisfied regardless of the random value.

---

## Testing Strategy

### Overview

The game's core logic is implemented as pure functions (no DOM, no canvas context) that can be tested in isolation using Node.js. The testing strategy uses a dual approach:

- **Property-based tests** for universal invariants (physics, collision, scoring, scaling)
- **Unit/example tests** for specific behaviors (state transitions, rendering checks, edge cases)

### Property-Based Testing Library

Use **[fast-check](https://github.com/dubzzz/fast-check)** for JavaScript property-based testing. Each property test runs a minimum of **100 iterations** with randomly generated inputs.

```js
// Example property test structure
import fc from 'fast-check';
import { applyGravity } from './game-logic.js';

// Feature: flappy-kiro, Property 1: Gravity increases velocity and respects terminal velocity
test('gravity increases velocity and respects terminal velocity', () => {
  fc.assert(
    fc.property(
      fc.float({ min: -100, max: 100 }),
      (vy) => {
        const ghost = { vy };
        const result = applyGravity(ghost);
        if (vy + GRAVITY <= TERMINAL_VEL) {
          expect(result.vy).toBeCloseTo(vy + GRAVITY);
        }
        expect(result.vy).toBeLessThanOrEqual(TERMINAL_VEL);
      }
    ),
    { numRuns: 100 }
  );
});
```

### Test File Structure

Since the game is a single HTML file, the pure logic functions should be extractable into a separate module for testing:

```
game-logic.js       // pure functions (physics, collision, scoring, scaling)
game-logic.test.js  // property and unit tests
index.html          // final single-file delivery (inlines game-logic.js)
```

### Property Test Tags

Each property test must include a comment tag referencing the design property:

```
// Feature: flappy-kiro, Property {N}: {property_text}
```

### Property Tests (one test per property)

| Property | Test Description | Arbitraries |
|---|---|---|
| P1 | Gravity velocity update | `fc.float({min: -100, max: 100})` for vy |
| P2 | Ghost position update | `fc.float()` for y, `fc.float()` for vy |
| P3 | Flap sets velocity | `fc.float({min: -100, max: 100})` for vy |
| P4 | Top boundary clamp | `fc.float({min: -50, max: -1})` for y after flap |
| P5 | One flap per frame | `fc.integer({min: 2, max: 20})` for N inputs |
| P6 | Pipe scroll speed | `fc.array(pipeArbitrary, {minLength: 1})` |
| P7 | Pipe culling | `fc.array(pipeArbitrary)` with mixed on/off-screen |
| P8 | Spawned pipe gap constraints | `fc.float({min: 0, max: 1})` for random value |
| P9 | Pipe spawn interval | `fc.integer({min: 1, max: 1000})` for tick count |
| P10 | AABB collision detection | `fc.record({...})` for overlapping/non-overlapping rects |
| P11 | Boundary collision | `fc.float()` for ghost y positions |
| P12 | Inactive state preservation | `fc.record({...})` for IDLE/GAME_OVER states |
| P13 | Score increments once per pipe | `fc.record({...})` for ghost/pipe configurations |
| P14 | High score update logic | `fc.integer({min: 0})` for score and highScore |
| P15 | Game reset preserves high score | `fc.record({...})` for GAME_OVER states |
| P16 | readHighScore robustness | `fc.oneof(fc.string(), fc.constant(null))` |
| P17 | Scale factor correctness | `fc.integer({min: 320, max: 4000})` for w, h |
| P18 | Canvas minimum clamp | `fc.integer({min: 1, max: 400})` for vw, vh |
| P19 | Cloud initialization | `fc.integer({min: 0, max: 100})` as seed |
| P20 | Ghost size fraction | `fc.integer({min: 480, max: 2000})` for canvas height |
| P21 | URL param CONFIG override | `fc.record({key: fc.constantFrom(...numericKeys), value: fc.float({min: -1000, max: 1000})})` |

### Unit/Example Tests

| Criterion | Test Description |
|---|---|
| 1.1 | Initial render contains canvas, ghost, score bar |
| 1.4 | IDLE state shows start prompt |
| 2.3 | IDLE → PLAYING transition on flap |
| 2.4 | GAME_OVER → IDLE transition on flap |
| 5.5 | GAME_OVER overlay shows correct text |
| 6.2 | Score bar updates in same frame as increment |
| 7.1 | readHighScore reads from correct localStorage key |
| 8.1 | Background renders with sketchy texture |
| 9.1 | Canvas fills viewport on load |
| Config | URL param overrides CONFIG value for valid numeric keys |
| Config | URL param is ignored for non-numeric or absent values |

### Smoke Tests

| Criterion | Test Description |
|---|---|
| 8.6 | Frame rate targets 60fps (manual profiling) |
| 9.2 | Canvas resizes within 100ms of resize event |
| 10.1 | Output is a single HTML file |
| 10.2 | No network requests made |
| 10.3 | Runs in Chrome, Firefox, Edge via file:// |
