# JavaScript Game Coding Standards

Standards and patterns for browser-based canvas games using vanilla JavaScript. These guidelines are derived from the Flappy Kiro architecture and apply to any similar project in this workspace.

---

## 1. Project Structure

### Single-File Delivery
Games must be deliverable as a single self-contained HTML file with no external dependencies.

```
index.html          ← final deliverable (inlines all CSS + JS)
game-logic.js       ← pure functions module (for testing only)
game-logic.test.js  ← property-based + unit tests
package.json        ← dev dependencies only (jest, fast-check)
```

- All CSS goes in an inline `<style>` block
- All JavaScript goes in an inline `<script>` block
- No `src=`, `href=`, `fetch()`, or `XMLHttpRequest` references to external resources
- Assets (if any) must be embedded as `data:` URIs

---

## 2. Configuration

### Central CONFIG Object
All tunable constants must live in a single `CONFIG` object at the top of the script. Never scatter magic numbers throughout the code.

```js
const CONFIG = {
  // Group related constants with comments
  REFERENCE_WIDTH:  800,   // reference coordinate space
  REFERENCE_HEIGHT: 600,

  GRAVITY:      0.5,       // units/tick²
  TERMINAL_VEL: 10,        // units/tick (downward cap)
  FLAP_VEL:     -8,        // units/tick (upward impulse)

  PIPE_SPEED:    2,        // units/tick
  PIPE_INTERVAL: 90,       // ticks between spawns

  TICK_MS: 1000 / 60,      // fixed physics timestep
  LS_KEY:  'myGameScore',  // localStorage key
};
```

### URL Parameter Overrides
Support numeric CONFIG overrides via URL query parameters for easy tuning without editing the file:

```js
const params = new URLSearchParams(window.location.search);
for (const key of Object.keys(CONFIG)) {
  if (params.has(key)) {
    const val = parseFloat(params.get(key));
    if (!isNaN(val)) CONFIG[key] = val;  // only overrides numeric keys
  }
}
```

- String-valued keys (like `LS_KEY`) are automatically protected by the `isNaN` guard
- Example: `index.html?GRAVITY=0.3&GAP_HEIGHT=150`

---

## 3. Game Loop

### Fixed-Timestep Accumulator Pattern
Always decouple physics from rendering using a fixed-timestep accumulator. This ensures deterministic physics regardless of display refresh rate.

```js
let lastTime = 0;
let accumulator = 0;
const MAX_ACCUMULATED_MS = 5 * CONFIG.TICK_MS; // spiral-of-death guard

function loop(timestamp) {
  const elapsed = timestamp - lastTime;
  lastTime = timestamp;

  accumulator += Math.min(elapsed, MAX_ACCUMULATED_MS);

  while (accumulator >= CONFIG.TICK_MS) {
    update(state);           // fixed-timestep physics + logic
    accumulator -= CONFIG.TICK_MS;
  }

  render(state, canvas, ctx); // draw at actual frame rate
  requestAnimationFrame(loop);
}

requestAnimationFrame((t) => { lastTime = t; requestAnimationFrame(loop); });
```

- Cap the accumulator to prevent runaway catch-up ticks when the tab is backgrounded
- `update()` must be a pure function of state — no side effects outside the state object
- `render()` reads state but never modifies it

---

## 4. State Machine

### Explicit Game Modes
Use a string-literal state machine with exactly the modes the game needs. Avoid boolean flags like `isPlaying`, `isGameOver` — they create impossible combinations.

```js
// Good — one source of truth
state.mode = 'idle' | 'playing' | 'gameover'

// Bad — combinatorial explosion
state.isPlaying = true;
state.isGameOver = false;
state.isPaused = false;
```

### State Transitions
Transitions must be explicit and centralized in `update()`:

```js
function update(state) {
  if (state.mode === 'idle')     { updateIdle(state);    return; }
  if (state.mode === 'playing')  { updatePlaying(state); return; }
  if (state.mode === 'gameover') { updateGameOver(state); return; }
}
```

---

## 5. Pure Functions (Core Logic)

### Separation of Pure Logic from DOM/Canvas
All physics, collision, scoring, and persistence logic must be implemented as pure functions with no DOM or canvas references. This makes them fully testable in Node.js.

