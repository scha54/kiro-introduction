# Implementation Plan: Flappy Kiro

## Overview

Implement Flappy Kiro as a single self-contained HTML file with inline CSS and JavaScript. The implementation follows a bottom-up approach: pure game logic functions first (physics, collision, scoring, persistence), then the game engine (state machine, loop, input), then rendering, and finally assembly into the single-file deliverable. A parallel `game-logic.js` module is extracted for testing with fast-check property-based tests and Jest unit tests.

## Tasks

- [ ] 1. Set up project structure and test scaffolding
  - Create `game-logic.js` as the pure-functions module (no DOM references)
  - Create `game-logic.test.js` with Jest + fast-check configured
  - Create `index.html` as the single-file game shell (empty canvas + script stub)
  - Add `package.json` with `jest`, `fast-check`, and `@jest/globals` as dev dependencies
  - Configure Jest for ES module support (`"type": "module"` or Babel transform)
  - _Requirements: 10.1, 10.2_

- [ ] 2. Implement CONFIG object and URL parameter override system
  - [ ] 2.1 Define the `CONFIG` object with all constants
    - Declare all constants from the design (`GRAVITY`, `FLAP_VEL`, `TERMINAL_VEL`, `PIPE_SPEED`, `PIPE_INTERVAL`, `GAP_HEIGHT`, `GAP_MARGIN`, `PIPE_WIDTH`, `CAP_OVERHANG`, `SCORE_BAR_HEIGHT`, `GHOST_SIZE_RATIO`, `CLOUD_COUNT_MIN`, `CLOUD_COUNT_MAX`, `TICK_MS`, `LS_KEY`, `REFERENCE_WIDTH`, `REFERENCE_HEIGHT`, `MIN_WIDTH`, `MIN_HEIGHT`)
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
    - Set `ghost.vy` to `CONFIG.FLAP_VEL` unconditionally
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
  - Run `npm test` and confirm all property tests for physics functions pass. Ask the user if questions arise.

- [ ] 5. Implement pipe management pure functions
  - [ ] 5.1 Implement `scrollPipes(pipes) → pipes`
    - Subtract `CONFIG.PIPE_SPEED` from each pipe's `x`; return new array
    - _Requirements: 4.2_

  - [ ]* 5.2 Write property test for `scrollPipes`
    - **Property 6: Pipe scrolling decreases all pipe x-positions by PIPE_SPEED**
    - **Validates: Requirements 4.2**

  - [ ] 5.3 Implement `cullPipes(pipes, canvasW) → pipes`
    - Remove pipes where `pipe.x + CONFIG.PIPE_WIDTH < 0`
    - _Requirements: 4.5_

  - [ ]* 5.4 Write property test for `cullPipes`
    - **Property 7: Pipe culling removes exactly the off-screen pipes**
    - **Validates: Requirements 4.5**

  - [ ] 5.5 Implement `spawnPipe(canvasW, canvasH, rng) → Pipe`
    - Accept an optional `rng` function (defaults to `Math.random`) for testability
    - Compute `gapTop` clamped to `[GAP_MARGIN, canvasH - SCORE_BAR_HEIGHT - GAP_MARGIN - GAP_HEIGHT]`
    - Set `gapBottom = gapTop + GAP_HEIGHT`, `x = canvasW`, `scored = false`
    - _Requirements: 4.3_

  - [ ]* 5.6 Write property test for `spawnPipe`
    - **Property 8: Spawned pipe gap satisfies all positional constraints**
    - **Validates: Requirements 4.3**

  - [ ] 5.7 Implement pipe spawn interval check in game update
    - Spawn a new pipe when `tickCount % CONFIG.PIPE_INTERVAL === 0 && tickCount > 0`
    - _Requirements: 4.1_

  - [ ]* 5.8 Write property test for pipe spawn interval
    - **Property 9: Pipe spawn occurs at exactly every PIPE_INTERVAL ticks**
    - **Validates: Requirements 4.1**

