# Implementation Plan: Flappy Kiro

## Overview

Implement Flappy Kiro as a single self-contained HTML file with inline CSS and JavaScript. The implementation follows a bottom-up approach: pure game logic functions first (physics, collision, scoring, persistence), then the game engine (state machine, loop, input), then rendering (background, clouds, ghost, pipes, UI), and finally assembly into the single-file deliverable. A parallel `game-logic.js` module is extracted for testing with fast-check property-based tests and Jest unit tests.

## Tasks

- [ ] 1. Set up project structure and test scaffolding
  - Create `game-logic.js` as the pure-functions module (no DOM or canvas references)
  - Create `game-logic.test.js` with Jest + fast-check configured
  - Create `index.html` as the single-file game shell (empty canvas + script stub)
  - Add `package.json` with `jest`, `fast-check`, and `@jest/globals` as dev dependencies
  - Configure Jest for ES module support (`"type": "module"` or Babel transform)
  - _Requirements: 10.1, 10.2_

- [ ] 2. Implement CONFIG object and URL parameter override system
  - [ ] 2.1 Define the `CONFIG` object with all constants
    - Declare all constants: `GRAVITY` (0.5), `TERMINAL_VEL` (10), `FLAP_VEL` (-8), `PIPE_SPEED` (2), `PIPE_INTERVAL` (90), `GAP_HEIGHT` (120), `GAP_MARGIN` (50), `PIPE_WIDTH` (52), `CAP_OVERHANG` (6), `SCORE_BAR_HEIGHT` (40), `GHOST_SIZE_RATIO` (0.065), `CLOUD_COUNT_MIN` (5), `CLOUD_COUNT_MAX` (10), `TICK_MS` (1000/60), `LS_KEY` ('flappyKiroHighScore'), `REFERENCE_WIDTH` (800), `REFERENCE_HEIGHT` (600), `MIN_WIDTH` (320), `MIN_HEIGHT` (480)
    - Export `CONFIG` from `game-logic.js`
    - _Requirements: 3.1, 3.3, 3.4, 4.1, 4.2, 4.3, 9.4_

  - [ ] 2.2 Implement URL query parameter override block
    - Parse `window.location.search` with `URLSearchParams`
    - Override only numeric `CONFIG` keys where `parseFloat` returns a valid finite number
    - Skip string-valued keys (e.g., `LS_KEY`) via `!isNaN(val)` guard
    - _Requirements: 10.1 (configuration system)_

  - [ ]* 2.3 Write property test for URL parameter CONFIG override
    - **Property 21: URL parameter overrides replace CONFIG defaults for any valid numeric key**
    - **Validates: Requirements — configuration system**


- [ ] 3. Implement core physics pure functions
  - [ ] 3.1 Implement `applyGravity(ghost) → ghost`
    - Add `CONFIG.GRAVITY` to `ghost.vy`; clamp result to `CONFIG.TERMINAL_VEL`
    - Return new ghost object (do not mutate)
    - _Requirements: 3.1, 3.3_

  - [ ]* 3.2 Write property test for `applyGravity`
    - **Property 1: Gravity increases velocity and respects terminal velocity**
    - **Validates: Requirements 3.1, 3.3**

  - [ ] 3.3 Implement `applyFlap(ghost) → ghost`
    - Set `ghost.vy` to `CONFIG.FLAP_VEL` unconditionally (overwrites current velocity)
    - Return new ghost object
    - _Requirements: 3.4, 2.1, 2.2_

  - [ ]* 3.4 Write property test for `applyFlap`
    - **Property 3: Flap always sets velocity to FLAP_VEL**
    - **Validates: Requirements 3.4, 2.1, 2.2**

  - [ ] 3.5 Implement `moveGhost(ghost) → ghost`
    - Add `ghost.vy` to `ghost.y`; return new ghost object
    - _Requirements: 3.2_

  - [ ]* 3.6 Write property test for `moveGhost`
    - **Property 2: Ghost position updates by current velocity**
    - **Validates: Requirements 3.2**

  - [ ] 3.7 Implement `clampGhostTop(ghost) → ghost`
    - If `ghost.y < 0`, set `y = 0` and `vy = 0`; return new ghost object
    - _Requirements: 2.6_

  - [ ]* 3.8 Write property test for `clampGhostTop`
    - **Property 4: Top-boundary clamp prevents ghost from going above canvas**
    - **Validates: Requirements 2.6**

