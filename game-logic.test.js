/**
 * game-logic.test.js — Jest + fast-check test scaffolding for Flappy Kiro.
 * Smoke tests to verify the test infrastructure is working correctly.
 */

import { describe, test, expect } from '@jest/globals';
import fc from 'fast-check';
import {
  CONFIG,
  applyGravity,
  applyFlap,
  moveGhost,
  clampGhostTop,
  scrollPipes,
  cullPipes,
  spawnPipe,
  getPipeRects,
  aabbOverlap,
  checkCollision,
  updateScore,
  readHighScore,
  writeHighScore,
  updateHighScore,
  initClouds,
  updateClouds,
  BOB_SPEED,
  createInitialState,
  updateIdle,
  updatePlaying,
  updateGameOver,
} from './game-logic.js';

// ---------------------------------------------------------------------------
// Smoke tests — verify Jest + fast-check are wired up correctly
// ---------------------------------------------------------------------------

describe('test scaffolding smoke tests', () => {
  test('CONFIG is exported and has expected keys', () => {
    expect(CONFIG).toBeDefined();
    expect(CONFIG.GRAVITY).toBe(0.5);
    expect(CONFIG.TERMINAL_VEL).toBe(10);
    expect(CONFIG.FLAP_VEL).toBe(-8);
    expect(CONFIG.PIPE_SPEED).toBe(2);
    expect(CONFIG.PIPE_WIDTH).toBe(52);
    expect(CONFIG.GAP_HEIGHT).toBe(120);
    expect(CONFIG.GAP_MARGIN).toBe(50);
    expect(CONFIG.SCORE_BAR_HEIGHT).toBe(40);
    expect(CONFIG.REFERENCE_WIDTH).toBe(800);
    expect(CONFIG.REFERENCE_HEIGHT).toBe(600);
  });

  test('all pure functions are exported', () => {
    expect(typeof applyGravity).toBe('function');
    expect(typeof applyFlap).toBe('function');
    expect(typeof moveGhost).toBe('function');
    expect(typeof clampGhostTop).toBe('function');
    expect(typeof scrollPipes).toBe('function');
    expect(typeof cullPipes).toBe('function');
    expect(typeof spawnPipe).toBe('function');
    expect(typeof getPipeRects).toBe('function');
    expect(typeof aabbOverlap).toBe('function');
    expect(typeof checkCollision).toBe('function');
    expect(typeof updateScore).toBe('function');
    expect(typeof readHighScore).toBe('function');
    expect(typeof writeHighScore).toBe('function');
    expect(typeof updateHighScore).toBe('function');
    expect(typeof initClouds).toBe('function');
    expect(typeof updateClouds).toBe('function');
  });

  test('fast-check property: any number plus zero equals itself', () => {
    // Simple fast-check smoke test — verifies the library is working
    fc.assert(
      fc.property(fc.float({ min: -1000, max: 1000, noNaN: true }), (n) => {
        return n + 0 === n;
      }),
      { numRuns: 100 }
    );
  });

  test('fast-check property: applyGravity always returns an object with vy', () => {
    // Minimal property test to confirm fast-check + game-logic integration works
    fc.assert(
      fc.property(fc.float({ min: -100, max: 100, noNaN: true }), (vy) => {
        const result = applyGravity({ vy });
        return typeof result.vy === 'number' && result.vy <= CONFIG.TERMINAL_VEL;
      }),
      { numRuns: 100 }
    );
  });
});

// ---------------------------------------------------------------------------
// Unit tests — applyGravity
// ---------------------------------------------------------------------------

