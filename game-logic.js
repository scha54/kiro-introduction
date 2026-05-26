/**
 * game-logic.js — Pure functions module for Flappy Kiro.
 * No DOM or canvas references. All functions are fully testable in Node.js.
 */

// ---------------------------------------------------------------------------
// CONFIG — all tunable game constants
// ---------------------------------------------------------------------------
export const CONFIG = {
  // Reference dimensions
  REFERENCE_WIDTH:  800,
  REFERENCE_HEIGHT: 600,
  MIN_WIDTH:        320,
  MIN_HEIGHT:       480,

  // Physics
  GRAVITY:       0.5,   // units/tick²
  TERMINAL_VEL:  10,    // units/tick (downward cap)
  FLAP_VEL:      -8,    // units/tick (upward impulse)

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

// ---------------------------------------------------------------------------
// Physics — ghost movement
// ---------------------------------------------------------------------------

/**
 * Apply gravity to the ghost: increases vy by GRAVITY, clamped to TERMINAL_VEL.
 * @param {{ vy: number }} ghost
 * @returns {{ vy: number }}
 */
export function applyGravity(ghost) {
  return { ...ghost, vy: Math.min(ghost.vy + CONFIG.GRAVITY, CONFIG.TERMINAL_VEL) };
}

/**
 * Apply a flap impulse: sets vy to FLAP_VEL unconditionally.
 * @param {{ vy: number }} ghost
 * @returns {{ vy: number }}
 */
export function applyFlap(ghost) {
  return { ...ghost, vy: CONFIG.FLAP_VEL };
}

/**
 * Move the ghost: adds vy to y.
 * @param {{ y: number, vy: number }} ghost
 * @returns {{ y: number, vy: number }}
 */
export function moveGhost(ghost) {
  return { ...ghost, y: ghost.y + ghost.vy };
}

/**
 * Clamp the ghost to the top boundary: if y < 0, set y = 0 and vy = 0.
 * @param {{ y: number, vy: number }} ghost
 * @returns {{ y: number, vy: number }}
 */
export function clampGhostTop(ghost) {
  if (ghost.y < 0) return { ...ghost, y: 0, vy: 0 };
  return ghost;
}

// ---------------------------------------------------------------------------
// Pipe management
// ---------------------------------------------------------------------------

/**
 * Scroll all pipes left by PIPE_SPEED.
 * @param {Array<{ x: number }>} pipes
 * @returns {Array<{ x: number }>}
 */
export function scrollPipes(pipes) {
  return pipes.map(pipe => ({ ...pipe, x: pipe.x - CONFIG.PIPE_SPEED }));
}

/**
 * Remove pipes that have fully scrolled off the left edge.
 * A pipe is off-screen when its right edge (x + PIPE_WIDTH) < 0.
 * @param {Array<{ x: number }>} pipes
 * @returns {Array<{ x: number }>}
 */
export function cullPipes(pipes) {
  return pipes.filter(pipe => pipe.x + CONFIG.PIPE_WIDTH >= 0);
}

/**
 * Spawn a new pipe pair at the right edge of the canvas.
 * @param {number} canvasW - canvas width in reference coords
 * @param {number} canvasH - canvas height in reference coords
 * @param {() => number} [rng=Math.random] - random number generator [0, 1)
 * @returns {{ x: number, gapTop: number, gapBottom: number, scored: boolean }}
 */
export function spawnPipe(canvasW, canvasH, rng = Math.random) {
  const minGapTop = CONFIG.GAP_MARGIN;
  const maxGapTop = canvasH - CONFIG.SCORE_BAR_HEIGHT - CONFIG.GAP_MARGIN - CONFIG.GAP_HEIGHT;
  const gapTop    = minGapTop + rng() * (maxGapTop - minGapTop);
  const gapBottom = gapTop + CONFIG.GAP_HEIGHT;
  return { x: canvasW, gapTop, gapBottom, scored: false };
}

/**
 * Derive the four AABB rectangles for a pipe pair (used by collision and rendering).
 * CAP_HEIGHT is 12 reference pixels.
 * @param {{ x: number, gapTop: number, gapBottom: number }} pipe
 * @param {number} canvasH
 * @param {number} scoreBarH
 * @returns {Array<{ x: number, y: number, w: number, h: number }>}
 */
export function getPipeRects(pipe, canvasH, scoreBarH) {
  const CAP_HEIGHT = 12;
  const { x, gapTop, gapBottom } = pipe;
  const capX = x - CONFIG.CAP_OVERHANG;
  const capW = CONFIG.PIPE_WIDTH + 2 * CONFIG.CAP_OVERHANG;

  return [
    // Top pipe body
    { x, y: 0, w: CONFIG.PIPE_WIDTH, h: gapTop - CAP_HEIGHT },
    // Top pipe cap
    { x: capX, y: gapTop - CAP_HEIGHT, w: capW, h: CAP_HEIGHT },
    // Bottom pipe cap
    { x: capX, y: gapBottom, w: capW, h: CAP_HEIGHT },
    // Bottom pipe body
    { x, y: gapBottom + CAP_HEIGHT, w: CONFIG.PIPE_WIDTH, h: canvasH - (gapBottom + CAP_HEIGHT) - scoreBarH },
  ];
}

// ---------------------------------------------------------------------------
// Collision detection
// ---------------------------------------------------------------------------

/**
 * Axis-aligned bounding box overlap test.
 * @param {{ x: number, y: number, w: number, h: number }} a
 * @param {{ x: number, y: number, w: number, h: number }} b
 * @returns {boolean}
 */
export function aabbOverlap(a, b) {
  return a.x         < b.x + b.w &&
         a.x + a.w   > b.x       &&
         a.y         < b.y + b.h &&
         a.y + a.h   > b.y;
}

/**
 * Check whether the ghost has collided with any pipe or boundary.
 * @param {{ x: number, y: number, width: number, height: number }} ghost
 * @param {Array<{ x: number, gapTop: number, gapBottom: number }>} pipes
 * @param {number} canvasH
 * @param {number} scoreBarH
 * @returns {boolean}
 */
export function checkCollision(ghost, pipes, canvasH, scoreBarH) {
  const ghostBox = { x: ghost.x, y: ghost.y, w: ghost.width, h: ghost.height };

  // Top boundary
  if (ghost.y < 0) return true;

  // Bottom boundary (score bar top)
  if (ghost.y + ghost.height >= canvasH - scoreBarH) return true;

  // Pipe rectangles
  for (const pipe of pipes) {
    const rects = getPipeRects(pipe, canvasH, scoreBarH);
    for (const rect of rects) {
      if (aabbOverlap(ghostBox, rect)) return true;
    }
  }

  return false;
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

/**
 * Increment score for each pipe the ghost's horizontal centre has passed.
 * Sets pipe.scored = true atomically with the increment.
 * @param {{ x: number, width: number }} ghost
 * @param {Array<{ x: number, scored: boolean }>} pipes
 * @param {number} score
 * @returns {{ score: number, pipes: Array }}
 */
export function updateScore(ghost, pipes, score) {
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

// ---------------------------------------------------------------------------
// High score persistence
// ---------------------------------------------------------------------------

/**
 * Read the high score from storage. Returns 0 for any invalid or missing value.
 * @param {{ getItem: (key: string) => string | null }} [storage=localStorage]
 * @returns {number}
 */
export function readHighScore(storage) {
  try {
    const raw = storage.getItem(CONFIG.LS_KEY);
    if (raw === null || raw === undefined) return 0;
    const parsed = parseInt(raw, 10);
    return isNaN(parsed) || parsed < 0 ? 0 : parsed;
  } catch {
    return 0;
  }
}

/**
 * Write the high score to storage. Silently ignores any errors.
 * @param {{ setItem: (key: string, value: string) => void }} storage
 * @param {number} score
 */
export function writeHighScore(storage, score) {
  try {
    storage.setItem(CONFIG.LS_KEY, String(score));
  } catch {
    // silently ignore — private browsing, quota exceeded, etc.
  }
}

// ---------------------------------------------------------------------------
// Pipe spawn interval check (used inside updatePlaying):
//
// A new pipe is spawned when tickCount is a positive multiple of PIPE_INTERVAL:
//   if (tickCount % CONFIG.PIPE_INTERVAL === 0 && tickCount > 0) {
//     pipes.push(spawnPipe(canvasW, canvasH));
//   }
//
// At PIPE_INTERVAL = 90 ticks and 60 ticks/second, a new pipe appears every 1.5 seconds.
// The tickCount > 0 guard prevents spawning a pipe at the very start of the game (tick 0).
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Cloud management
// ---------------------------------------------------------------------------

/**
 * Initialise a set of decorative background clouds.
 * @returns {Array<{ x: number, y: number, width: number, height: number, speed: number, alpha: number }>}
 */
export function initClouds() {
  const count = CONFIG.CLOUD_COUNT_MIN +
    Math.floor(Math.random() * (CONFIG.CLOUD_COUNT_MAX - CONFIG.CLOUD_COUNT_MIN + 1));

  return Array.from({ length: count }, () => ({
    x:      Math.random() * CONFIG.REFERENCE_WIDTH,
    y:      Math.random() * (CONFIG.REFERENCE_HEIGHT - CONFIG.SCORE_BAR_HEIGHT),
    width:  40 + Math.random() * 80,   // 40–120px
    height: 20 + Math.random() * 30,   // 20–50px
    speed:  CONFIG.PIPE_SPEED * (0.05 + Math.random() * 0.15), // 5%–20% of pipe speed
    alpha:  0.3 + Math.random() * 0.4, // 0.3–0.7
  }));
}

/**
 * Update cloud positions each tick. Wraps clouds that scroll off the left edge.
 * Runs every tick regardless of game state.
 * @param {Array<{ x: number, y: number, width: number, height: number, speed: number, alpha: number }>} clouds
 * @returns {Array}
 */
export function updateClouds(clouds) {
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