- [ ] 4. Checkpoint — Ensure all physics tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 5. Implement pipe management pure functions
  - [ ] 5.1 Implement `scrollPipes(pipes) → pipes`
    - Subtract `CONFIG.PIPE_SPEED` from each pipe's `x`; return new array
    - _Requirements: 4.2_

  - [ ]* 5.2 Write property test for `scrollPipes`
    - **Property 6: Pipe scrolling decreases all pipe x-positions by PIPE_SPEED**
    - **Validates: Requirements 4.2**

  - [ ] 5.3 Implement `cullPipes(pipes) → pipes`
    - Remove pipes where `pipe.x + CONFIG.PIPE_WIDTH < 0` (right edge off left of canvas)
    - _Requirements: 4.5_

  - [ ]* 5.4 Write property test for `cullPipes`
    - **Property 7: Pipe culling removes exactly the off-screen pipes**
    - **Validates: Requirements 4.5**

  - [ ] 5.5 Implement `spawnPipe(canvasW, canvasH, rng) → Pipe`
    - Accept optional `rng` function (defaults to `Math.random`) for deterministic testing
    - Compute `gapTop` in range `[GAP_MARGIN, canvasH - SCORE_BAR_HEIGHT - GAP_MARGIN - GAP_HEIGHT]`
    - Set `gapBottom = gapTop + GAP_HEIGHT`, `x = canvasW`, `scored = false`
    - _Requirements: 4.3_

  - [ ]* 5.6 Write property test for `spawnPipe`
    - **Property 8: Spawned pipe gap satisfies all positional constraints**
    - **Validates: Requirements 4.3**

  - [ ] 5.7 Implement `getPipeRects(pipe, canvasH, scoreBarH) → rect[]`
    - Return array of four `{x, y, w, h}` rectangles: top body, top cap, bottom cap, bottom body
    - Top cap: `{ x: pipe.x - CAP_OVERHANG, y: pipe.gapTop - CAP_HEIGHT, w: PIPE_WIDTH + 2*CAP_OVERHANG, h: CAP_HEIGHT }`
    - Bottom cap: `{ x: pipe.x - CAP_OVERHANG, y: pipe.gapBottom, w: PIPE_WIDTH + 2*CAP_OVERHANG, h: CAP_HEIGHT }`
    - Used by both collision detection and rendering
    - _Requirements: 4.4, 5.1_

  - [ ] 5.8 Implement pipe spawn interval check in game update
    - Spawn a new pipe when `tickCount % CONFIG.PIPE_INTERVAL === 0 && tickCount > 0`
    - _Requirements: 4.1_

  - [ ]* 5.9 Write property test for pipe spawn interval
    - **Property 9: Pipe spawn occurs at exactly every PIPE_INTERVAL ticks**
    - **Validates: Requirements 4.1**


- [ ] 6. Implement collision detection pure functions
  - [ ] 6.1 Implement `aabbOverlap(a, b) → boolean`
    - Standard AABB overlap test using `{x, y, w, h}` rectangles
    - `a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y`
    - _Requirements: 5.1_

  - [ ] 6.2 Implement `checkCollision(ghost, pipes, canvasH, scoreBarH) → boolean`
    - Build ghost bounding box `{x: ghost.x, y: ghost.y, w: ghost.width, h: ghost.height}`
    - Check top boundary: `ghost.y < 0`
    - Check bottom boundary: `ghost.y + ghost.height >= canvasH - scoreBarH`
    - Use `getPipeRects` to get all four rectangles per pipe; test each with `aabbOverlap`
    - Return `true` on any overlap or boundary breach
    - _Requirements: 5.1, 5.2, 5.3_

  - [ ]* 6.3 Write property test for AABB collision detection
    - **Property 10: AABB collision is detected for any overlapping ghost/pipe configuration**
    - **Validates: Requirements 5.1**

  - [ ]* 6.4 Write property test for boundary collision
    - **Property 11: Boundary collision is detected for any out-of-bounds ghost position**
    - **Validates: Requirements 5.2, 5.3**

