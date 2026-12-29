/*
 * breakout-engine.js — MinAtar Breakout game rules, ported to JavaScript
 *
 * Original work: MinAtar (breakout.py, environment.py)
 *   Authors: Kenny Young, Tian Tian — https://github.com/kenjyoung/MinAtar
 *   Licensed under the GNU General Public License version 3.
 * JavaScript port: Real Brother Inc., 2026.
 *   Changes: Python → JavaScript; the game logic is kept identical, step for step
 *   (checked against MinAtar 1.0.15). Several games can run side by side
 *   in one Web Worker. Observations are MinAtar's 10×10×4 state.
 *
 * This program is free software: you can redistribute it and/or modify it under the
 * terms of the GNU General Public License as published by the Free Software
 * Foundation, version 3 of the License.
 *
 * This program is distributed in the hope that it will be useful, but WITHOUT ANY
 * WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A
 * PARTICULAR PURPOSE. See the GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License along with this
 * program (LICENSE.txt). If not, see <https://www.gnu.org/licenses/>.
 *
 * ---------------------------------------------------------------------------------
 * Interface (messages only — the page never reaches into this file):
 *   page → worker  {op:'init', n}                 n games side by side
 *                  {op:'reset', i?, start?}       reset game i (all if i is absent)
 *                  {op:'step', acts}              acts[i] ∈ 0..5 (n l u r d f), one per game
 *   worker → page  {obs, r, score, t, term}
 *     obs   Uint8Array(n*400): game i, row y, column x, channel c at i*400+(y*10+x)*4+c
 *           channels: 0 paddle, 1 ball, 2 trail, 3 brick (MinAtar order)
 *     r, score, t  Int32Array(n);  term  Uint8Array(n)
 * Sticky actions: with probability 0.1 the previous action is repeated (MinAtar default).
 */
'use strict';

let random = Math.random;

class BreakoutEnv {
  constructor() { this.last = 0; this.reset(); }
  reset(start) {
    if (start === undefined) start = random() < 0.5 ? 0 : 1;
    this.by = 3; if (start === 0) { this.bx = 0; this.dir = 2; } else { this.bx = 9; this.dir = 3; }
    this.pos = 4; this.br = new Uint8Array(100);
    for (let r = 1; r < 4; r++) for (let c = 0; c < 10; c++) this.br[r * 10 + c] = 1;
    this.strike = false; this.lx = this.bx; this.ly = this.by; this.term = false; this.t = 0; this.score = 0;
  }
  nb() { let n = 0; for (let i = 0; i < 100; i++) n += this.br[i]; return n; }
  // One game step without sticky actions (MinAtar breakout.py Env.act)
  act(a) {
    let r = 0; if (this.term) return 0;
    if (a === 1) this.pos = Math.max(0, this.pos - 1); else if (a === 3) this.pos = Math.min(9, this.pos + 1);
    this.lx = this.bx; this.ly = this.by; let nx, ny; const d = this.dir;
    if (d === 0) { nx = this.bx - 1; ny = this.by - 1; } else if (d === 1) { nx = this.bx + 1; ny = this.by - 1; }
    else if (d === 2) { nx = this.bx + 1; ny = this.by + 1; } else { nx = this.bx - 1; ny = this.by + 1; }
    let st = false;
    if (nx < 0 || nx > 9) { nx = nx < 0 ? 0 : 9; this.dir = [1, 0, 3, 2][this.dir]; }
    if (ny < 0) { ny = 0; this.dir = [3, 2, 1, 0][this.dir]; }
    else if (this.br[ny * 10 + nx] === 1) {
      st = true;
      if (!this.strike) { r += 1; this.strike = true; this.br[ny * 10 + nx] = 0; ny = this.ly; this.dir = [3, 2, 1, 0][this.dir]; }
    }
    else if (ny === 9) {
      if (this.nb() === 0) for (let rr = 1; rr < 4; rr++) for (let c = 0; c < 10; c++) this.br[rr * 10 + c] = 1;
      if (this.bx === this.pos) { this.dir = [3, 2, 1, 0][this.dir]; ny = this.ly; }
      else if (nx === this.pos) { this.dir = [2, 3, 0, 1][this.dir]; ny = this.ly; }
      else this.term = true;
    }
    if (!st) this.strike = false;
    this.bx = nx; this.by = ny; return r;
  }
  // One step with sticky actions (MinAtar environment.py Environment.act)
  step(a) { if (random() < 0.1) a = this.last; this.last = a; const r = this.act(a); this.t++; this.score += r; return r; }
  // MinAtar state(): 10×10×4, written into out at offset o
  writeState(out, o) {
    out.fill(0, o, o + 400);
    out[o + (this.by * 10 + this.bx) * 4 + 1] = 1;
    out[o + (90 + this.pos) * 4 + 0] = 1;
    out[o + (this.ly * 10 + this.lx) * 4 + 2] = 1;
    for (let i = 0; i < 100; i++) if (this.br[i]) out[o + i * 4 + 3] = 1;
  }
}

class EngineHost {
  constructor(n) {
    this.n = n; this.envs = Array.from({ length: n }, () => new BreakoutEnv());
    this.obs = new Uint8Array(n * 400); this.r = new Int32Array(n); this.score = new Int32Array(n);
    this.t = new Int32Array(n); this.term = new Uint8Array(n);
  }
  snapshot() {
    for (let i = 0; i < this.n; i++) {
      const e = this.envs[i]; e.writeState(this.obs, i * 400);
      this.score[i] = e.score; this.t[i] = e.t; this.term[i] = e.term ? 1 : 0;
    }
    return { obs: this.obs.slice(), r: this.r.slice(), score: this.score.slice(), t: this.t.slice(), term: this.term.slice() };
  }
  handle(m) {
    if (m.op === 'reset') {
      this.r.fill(0);
      if (m.i === undefined) for (const e of this.envs) e.reset(m.start); else this.envs[m.i].reset(m.start);
    } else if (m.op === 'step') {
      for (let i = 0; i < this.n; i++) this.r[i] = this.envs[i].term ? 0 : this.envs[i].step(m.acts[i]);
    }
    return this.snapshot();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  // Node (tests): plain exports, the random source can be replaced
  module.exports = { BreakoutEnv, EngineHost, setRandom: f => { random = f; } };
} else if (typeof self !== 'undefined' && typeof self.postMessage === 'function') {
  // Web Worker
  let host = null;
  self.onmessage = ev => {
    const m = ev.data;
    if (m.op === 'init') host = new EngineHost(m.n | 0 || 1);
    self.postMessage(host.handle(m.op === 'init' ? { op: 'reset' } : m));
  };
}
