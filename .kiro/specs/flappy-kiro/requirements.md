# Requirements Document

## Introduction

Flappy Kiro is a retro-styled, browser-based endless scroller game that runs entirely client-side using HTML, CSS, and JavaScript — no backend required. The player controls a ghost character (the Kiro mascot) that flies through an infinite series of pipe obstacles. Gravity pulls the ghost downward continuously, and the player taps, clicks, or presses the spacebar to flap upward. The game ends on collision with a pipe or the screen boundary. Score is tracked per session and a high score is persisted across sessions.

## Glossary

- **Game**: The Flappy Kiro browser application as a whole.
- **Ghost**: The player-controlled character — a small white ghost sprite representing the Kiro mascot.
- **Pipe**: A pair of green rectangular obstacles (one extending from the top, one from the bottom) with a rectangular cap, that scroll from right to left across the screen.
- **Gap**: The vertical opening between the top pipe and the bottom pipe that the Ghost must pass through.
- **Pipe Pair**: A single top pipe and its corresponding bottom pipe, sharing the same horizontal position and forming one Gap.
- **Score**: The count of Pipe Pairs the Ghost has successfully passed through in the current session.
- **High Score**: The highest Score achieved across all sessions, persisted in browser local storage.
- **Score Bar**: The dark horizontal bar at the bottom of the screen displaying the current Score and High Score.
- **Cloud**: A decorative semi-transparent white rounded-rectangle shape rendered in the background for visual depth, drifting at an independent speed to create a parallax effect.
- **Gravity**: A constant downward acceleration applied to the Ghost each game tick.
- **Flap**: An upward velocity impulse applied to the Ghost in response to player input.
- **Collision**: Contact between the Ghost's bounding box and a Pipe, Pipe cap, the top boundary, or the bottom boundary.
- **Game Over State**: The state entered when a Collision occurs, halting all game updates.
- **Idle State**: The initial state before the first player input, where the Ghost bobs in place and pipes are not yet moving.
- **Playing State**: The active game state where Gravity, scrolling, and scoring are all active.
- **Canvas**: The HTML `<canvas>` element on which the entire game is rendered.

---

## Requirements

### Requirement 1: Game Initialization and Idle State

**User Story:** As a player, I want to see the game ready to play when I open the page, so that I can start immediately without any setup.

#### Acceptance Criteria

1. WHEN the page loads, THE Game SHALL render the Canvas with a light blue sketchy/textured background, decorative Clouds, a Ghost horizontally centered on the Canvas, and the Score Bar.
2. WHEN the page loads, THE Game SHALL display the Score Bar showing "Score: 0 | High: X" where X is the persisted High Score (or 0 if none exists or if the persisted value is unreadable).
3. WHILE in the Idle State, THE Ghost SHALL bob vertically in a smooth looping animation with an amplitude of 5–10 pixels and a period of 1–2 seconds to indicate it is ready.
4. WHILE in the Idle State, THE Game SHALL display the fixed prompt "Click or press Space to start" overlaid on the Canvas.
5. WHILE in the Idle State, THE Game SHALL NOT scroll Pipes or apply Gravity to the Ghost.

---

### Requirement 2: Player Input and Flap Mechanic

**User Story:** As a player, I want to control the Ghost by clicking or pressing spacebar, so that I can navigate through pipe gaps.

#### Acceptance Criteria

1. WHEN the player presses the spacebar, THE Game SHALL apply a Flap impulse to the Ghost, setting its vertical velocity to −8 pixels per frame (upward).
2. WHEN the player clicks or taps the Canvas, THE Game SHALL apply a Flap impulse to the Ghost, setting its vertical velocity to −8 pixels per frame (upward).
3. WHEN a Flap input is received during the Idle State, THE Game SHALL transition to the Playing State and apply the Flap impulse.
4. WHEN a Flap input is received during the Game Over State, THE Game SHALL reset the game and transition to the Idle State.
5. WHILE in the Playing State, THE Game SHALL accept at most one Flap input per rendered frame.
6. WHEN a Flap impulse would move the Ghost above the top boundary of the Canvas, THE Game SHALL clamp the Ghost's vertical position to the top boundary and set its vertical velocity to 0.