- [ ] 7. Checkpoint — Ensure all collision tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 8. Implement scoring and high score pure functions
  - [ ] 8.1 Implement `updateScore(ghost, pipes, score) → {score, pipes}`
    - Increment score by 1 for each pipe where ghost's horizontal center (`ghost.x + ghost.width / 2`) has passed the pipe's right edge (`pipe.x + CONFIG.PIPE_WIDTH`) and `pipe.scored === false`
    - Set `pipe.scored = true` atomically with the increment
    - Return updated `{score, pipes}`
    - _Requirements: 6.1, 6.2_

  - [ ]* 8.2 Write property test for `updateScore`
    - **Property 13: Score increments exactly once per pipe passage**
    - **Validates: Requirements 6.1**

  - [ ] 8.3 Implement high score update logic
    - On GAME_OVER transition: if `score > highScore`, update `highScore` and call `writeHighScore`
    - _Requirements: 6.3, 6.4_

  - [ ]* 8.4 Write property test for high score update logic
    - **Property 14: High score updates when current score exceeds it**
    - **Validates: Requirements 6.4**

  - [ ] 8.5 Implement `readHighScore(storage) → number`
    - Read from `storage.getItem(CONFIG.LS_KEY)`; parse with `parseInt(raw, 10)`
    - Return `0` for `null`, `NaN`, negative values, or thrown exceptions
    - Wrap in `try/catch`; never propagate storage errors
    - _Requirements: 7.1, 7.2, 7.3, 7.5_

  - [ ]* 8.6 Write property test for `readHighScore`
    - **Property 16: readHighScore is robust to any storage content**
    - **Validates: Requirements 1.2, 7.2, 7.3, 7.5**

  - [ ] 8.7 Implement `writeHighScore(storage, score) → void`
    - Write `String(score)` via `storage.setItem(CONFIG.LS_KEY, ...)`
    - Wrap in `try/catch`; silently ignore errors (private browsing, quota exceeded)
    - _Requirements: 7.4, 7.5_

- [ ] 9. Implement cloud management pure functions
  - [ ] 9.1 Implement `initClouds() → Cloud[]`
    - Create between `CLOUD_COUNT_MIN` and `CLOUD_COUNT_MAX` cloud objects
    - Each cloud: random `x` (0–REFERENCE_WIDTH), `y` (0–REFERENCE_HEIGHT minus score bar), `width` (40–120px), `height` (20–50px), `speed` (PIPE_SPEED × 5%–20%), `alpha` (0.3–0.7)
    - _Requirements: 8.2_

  - [ ]* 9.2 Write property test for `initClouds`
    - **Property 19: Cloud initialization produces valid count and speed range**
    - **Validates: Requirements 8.2**

  - [ ] 9.3 Implement `updateClouds(clouds) → clouds`
    - Subtract `cloud.speed` from `cloud.x` each tick (runs every tick regardless of game state)
    - When `cloud.x + cloud.width / 2 < 0`, wrap to right edge with new random `y`
    - Return new array (pure function, no mutation)
    - _Requirements: 8.2_