- [ ] 6. Implement collision detection pure functions
  - [ ] 6.1 Implement `aabbOverlap(a, b) → boolean`
    - Standard AABB overlap test using `{x, y, w, h}` rectangles
    - _Requirements: 5.1_

  - [ ] 6.2 Implement `checkCollision(ghost, pipes, canvasH, scoreBarH) → boolean`
    - Build ghost bounding box from ghost object
    - Build top/bottom pipe body and cap rectangles for each pipe
    - Test boundary conditions: `ghost.y < 0` and `ghost.y + ghost.height >= canvasH - scoreBarH`
    - Return `true` on any overlap or boundary breach
    - _Requirements: 5.1, 5.2, 5.3_

  - [ ]* 6.3 Write property test for AABB collision detection
    - **Property 10: AABB collision is detected for any overlapping ghost/pipe configuration**
    - **Validates: Requirements 5.1**

  - [ ]* 6.4 Write property test for boundary collision
    - **Property 11: Boundary collision is detected for any out-of-bounds ghost position**
    - **Validates: Requirements 5.2, 5.3**

- [ ] 7. Checkpoint — Ensure all collision tests pass
  - Run `npm test` and confirm all property tests for collision functions pass. Ask the user if questions arise.

- [ ] 8. Implement scoring and high score pure functions
  - [ ] 8.1 Implement `updateScore(ghost, pipes, score) → {score, pipes}`
    - Increment score by 1 for each pipe where ghost's horizontal center has passed the pipe's right edge and `pipe.scored === false`
    - Set `pipe.scored = true` on scored pipes
    - Return updated `{score, pipes}`
    - _Requirements: 6.1, 6.2_

  - [ ]* 8.2 Write property test for `updateScore`
    - **Property 13: Score increments exactly once per pipe passage**
    - **Validates: Requirements 6.1**

  - [ ] 8.3 Implement high score update logic
    - Compare current score to stored high score; update if `score > highScore`
    - _Requirements: 6.3, 6.4_

  - [ ]* 8.4 Write property test for high score update logic
    - **Property 14: High score updates when current score exceeds it**
    - **Validates: Requirements 6.4**

  - [ ] 8.5 Implement `readHighScore(storage) → number`
    - Read from `storage.getItem(CONFIG.LS_KEY)`; parse with `parseInt`
    - Return `0` for `null`, `NaN`, negative values, or thrown exceptions
    - _Requirements: 7.1, 7.2, 7.3, 7.5_

  - [ ]* 8.6 Write property test for `readHighScore`
    - **Property 16: readHighScore is robust to any storage content**
    - **Validates: Requirements 1.2, 7.2, 7.3, 7.5**

  - [ ] 8.7 Implement `writeHighScore(storage, score) → void`
    - Write `String(score)` to `storage.setItem(CONFIG.LS_KEY, ...)`
    - Wrap in `try/catch`; silently ignore errors
    - _Requirements: 7.4, 7.5_

- [ ] 9. Implement game state management and state machine
  - [ ] 9.1 Define the `GameState` object factory / initial state
    - Fields: `mode`, `ghost`, `pipes`, `tickCount`, `score`, `highScore`, `clouds`, `bobPhase`, `inputThisFrame`
    - Initialize ghost at reference x ≈ 100, centered vertically, `vy = 0`
    - Read `highScore` from `localStorage` via `readHighScore`
    - _Requirements: 1.1, 1.2, 3.2_

  - [ ] 9.2 Implement state transition: IDLE → PLAYING on flap input
    - When `mode === 'idle'` and `inputThisFrame === true`, set `mode = 'playing'` and apply flap
    - _Requirements: 2.3_

  - [ ] 9.3 Implement state transition: PLAYING → GAME_OVER on collision
    - When `checkCollision` returns `true`, set `mode = 'gameover'`
    - Halt ghost movement, pipe scrolling, and score updates
    - Call `writeHighScore` if `score > highScore`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 6.3, 6.4_

  - [ ] 9.4 Implement state transition: GAME_OVER → IDLE on flap input
    - Reset `score = 0`, `pipes = []`, `tickCount = 0`, `ghost` to initial position, `mode = 'idle'`
    - Preserve `highScore`
    - _Requirements: 2.4, 6.5_

  - [ ]* 9.5 Write property test for inactive state preservation
    - **Property 12: Inactive game states preserve all game data**
    - **Validates: Requirements 1.5, 5.4**

  - [ ]* 9.6 Write property test for game reset preserving high score
    - **Property 15: Game reset preserves high score and zeroes session score**
    - **Validates: Requirements 6.5**

