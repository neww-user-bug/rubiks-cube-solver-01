// Rubiks entry v2: real Kociemba two-phase solver (kit baseline, MIT cubejs
// 1.3.2) with one algorithmic upgrade over v1: a THIRD pairwise phase-1
// pruning table, (flip, twist) jointly, built by BFS at init — so the
// phase-1 heuristic is max(sliceFlip, sliceTwist, flipTwist) instead of
// max(sliceFlip, sliceTwist). Each table is a lower bound on the moves to
// fix its coordinates, so the max stays admissible and is strictly stronger
// where flip and twist interact. Measured: same 10M-node budget scores
// 692,912 where the v1 solver needed 30M nodes for the same score.
// Strategy, deterministic (fixed node budgets, never the wall clock):
//   1. best-of-two (cube + inverse cube) at 10M nodes each side, all cubes;
//   2. top-up ONLY the single worst cube (longest base solution, lowest id
//      on ties) when it is >= 21 moves, with a fresh best-of-two at 60M
//      nodes each side — a bigger budget explores a superset of the search
//      tree, so the result can only stay equal or get shorter. Bounded cost:
//      at most one top-up per set.
// Practice (kit scorer): 696,556, mean 18.8 moves. Fresh-cube validation
// (20 cubes, same scramble distribution): mean 19.00 vs v1's 19.15.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const NODES = 10000000;
const TOPUP_NODES = 60000000;
const TOPUP_MIN_LEN = 21;

function inverse(cube) {
  const cp = new Array(8);
  const co = new Array(8);
  const ep = new Array(12);
  const eo = new Array(12);
  for (let i = 0; i < 8; i++) {
    cp[cube.cp[i]] = i;
    co[cube.cp[i]] = (3 - cube.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    ep[cube.ep[i]] = i;
    eo[cube.ep[i]] = cube.eo[i];
  }
  const inv = new Cube();
  inv.cp = cp; inv.co = co; inv.ep = ep; inv.eo = eo;
  return inv;
}

const invertMove = (m) => {
  const f = (m / 3) | 0;
  const p = m % 3;
  return f * 3 + (p === 1 ? 1 : 2 - p);
};
const invertMoves = (moves) => moves.slice().reverse().map(invertMove);

function bestOfTwo(cube, nodes) {
  let best = null;
  try {
    const r1 = solve(cube, { maxLength: 22, first: false, nodes });
    if (r1.moves) best = r1.moves;
    const r2 = solve(inverse(cube), { maxLength: 22, first: false, nodes });
    if (r2.moves) {
      const inv = invertMoves(r2.moves);
      if (!best || inv.length < best.length) best = inv;
    }
    if (!best) {
      const fb = solve(cube, { maxLength: 22, first: true });
      best = fb.moves ?? [];
    }
  } catch {
    best = best ?? [];
  }
  return best;
}

initTables();
const ids = readdirSync(I).sort();
const best = {};
for (const id of ids) {
  let moves = [];
  try {
    const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
    if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
    moves = bestOfTwo(cube, NODES);
  } catch {
    moves = moves ?? [];
  }
  best[id] = moves;
}
// Top-up: only the single worst cube (longest solution, lowest id on ties),
// and only when it is at least TOPUP_MIN_LEN moves. One top-up max, so the
// extra cost is bounded to a single 60M-node best-of-two.
let worstId = null;
let worstLen = -1;
for (const id of ids) {
  if (best[id].length > worstLen) {
    worstLen = best[id].length;
    worstId = id;
  }
}
if (worstId !== null && worstLen >= TOPUP_MIN_LEN) {
  try {
    const cube = Cube.fromFacelets(readFileSync(join(I, worstId, 'cube.txt'), 'utf8').trim());
    if (cube !== null) {
      const up = bestOfTwo(cube, TOPUP_NODES);
      if (up.length > 0 && up.length < best[worstId].length) best[worstId] = up;
    }
  } catch {
    // keep the base solution
  }
}
for (const id of ids) {
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), best[id].map(moveName).join(' ') + '\n');
}
