// Rubiks entry: real Kociemba two-phase solver, best of (cube, inverse cube),
// fixed node budgets, deterministic. Two-phase code lives in cube.mjs /
// twophase.mjs (MIT, cubejs 1.3.2, as shipped in the kit).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const NODES = 15000000;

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

initTables();
for (const id of readdirSync(I).sort()) {
  let best = null;
  try {
    const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
    if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
    const r1 = solve(cube, { maxLength: 22, first: false, nodes: NODES });
    if (r1.moves) best = r1.moves;
    const r2 = solve(inverse(cube), { maxLength: 22, first: false, nodes: NODES });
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
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), best.map(moveName).join(' ') + '\n');
}