- [ ] 10. Implement the fixed-timestep game loop and input handling
  - [ ] 10.1 Implement the `requestAnimationFrame` game loop with accumulator
    - Accumulate elapsed time; run `update(state)` while `accumulator >= CONFIG.TICK_MS`
    - Cap accumulator at `MAX_ACCUMULATED_MS = 5 * CONFIG.TICK_MS` to prevent spiral of death
    - Call `render(state, canvas, ctx)` after physics ticks
    - _Requirements: 8.6_

  - [ ] 10.2 Implement input event listeners (keydown spacebar, click/tap on canvas)
    - Set `state.inputThisFrame = true` on spacebar keydown or canvas click/touchstart
    - Consume the flag at the start of each `update` call (one flap per frame)
    - _Requirements: 2.1, 2.2, 2.5_

  - [ ]* 10.3 Write property test for one-flap-per-frame enforcement
    - **Property 5: Multiple flap inputs in one frame are treated as one**
    - **Validates: Requirements 2.5**

- [ ] 11. Checkpoint — Ensure all state machine and loop tests pass
  - Run `npm test` and confirm all property and unit tests for state transitions pass. Ask the user if questions arise.

- [ ] 12. Implement responsive canvas sizing
  - [ ] 12.1 Implement canvas resize logic
    - On load and on `resize` event, set `canvas.width = Math.max(window.innerWidth, MIN_WIDTH)` and `canvas.height = Math.max(window.innerHeight, MIN_HEIGHT)`
    - Compute `scaleX = canvas.width / REFERENCE_WIDTH` and `scaleY = canvas.height / REFERENCE_HEIGHT`
    - Debounce the resize handler with 100ms `clearTimeout`/`setTimeout`
    - _Requirements: 9.1, 9.2, 9.3, 9.4_

  - [ ]* 12.2 Write property test for canvas scaling factors
    - **Property 17: Canvas scaling factors are correct for any viewport size**
    - **Validates: Requirements 9.3**

  - [ ]* 12.3 Write property test for canvas minimum clamp
    - **Property 18: Canvas dimensions are clamped to minimum size**
    - **Validates: Requirements 9.4**

- [ ] 13. Implement rendering — background and clouds
  - [ ] 13.1 Generate the sketchy background texture on an offscreen canvas at startup
    - Create `OffscreenCanvas(REFERENCE_WIDTH, REFERENCE_HEIGHT)`
    - Draw N random short, slightly-rotated, low-opacity strokes (`rgba(100,149,237,0.15)`)
    - Store as a pattern for reuse each frame
    - _Requirements: 8.1_

  - [ ] 13.2 Implement cloud initialization
    - Create between `CLOUD_COUNT_MIN` and `CLOUD_COUNT_MAX` cloud objects
    - Each cloud has random `x`, `y`, `width`, `height`, `speed` (5%–20% of `PIPE_SPEED`), and `alpha` (0.3–0.7)
    - _Requirements: 8.2_

  - [ ]* 13.3 Write property test for cloud initialization
    - **Property 19: Cloud initialization produces valid count and speed range**
    - **Validates: Requirements 8.2**

  - [ ] 13.4 Implement cloud scroll and wrap logic (runs every tick regardless of game state)
    - Subtract `cloud.speed` from `cloud.x` each tick
    - When `cloud.x + cloud.width / 2 < 0`, wrap to right edge with new random `y`
    - _Requirements: 8.2_

  - [ ] 13.5 Implement background and cloud rendering in `render()`
    - Fill canvas with light blue; apply sketchy texture pattern
    - Draw each cloud as a semi-transparent white rounded rectangle scaled to canvas coordinates
    - _Requirements: 8.1, 8.2_

- [ ] 14. Implement rendering — ghost, pipes, score bar, and overlays
  - [ ] 14.1 Implement ghost rendering
    - Draw white ghost body (rounded rectangle or path) scaled by `scaleY * GHOST_SIZE_RATIO`
    - Draw two dark eyes as small filled circles
    - Apply idle bob offset when `mode === 'idle'` (sine wave from `bobPhase`)
    - _Requirements: 8.3, 1.3_

  - [ ]* 14.2 Write property test for ghost size fraction
    - **Property 20: Ghost size is within the required fraction of canvas height**
    - **Validates: Requirements 8.3**

  - [ ] 14.3 Implement pipe rendering
    - Draw top and bottom pipe bodies as solid green rectangles
    - Draw pipe caps (6px wider each side) at the open ends
    - All coordinates transformed from reference space via `scaleX`/`scaleY`
    - _Requirements: 8.4, 4.4_

  - [ ] 14.4 Implement score bar rendering
    - Draw dark horizontal bar anchored to canvas bottom, height ≥ 5% of canvas height
    - Render "Score: X | High: X" in monospace/pixel font at minimum 14px
    - _Requirements: 8.5, 6.2_

  - [ ] 14.5 Implement IDLE overlay rendering
    - Display "Click or press Space to start" centered on canvas
    - _Requirements: 1.4_

  - [ ] 14.6 Implement GAME_OVER overlay rendering
    - Display "Game Over" and "Click or press Space to restart" centered on canvas
    - Render above the paused game visuals
    - _Requirements: 5.5_