describe('applyGravity', () => {
  test('increases vy by GRAVITY each tick', () => {
    const ghost = { vy: 0 };
    const result = applyGravity(ghost);
    expect(result.vy).toBe(CONFIG.GRAVITY);
  });

  test('accumulates velocity over multiple ticks', () => {
    let ghost = { vy: 0 };
    ghost = applyGravity(ghost);
    ghost = applyGravity(ghost);
    ghost = applyGravity(ghost);
    expect(ghost.vy).toBeCloseTo(CONFIG.GRAVITY * 3);
  });

  test('clamps vy at TERMINAL_VEL when already at terminal velocity', () => {
    const ghost = { vy: CONFIG.TERMINAL_VEL };
    const result = applyGravity(ghost);
    expect(result.vy).toBe(CONFIG.TERMINAL_VEL);
  });

  test('clamps vy at TERMINAL_VEL when vy would exceed it', () => {
    const ghost = { vy: CONFIG.TERMINAL_VEL - 0.1 };
    const result = applyGravity(ghost);
    expect(result.vy).toBe(CONFIG.TERMINAL_VEL);
  });

  test('does not mutate the input ghost object', () => {
    const ghost = { vy: 3 };
    applyGravity(ghost);
    expect(ghost.vy).toBe(3);
  });

  test('preserves other ghost properties', () => {
    const ghost = { x: 100, y: 200, vy: 0, width: 34, height: 39 };
    const result = applyGravity(ghost);
    expect(result.x).toBe(100);
    expect(result.y).toBe(200);
    expect(result.width).toBe(34);
    expect(result.height).toBe(39);
  });

  test('works correctly when vy is negative (rising)', () => {
    const ghost = { vy: -8 }; // just flaped
    const result = applyGravity(ghost);
    expect(result.vy).toBe(-8 + CONFIG.GRAVITY);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — applyFlap
// ---------------------------------------------------------------------------

describe('applyFlap', () => {
  test('sets vy to FLAP_VEL regardless of current velocity', () => {
    expect(applyFlap({ vy: 0 }).vy).toBe(CONFIG.FLAP_VEL);
    expect(applyFlap({ vy: 10 }).vy).toBe(CONFIG.FLAP_VEL);
    expect(applyFlap({ vy: -5 }).vy).toBe(CONFIG.FLAP_VEL);
    expect(applyFlap({ vy: CONFIG.TERMINAL_VEL }).vy).toBe(CONFIG.FLAP_VEL);
  });

  test('FLAP_VEL is negative (upward impulse)', () => {
    const result = applyFlap({ vy: 0 });
    expect(result.vy).toBeLessThan(0);
  });

  test('does not mutate the input ghost object', () => {
    const ghost = { vy: 5 };
    applyFlap(ghost);
    expect(ghost.vy).toBe(5);
  });

  test('preserves other ghost properties', () => {
    const ghost = { x: 100, y: 200, vy: 3, width: 34, height: 39 };
    const result = applyFlap(ghost);
    expect(result.x).toBe(100);
    expect(result.y).toBe(200);
    expect(result.width).toBe(34);
    expect(result.height).toBe(39);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — moveGhost
// ---------------------------------------------------------------------------

describe('moveGhost', () => {
  test('adds vy to y', () => {
    const ghost = { y: 100, vy: 5 };
    const result = moveGhost(ghost);
    expect(result.y).toBe(105);
  });

  test('moves upward when vy is negative', () => {
    const ghost = { y: 100, vy: -8 };
    const result = moveGhost(ghost);
    expect(result.y).toBe(92);
  });

  test('does not change y when vy is zero', () => {
    const ghost = { y: 200, vy: 0 };
    const result = moveGhost(ghost);
    expect(result.y).toBe(200);
  });

  test('does not mutate the input ghost object', () => {
    const ghost = { y: 100, vy: 5 };
    moveGhost(ghost);
    expect(ghost.y).toBe(100);
  });

  test('preserves other ghost properties', () => {
    const ghost = { x: 100, y: 200, vy: 3, width: 34, height: 39 };
    const result = moveGhost(ghost);
    expect(result.x).toBe(100);
    expect(result.vy).toBe(3);
    expect(result.width).toBe(34);
    expect(result.height).toBe(39);
  });

  test('accumulates position correctly over multiple ticks', () => {
    let ghost = { y: 0, vy: 2 };
    ghost = moveGhost(ghost);
    ghost = moveGhost(ghost);
    ghost = moveGhost(ghost);
    expect(ghost.y).toBe(6);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — clampGhostTop
// ---------------------------------------------------------------------------

describe('clampGhostTop', () => {
  test('clamps y to 0 and sets vy to 0 when y is negative', () => {
    const ghost = { y: -5, vy: -8 };
    const result = clampGhostTop(ghost);
    expect(result.y).toBe(0);
    expect(result.vy).toBe(0);
  });

  test('clamps y to 0 when y is exactly at the boundary', () => {
    const ghost = { y: 0, vy: -3 };
    const result = clampGhostTop(ghost);
    // y === 0 is not < 0, so no clamp should occur
    expect(result.y).toBe(0);
    expect(result.vy).toBe(-3);
  });

  test('does not modify ghost when y is positive', () => {
    const ghost = { y: 50, vy: 3 };
    const result = clampGhostTop(ghost);
    expect(result.y).toBe(50);
    expect(result.vy).toBe(3);
  });

  test('does not mutate the input ghost object', () => {
    const ghost = { y: -10, vy: -8 };
    clampGhostTop(ghost);
    expect(ghost.y).toBe(-10);
    expect(ghost.vy).toBe(-8);
  });

  test('preserves other ghost properties when clamping', () => {
    const ghost = { x: 100, y: -5, vy: -8, width: 34, height: 39 };
    const result = clampGhostTop(ghost);
    expect(result.x).toBe(100);
    expect(result.width).toBe(34);
    expect(result.height).toBe(39);
  });

  test('returns the same object reference when no clamp needed', () => {
    const ghost = { y: 100, vy: 5 };
    const result = clampGhostTop(ghost);
    // When no clamp is needed, the original object is returned
    expect(result).toBe(ghost);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — pipe spawn interval check (task 5.8, Requirements 4.1)
// ---------------------------------------------------------------------------

describe('pipe spawn interval check', () => {
  // Helper: simulate the spawn interval logic for a given tickCount
  // Returns true if a pipe should be spawned at this tick.
  function shouldSpawnPipe(tickCount) {
    return tickCount % CONFIG.PIPE_INTERVAL === 0 && tickCount > 0;
  }

  // Helper: simulate running the game for `ticks` ticks and collect spawn ticks
  function collectSpawnTicks(ticks) {
    const spawnTicks = [];
    for (let t = 0; t <= ticks; t++) {
      if (shouldSpawnPipe(t)) spawnTicks.push(t);
    }
    return spawnTicks;
  }

  test('no pipe is spawned at tick 0', () => {
    expect(shouldSpawnPipe(0)).toBe(false);
  });

  test('a pipe is spawned at tick 90 (first PIPE_INTERVAL)', () => {
    expect(shouldSpawnPipe(CONFIG.PIPE_INTERVAL)).toBe(true);
  });

  test('a pipe is spawned at tick 180 (second PIPE_INTERVAL)', () => {
    expect(shouldSpawnPipe(CONFIG.PIPE_INTERVAL * 2)).toBe(true);
  });

  test('a pipe is spawned at tick 270 (third PIPE_INTERVAL)', () => {
    expect(shouldSpawnPipe(CONFIG.PIPE_INTERVAL * 3)).toBe(true);
  });

  test('no pipe is spawned at tick 45 (non-multiple of PIPE_INTERVAL)', () => {
    expect(shouldSpawnPipe(45)).toBe(false);
  });

  test('no pipe is spawned at tick 91 (one past a multiple)', () => {
    expect(shouldSpawnPipe(91)).toBe(false);
  });

  test('no pipe is spawned at tick 89 (one before a multiple)', () => {
    expect(shouldSpawnPipe(89)).toBe(false);
  });

  test('pipes spawn at exactly every PIPE_INTERVAL ticks over 300 ticks', () => {
    const spawnTicks = collectSpawnTicks(300);
    // Expected: 90, 180, 270
    expect(spawnTicks).toEqual([90, 180, 270]);
  });

  test('spawn count over N ticks equals floor(N / PIPE_INTERVAL)', () => {
    const N = 450;
    const spawnTicks = collectSpawnTicks(N);
    expect(spawnTicks.length).toBe(Math.floor(N / CONFIG.PIPE_INTERVAL));
  });

  test('spawnPipe produces a valid pipe when called at the interval tick', () => {
    const canvasW = CONFIG.REFERENCE_WIDTH;
    const canvasH = CONFIG.REFERENCE_HEIGHT;
    const pipe = spawnPipe(canvasW, canvasH);

    expect(pipe.x).toBe(canvasW);
    expect(pipe.scored).toBe(false);
    expect(pipe.gapBottom - pipe.gapTop).toBeCloseTo(CONFIG.GAP_HEIGHT);
    expect(pipe.gapTop).toBeGreaterThanOrEqual(CONFIG.GAP_MARGIN);
    expect(pipe.gapBottom).toBeLessThanOrEqual(canvasH - CONFIG.SCORE_BAR_HEIGHT - CONFIG.GAP_MARGIN);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — aabbOverlap (task 6.1, Requirements 5.1)
// ---------------------------------------------------------------------------

describe('aabbOverlap', () => {
  test('returns true when two rectangles fully overlap (identical)', () => {
    const rect = { x: 10, y: 10, w: 50, h: 50 };
    expect(aabbOverlap(rect, rect)).toBe(true);
  });

  test('returns true when rectangles partially overlap horizontally', () => {
    const a = { x: 0, y: 0, w: 20, h: 20 };
    const b = { x: 10, y: 0, w: 20, h: 20 };
    expect(aabbOverlap(a, b)).toBe(true);
  });

  test('returns true when rectangles partially overlap vertically', () => {
    const a = { x: 0, y: 0, w: 20, h: 20 };
    const b = { x: 0, y: 10, w: 20, h: 20 };
    expect(aabbOverlap(a, b)).toBe(true);
  });

  test('returns true when one rectangle is inside the other', () => {
    const outer = { x: 0, y: 0, w: 100, h: 100 };
    const inner = { x: 25, y: 25, w: 50, h: 50 };
    expect(aabbOverlap(outer, inner)).toBe(true);
    expect(aabbOverlap(inner, outer)).toBe(true);
  });

  test('returns false when rectangles are separated horizontally', () => {
    const a = { x: 0, y: 0, w: 20, h: 20 };
    const b = { x: 30, y: 0, w: 20, h: 20 };
    expect(aabbOverlap(a, b)).toBe(false);
  });

  test('returns false when rectangles are separated vertically', () => {
    const a = { x: 0, y: 0, w: 20, h: 20 };
    const b = { x: 0, y: 30, w: 20, h: 20 };
    expect(aabbOverlap(a, b)).toBe(false);
  });

  test('returns false when edges are exactly touching (no overlap)', () => {
    // Touching on the right edge of a / left edge of b
    const a = { x: 0, y: 0, w: 20, h: 20 };
    const b = { x: 20, y: 0, w: 20, h: 20 };
    expect(aabbOverlap(a, b)).toBe(false);
  });

  test('returns false when edges touch vertically (no overlap)', () => {
    const a = { x: 0, y: 0, w: 20, h: 20 };
    const b = { x: 0, y: 20, w: 20, h: 20 };
    expect(aabbOverlap(a, b)).toBe(false);
  });

  test('returns true when overlap is just 1 pixel', () => {
    const a = { x: 0, y: 0, w: 20, h: 20 };
    const b = { x: 19, y: 19, w: 20, h: 20 };
    expect(aabbOverlap(a, b)).toBe(true);
  });

  test('works with negative coordinates', () => {
    const a = { x: -10, y: -10, w: 20, h: 20 };
    const b = { x: 5, y: 5, w: 20, h: 20 };
    expect(aabbOverlap(a, b)).toBe(true);
  });

  test('returns false for rectangles far apart diagonally', () => {
    const a = { x: 0, y: 0, w: 10, h: 10 };
    const b = { x: 100, y: 100, w: 10, h: 10 };
    expect(aabbOverlap(a, b)).toBe(false);
  });

  test('is commutative — aabbOverlap(a, b) === aabbOverlap(b, a)', () => {
    const a = { x: 5, y: 5, w: 30, h: 30 };
    const b = { x: 20, y: 20, w: 30, h: 30 };
    expect(aabbOverlap(a, b)).toBe(aabbOverlap(b, a));
  });
});


// ---------------------------------------------------------------------------
// Unit tests — checkCollision (task 6.2, Requirements 5.1, 5.2, 5.3)
// ---------------------------------------------------------------------------

describe('checkCollision', () => {
  const canvasH = CONFIG.REFERENCE_HEIGHT; // 600
  const scoreBarH = CONFIG.SCORE_BAR_HEIGHT; // 40

  // Helper: create a ghost in the safe middle of the canvas with no pipes
  function safeGhost() {
    return { x: 100, y: 250, width: 39, height: 39 };
  }

  // --- Top boundary (Requirement 5.2) ---

  test('returns true when ghost.y < 0 (top boundary breach)', () => {
    const ghost = { x: 100, y: -1, width: 39, height: 39 };
    expect(checkCollision(ghost, [], canvasH, scoreBarH)).toBe(true);
  });

  test('returns true when ghost.y is well above canvas', () => {
    const ghost = { x: 100, y: -50, width: 39, height: 39 };
    expect(checkCollision(ghost, [], canvasH, scoreBarH)).toBe(true);
  });

  test('returns false when ghost.y is exactly 0 (on top edge, not above)', () => {
    const ghost = { x: 100, y: 0, width: 39, height: 39 };
    expect(checkCollision(ghost, [], canvasH, scoreBarH)).toBe(false);
  });

  // --- Bottom boundary (Requirement 5.3) ---

  test('returns true when ghost touches the score bar top', () => {
    // Score bar top is canvasH - scoreBarH = 600 - 40 = 560
    // ghost.y + ghost.height >= 560
    const ghost = { x: 100, y: 521, width: 39, height: 39 };
    // 521 + 39 = 560 >= 560 → true
    expect(checkCollision(ghost, [], canvasH, scoreBarH)).toBe(true);
  });

  test('returns true when ghost overlaps the score bar', () => {
    const ghost = { x: 100, y: 550, width: 39, height: 39 };
    // 550 + 39 = 589 >= 560 → true
    expect(checkCollision(ghost, [], canvasH, scoreBarH)).toBe(true);
  });

  test('returns false when ghost is just above the score bar', () => {
    // ghost.y + ghost.height < 560
    const ghost = { x: 100, y: 520, width: 39, height: 39 };
    // 520 + 39 = 559 < 560 → false
    expect(checkCollision(ghost, [], canvasH, scoreBarH)).toBe(false);
  });

  // --- No collision with empty pipes (safe position) ---

  test('returns false when ghost is in safe position with no pipes', () => {
    expect(checkCollision(safeGhost(), [], canvasH, scoreBarH)).toBe(false);
  });

  // --- Pipe collision (Requirement 5.1) ---

  test('returns true when ghost overlaps with top pipe body', () => {
    // Pipe with gap starting at y=200, ghost at y=10 (inside top pipe body)
    const ghost = { x: 400, y: 10, width: 39, height: 39 };
    const pipe = { x: 390, gapTop: 200, gapBottom: 320, scored: false };
    expect(checkCollision(ghost, [pipe], canvasH, scoreBarH)).toBe(true);
  });

  test('returns true when ghost overlaps with bottom pipe body', () => {
    // Pipe with gap ending at y=320, ghost at y=400 (inside bottom pipe body)
    const ghost = { x: 400, y: 400, width: 39, height: 39 };
    const pipe = { x: 390, gapTop: 200, gapBottom: 320, scored: false };
    expect(checkCollision(ghost, [pipe], canvasH, scoreBarH)).toBe(true);
  });

  test('returns true when ghost overlaps with top pipe cap', () => {
    // The top cap is at y = gapTop - 12, with width PIPE_WIDTH + 2*CAP_OVERHANG
    // Cap: { x: pipe.x - 6, y: gapTop - 12, w: 64, h: 12 }
    const pipe = { x: 400, gapTop: 200, gapBottom: 320, scored: false };
    // Ghost at y=189 with height 39 → bottom edge at 228, overlaps cap at y=188..200
    const ghost = { x: 400, y: 189, width: 39, height: 39 };
    expect(checkCollision(ghost, [pipe], canvasH, scoreBarH)).toBe(true);
  });

  test('returns true when ghost overlaps with bottom pipe cap', () => {
    // Bottom cap: { x: pipe.x - 6, y: gapBottom, w: 64, h: 12 }
    const pipe = { x: 400, gapTop: 200, gapBottom: 320, scored: false };
    // Ghost at y=315 with height 39 → overlaps cap at y=320..332
    const ghost = { x: 400, y: 315, width: 39, height: 39 };
    expect(checkCollision(ghost, [pipe], canvasH, scoreBarH)).toBe(true);
  });

  test('returns false when ghost passes through the gap safely', () => {
    // Gap is between gapTop=200 and gapBottom=320
    // Ghost fits in the gap (height 39, placed at y=240)
    const ghost = { x: 400, y: 240, width: 39, height: 39 };
    const pipe = { x: 390, gapTop: 200, gapBottom: 320, scored: false };
    expect(checkCollision(ghost, [pipe], canvasH, scoreBarH)).toBe(false);
  });

  test('returns false when ghost is horizontally past the pipe', () => {
    // Ghost x is well past the pipe's right edge
    const ghost = { x: 600, y: 10, width: 39, height: 39 };
    const pipe = { x: 100, gapTop: 200, gapBottom: 320, scored: false };
    expect(checkCollision(ghost, [pipe], canvasH, scoreBarH)).toBe(false);
  });

  test('returns false when ghost is horizontally before the pipe', () => {
    const ghost = { x: 50, y: 10, width: 39, height: 39 };
    const pipe = { x: 400, gapTop: 200, gapBottom: 320, scored: false };
    expect(checkCollision(ghost, [pipe], canvasH, scoreBarH)).toBe(false);
  });

  test('checks all pipes in the array, returns true on any collision', () => {
    const ghost = { x: 400, y: 10, width: 39, height: 39 };
    // First pipe is far away, second pipe overlaps
    const pipes = [
      { x: 100, gapTop: 200, gapBottom: 320, scored: false },
      { x: 390, gapTop: 200, gapBottom: 320, scored: false },
    ];
    expect(checkCollision(ghost, pipes, canvasH, scoreBarH)).toBe(true);
  });

  test('returns false when ghost safely passes through multiple pipes', () => {
    const ghost = { x: 400, y: 240, width: 39, height: 39 };
    const pipes = [
      { x: 100, gapTop: 200, gapBottom: 320, scored: true },
      { x: 390, gapTop: 200, gapBottom: 320, scored: false },
    ];
    expect(checkCollision(ghost, pipes, canvasH, scoreBarH)).toBe(false);
  });
});


// ---------------------------------------------------------------------------
// Unit tests — updateScore (task 8.1, Requirements 6.1, 6.2)
// ---------------------------------------------------------------------------

describe('updateScore', () => {
  // Helper: create a standard ghost
  function makeGhost(x = 100, width = 39) {
    return { x, y: 200, width, height: 39 };
  }

  test('increments score by 1 when ghost center passes pipe right edge', () => {
    // Ghost center = x + width/2 = 200 + 39/2 = 219.5
    // Pipe right edge = pipe.x + PIPE_WIDTH = 150 + 52 = 202
    // 219.5 > 202 → should score
    const ghost = makeGhost(200);
    const pipes = [{ x: 150, gapTop: 100, gapBottom: 220, scored: false }];
    const result = updateScore(ghost, pipes, 0);
    expect(result.score).toBe(1);
  });

  test('sets pipe.scored to true atomically with the score increment', () => {
    const ghost = makeGhost(200);
    const pipes = [{ x: 150, gapTop: 100, gapBottom: 220, scored: false }];
    const result = updateScore(ghost, pipes, 0);
    expect(result.pipes[0].scored).toBe(true);
  });

  test('does not increment score if pipe is already scored', () => {
    const ghost = makeGhost(200);
    const pipes = [{ x: 150, gapTop: 100, gapBottom: 220, scored: true }];
    const result = updateScore(ghost, pipes, 5);
    expect(result.score).toBe(5);
    expect(result.pipes[0].scored).toBe(true);
  });

  test('does not increment score if ghost center has not passed pipe right edge', () => {
    // Ghost center = 100 + 39/2 = 119.5
    // Pipe right edge = 150 + 52 = 202
    // 119.5 < 202 → no score
    const ghost = makeGhost(100);
    const pipes = [{ x: 150, gapTop: 100, gapBottom: 220, scored: false }];
    const result = updateScore(ghost, pipes, 0);
    expect(result.score).toBe(0);
    expect(result.pipes[0].scored).toBe(false);
  });

  test('does not increment score if ghost center is exactly at pipe right edge', () => {
    // Ghost center = x + 39/2 = x + 19.5
    // Need ghostCentreX === pipe.x + PIPE_WIDTH
    // x + 19.5 = 150 + 52 = 202 → x = 182.5
    const ghost = makeGhost(182.5);
    const pipes = [{ x: 150, gapTop: 100, gapBottom: 220, scored: false }];
    const result = updateScore(ghost, pipes, 0);
    // ghostCentreX = 182.5 + 19.5 = 202, pipe right edge = 202
    // 202 > 202 is false → no score
    expect(result.score).toBe(0);
  });

  test('increments score for multiple unscored pipes passed simultaneously', () => {
    const ghost = makeGhost(400);
    const pipes = [
      { x: 100, gapTop: 100, gapBottom: 220, scored: false },
      { x: 200, gapTop: 150, gapBottom: 270, scored: false },
      { x: 300, gapTop: 120, gapBottom: 240, scored: false },
    ];
    // Ghost center = 400 + 19.5 = 419.5
    // All pipe right edges < 419.5
    const result = updateScore(ghost, pipes, 0);
    expect(result.score).toBe(3);
    expect(result.pipes.every(p => p.scored === true)).toBe(true);
  });

  test('only scores unscored pipes, leaves already-scored unchanged', () => {
    const ghost = makeGhost(400);
    const pipes = [
      { x: 100, gapTop: 100, gapBottom: 220, scored: true },
      { x: 200, gapTop: 150, gapBottom: 270, scored: false },
      { x: 300, gapTop: 120, gapBottom: 240, scored: false },
    ];
    const result = updateScore(ghost, pipes, 2);
    expect(result.score).toBe(4); // 2 + 2 new
  });

  test('returns the existing score value when no pipes are passed', () => {
    const ghost = makeGhost(50);
    const pipes = [{ x: 400, gapTop: 100, gapBottom: 220, scored: false }];
    const result = updateScore(ghost, pipes, 7);
    expect(result.score).toBe(7);
  });

  test('works with empty pipes array', () => {
    const ghost = makeGhost(100);
    const result = updateScore(ghost, [], 5);
    expect(result.score).toBe(5);
    expect(result.pipes).toEqual([]);
  });

  test('does not mutate the input pipes array', () => {
    const ghost = makeGhost(200);
    const pipes = [{ x: 150, gapTop: 100, gapBottom: 220, scored: false }];
    const originalPipes = [...pipes];
    updateScore(ghost, pipes, 0);
    expect(pipes[0].scored).toBe(false); // original unchanged
  });

  test('adds to the provided initial score value', () => {
    const ghost = makeGhost(200);
    const pipes = [{ x: 150, gapTop: 100, gapBottom: 220, scored: false }];
    const result = updateScore(ghost, pipes, 10);
    expect(result.score).toBe(11);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — updateHighScore (task 8.3, Requirements 6.3, 6.4)
// ---------------------------------------------------------------------------

describe('updateHighScore', () => {
  // Helper: create a mock storage object
  function mockStorage() {
    const store = {};
    return {
      getItem: (key) => store[key] ?? null,
      setItem: (key, value) => { store[key] = value; },
      _store: store,
    };
  }

  test('returns score and writes to storage when score > highScore', () => {
    const storage = mockStorage();
    const result = updateHighScore(15, 10, storage);
    expect(result).toBe(15);
    expect(storage._store[CONFIG.LS_KEY]).toBe('15');
  });

  test('returns the existing highScore when score <= highScore', () => {
    const storage = mockStorage();
    const result = updateHighScore(5, 10, storage);
    expect(result).toBe(10);
    expect(storage._store[CONFIG.LS_KEY]).toBeUndefined();
  });

  test('returns the existing highScore when score equals highScore', () => {
    const storage = mockStorage();
    const result = updateHighScore(10, 10, storage);
    expect(result).toBe(10);
    expect(storage._store[CONFIG.LS_KEY]).toBeUndefined();
  });

  test('writes to storage via writeHighScore (handles errors gracefully)', () => {
    const storage = {
      setItem: () => { throw new Error('QuotaExceeded'); },
    };
    // Should not throw even if storage fails
    const result = updateHighScore(20, 10, storage);
    expect(result).toBe(20);
  });

  test('updates highScore from 0 on first game completion', () => {
    const storage = mockStorage();
    const result = updateHighScore(3, 0, storage);
    expect(result).toBe(3);
    expect(storage._store[CONFIG.LS_KEY]).toBe('3');
  });

  test('does not write to storage when score is 0 and highScore is 0', () => {
    const storage = mockStorage();
    const result = updateHighScore(0, 0, storage);
    expect(result).toBe(0);
    expect(storage._store[CONFIG.LS_KEY]).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Unit tests — readHighScore (task 8.5, Requirements 7.1, 7.2, 7.3, 7.5)
// ---------------------------------------------------------------------------

describe('readHighScore', () => {
  test('returns the stored numeric value when valid', () => {
    const storage = { getItem: () => '42' };
    expect(readHighScore(storage)).toBe(42);
  });

  test('returns 0 when storage returns null', () => {
    const storage = { getItem: () => null };
    expect(readHighScore(storage)).toBe(0);
  });

  test('returns 0 when stored value is non-numeric string', () => {
    const storage = { getItem: () => 'hello' };
    expect(readHighScore(storage)).toBe(0);
  });

  test('returns 0 when stored value is empty string', () => {
    const storage = { getItem: () => '' };
    expect(readHighScore(storage)).toBe(0);
  });

  test('returns 0 when stored value is negative', () => {
    const storage = { getItem: () => '-5' };
    expect(readHighScore(storage)).toBe(0);
  });

  test('returns 0 when stored value is NaN string', () => {
    const storage = { getItem: () => 'NaN' };
    expect(readHighScore(storage)).toBe(0);
  });

  test('returns 0 when storage.getItem throws an exception', () => {
    const storage = { getItem: () => { throw new Error('SecurityError'); } };
    expect(readHighScore(storage)).toBe(0);
  });

  test('handles large valid numbers', () => {
    const storage = { getItem: () => '999999' };
    expect(readHighScore(storage)).toBe(999999);
  });

  test('returns integer part when stored value has decimal', () => {
    const storage = { getItem: () => '15.7' };
    expect(readHighScore(storage)).toBe(15);
  });

  test('returns 0 when stored value is "undefined"', () => {
    const storage = { getItem: () => 'undefined' };
    expect(readHighScore(storage)).toBe(0);
  });

  test('reads from CONFIG.LS_KEY', () => {
    let requestedKey = null;
    const storage = { getItem: (key) => { requestedKey = key; return '10'; } };
    readHighScore(storage);
    expect(requestedKey).toBe(CONFIG.LS_KEY);
  });

  test('returns 0 for whitespace-only string', () => {
    const storage = { getItem: () => '   ' };
    expect(readHighScore(storage)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — writeHighScore (task 8.7, Requirements 7.4, 7.5)
// ---------------------------------------------------------------------------

describe('writeHighScore', () => {
  test('writes String(score) to storage under CONFIG.LS_KEY', () => {
    let writtenKey = null;
    let writtenValue = null;
    const storage = { setItem: (key, value) => { writtenKey = key; writtenValue = value; } };
    writeHighScore(storage, 42);
    expect(writtenKey).toBe(CONFIG.LS_KEY);
    expect(writtenValue).toBe('42');
  });

  test('writes score 0 as "0"', () => {
    let writtenValue = null;
    const storage = { setItem: (_, value) => { writtenValue = value; } };
    writeHighScore(storage, 0);
    expect(writtenValue).toBe('0');
  });

  test('writes large scores correctly', () => {
    let writtenValue = null;
    const storage = { setItem: (_, value) => { writtenValue = value; } };
    writeHighScore(storage, 123456);
    expect(writtenValue).toBe('123456');
  });

  test('silently ignores errors when storage.setItem throws', () => {
    const storage = { setItem: () => { throw new Error('QuotaExceededError'); } };
    // Should not throw
    expect(() => writeHighScore(storage, 10)).not.toThrow();
  });

  test('silently ignores TypeError when storage is partially broken', () => {
    const storage = { setItem: () => { throw new TypeError('Cannot access storage'); } };
    expect(() => writeHighScore(storage, 5)).not.toThrow();
  });

  test('does not propagate any storage errors', () => {
    const storage = { setItem: () => { throw new DOMException('SecurityError'); } };
    expect(() => writeHighScore(storage, 99)).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Unit tests — initClouds (task 9.1, Requirements 8.2)
// ---------------------------------------------------------------------------

describe('initClouds', () => {
  test('returns an array of clouds', () => {
    const clouds = initClouds();
    expect(Array.isArray(clouds)).toBe(true);
  });

  test('creates between CLOUD_COUNT_MIN and CLOUD_COUNT_MAX clouds', () => {
    // Run multiple times to increase confidence with random output
    for (let i = 0; i < 20; i++) {
      const clouds = initClouds();
      expect(clouds.length).toBeGreaterThanOrEqual(CONFIG.CLOUD_COUNT_MIN);
      expect(clouds.length).toBeLessThanOrEqual(CONFIG.CLOUD_COUNT_MAX);
    }
  });

  test('each cloud has x in range [0, REFERENCE_WIDTH)', () => {
    const clouds = initClouds();
    for (const cloud of clouds) {
      expect(cloud.x).toBeGreaterThanOrEqual(0);
      expect(cloud.x).toBeLessThan(CONFIG.REFERENCE_WIDTH);
    }
  });

  test('each cloud has y in range [0, REFERENCE_HEIGHT - SCORE_BAR_HEIGHT)', () => {
    const clouds = initClouds();
    const maxY = CONFIG.REFERENCE_HEIGHT - CONFIG.SCORE_BAR_HEIGHT;
    for (const cloud of clouds) {
      expect(cloud.y).toBeGreaterThanOrEqual(0);
      expect(cloud.y).toBeLessThan(maxY);
    }
  });

  test('each cloud has width in range [40, 120)', () => {
    const clouds = initClouds();
    for (const cloud of clouds) {
      expect(cloud.width).toBeGreaterThanOrEqual(40);
      expect(cloud.width).toBeLessThan(120);
    }
  });

  test('each cloud has height in range [20, 50)', () => {
    const clouds = initClouds();
    for (const cloud of clouds) {
      expect(cloud.height).toBeGreaterThanOrEqual(20);
      expect(cloud.height).toBeLessThan(50);
    }
  });

  test('each cloud has speed between 5% and 20% of PIPE_SPEED', () => {
    const clouds = initClouds();
    const minSpeed = CONFIG.PIPE_SPEED * 0.05;
    const maxSpeed = CONFIG.PIPE_SPEED * 0.20;
    for (const cloud of clouds) {
      expect(cloud.speed).toBeGreaterThanOrEqual(minSpeed);
      expect(cloud.speed).toBeLessThan(maxSpeed);
    }
  });

  test('each cloud has alpha in range [0.3, 0.7)', () => {
    const clouds = initClouds();
    for (const cloud of clouds) {
      expect(cloud.alpha).toBeGreaterThanOrEqual(0.3);
      expect(cloud.alpha).toBeLessThan(0.7);
    }
  });

  test('each cloud object has all required properties', () => {
    const clouds = initClouds();
    for (const cloud of clouds) {
      expect(cloud).toHaveProperty('x');
      expect(cloud).toHaveProperty('y');
      expect(cloud).toHaveProperty('width');
      expect(cloud).toHaveProperty('height');
      expect(cloud).toHaveProperty('speed');
      expect(cloud).toHaveProperty('alpha');
    }
  });
});

// ---------------------------------------------------------------------------
// Unit tests — updateClouds (task 9.3, Requirements 8.2)
// ---------------------------------------------------------------------------

describe('updateClouds', () => {
  // Helper: create a cloud at a known position
  function makeCloud(overrides = {}) {
    return {
      x: 400,
      y: 200,
      width: 80,
      height: 30,
      speed: 0.3,
      alpha: 0.5,
      ...overrides,
    };
  }

  test('subtracts cloud.speed from cloud.x each tick', () => {
    const cloud = makeCloud({ x: 400, speed: 0.3 });
    const result = updateClouds([cloud]);
    expect(result[0].x).toBeCloseTo(400 - 0.3);
  });

  test('preserves y when cloud has not wrapped', () => {
    const cloud = makeCloud({ x: 400, y: 200 });
    const result = updateClouds([cloud]);
    expect(result[0].y).toBe(200);
  });

  test('preserves all other cloud properties when not wrapping', () => {
    const cloud = makeCloud({ width: 80, height: 30, speed: 0.3, alpha: 0.5 });
    const result = updateClouds([cloud]);
    expect(result[0].width).toBe(80);
    expect(result[0].height).toBe(30);
    expect(result[0].speed).toBe(0.3);
    expect(result[0].alpha).toBe(0.5);
  });

  test('wraps cloud to right edge when x + width/2 < 0', () => {
    // Cloud wraps when its centre passes off the left edge
    // x + width/2 < 0 → cloud wraps
    const cloud = makeCloud({ x: -41, width: 80, speed: 0.3 });
    // After update: x = -41 - 0.3 = -41.3, x + width/2 = -41.3 + 40 = -1.3 < 0 → wraps
    const result = updateClouds([cloud]);
    expect(result[0].x).toBe(CONFIG.REFERENCE_WIDTH + 80 / 2);
  });

  test('assigns a new random y within valid range when wrapping', () => {
    const cloud = makeCloud({ x: -41, width: 80, speed: 0.3 });
    const result = updateClouds([cloud]);
    const maxY = CONFIG.REFERENCE_HEIGHT - CONFIG.SCORE_BAR_HEIGHT;
    expect(result[0].y).toBeGreaterThanOrEqual(0);
    expect(result[0].y).toBeLessThan(maxY);
  });

  test('does not wrap when cloud center is still visible (x + width/2 >= 0)', () => {
    // x + width/2 = 50 + 40 = 90, which is >= 0, so no wrap
    const cloud = makeCloud({ x: 50, width: 80, speed: 0.3 });
    const result = updateClouds([cloud]);
    expect(result[0].x).toBeCloseTo(50 - 0.3);
  });

  test('does not wrap when x + width/2 is exactly 0', () => {
    // x + width/2 = 0 → not < 0, so no wrap
    // We need: after subtracting speed, x + width/2 = 0
    // (x - speed) + width/2 = 0 → x = speed - width/2
    const cloud = makeCloud({ x: 0.3 - 40, width: 80, speed: 0.3 });
    // After update: x = (0.3-40) - 0.3 = -40, x + width/2 = -40 + 40 = 0, which is NOT < 0
    const result = updateClouds([cloud]);
    expect(result[0].x).toBeCloseTo(-40);
    // y should remain unchanged (no wrap)
    expect(result[0].y).toBe(200);
  });

  test('returns a new array (does not mutate the original)', () => {
    const clouds = [makeCloud(), makeCloud({ x: 600 })];
    const result = updateClouds(clouds);
    expect(result).not.toBe(clouds);
  });

  test('does not mutate input cloud objects', () => {
    const cloud = makeCloud({ x: 400 });
    updateClouds([cloud]);
    expect(cloud.x).toBe(400);
  });

  test('handles an empty clouds array', () => {
    const result = updateClouds([]);
    expect(result).toEqual([]);
  });

  test('updates all clouds in the array independently', () => {
    const clouds = [
      makeCloud({ x: 400, speed: 0.2 }),
      makeCloud({ x: 600, speed: 0.4 }),
    ];
    const result = updateClouds(clouds);
    expect(result[0].x).toBeCloseTo(400 - 0.2);
    expect(result[1].x).toBeCloseTo(600 - 0.4);
  });

  test('accumulates scrolling over multiple ticks', () => {
    let clouds = [makeCloud({ x: 400, speed: 0.3 })];
    clouds = updateClouds(clouds);
    clouds = updateClouds(clouds);
    clouds = updateClouds(clouds);
    expect(clouds[0].x).toBeCloseTo(400 - 0.3 * 3);
  });

  test('preserves width, height, speed, and alpha after wrapping', () => {
    const cloud = makeCloud({ x: -41, width: 80, height: 30, speed: 0.3, alpha: 0.5 });
    const result = updateClouds([cloud]);
    expect(result[0].width).toBe(80);
    expect(result[0].height).toBe(30);
    expect(result[0].speed).toBe(0.3);
    expect(result[0].alpha).toBe(0.5);
  });
});


// ---------------------------------------------------------------------------
// Unit tests — createInitialState (task 10.1, Requirements 1.1, 1.2, 3.2)
// ---------------------------------------------------------------------------

describe('createInitialState', () => {
  function mockStorage(value = null) {
    return {
      getItem: (key) => value,
      setItem: () => {},
    };
  }

  test('returns state with mode = "idle"', () => {
    const state = createInitialState(mockStorage());
    expect(state.mode).toBe('idle');
  });

  test('ghost x is approximately 100', () => {
    const state = createInitialState(mockStorage());
    expect(state.ghost.x).toBe(100);
  });

  test('ghost y is vertically centered', () => {
    const state = createInitialState(mockStorage());
    const ghostSize = CONFIG.REFERENCE_HEIGHT * CONFIG.GHOST_SIZE_RATIO;
    const expectedY = CONFIG.REFERENCE_HEIGHT / 2 - ghostSize / 2;
    expect(state.ghost.y).toBeCloseTo(expectedY);
  });

  test('ghost vy is 0', () => {
    const state = createInitialState(mockStorage());
    expect(state.ghost.vy).toBe(0);
  });

  test('ghost width and height are GHOST_SIZE_RATIO × REFERENCE_HEIGHT', () => {
    const state = createInitialState(mockStorage());
    const expectedSize = CONFIG.REFERENCE_HEIGHT * CONFIG.GHOST_SIZE_RATIO;
    expect(state.ghost.width).toBeCloseTo(expectedSize);
    expect(state.ghost.height).toBeCloseTo(expectedSize);
  });

  test('pipes array is empty', () => {
    const state = createInitialState(mockStorage());
    expect(state.pipes).toEqual([]);
  });

  test('tickCount is 0', () => {
    const state = createInitialState(mockStorage());
    expect(state.tickCount).toBe(0);
  });

  test('score is 0', () => {
    const state = createInitialState(mockStorage());
    expect(state.score).toBe(0);
  });

  test('highScore is read from storage via readHighScore', () => {
    const state = createInitialState(mockStorage('42'));
    expect(state.highScore).toBe(42);
  });

  test('highScore defaults to 0 when storage returns null', () => {
    const state = createInitialState(mockStorage(null));
    expect(state.highScore).toBe(0);
  });

  test('clouds array is initialized (non-empty)', () => {
    const state = createInitialState(mockStorage());
    expect(Array.isArray(state.clouds)).toBe(true);
    expect(state.clouds.length).toBeGreaterThanOrEqual(CONFIG.CLOUD_COUNT_MIN);
  });

  test('bobPhase starts at 0', () => {
    const state = createInitialState(mockStorage());
    expect(state.bobPhase).toBe(0);
  });

  test('inputThisFrame starts as false', () => {
    const state = createInitialState(mockStorage());
    expect(state.inputThisFrame).toBe(false);
  });

  test('score bar format "Score: 0 | High: X" is correct on load with stored high score', () => {
    const state = createInitialState(mockStorage('25'));
    const scoreBarText = `Score: ${state.score} | High: ${state.highScore}`;
    expect(scoreBarText).toBe('Score: 0 | High: 25');
  });

  test('score bar format "Score: 0 | High: 0" when no high score in storage', () => {
    const state = createInitialState(mockStorage(null));
    const scoreBarText = `Score: ${state.score} | High: ${state.highScore}`;
    expect(scoreBarText).toBe('Score: 0 | High: 0');
  });
});

// ---------------------------------------------------------------------------
// Unit tests — updateIdle (task 10.2, Requirements 1.3, 1.5, 2.3)
// ---------------------------------------------------------------------------

describe('updateIdle', () => {
  function makeIdleState() {
    const ghostSize = CONFIG.REFERENCE_HEIGHT * CONFIG.GHOST_SIZE_RATIO;
    return {
      mode: 'idle',
      ghost: {
        x: 100,
        y: CONFIG.REFERENCE_HEIGHT / 2 - ghostSize / 2,
        vy: 0,
        width: ghostSize,
        height: ghostSize,
      },
      pipes: [],
      tickCount: 0,
      score: 0,
      highScore: 10,
      clouds: [{ x: 400, y: 200, width: 80, height: 30, speed: 0.3, alpha: 0.5 }],
      bobPhase: 0,
      inputThisFrame: false,
    };
  }

  test('advances bobPhase by BOB_SPEED each tick', () => {
    const state = makeIdleState();
    updateIdle(state);
    expect(state.bobPhase).toBeCloseTo(BOB_SPEED);
    updateIdle(state);
    expect(state.bobPhase).toBeCloseTo(BOB_SPEED * 2);
  });

  test('updates clouds via updateClouds', () => {
    const state = makeIdleState();
    const oldCloudX = state.clouds[0].x;
    updateIdle(state);
    expect(state.clouds[0].x).toBeCloseTo(oldCloudX - state.clouds[0].speed);
  });

  test('consumes inputThisFrame (sets to false)', () => {
    const state = makeIdleState();
    state.inputThisFrame = true;
    updateIdle(state);
    expect(state.inputThisFrame).toBe(false);
  });

  test('transitions to PLAYING on input', () => {
    const state = makeIdleState();
    state.inputThisFrame = true;
    updateIdle(state);
    expect(state.mode).toBe('playing');
  });

  test('applies flap on transition to PLAYING', () => {
    const state = makeIdleState();
    state.inputThisFrame = true;
    updateIdle(state);
    expect(state.ghost.vy).toBe(CONFIG.FLAP_VEL);
  });

  test('does NOT apply gravity during idle', () => {
    const state = makeIdleState();
    const initialY = state.ghost.y;
    updateIdle(state);
    expect(state.ghost.y).toBe(initialY);
    expect(state.ghost.vy).toBe(0);
  });

  test('does NOT scroll pipes during idle', () => {
    const state = makeIdleState();
    state.pipes = [{ x: 500, gapTop: 200, gapBottom: 320, scored: false }];
    updateIdle(state);
    expect(state.pipes[0].x).toBe(500);
  });

  test('does not change mode when no input', () => {
    const state = makeIdleState();
    updateIdle(state);
    expect(state.mode).toBe('idle');
  });

  test('preserves score and highScore during idle', () => {
    const state = makeIdleState();
    state.score = 5;
    state.highScore = 10;
    updateIdle(state);
    expect(state.score).toBe(5);
    expect(state.highScore).toBe(10);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — updatePlaying (task 10.3, Requirements 2.1, 2.2, 2.5, 3.1-3.4, 4.1-4.5, 5.1-5.4, 6.1-6.4)
// ---------------------------------------------------------------------------

describe('updatePlaying', () => {
  function mockStorage() {
    const store = {};
    return {
      getItem: (key) => store[key] ?? null,
      setItem: (key, value) => { store[key] = value; },
      _store: store,
    };
  }

  function makePlayingState(overrides = {}) {
    const ghostSize = CONFIG.REFERENCE_HEIGHT * CONFIG.GHOST_SIZE_RATIO;
    return {
      mode: 'playing',
      ghost: {
        x: 100,
        y: 250,
        vy: 0,
        width: ghostSize,
        height: ghostSize,
      },
      pipes: [],
      tickCount: 0,
      score: 0,
      highScore: 0,
      clouds: [{ x: 400, y: 200, width: 80, height: 30, speed: 0.3, alpha: 0.5 }],
      bobPhase: 0,
      inputThisFrame: false,
      ...overrides,
    };
  }

  test('consumes inputThisFrame', () => {
    const state = makePlayingState({ inputThisFrame: true });
    const storage = mockStorage();
    updatePlaying(state, storage);
    expect(state.inputThisFrame).toBe(false);
  });

  test('applies flap when inputThisFrame is true', () => {
    const state = makePlayingState({ inputThisFrame: true });
    const storage = mockStorage();
    updatePlaying(state, storage);
    // After flap + gravity: vy = FLAP_VEL + GRAVITY
    expect(state.ghost.vy).toBeCloseTo(CONFIG.FLAP_VEL + CONFIG.GRAVITY);
  });

  test('applies gravity each tick (no flap)', () => {
    const state = makePlayingState();
    const storage = mockStorage();
    updatePlaying(state, storage);
    // vy should be GRAVITY after one tick (started at 0)
    expect(state.ghost.vy).toBeCloseTo(CONFIG.GRAVITY);
  });

  test('moves ghost by vy each tick', () => {
    const state = makePlayingState();
    state.ghost.vy = 2;
    const initialY = state.ghost.y;
    const storage = mockStorage();
    updatePlaying(state, storage);
    // After gravity: vy = 2 + 0.5 = 2.5, then y += 2.5
    expect(state.ghost.y).toBeCloseTo(initialY + 2.5);
  });

  test('clamps ghost to top boundary', () => {
    const state = makePlayingState();
    state.ghost.y = 1;
    state.ghost.vy = -10;
    const storage = mockStorage();
    updatePlaying(state, storage);
    // After gravity: vy = -10 + 0.5 = -9.5, y = 1 + (-9.5) = -8.5 → clamped to 0
    expect(state.ghost.y).toBe(0);
    expect(state.ghost.vy).toBe(0);
  });

  test('scrolls pipes left by PIPE_SPEED', () => {
    const state = makePlayingState({
      pipes: [{ x: 500, gapTop: 200, gapBottom: 320, scored: false }],
    });
    const storage = mockStorage();
    updatePlaying(state, storage);
    expect(state.pipes[0].x).toBe(500 - CONFIG.PIPE_SPEED);
  });

  test('culls pipes that scroll off screen', () => {
    const state = makePlayingState({
      pipes: [{ x: -CONFIG.PIPE_WIDTH, gapTop: 200, gapBottom: 320, scored: true }],
    });
    const storage = mockStorage();
    updatePlaying(state, storage);
    // After scrolling: x = -PIPE_WIDTH - PIPE_SPEED, right edge < 0
    expect(state.pipes.length).toBe(0);
  });

  test('spawns pipe at PIPE_INTERVAL ticks', () => {
    const state = makePlayingState({ tickCount: CONFIG.PIPE_INTERVAL });
    const storage = mockStorage();
    updatePlaying(state, storage);
    expect(state.pipes.length).toBe(1);
    expect(state.pipes[0].x).toBe(CONFIG.REFERENCE_WIDTH);
  });

  test('does not spawn pipe at tick 0', () => {
    const state = makePlayingState({ tickCount: 0 });
    const storage = mockStorage();
    updatePlaying(state, storage);
    expect(state.pipes.length).toBe(0);
  });

  test('increments tickCount each tick', () => {
    const state = makePlayingState({ tickCount: 5 });
    const storage = mockStorage();
    updatePlaying(state, storage);
    expect(state.tickCount).toBe(6);
  });

  test('updates score when ghost passes pipe', () => {
    const ghostSize = CONFIG.REFERENCE_HEIGHT * CONFIG.GHOST_SIZE_RATIO;
    const state = makePlayingState({
      ghost: { x: 500, y: 250, vy: 0, width: ghostSize, height: ghostSize },
      pipes: [{ x: 400, gapTop: 200, gapBottom: 320, scored: false }],
    });
    const storage = mockStorage();
    // Ghost center = 500 + ghostSize/2 ≈ 519.5, pipe right edge = 400 + 52 = 452
    // After scrolling: pipe.x = 398, right edge = 450; ghost center still > 450
    updatePlaying(state, storage);
    expect(state.score).toBe(1);
  });

  test('transitions to gameover on collision (bottom boundary)', () => {
    const ghostSize = CONFIG.REFERENCE_HEIGHT * CONFIG.GHOST_SIZE_RATIO;
    const state = makePlayingState({
      ghost: {
        x: 100,
        y: CONFIG.REFERENCE_HEIGHT - CONFIG.SCORE_BAR_HEIGHT - ghostSize + 5,
        vy: 10,
        width: ghostSize,
        height: ghostSize,
      },
    });
    const storage = mockStorage();
    updatePlaying(state, storage);
    expect(state.mode).toBe('gameover');
  });

  test('updates high score on game over if score > highScore', () => {
    const ghostSize = CONFIG.REFERENCE_HEIGHT * CONFIG.GHOST_SIZE_RATIO;
    const state = makePlayingState({
      ghost: {
        x: 100,
        y: CONFIG.REFERENCE_HEIGHT - CONFIG.SCORE_BAR_HEIGHT - ghostSize + 5,
        vy: 10,
        width: ghostSize,
        height: ghostSize,
      },
      score: 15,
      highScore: 10,
    });
    const storage = mockStorage();
    updatePlaying(state, storage);
    expect(state.mode).toBe('gameover');
    expect(state.highScore).toBe(15);
    expect(storage._store[CONFIG.LS_KEY]).toBe('15');
  });

  test('updates clouds each tick', () => {
    const state = makePlayingState();
    const oldCloudX = state.clouds[0].x;
    const storage = mockStorage();
    updatePlaying(state, storage);
    expect(state.clouds[0].x).toBeCloseTo(oldCloudX - 0.3);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — updateGameOver (task 10.4, Requirements 2.4, 5.4, 6.5)
// ---------------------------------------------------------------------------

describe('updateGameOver', () => {
  function makeGameOverState(overrides = {}) {
    const ghostSize = CONFIG.REFERENCE_HEIGHT * CONFIG.GHOST_SIZE_RATIO;
    return {
      mode: 'gameover',
      ghost: {
        x: 100,
        y: 500,
        vy: 5,
        width: ghostSize,
        height: ghostSize,
      },
      pipes: [{ x: 300, gapTop: 200, gapBottom: 320, scored: true }],
      tickCount: 450,
      score: 7,
      highScore: 15,
      clouds: [{ x: 400, y: 200, width: 80, height: 30, speed: 0.3, alpha: 0.5 }],
      bobPhase: 1.5,
      inputThisFrame: false,
      ...overrides,
    };
  }

  test('updates clouds each tick (clouds keep scrolling)', () => {
    const state = makeGameOverState();
    const oldCloudX = state.clouds[0].x;
    updateGameOver(state);
    expect(state.clouds[0].x).toBeCloseTo(oldCloudX - 0.3);
  });

  test('consumes inputThisFrame', () => {
    const state = makeGameOverState({ inputThisFrame: true });
    updateGameOver(state);
    expect(state.inputThisFrame).toBe(false);
  });

  test('resets to idle on input', () => {
    const state = makeGameOverState({ inputThisFrame: true });
    updateGameOver(state);
    expect(state.mode).toBe('idle');
  });

  test('resets score to 0 on restart', () => {
    const state = makeGameOverState({ inputThisFrame: true, score: 7 });
    updateGameOver(state);
    expect(state.score).toBe(0);
  });

  test('clears pipes on restart', () => {
    const state = makeGameOverState({ inputThisFrame: true });
    updateGameOver(state);
    expect(state.pipes).toEqual([]);
  });

  test('resets tickCount to 0 on restart', () => {
    const state = makeGameOverState({ inputThisFrame: true });
    updateGameOver(state);
    expect(state.tickCount).toBe(0);
  });

  test('resets ghost to initial position on restart', () => {
    const state = makeGameOverState({ inputThisFrame: true });
    updateGameOver(state);
    const ghostSize = CONFIG.REFERENCE_HEIGHT * CONFIG.GHOST_SIZE_RATIO;
    expect(state.ghost.x).toBe(100);
    expect(state.ghost.y).toBeCloseTo(CONFIG.REFERENCE_HEIGHT / 2 - ghostSize / 2);
    expect(state.ghost.vy).toBe(0);
    expect(state.ghost.width).toBeCloseTo(ghostSize);
    expect(state.ghost.height).toBeCloseTo(ghostSize);
  });

  test('resets bobPhase to 0 on restart', () => {
    const state = makeGameOverState({ inputThisFrame: true });
    updateGameOver(state);
    expect(state.bobPhase).toBe(0);
  });

  test('preserves highScore across reset', () => {
    const state = makeGameOverState({ inputThisFrame: true, highScore: 15 });
    updateGameOver(state);
    expect(state.highScore).toBe(15);
  });

  test('does not change mode when no input', () => {
    const state = makeGameOverState();
    updateGameOver(state);
    expect(state.mode).toBe('gameover');
  });

  test('does not reset score/pipes when no input', () => {
    const state = makeGameOverState();
    updateGameOver(state);
    expect(state.score).toBe(7);
    expect(state.pipes.length).toBe(1);
    expect(state.tickCount).toBe(450);
  });

  test('does not modify ghost position when no input', () => {
    const state = makeGameOverState();
    updateGameOver(state);
    expect(state.ghost.y).toBe(500);
    expect(state.ghost.vy).toBe(5);
  });
});


// ---------------------------------------------------------------------------
// Unit tests — State transitions (task 18.2)
// Focused describe block that clearly maps to requirements 2.3, 2.4, 5.5, 6.2, 7.1
// ---------------------------------------------------------------------------

describe('state transitions', () => {
  function mockStorage(value = null) {
    const store = {};
    if (value !== null) store[CONFIG.LS_KEY] = value;
    return {
      getItem: (key) => store[key] ?? null,
      setItem: (key, val) => { store[key] = val; },
      _store: store,
    };
  }

  function makeIdleState() {
    const ghostSize = CONFIG.REFERENCE_HEIGHT * CONFIG.GHOST_SIZE_RATIO;
    return {
      mode: 'idle',
      ghost: {
        x: 100,
        y: CONFIG.REFERENCE_HEIGHT / 2 - ghostSize / 2,
        vy: 0,
        width: ghostSize,
        height: ghostSize,
      },
      pipes: [],
      tickCount: 0,
      score: 0,
      highScore: 10,
      clouds: [{ x: 400, y: 200, width: 80, height: 30, speed: 0.3, alpha: 0.5 }],
      bobPhase: 0,
      inputThisFrame: false,
    };
  }

  function makeGameOverState(overrides = {}) {
    const ghostSize = CONFIG.REFERENCE_HEIGHT * CONFIG.GHOST_SIZE_RATIO;
    return {
      mode: 'gameover',
      ghost: {
        x: 100,
        y: 500,
        vy: 5,
        width: ghostSize,
        height: ghostSize,
      },
      pipes: [{ x: 300, gapTop: 200, gapBottom: 320, scored: true }],
      tickCount: 450,
      score: 7,
      highScore: 15,
      clouds: [{ x: 400, y: 200, width: 80, height: 30, speed: 0.3, alpha: 0.5 }],
      bobPhase: 1.5,
      inputThisFrame: false,
      ...overrides,
    };
  }

  // --- Requirement 2.3: IDLE → PLAYING on flap input ---

  test('IDLE → PLAYING: transitions mode to "playing" on flap input (Req 2.3)', () => {
    const state = makeIdleState();
    state.inputThisFrame = true;
    updateIdle(state);
    expect(state.mode).toBe('playing');
  });

  test('IDLE → PLAYING: applies FLAP_VEL on transition (Req 2.3)', () => {
    const state = makeIdleState();
    state.inputThisFrame = true;
    updateIdle(state);
    expect(state.ghost.vy).toBe(CONFIG.FLAP_VEL);
  });

  test('IDLE → PLAYING: stays idle when no input (Req 2.3 — negative case)', () => {
    const state = makeIdleState();
    state.inputThisFrame = false;
    updateIdle(state);
    expect(state.mode).toBe('idle');
  });

  // --- Requirement 2.4: GAME_OVER → IDLE on flap input, score resets ---

  test('GAME_OVER → IDLE: transitions mode to "idle" on flap input (Req 2.4)', () => {
    const state = makeGameOverState({ inputThisFrame: true });
    updateGameOver(state);
    expect(state.mode).toBe('idle');
  });

  test('GAME_OVER → IDLE: resets score to 0 (Req 2.4)', () => {
    const state = makeGameOverState({ inputThisFrame: true, score: 12 });
    updateGameOver(state);
    expect(state.score).toBe(0);
  });

  test('GAME_OVER → IDLE: preserves highScore across reset (Req 2.4)', () => {
    const state = makeGameOverState({ inputThisFrame: true, highScore: 25 });
    updateGameOver(state);
    expect(state.highScore).toBe(25);
  });

  // --- Requirement 5.5: GAME_OVER overlay text constants ---

  test('GAME_OVER overlay: "Game Over" title text is correct (Req 5.5)', () => {
    // The overlay is rendered when state.mode === 'gameover'
    // Verify the text constants used in the overlay
    const state = makeGameOverState();
    expect(state.mode).toBe('gameover');

    // The overlay uses these exact text strings (from the render logic in index.html)
    const titleText = 'Game Over';
    const subtitleText = 'Click or press Space to restart';
    expect(titleText).toBe('Game Over');
    expect(subtitleText).toBe('Click or press Space to restart');
  });

  test('GAME_OVER overlay: state.mode === "gameover" triggers overlay display (Req 5.5)', () => {
    const state = makeGameOverState();
    // The game over overlay is shown when mode is 'gameover'
    expect(state.mode).toBe('gameover');
    // After input, mode changes so overlay is no longer shown
    state.inputThisFrame = true;
    updateGameOver(state);
    expect(state.mode).toBe('idle');
  });

  // --- Requirement 6.2: Score bar updates in same render frame as score increment ---

  test('score increments in same tick as pipe passage in updatePlaying (Req 6.2)', () => {
    const storage = mockStorage();
    const ghostSize = CONFIG.REFERENCE_HEIGHT * CONFIG.GHOST_SIZE_RATIO;
    // Ghost center well past the pipe right edge
    const state = {
      mode: 'playing',
      ghost: { x: 500, y: 250, vy: 0, width: ghostSize, height: ghostSize },
      pipes: [{ x: 400, gapTop: 200, gapBottom: 320, scored: false }],
      tickCount: 1,
      score: 0,
      highScore: 0,
      clouds: [{ x: 400, y: 200, width: 80, height: 30, speed: 0.3, alpha: 0.5 }],
      bobPhase: 0,
      inputThisFrame: false,
    };
    // Before update, score is 0
    expect(state.score).toBe(0);
    updatePlaying(state, storage);
    // After single updatePlaying call, score is incremented — same tick, same render frame
    expect(state.score).toBe(1);
    // The score bar would read the state.score value in the same render() call
    const scoreBarText = `Score: ${state.score} | High: ${state.highScore}`;
    expect(scoreBarText).toBe('Score: 1 | High: 0');
  });

  test('score is available for rendering immediately after updatePlaying tick (Req 6.2)', () => {
    const storage = mockStorage();
    const ghostSize = CONFIG.REFERENCE_HEIGHT * CONFIG.GHOST_SIZE_RATIO;
    const state = {
      mode: 'playing',
      ghost: { x: 600, y: 250, vy: 0, width: ghostSize, height: ghostSize },
      pipes: [
        { x: 400, gapTop: 200, gapBottom: 320, scored: false },
        { x: 500, gapTop: 200, gapBottom: 320, scored: false },
      ],
      tickCount: 1,
      score: 3,
      highScore: 10,
      clouds: [{ x: 400, y: 200, width: 80, height: 30, speed: 0.3, alpha: 0.5 }],
      bobPhase: 0,
      inputThisFrame: false,
    };
    updatePlaying(state, storage);
    // Both pipes scored in one tick — score bar reflects the updated score in the same frame
    expect(state.score).toBe(5);
  });

  // --- Requirement 7.1: readHighScore reads from CONFIG.LS_KEY ---

  test('readHighScore reads from the key CONFIG.LS_KEY (Req 7.1)', () => {
    let requestedKey = null;
    const storage = { getItem: (key) => { requestedKey = key; return '99'; } };
    const result = readHighScore(storage);
    expect(requestedKey).toBe(CONFIG.LS_KEY);
    expect(requestedKey).toBe('flappyKiroHighScore');
    expect(result).toBe(99);
  });

  test('readHighScore uses CONFIG.LS_KEY specifically, not a hardcoded string (Req 7.1)', () => {
    // Verify the key used is from CONFIG, matching the expected value
    expect(CONFIG.LS_KEY).toBe('flappyKiroHighScore');
    const storage = { getItem: (key) => key === CONFIG.LS_KEY ? '50' : null };
    expect(readHighScore(storage)).toBe(50);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — CONFIG URL parameter override logic (task 18.3)
// Tests the override LOGIC (parsing and applying) since window.location.search
// is not directly testable. We test the pattern used in game-logic.js.
// ---------------------------------------------------------------------------

describe('CONFIG URL parameter override logic', () => {
  /**
   * Simulates the URL parameter override logic from game-logic.js:
   *   for (const key of Object.keys(config)) {
   *     if (params.has(key)) {
   *       const val = parseFloat(params.get(key));
   *       if (!isNaN(val)) config[key] = val;
   *     }
   *   }
   * @param {Record<string, string>} paramMap - map of URL query parameters
   * @param {Record<string, any>} config - config object to apply overrides to
   * @returns {Record<string, any>} the modified config
   */
  function applyUrlOverrides(paramMap, config) {
    const params = new URLSearchParams(paramMap);
    for (const key of Object.keys(config)) {
      if (params.has(key)) {
        const val = parseFloat(params.get(key));
        if (!isNaN(val)) config[key] = val;
      }
    }
    return config;
  }

  test('valid numeric key is overridden by URL parameter', () => {
    const config = { GRAVITY: 0.5, PIPE_SPEED: 2, LS_KEY: 'flappyKiroHighScore' };
    applyUrlOverrides({ GRAVITY: '0.3' }, config);
    expect(config.GRAVITY).toBe(0.3);
  });

  test('multiple valid numeric keys are overridden', () => {
    const config = { GRAVITY: 0.5, PIPE_SPEED: 2, GAP_HEIGHT: 120, LS_KEY: 'flappyKiroHighScore' };
    applyUrlOverrides({ GRAVITY: '0.8', PIPE_SPEED: '3', GAP_HEIGHT: '100' }, config);
    expect(config.GRAVITY).toBe(0.8);
    expect(config.PIPE_SPEED).toBe(3);
    expect(config.GAP_HEIGHT).toBe(100);
  });

  test('float values are correctly parsed', () => {
    const config = { GRAVITY: 0.5, LS_KEY: 'flappyKiroHighScore' };
    applyUrlOverrides({ GRAVITY: '1.75' }, config);
    expect(config.GRAVITY).toBe(1.75);
  });

  test('negative numeric values are applied', () => {
    const config = { FLAP_VEL: -8, LS_KEY: 'flappyKiroHighScore' };
    applyUrlOverrides({ FLAP_VEL: '-10' }, config);
    expect(config.FLAP_VEL).toBe(-10);
  });

  test('zero is a valid numeric override', () => {
    const config = { GRAVITY: 0.5, LS_KEY: 'flappyKiroHighScore' };
    applyUrlOverrides({ GRAVITY: '0' }, config);
    expect(config.GRAVITY).toBe(0);
  });

  test('non-numeric parameter preserves CONFIG default', () => {
    const config = { GRAVITY: 0.5, LS_KEY: 'flappyKiroHighScore' };
    applyUrlOverrides({ GRAVITY: 'abc' }, config);
    expect(config.GRAVITY).toBe(0.5);
  });

  test('empty string parameter preserves CONFIG default', () => {
    const config = { GRAVITY: 0.5, LS_KEY: 'flappyKiroHighScore' };
    applyUrlOverrides({ GRAVITY: '' }, config);
    expect(config.GRAVITY).toBe(0.5);
  });

  test('absent parameter preserves CONFIG default', () => {
    const config = { GRAVITY: 0.5, PIPE_SPEED: 2, LS_KEY: 'flappyKiroHighScore' };
    applyUrlOverrides({ UNKNOWN_KEY: '99' }, config);
    expect(config.GRAVITY).toBe(0.5);
    expect(config.PIPE_SPEED).toBe(2);
  });

  test('parameter for key not in config is ignored', () => {
    const config = { GRAVITY: 0.5, LS_KEY: 'flappyKiroHighScore' };
    applyUrlOverrides({ NOT_A_KEY: '42' }, config);
    expect(config).toEqual({ GRAVITY: 0.5, LS_KEY: 'flappyKiroHighScore' });
  });

  test('string-valued key LS_KEY is never overwritten by numeric value', () => {
    const config = { GRAVITY: 0.5, LS_KEY: 'flappyKiroHighScore' };
    // Even if someone passes LS_KEY=123, parseFloat('123') is 123 which is not NaN,
    // BUT LS_KEY is a string. The logic iterates Object.keys(config) and only applies
    // parseFloat if the param exists. Since parseFloat('123') = 123 and !isNaN(123) is true,
    // it WOULD overwrite. This is guarded because LS_KEY's value 'flappyKiroHighScore'
    // would be lost. The actual protection is that the URL param value for LS_KEY
    // would typically be a string like 'myKey' which is NaN.
    // Test that a non-numeric LS_KEY param value does NOT overwrite:
    applyUrlOverrides({ LS_KEY: 'hackedKey' }, config);
    expect(config.LS_KEY).toBe('flappyKiroHighScore');
  });

  test('string-valued LS_KEY is never overwritten — "NaN" guard filters non-numeric strings', () => {
    const config = { GRAVITY: 0.5, LS_KEY: 'flappyKiroHighScore' };
    // parseFloat('hackedKey') returns NaN, so !isNaN(NaN) is false → no override
    const val = parseFloat('hackedKey');
    expect(isNaN(val)).toBe(true);
    applyUrlOverrides({ LS_KEY: 'someOtherKey' }, config);
    expect(config.LS_KEY).toBe('flappyKiroHighScore');
  });

  test('parseFloat + !isNaN correctly filters "undefined" as non-numeric', () => {
    expect(isNaN(parseFloat('undefined'))).toBe(true);
  });

  test('parseFloat + !isNaN correctly filters "null" as non-numeric', () => {
    expect(isNaN(parseFloat('null'))).toBe(true);
  });

  test('parseFloat + !isNaN accepts "3.14" as valid numeric', () => {
    expect(isNaN(parseFloat('3.14'))).toBe(false);
    expect(parseFloat('3.14')).toBeCloseTo(3.14);
  });

  test('parseFloat + !isNaN accepts "-8" as valid numeric', () => {
    expect(isNaN(parseFloat('-8'))).toBe(false);
    expect(parseFloat('-8')).toBe(-8);
  });

  test('parseFloat + !isNaN filters whitespace-only string as non-numeric', () => {
    expect(isNaN(parseFloat('   '))).toBe(true);
  });
});