- [ ] 10. Implement game state management and state machine
  - [ ] 10.1 Define the `GameState` object factory / initial state
    - Fields: `mode` ('idle'), `ghost` (x≈100, y centered, vy=0, width/height from GHOST_SIZE_RATIO×REFERENCE_HEIGHT), `pipes` ([]), `tickCount` (0), `score` (0), `highScore` (from `readHighScore`), `clouds` (from `initClouds`), `bobPhase` (0), `inputThisFrame` (false)
    - _Requirements: 1.1, 1.2, 3.2_

  - [ ] 10.2 Implement `updateIdle(state)` — IDLE state tick
    - Advance `bobPhase` by `BOB_SPEED = (2 * Math.PI) / 90` each tick
    - Update clouds via `updateClouds`
    - Consume `inputThisFrame`; if true, transition to PLAYING and apply flap
    - Do NOT apply gravity or scroll pipes
    - _Requirements: 1.3, 1.5, 2.3_

  - [ ] 10.3 Implement `updatePlaying(state)` — PLAYING state tick
    - Follow the exact update order: consume input → apply flap → apply gravity → move ghost → clamp top → scroll pipes → cull pipes → spawn pipe (if interval) → update score → check collision → increment tickCount
    - On collision: set `mode = 'gameover'`, update high score if needed, call `writeHighScore`
    - Update clouds via `updateClouds`
    - _Requirements: 2.1, 2.2, 2.5, 3.1–3.4, 4.1–4.5, 5.1–5.4, 6.1–6.4_

  - [ ] 10.4 Implement `updateGameOver(state)` — GAME_OVER state tick
    - Update clouds via `updateClouds` (clouds keep scrolling)
    - Consume `inputThisFrame`; if true, reset to IDLE: `score=0`, `pipes=[]`, `tickCount=0`, ghost to initial position, `mode='idle'`
    - Preserve `highScore` across reset
    - _Requirements: 2.4, 5.4, 6.5_

  - [ ]* 10.5 Write property test for inactive state preservation
    - **Property 12: Inactive game states preserve all game data**
    - **Validates: Requirements 1.5, 5.4**

  - [ ]* 10.6 Write property test for game reset preserving high score
    - **Property 15: Game reset preserves high score and zeroes session score**
    - **Validates: Requirements 6.5**

- [ ] 11. Implement the fixed-timestep game loop and input handling
  - [ ] 11.1 Implement the `requestAnimationFrame` game loop with accumulator
    - Accumulate elapsed time; run `update(state)` while `accumulator >= CONFIG.TICK_MS`
    - Cap accumulator at `MAX_ACCUMULATED_MS = 5 * CONFIG.TICK_MS` to prevent spiral of death
    - Call `render(state, canvas, ctx)` after all physics ticks each frame
    - _Requirements: 8.6_

  - [ ] 11.2 Implement input event listeners (keydown spacebar, canvas click, canvas touchstart)
    - Set `state.inputThisFrame = true` on spacebar keydown or canvas click/touchstart
    - Event listeners only set the flag — never act directly on state
    - Flag is consumed at the start of each `update` call (one flap per frame)
    - _Requirements: 2.1, 2.2, 2.5_

  - [ ]* 11.3 Write property test for one-flap-per-frame enforcement
    - **Property 5: Multiple flap inputs in one frame are treated as one**
    - **Validates: Requirements 2.5**

- [ ] 12. Checkpoint — Ensure all state machine and loop tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 13. Implement responsive canvas sizing
  - [ ] 13.1 Implement canvas resize logic
    - On load and on `resize` event: `canvas.width = Math.max(window.innerWidth, MIN_WIDTH)`, `canvas.height = Math.max(window.innerHeight, MIN_HEIGHT)`
    - Compute `scaleX = canvas.width / REFERENCE_WIDTH` and `scaleY = canvas.height / REFERENCE_HEIGHT`
    - Debounce the resize handler with 100ms `clearTimeout`/`setTimeout`
    - Apply CSS reset: `body { margin: 0; overflow: hidden; }`, `canvas { display: block; }`
    - _Requirements: 9.1, 9.2, 9.3, 9.4_

  - [ ]* 13.2 Write property test for canvas scaling factors
    - **Property 17: Canvas scaling factors are correct for any viewport size**
    - **Validates: Requirements 9.3**

  - [ ]* 13.3 Write property test for canvas minimum clamp
    - **Property 18: Canvas dimensions are clamped to minimum size**
    - **Validates: Requirements 9.4**