```js
// Good — pure, testable
function applyGravity(ghost) {
  const vy = Math.min(ghost.vy + CONFIG.GRAVITY, CONFIG.TERMINAL_VEL);
  return { ...ghost, vy };
}

// Bad — side effects, untestable
function applyGravity() {
  ghost.vy = Math.min(ghost.vy + CONFIG.GRAVITY, CONFIG.TERMINAL_VEL);
  canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
}
```

### Immutability in Pure Functions
Pure functions return new objects rather than mutating their inputs:

```js
// Return new object — don't mutate
function applyFlap(ghost) {
  return { ...ghost, vy: CONFIG.FLAP_VEL };
}

function moveGhost(ghost) {
  return { ...ghost, y: ghost.y + ghost.vy };
}
```

### Standard Pure Function Signatures

| Function | Signature | Notes |
|---|---|---|
| Physics | `(entity) → entity` | Returns updated entity |
| Pipe management | `(pipes, ...) → pipes` | Returns new array |
| Collision | `(ghost, pipes, ...) → boolean` | No side effects |
| Scoring | `(ghost, pipes, score) → {score, pipes}` | Returns updated values |
| Persistence | `(storage) → number` / `(storage, val) → void` | Accepts injected storage |

---

## 6. Coordinate System and Scaling

### Reference Coordinates
All game logic operates in a fixed reference space (e.g., 800×600). Never use raw canvas pixel coordinates in physics or collision code.

```js
// All positions stored in reference coords
const ghost = { x: 100, y: 300, width: 34, height: 39 };

// Scale only at render time
function renderGhost(ctx, ghost, scaleX, scaleY) {
  ctx.fillRect(
    ghost.x * scaleX,
    ghost.y * scaleY,
    ghost.width * scaleX,
    ghost.height * scaleY
  );
}
```

### Scale Factor Computation
Recompute scale factors on every canvas resize:

```js
function resizeCanvas() {
  canvas.width  = Math.max(window.innerWidth,  CONFIG.MIN_WIDTH);
  canvas.height = Math.max(window.innerHeight, CONFIG.MIN_HEIGHT);
  scaleX = canvas.width  / CONFIG.REFERENCE_WIDTH;
  scaleY = canvas.height / CONFIG.REFERENCE_HEIGHT;
}

// Debounce resize events — 100ms delay
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(resizeCanvas, 100);
});
```

---

## 7. Naming Conventions

### Variables and Functions
- `camelCase` for all variables and functions
- Verb-noun pattern for functions: `applyGravity`, `scrollPipes`, `checkCollision`, `updateScore`
- Boolean variables/functions use `is`/`has`/`can` prefix: `isGameOver`, `hasScored`, `canFlap`

### Constants
- `SCREAMING_SNAKE_CASE` for all CONFIG keys and module-level constants
- Group related constants together with a comment header

### Game Objects (Plain Objects)
- `camelCase` for object field names: `gapTop`, `gapBottom`, `bobPhase`
- Use descriptive names that match the game's domain glossary

### State Modes
- String literals in `kebab-case` or `snake_case`: `'idle'`, `'playing'`, `'gameover'`
- Define all valid modes as a comment or constant near the state definition

---

## 8. Memory Management

### Object Pooling for Frequently Spawned Entities
Avoid allocating new objects every tick for entities that are created and destroyed frequently (e.g., pipes, particles). Reuse objects from a pool instead.

```js
// Simple pipe pool
const pipePool = [];

function acquirePipe() {
  return pipePool.length > 0 ? pipePool.pop() : {};
}

function releasePipe(pipe) {
  pipePool.push(pipe);
}
```

For Flappy Kiro's pipe count (< 10 on screen at once), direct array allocation is acceptable. Use pooling when spawning > 50 objects per second.

### Avoid Per-Frame Allocations in Hot Paths
The render loop runs 60 times per second. Avoid allocating objects, arrays, or strings inside `render()` or `update()`:

```js
// Bad — allocates a new array every frame
function getVisiblePipes(pipes) {
  return pipes.filter(p => p.x > -CONFIG.PIPE_WIDTH);
}

// Good — cull once per tick, store result on state
state.pipes = cullPipes(state.pipes, canvas.width);
```

### Offscreen Canvas for Static Assets
Generate static visual assets (textures, backgrounds) once at startup using an offscreen canvas. Reuse as a pattern or `ImageBitmap` each frame:

```js
// Generate once
const bgCanvas = new OffscreenCanvas(CONFIG.REFERENCE_WIDTH, CONFIG.REFERENCE_HEIGHT);
const bgCtx = bgCanvas.getContext('2d');
// ... draw texture strokes ...
const bgPattern = ctx.createPattern(bgCanvas, 'repeat');

// Reuse every frame — no per-frame stroke recalculation
ctx.fillStyle = bgPattern;
ctx.fillRect(0, 0, canvas.width, canvas.height);
```

### Wrapping vs. Spawning for Continuous Elements
For elements that scroll continuously (clouds, background layers), wrap them around rather than destroying and creating new objects:

```js
// Wrap cloud instead of delete + new
if (cloud.x + cloud.width / 2 < 0) {
  cloud.x = CONFIG.REFERENCE_WIDTH + cloud.width / 2;
  cloud.y = randomBetween(minY, maxY);
}
```

---

## 9. Input Handling

### One Input Per Frame
Consume input flags at the start of each `update()` call to prevent multiple actions from a single user gesture:

```js
function update(state) {
  const flap = state.inputThisFrame;
  state.inputThisFrame = false;  // consume immediately

  if (flap && state.mode === 'idle') { /* transition */ }
  if (flap && state.mode === 'playing') { /* apply flap */ }
  if (flap && state.mode === 'gameover') { /* reset */ }
}

// Event listeners only set the flag — never act directly
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') state.inputThisFrame = true;
});
canvas.addEventListener('click', () => { state.inputThisFrame = true; });
canvas.addEventListener('touchstart', () => { state.inputThisFrame = true; });
```

---

## 10. Persistence

### localStorage Wrapper Pattern
Always wrap localStorage access in try/catch. Treat any failure as a silent no-op and fall back to in-memory values:

```js
function readHighScore() {
  try {
    const raw = localStorage.getItem(CONFIG.LS_KEY);
    if (raw === null) return 0;
    const parsed = parseInt(raw, 10);
    return isNaN(parsed) || parsed < 0 ? 0 : parsed;
  } catch {
    return 0;  // private browsing, quota exceeded, etc.
  }
}

function writeHighScore(score) {
  try {
    localStorage.setItem(CONFIG.LS_KEY, String(score));
  } catch {
    // silently ignore — value lives in state for this session
  }
}
```

- Never display storage errors to the player
- Always validate the stored value before using it (non-numeric, negative, null)
- Use a namespaced key to avoid collisions: `'myGameName_highScore'`

---

## 11. Testing

### Property-Based Tests for Core Logic
Use [fast-check](https://github.com/dubzzz/fast-check) for physics, collision, scoring, and scaling functions. Each property test must run a minimum of 100 iterations.

```js
import fc from 'fast-check';

// Tag format: // Feature: <name>, Property <N>: <description>
test('gravity respects terminal velocity', () => {
  fc.assert(
    fc.property(fc.float({ min: -100, max: 100 }), (vy) => {
      const result = applyGravity({ vy });
      expect(result.vy).toBeLessThanOrEqual(CONFIG.TERMINAL_VEL);
    }),
    { numRuns: 100 }
  );
});
```

### Inject Dependencies for Testability
Pass external dependencies (random number generators, storage) as parameters so tests can substitute deterministic fakes:

```js
// Accepts rng for deterministic testing
function spawnPipe(canvasW, canvasH, rng = Math.random) {
  const gapTop = GAP_MARGIN + rng() * (maxGapTop - GAP_MARGIN);
  // ...
}

// Accepts storage object for testing without real localStorage
function readHighScore(storage = localStorage) {
  // ...
}
```

### Test File Colocation
Keep test files next to the source they test:

```
game-logic.js
game-logic.test.js   ← same directory
```

---

## 12. Error Handling

### Defensive Clamping Over Assertions
In game loops, clamp values to valid ranges rather than throwing errors. A clamped value keeps the game running; an uncaught exception stops it.

```js
// Good — clamp to valid range
const gapTop = Math.max(GAP_MARGIN, Math.min(computed, maxGapTop));

// Bad — throws and crashes the game
if (gapTop < GAP_MARGIN) throw new Error('Invalid gap position');
```

### Accumulator Cap
Always cap the physics accumulator to prevent runaway catch-up after tab focus is restored:

```js
accumulator += Math.min(elapsed, MAX_ACCUMULATED_MS);
```