---

### Requirement 3: Physics — Gravity and Ghost Movement

**User Story:** As a player, I want the Ghost to fall naturally under gravity and rise when I flap, so that the game feels physically intuitive.

#### Acceptance Criteria

1. WHILE in the Playing State, THE Game SHALL apply a constant downward Gravity acceleration of 0.5 units per tick² to the Ghost's vertical velocity on each game tick.
2. WHEN the Playing State is entered, THE Ghost's initial vertical velocity SHALL be 0 units per tick; WHILE in the Playing State, THE Game SHALL update the Ghost's vertical position by adding its current vertical velocity each game tick.
3. IF the Ghost's downward vertical velocity exceeds 10 units per tick, THEN THE Game SHALL cap the Ghost's vertical velocity at 10 units per tick (terminal velocity).
4. WHEN a Flap is applied, THE Game SHALL set the Ghost's vertical velocity to −8 units per tick (upward), overriding any current velocity.

---

### Requirement 4: Pipe Generation and Scrolling

**User Story:** As a player, I want pipes to appear continuously from the right and scroll left, so that the game presents an endless challenge.

#### Acceptance Criteria

1. WHILE in the Playing State, THE Game SHALL spawn a new Pipe Pair at the right edge of the Canvas at a fixed horizontal interval of every 90 game ticks.
2. WHILE in the Playing State, THE Game SHALL scroll all active Pipe Pairs from right to left at a constant speed of 2 pixels per game tick.
3. WHEN a new Pipe Pair is spawned, THE Game SHALL position its Gap at a random vertical position such that the Gap height is exactly 120 pixels, the top of the Gap is no less than 50 pixels from the top of the Canvas, and the bottom of the Gap is no less than 50 pixels from the bottom of the Canvas.
4. WHILE in the Playing State, THE Game SHALL render each Pipe as a green filled rectangle with a rectangular cap at its open end that is 6 pixels wider on each side than the pipe body.
5. WHEN a Pipe Pair has scrolled entirely off the left edge of the Canvas, THE Game SHALL remove it from the active set.

---

### Requirement 5: Collision Detection and Game Over

**User Story:** As a player, I want the game to end when I hit a pipe or boundary, so that the game has meaningful stakes.

#### Acceptance Criteria

1. WHEN the Ghost's bounding box overlaps with any Pipe or Pipe cap rectangle, THE Game SHALL transition to the Game Over State.
2. WHEN the Ghost's vertical position causes its bounding box to exceed the top boundary of the Canvas, THE Game SHALL transition to the Game Over State.
3. WHEN the Ghost's vertical position causes its bounding box to reach or exceed the top edge of the Score Bar, THE Game SHALL transition to the Game Over State.
4. WHEN the Game Over State is entered, THE Game SHALL immediately halt all Ghost movement, Pipe scrolling, and Score updates.
5. WHEN the Game Over State is entered, THE Game SHALL display a "Game Over" message and a "Click or press Space to restart" prompt overlaid above the paused game visuals.

---

### Requirement 6: Scoring

**User Story:** As a player, I want my score to increase each time I pass through a pipe gap, so that I have a clear measure of my progress.

#### Acceptance Criteria

1. WHEN the Ghost's horizontal center passes the right edge of a Pipe Pair without Collision, THE Game SHALL increment the Score by 1, and this increment SHALL occur at most once per Pipe Pair per game session.
2. THE Score Bar SHALL update to display the new Score within the same render frame as the increment.
3. WHEN the Game Over State is entered, THE Game SHALL compare the current Score to the stored High Score.
4. WHEN the current Score exceeds the stored High Score, THE Game SHALL update the High Score to the current Score and persist it to browser local storage.
5. WHEN the player starts a new game after the Game Over State, THE Score SHALL reset to 0 while the High Score SHALL retain its persisted value.
6. IF no High Score entry exists in local storage at the time of comparison, THEN THE Game SHALL treat the stored High Score as 0.

