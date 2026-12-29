/*
 * Brick game engine of the CoA Playground.
 * (c) Real Brother Inc. / AGI Lab
 * Written from scratch from its rules document (RULES.md).
 *
 * Runs as a classic Web Worker; in Node, load it with require().
 *
 * Messages in (one reply each, in order):
 *   {op:'init', n}     create n fresh games
 *   {op:'reset', i}    start game i again, or every game if i is missing
 *   {op:'step', acts}  play one step; acts[i] is -1, 0 or +1 for game i
 *
 * Reply: {at, wall, score, t, over}, always in newly made typed arrays
 *   at     Int8Array(n*5)   paddle column, ball x, y, previous ball x, y
 *   wall   Uint8Array(n*30) rows 1..3 left to right, 1 = brick present
 *   score  Int32Array(n)    bricks removed
 *   t      Int32Array(n)    steps played
 *   over   Uint8Array(n)    1 = finished
 */
'use strict';

const COLUMNS = 10;
const WALL_TOP = 1;        // first row of bricks
const WALL_ROWS = 3;
const BRICKS = COLUMNS * WALL_ROWS;
const START_ROW = 5;       // ball start; a new wall also waits for this row
const PADDLE_ROW = 9;
const PADDLE_START = 5;
const REPEAT_CHANCE = 0.1; // the paddle repeats its last movement instead
const AT_SIZE = 5;         // numbers per game in the "at" array

let random = Math.random;

/** Replace the random source; fn returns numbers in [0, 1). */
function setRandom(fn = Math.random) {
  random = fn;
}

/** Index of a cell in the wall array, or -1 if the row never holds bricks. */
function brickIndex(x, y) {
  const row = y - WALL_TOP;
  return row >= 0 && row < WALL_ROWS ? row * COLUMNS + x : -1;
}

class Game {
  constructor() {
    this.wall = new Uint8Array(BRICKS);
    this.reset();
  }

  /** Random draws, in order: ball column, then sideways direction. */
  reset() {
    this.wall.fill(1);
    this.score = 0;
    this.t = 0;
    this.over = false;
    this.paddle = PADDLE_START;
    this.movement = 0;     // -1, 0 or +1 applied last step, even if an edge blocked it
    this.x = this.prevX = Math.floor(random() * COLUMNS);
    this.y = this.prevY = START_ROW;
    this.dx = random() < 0.5 ? -1 : 1;
    this.dy = -1;          // the ball starts moving up
  }

  /** Play one step. Exactly one random draw (the repeat) per step. */
  step(action) {
    if (this.over) return;
    this.movePaddle(action);
    this.moveBall();
    if (this.y >= START_ROW && !this.wall.includes(1)) this.wall.fill(1);
    this.t += 1;
  }

  movePaddle(action) {
    const repeats = random() < REPEAT_CHANCE;
    if (!repeats) this.movement = Math.sign(action) || 0; // a missing action is 0
    this.paddle = Math.min(Math.max(this.paddle + this.movement, 0), COLUMNS - 1);
  }

  moveBall() {
    const fromX = this.prevX = this.x;
    const fromY = this.prevY = this.y;
    let toX = fromX + this.dx;
    let toY = fromY + this.dy;

    // Side wall: stay in the edge column and turn round sideways.
    if (toX < 0 || toX >= COLUMNS) {
      toX = fromX;
      this.dx = -this.dx;
    }

    const brick = brickIndex(toX, toY);
    if (toY < 0) {
      // Ceiling: stay in the top row and start moving down.
      toY = 0;
      this.dy = 1;
    } else if (brick >= 0 && this.wall[brick]) {
      // Brick: remove it, keep the old row and turn round vertically.
      this.wall[brick] = 0;
      this.score += 1;
      toY = fromY;
      this.dy = -this.dy;
    } else if (toY === PADDLE_ROW) {
      const passedOn = this.paddle === fromX; // checked first: keeps dx
      const sentBack = !passedOn && this.paddle === toX; // turns dx round
      if (sentBack) this.dx = -this.dx;
      if (passedOn || sentBack) {
        toY = fromY;
        this.dy = -1;
      } else {
        this.over = true; // missed: the ball enters the paddle row
      }
    }

    this.x = toX;
    this.y = toY;
  }
}

/** Runs several games side by side and answers messages. */
class Host {
  constructor() {
    this.games = [];
  }

  handle(message) {
    const { op, n, i, acts } = message;
    if (op === 'init') this.games = Array.from({ length: n }, () => new Game());
    if (op === 'step') this.games.forEach((game, k) => game.step(acts[k]));
    if (op === 'reset') {
      if (i === undefined) this.games.forEach((game) => game.reset());
      else this.games[i]?.reset(); // an unknown game number changes nothing
    }
    return this.report();
  }

  report() {
    const count = this.games.length;
    const at = new Int8Array(count * AT_SIZE);
    const wall = new Uint8Array(count * BRICKS);
    this.games.forEach((g, k) => {
      at.set([g.paddle, g.x, g.y, g.prevX, g.prevY], k * AT_SIZE);
      wall.set(g.wall, k * BRICKS);
    });
    const score = Int32Array.from(this.games, (g) => g.score);
    const t = Int32Array.from(this.games, (g) => g.t);
    const over = Uint8Array.from(this.games, (g) => (g.over ? 1 : 0));
    return { at, wall, score, t, over };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { Game, Host, setRandom };
} else {
  // Web Worker: the arrays are new each time, so hand their memory over.
  const host = new Host();
  self.onmessage = (event) => {
    const reply = host.handle(event.data);
    self.postMessage(reply, Object.values(reply).map((array) => array.buffer));
  };
}
