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
  initClouds,
  updateClouds,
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