---

### Requirement 7: High Score Persistence

**User Story:** As a player, I want my high score to be saved between sessions, so that I have a long-term goal to beat.

#### Acceptance Criteria

1. THE Game SHALL read the High Score from browser local storage under a defined key on page load.
2. IF no High Score entry exists in local storage, THEN THE Game SHALL treat the High Score as 0.
3. IF the value in local storage under the High Score key is non-numeric or corrupted, THEN THE Game SHALL treat the High Score as 0.
4. WHEN the current Score exceeds the stored High Score, THE Game SHALL write the new High Score value to browser local storage before the next frame renders.
5. IF browser local storage is unavailable (e.g., private browsing mode or storage quota exceeded), THEN THE Game SHALL maintain the High Score in memory for the current session and SHALL NOT display an error to the player.
6. THE Score Bar SHALL always display the current High Score, including the value loaded from local storage on page load.

---

### Requirement 8: Visual Style and Rendering

**User Story:** As a player, I want the game to have a retro, sketchy visual style, so that it feels charming and distinctive.

#### Acceptance Criteria

1. THE Game SHALL render the background as a light blue filled Canvas with a visible sketchy texture effect implemented as irregular rough-edged strokes or a noise overlay.
2. THE Game SHALL render between 5 and 10 decorative Clouds as semi-transparent white rounded rectangles distributed across the background, each drifting at an independent speed between 5% and 20% of the Pipe scroll speed to produce a parallax depth effect.
3. THE Game SHALL render the Ghost as a white ghost sprite with simple facial features (two dark eyes), sized between 5% and 8% of the Canvas height.
4. THE Game SHALL render Pipes as solid green rectangles with a rectangular cap at the open end that is at least 10% wider on each side than the pipe body.
5. THE Game SHALL render the Score Bar as a dark horizontal bar at least 5% of the Canvas height, anchored to the bottom of the Canvas, displaying "Score: X | High: X" in a monospace or pixel-style font at a minimum size of 14px.
6. THE Game SHALL target a consistent frame rate of 60 frames per second.

---

### Requirement 9: Responsive Canvas Sizing

**User Story:** As a player, I want the game to fit my browser window, so that I can play comfortably on different screen sizes.

#### Acceptance Criteria

1. THE Game SHALL size the Canvas to fill the full viewport width and height on initial load, with no margin, padding, or scrollbar offset applied to the Canvas element.
2. WHEN the browser window is resized, THE Game SHALL resize the Canvas to match the new viewport dimensions within 100 milliseconds of the resize event completing.
3. WHEN the Canvas is resized, THE Game SHALL scale all game element positions and sizes using the ratio of the new Canvas dimensions to a reference resolution of 800×600 pixels to maintain consistent gameplay.
4. IF the viewport dimensions are smaller than 320×480 pixels, THEN THE Game SHALL clamp the Canvas to a minimum size of 320×480 pixels to prevent an unplayable state.

---

### Requirement 10: Self-Contained Delivery

**User Story:** As a developer, I want the game to run from a single HTML file with no external dependencies or backend, so that it can be shared and hosted trivially.

#### Acceptance Criteria

1. THE Game SHALL be implemented entirely within a single HTML file containing inline CSS and JavaScript, with no separate resource files (images, fonts, audio, or scripts) alongside it.
2. THE Game SHALL NOT require any network requests, external scripts, stylesheets, fonts, images, audio, or server-side components to function; all assets SHALL be embedded or encoded inline within the HTML file.
3. THE Game SHALL run correctly when opened directly in the latest stable versions of Chrome, Firefox, and Edge via the `file://` protocol without a local server.