- [ ] 15. Checkpoint — Ensure all rendering and integration tests pass
  - Run `npm test` and confirm all tests pass. Ask the user if questions arise.

- [ ] 16. Wire everything together into the single HTML file
  - [ ] 16.1 Inline `game-logic.js` into `index.html` as an inline `<script>` block
    - Ensure all pure functions and `CONFIG` are available in the same script scope
    - Remove any `import`/`export` statements; use a single IIFE or module pattern
    - _Requirements: 10.1, 10.2_

  - [ ] 16.2 Add inline CSS for canvas sizing and page reset
    - `body { margin: 0; overflow: hidden; background: #000; }`
    - `canvas { display: block; }`
    - _Requirements: 9.1_

  - [ ] 16.3 Verify no external resource references remain in `index.html`
    - Grep for `src=`, `href=`, `url(`, `fetch(`, `XMLHttpRequest` — all must be absent or point to `data:` URIs
    - _Requirements: 10.2, 10.3_

- [ ] 17. Write unit/example tests for state transitions and rendering checks
  - [ ] 17.1 Write unit tests for IDLE state initialization
    - Verify canvas renders ghost, score bar, and start prompt
    - Verify score bar shows "Score: 0 | High: X" on load
    - _Requirements: 1.1, 1.2, 1.4_

  - [ ]* 17.2 Write unit tests for state transitions
    - IDLE → PLAYING on flap (Requirement 2.3)
    - GAME_OVER → IDLE on flap (Requirement 2.4)
    - GAME_OVER overlay text (Requirement 5.5)
    - Score bar updates same frame as increment (Requirement 6.2)
    - `readHighScore` reads from correct `localStorage` key (Requirement 7.1)

  - [ ]* 17.3 Write unit tests for CONFIG URL parameter override
    - Valid numeric key is overridden
    - Non-numeric or absent parameter preserves default
    - _Requirements: configuration system_

- [ ] 18. Final checkpoint — Full test suite and smoke checks
  - Run `npm test` and confirm all property-based tests and unit tests pass.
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
- Cloud scrolling runs every tick regardless of game state (IDLE, PLAYING, GAME_OVER)
- The `spawnPipe` function accepts an optional `rng` parameter to enable deterministic testing

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["2.1"] },
    { "id": 1, "tasks": ["2.2", "3.1", "3.3", "3.5", "3.7"] },
    { "id": 2, "tasks": ["2.3", "3.2", "3.4", "3.6", "3.8", "5.1", "5.3", "5.5"] },
    { "id": 3, "tasks": ["5.2", "5.4", "5.6", "5.7", "6.1", "6.2"] },
    { "id": 4, "tasks": ["5.8", "6.3", "6.4", "8.1", "8.3", "8.5", "8.7"] },
    { "id": 5, "tasks": ["8.2", "8.4", "8.6", "9.1"] },
    { "id": 6, "tasks": ["9.2", "9.3", "9.4"] },
    { "id": 7, "tasks": ["9.5", "9.6", "10.1", "10.2"] },
    { "id": 8, "tasks": ["10.3", "12.1"] },
    { "id": 9, "tasks": ["12.2", "12.3", "13.1", "13.2"] },
    { "id": 10, "tasks": ["13.3", "13.4", "13.5"] },
    { "id": 11, "tasks": ["14.1", "14.3", "14.4"] },
    { "id": 12, "tasks": ["14.2", "14.5", "14.6"] },
    { "id": 13, "tasks": ["16.1", "16.2"] },
    { "id": 14, "tasks": ["16.3", "17.1"] },
    { "id": 15, "tasks": ["17.2", "17.3"] }
  ]
}
```