- [ ] 14. Implement rendering — COLOURS palette and background
  - [ ] 14.1 Define the `COLOURS` constant object
    - Include all palette entries: `SKY` (#87CEEB), `TEXTURE_STROKE` (rgba(100,149,237,0.15)), `GHOST_BODY` (#FFFFFF), `GHOST_SHADOW`, `GHOST_EYE` (#1a1a2e), `GHOST_EYE_SHINE` (#FFFFFF), `PIPE_BODY` (#4CAF50), `PIPE_HIGHLIGHT` (#66BB6A), `PIPE_SHADOW` (#388E3C), `PIPE_CAP_TOP` (#43A047), `SCORE_BAR_BG` (#1a1a2e), `SCORE_BAR_BORDER` (#2d2d5e), `SCORE_TEXT` (#FFFFFF), `OVERLAY_BG` (rgba(0,0,0,0.45)), `OVERLAY_TEXT` (#FFFFFF), `OVERLAY_SUBTEXT` (#cccccc), `CLOUD_FILL` (#FFFFFF)
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

  - [ ] 14.2 Generate the sketchy background texture on an offscreen canvas at startup
    - Create `OffscreenCanvas(REFERENCE_WIDTH, REFERENCE_HEIGHT)`
    - Draw 400 random short (8–26px), slightly-rotated (±~34°), low-opacity strokes using `COLOURS.TEXTURE_STROKE`
    - Store result as a `CanvasPattern` via `ctx.createPattern(oc, 'repeat')` for reuse each frame
    - _Requirements: 8.1_

  - [ ] 14.3 Implement background rendering in `render()`
    - Fill canvas with `COLOURS.SKY` (serves as frame clear — do not use `ctx.clearRect`)
    - Overlay sketch texture pattern at `globalAlpha = 0.6`
    - _Requirements: 8.1_

- [ ] 15. Implement rendering — clouds, pipes, ghost, score bar, and overlays
  - [ ] 15.1 Implement `drawCloud(ctx, cloud, scaleX, scaleY)`
    - Draw semi-transparent white rounded rectangle using `ctx.roundRect` with corner radius `h * 0.45`
    - Apply `cloud.alpha` via `ctx.globalAlpha`; wrap in `ctx.save()`/`ctx.restore()`
    - _Requirements: 8.2_

  - [ ] 15.2 Implement `drawClouds(ctx, clouds, scaleX, scaleY)`
    - Iterate clouds array and call `drawCloud` for each
    - Draw clouds after background texture, before pipes (render pass order layer 3)
    - _Requirements: 8.2_

  - [ ] 15.3 Implement `drawPipeBody(ctx, rx, ry, rw, rh, scaleX, scaleY)`
    - Draw main body with `COLOURS.PIPE_BODY`
    - Draw left highlight strip (12% of width) with `COLOURS.PIPE_HIGHLIGHT`
    - Draw right shadow strip (12% of width) with `COLOURS.PIPE_SHADOW`
    - _Requirements: 8.4, 4.4_

  - [ ] 15.4 Implement `drawPipeCap(ctx, rx, ry, rw, rh, scaleX, scaleY)`
    - Draw cap face with `COLOURS.PIPE_CAP_TOP`
    - Draw left highlight strip (10% of width) and right shadow strip (10% of width)
    - _Requirements: 8.4, 4.4_

  - [ ] 15.5 Implement `drawPipe(ctx, pipe, canvasH, scaleX, scaleY)`
    - Draw top pipe body, top pipe cap, bottom pipe cap, bottom pipe body using `drawPipeBody` and `drawPipeCap`
    - Cap height = 12 reference pixels; cap x offset = `pipe.x - CAP_OVERHANG`; cap width = `PIPE_WIDTH + 2 * CAP_OVERHANG`
    - _Requirements: 8.4, 4.4_

  - [ ] 15.6 Implement `drawGhostEyes(ctx, x, y, w, h)`
    - Draw two dark pupils (`COLOURS.GHOST_EYE`) at `w * 0.32` and `w * 0.68`, `h * 0.38` down
    - Draw white shine dot (`COLOURS.GHOST_EYE_SHINE`) offset up-left on each pupil
    - _Requirements: 8.3_

  - [ ] 15.7 Implement `drawGhost(ctx, ghost, scaleX, scaleY)`
    - Draw white ghost body: semicircle top (arc from π to 0), straight sides, wavy bottom hem (three quadratic curve bumps)
    - Apply subtle drop shadow via `ctx.shadowColor = COLOURS.GHOST_SHADOW`
    - Call `drawGhostEyes` after `ctx.restore()` to avoid shadow on eyes
    - _Requirements: 8.3_

  - [ ] 15.8 Implement `drawGhostWithTilt(ctx, ghost, scaleX, scaleY)` for PLAYING state
    - Map `ghost.vy` to rotation angle: `FLAP_VEL` → −25°, `TERMINAL_VEL` → +90°
    - Translate to ghost center, rotate, translate back, then call `drawGhost`
    - _Requirements: 8.3_

  - [ ]* 15.9 Write property test for ghost size fraction
    - **Property 20: Ghost size is within the required fraction of canvas height**
    - **Validates: Requirements 8.3**

  - [ ] 15.10 Implement `drawScoreBar(ctx, score, highScore, canvas, scaleX, scaleY)`
    - Draw dark bar (`COLOURS.SCORE_BAR_BG`) anchored to canvas bottom, height = `SCORE_BAR_HEIGHT * scaleY`
    - Draw 2px top border line with `COLOURS.SCORE_BAR_BORDER`
    - Render "Score: X | High: X" in bold monospace, `Math.max(14, round(18 * scaleY))px`, centered
    - _Requirements: 8.5, 6.2, 1.2_

  - [ ] 15.11 Implement `drawOverlay(ctx, canvas, titleText, subtitleText, scaleY)` shared helper
    - Draw semi-transparent dim rectangle (`COLOURS.OVERLAY_BG`) over playable area (excluding score bar)
    - Draw title in bold monospace `Math.max(24, round(42 * scaleY))px` with `COLOURS.OVERLAY_TEXT`
    - Draw subtitle in monospace `Math.max(14, round(20 * scaleY))px` with `COLOURS.OVERLAY_SUBTEXT`
    - _Requirements: 1.4, 5.5_

  - [ ] 15.12 Implement full `render(state, canvas, ctx)` function with correct layer order
    - Layer order: (1) sky fill, (2) sketch texture, (3) clouds, (4) pipes, (5) ghost (tilt in PLAYING / bob offset in IDLE), (6) score bar, (7) overlay (IDLE prompt or GAME_OVER screen)
    - In IDLE: apply bob offset at render time only — `renderY = ghost.y + BOB_AMPLITUDE * Math.sin(state.bobPhase)` — do NOT modify `ghost.y` in state
    - In PLAYING: use `drawGhostWithTilt`
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 1.3, 1.4, 5.5_

- [ ] 16. Checkpoint — Ensure all rendering and integration tests pass
  - Ensure all tests pass, ask the user if questions arise.


- [ ] 17. Wire everything together into the single HTML file
  - [ ] 17.1 Inline `game-logic.js` into `index.html` as an inline `<script>` block
    - Ensure all pure functions, `CONFIG`, and `COLOURS` are available in the same script scope
    - Remove any `import`/`export` statements; use a single IIFE or flat script block
    - _Requirements: 10.1, 10.2_

  - [ ] 17.2 Add inline CSS for canvas sizing and page reset
    - `body { margin: 0; overflow: hidden; background: #000; }` and `canvas { display: block; }`
    - _Requirements: 9.1_

  - [ ] 17.3 Verify no external resource references remain in `index.html`
    - Check for absence of `src=`, `href=`, `url(`, `fetch(`, `XMLHttpRequest` pointing to external resources
    - _Requirements: 10.2, 10.3_

- [ ] 18. Write unit/example tests for state transitions and rendering checks
  - [ ] 18.1 Write unit tests for IDLE state initialization
    - Verify initial state has `mode = 'idle'`, `score = 0`, ghost centered, `highScore` from storage
    - Verify score bar format "Score: 0 | High: X" on load
    - _Requirements: 1.1, 1.2, 1.4_

  - [ ]* 18.2 Write unit tests for state transitions
    - IDLE → PLAYING on flap input (Requirement 2.3)
    - GAME_OVER → IDLE on flap input, score resets to 0 (Requirement 2.4)
    - GAME_OVER overlay displays "Game Over" and restart prompt (Requirement 5.5)
    - Score bar updates in same render frame as score increment (Requirement 6.2)
    - `readHighScore` reads from `CONFIG.LS_KEY` (Requirement 7.1)

  - [ ]* 18.3 Write unit tests for CONFIG URL parameter override
    - Valid numeric key is overridden by URL parameter
    - Non-numeric or absent parameter preserves CONFIG default
    - String-valued key `LS_KEY` is never overwritten
    - _Requirements: configuration system_

- [ ] 19. Final checkpoint — Full test suite and smoke checks
  - Ensure all property-based tests and unit tests pass.
  - Manually open `index.html` via `file://` in Chrome, Firefox, and Edge to verify gameplay.
  - Confirm no network requests are made (DevTools Network tab shows empty).
  - Ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- All pure functions in `game-logic.js` have no DOM or canvas references, making them fully testable in Node.js
- The `game-logic.js` module is for testing only; the final `index.html` inlines all code
- Property tests use fast-check with a minimum of 100 iterations per property
- Each property test comment must include the tag `// Feature: flappy-kiro, Property N: <text>`
- Checkpoints ensure incremental validation at each major milestone
- Cloud scrolling (`updateClouds`) runs every tick regardless of game state (IDLE, PLAYING, GAME_OVER)
- The `spawnPipe` function accepts an optional `rng` parameter to enable deterministic testing
- Bob offset is applied at render time only — `ghost.y` in state is never modified during IDLE
- Ghost tilt (`drawGhostWithTilt`) is used in PLAYING state; plain `drawGhost` is used in IDLE and GAME_OVER
- `getPipeRects` is shared between collision detection and rendering to keep geometry consistent
- The sky fill in `render()` serves as the frame clear — never use `ctx.clearRect` separately
- Score is updated before collision check each tick so the player gets credit for passing a pipe even if they clip the edge simultaneously


## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["2.1"] },
    { "id": 1, "tasks": ["2.2", "3.1", "3.3", "3.5", "3.7"] },
    { "id": 2, "tasks": ["2.3", "3.2", "3.4", "3.6", "3.8", "5.1", "5.3", "5.5"] },
    { "id": 3, "tasks": ["5.2", "5.4", "5.6", "5.7", "6.1"] },
    { "id": 4, "tasks": ["5.8", "5.9", "6.2", "8.5", "8.7", "9.1"] },
    { "id": 5, "tasks": ["6.3", "6.4", "8.1", "8.3", "8.6", "9.2", "9.3"] },
    { "id": 6, "tasks": ["8.2", "8.4", "10.1"] },
    { "id": 7, "tasks": ["10.2", "10.3", "10.4"] },
    { "id": 8, "tasks": ["10.5", "10.6", "11.1", "11.2"] },
    { "id": 9, "tasks": ["11.3", "13.1"] },
    { "id": 10, "tasks": ["13.2", "13.3", "14.1"] },
    { "id": 11, "tasks": ["14.2", "14.3"] },
    { "id": 12, "tasks": ["15.1", "15.2", "15.3", "15.4"] },
    { "id": 13, "tasks": ["15.5", "15.6", "15.10"] },
    { "id": 14, "tasks": ["15.7", "15.11"] },
    { "id": 15, "tasks": ["15.8", "15.9", "15.12"] },
    { "id": 16, "tasks": ["17.1", "17.2"] },
    { "id": 17, "tasks": ["17.3", "18.1"] },
    { "id": 18, "tasks": ["18.2", "18.3"] }
  ]
}
```
