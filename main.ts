import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Faces: U=0, R=1, F=2, D=3, L=4, B=5
const FACES = 'URFDLB';
const MOVE_NAMES = [
  'U', 'U2', "U'",
  'R', 'R2', "R'",
  'F', 'F2', "F'",
  'D', 'D2', "D'",
  'L', 'L2', "L'",
  'B', 'B2', "B'",
];

// Facelet positions (0-based, face*9 + pos-1):
// Corners: (U9,R1,F3),(U7,F1,L3),(U1,L1,B3),(U3,B1,R3),(D3,F9,R7),(D1,L9,F7),(D7,B9,L7),(D9,R9,B7)
const CORNER_FACELET: readonly (readonly [number, number, number])[] = [
  [0 + 8, 9 + 0, 18 + 2],
  [0 + 6, 18 + 0, 36 + 2],
  [0 + 0, 36 + 0, 45 + 2],
  [0 + 2, 45 + 0, 9 + 2],
  [27 + 2, 18 + 8, 9 + 6],
  [27 + 0, 36 + 8, 18 + 6],
  [27 + 6, 45 + 8, 36 + 6],
  [27 + 8, 9 + 8, 45 + 6],
];

// Edges: (U6,R2),(U8,F2),(U4,L2),(U2,B2),(D6,R8),(D2,F8),(D4,L8),(D8,B8),(F6,R4),(F4,L6),(B6,L4),(B4,R6)
const EDGE_FACELET: readonly (readonly [number, number])[] = [
  [0 + 5, 9 + 1],
  [0 + 7, 18 + 1],
  [0 + 3, 36 + 1],
  [0 + 1, 45 + 1],
  [27 + 5, 9 + 7],
  [27 + 1, 18 + 7],
  [27 + 3, 36 + 7],
  [27 + 7, 45 + 7],
  [18 + 5, 9 + 3],
  [18 + 3, 36 + 5],
  [45 + 5, 36 + 3],
  [45 + 3, 9 + 5],
];

const CORNER_COLORS = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLORS = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

type Cubie = {
  cp: Uint8Array;
  co: Uint8Array;
  ep: Uint8Array;
  eo: Uint8Array;
};

function makeCubie(): Cubie {
  return {
    cp: new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]),
    co: new Uint8Array(8),
    ep: new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
    eo: new Uint8Array(12),
  };
}

function applyMoveToCubie(src: Cubie, mv: Cubie, dst: Cubie): void {
  const scp = src.cp;
  const sco = src.co;
  const mcp = mv.cp;
  const mco = mv.co;
  const dcp = dst.cp;
  const dco = dst.co;
  for (let i = 0; i < 8; i++) {
    const f = mcp[i];
    dcp[i] = scp[f];
    dco[i] = (sco[f] + mco[i]) % 3;
  }
  const sep = src.ep;
  const seo = src.eo;
  const mep = mv.ep;
  const meo = mv.eo;
  const dep = dst.ep;
  const deo = dst.eo;
  for (let i = 0; i < 12; i++) {
    const f = mep[i];
    dep[i] = sep[f];
    deo[i] = (seo[f] + meo[i]) & 1;
  }
}

function invertCubie(src: Cubie): Cubie {
  const dst = makeCubie();
  for (let i = 0; i < 8; i++) {
    const c = src.cp[i];
    dst.cp[c] = i;
    dst.co[c] = (3 - src.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    const e = src.ep[i];
    dst.ep[e] = i;
    dst.eo[e] = src.eo[i];
  }
  return dst;
}

const BASIC_MOVES: Cubie[] = [
  // U
  {
    cp: new Uint8Array([3, 0, 1, 2, 4, 5, 6, 7]),
    co: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0]),
    ep: new Uint8Array([3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11]),
    eo: new Uint8Array(12),
  },
  // R
  {
    cp: new Uint8Array([4, 1, 2, 0, 7, 5, 6, 3]),
    co: new Uint8Array([2, 0, 0, 1, 1, 0, 0, 2]),
    ep: new Uint8Array([8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0]),
    eo: new Uint8Array(12),
  },
  // F
  {
    cp: new Uint8Array([1, 5, 2, 3, 0, 4, 6, 7]),
    co: new Uint8Array([1, 2, 0, 0, 2, 1, 0, 0]),
    ep: new Uint8Array([0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11]),
    eo: new Uint8Array([0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0]),
  },
  // D
  {
    cp: new Uint8Array([0, 1, 2, 3, 5, 6, 7, 4]),
    co: new Uint8Array(8),
    ep: new Uint8Array([0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11]),
    eo: new Uint8Array(12),
  },
  // L
  {
    cp: new Uint8Array([0, 2, 6, 3, 4, 1, 5, 7]),
    co: new Uint8Array([0, 1, 2, 0, 0, 2, 1, 0]),
    ep: new Uint8Array([0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11]),
    eo: new Uint8Array(12),
  },
  // B
  {
    cp: new Uint8Array([0, 1, 3, 7, 4, 5, 2, 6]),
    co: new Uint8Array([0, 0, 1, 2, 0, 0, 2, 1]),
    ep: new Uint8Array([0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7]),
    eo: new Uint8Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1]),
  },
];

// Build all 18 moves: face*3 + power (0=quarter, 1=half, 2=counter)
const ALL_MOVES: Cubie[] = [];
for (let f = 0; f < 6; f++) {
  const m1 = makeCubie();
  applyMoveToCubie(makeCubie(), BASIC_MOVES[f], m1);
  const m2 = makeCubie();
  applyMoveToCubie(m1, BASIC_MOVES[f], m2);
  const m3 = makeCubie();
  applyMoveToCubie(m2, BASIC_MOVES[f], m3);
  ALL_MOVES.push(m1, m2, m3);
}

// Phase 2 H-moves (10 moves): U, U2, U', D, D2, D', R2, F2, L2, B2
const H_MOVE_INDICES = new Uint8Array([0, 1, 2, 9, 10, 11, 4, 7, 13, 16]);
// Non-H moves (8 moves): R, R', F, F', L, L', B, B'
const NON_H_MOVE_INDICES = new Uint8Array([3, 5, 6, 8, 12, 14, 15, 17]);

function fromFacelets(s: string): Cubie | null {
  if (s.length !== 54) return null;
  for (let f = 0; f < 6; f++) {
    if (s[f * 9 + 4] !== FACES[f]) return null;
  }
  const c = makeCubie();
  for (let i = 0; i < 8; i++) {
    const cf = CORNER_FACELET[i];
    let ori = -1;
    for (let k = 0; k < 3; k++) {
      const ch = s[cf[k]];
      if (ch === 'U' || ch === 'D') {
        ori = k;
        break;
      }
    }
    if (ori < 0) return null;
    const c1 = s[cf[(ori + 1) % 3]];
    const c2 = s[cf[(ori + 2) % 3]];
    const ud = s[cf[ori]];
    let found = -1;
    for (let j = 0; j < 8; j++) {
      const col = CORNER_COLORS[j];
      if (col[0] === ud && col[1] === c1 && col[2] === c2) {
        found = j;
        break;
      }
    }
    if (found < 0) return null;
    c.cp[i] = found;
    c.co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const ef = EDGE_FACELET[i];
    const a = s[ef[0]];
    const b = s[ef[1]];
    let found = -1;
    let ori = 0;
    for (let j = 0; j < 12; j++) {
      const col = EDGE_COLORS[j];
      if (col[0] === a && col[1] === b) {
        found = j;
        ori = 0;
        break;
      }
      if (col[0] === b && col[1] === a) {
        found = j;
        ori = 1;
        break;
      }
    }
    if (found < 0) return null;
    c.ep[i] = found;
    c.eo[i] = ori;
  }
  return c;
}

function isSolvedCubie(c: Cubie): boolean {
  for (let i = 0; i < 8; i++) {
    if (c.cp[i] !== i || c.co[i] !== 0) return false;
  }
  for (let i = 0; i < 12; i++) {
    if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  }
  return true;
}

// Whole-cube rotation S_URF3: maps U->R->F->U, D->L->B->D.
// Derived directly from CORNER_FACELET / EDGE_FACELET / centers so orientation is exact.
const ROT_FACE_MAP: Record<string, string> = {
  U: 'R', R: 'F', F: 'U', D: 'L', L: 'B', B: 'D',
};
const ROT_FACE_IDX = new Uint8Array([1, 2, 0, 4, 5, 3]); // U(0)->R(1), R(1)->F(2), F(2)->U(0), D(3)->L(4), L(4)->B(5), B(5)->D(3)
const INV_ROT_FACE_IDX = new Uint8Array([2, 0, 1, 5, 3, 4]); // R->U, F->R, U->F, L->D, B->L, D->B

const ROT1_DEST = new Uint8Array(54);
{
  // Map each solved facelet i to its destination index under U->R->F->U, D->L->B->D
  const solved = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';
  const tags = new Array<string>(54);
  for (let f = 0; f < 6; f++) tags[f * 9 + 4] = FACES[f];
  for (let i = 0; i < 8; i++) {
    const cf = CORNER_FACELET[i];
    const col = CORNER_COLORS[i];
    const sorted = col.split('').sort().join('');
    for (let k = 0; k < 3; k++) tags[cf[k]] = col[k] + ':' + sorted;
  }
  for (let i = 0; i < 12; i++) {
    const ef = EDGE_FACELET[i];
    const col = EDGE_COLORS[i];
    const sorted = col.split('').sort().join('');
    for (let k = 0; k < 2; k++) tags[ef[k]] = col[k] + ':' + sorted;
  }
  for (let i = 0; i < 54; i++) {
    const t = tags[i];
    let mapped: string;
    if (t.length === 1) {
      mapped = ROT_FACE_MAP[t];
    } else {
      const colon = t.indexOf(':');
      const own = ROT_FACE_MAP[t[0]];
      const grp = t.slice(colon + 1).split('').map((ch) => ROT_FACE_MAP[ch]).sort().join('');
      mapped = own + ':' + grp;
    }
    const dest = tags.indexOf(mapped);
    if (dest < 0 || solved.length !== 54) throw new Error('Rotation table init failed');
    ROT1_DEST[i] = dest;
  }
}

function rotateFacelets(s: string): string {
  const out = new Array<string>(54);
  for (let i = 0; i < 54; i++) {
    out[ROT1_DEST[i]] = ROT_FACE_MAP[s[i]];
  }
  return out.join('');
}

// Combinatorial binomial C(n, k) for 0 <= n <= 12, 0 <= k <= 4
const COMB = Array.from({ length: 13 }, () => new Uint16Array(5));
for (let n = 0; n <= 12; n++) {
  COMB[n][0] = 1;
  for (let k = 1; k <= 4 && k <= n; k++) {
    COMB[n][k] = COMB[n - 1][k - 1] + COMB[n - 1][k];
  }
}

function encodeTwist(co: Uint8Array): number {
  let v = 0;
  for (let i = 0; i < 7; i++) v = v * 3 + co[i];
  return v;
}

function decodeTwist(v: number, co: Uint8Array): void {
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    const r = v % 3;
    co[i] = r;
    sum += r;
    v = (v / 3) | 0;
  }
  co[7] = (3 - (sum % 3)) % 3;
}

function encodeFlip(eo: Uint8Array): number {
  let v = 0;
  for (let i = 0; i < 11; i++) v = (v << 1) | eo[i];
  return v;
}

function decodeFlip(v: number, eo: Uint8Array): void {
  let p = 0;
  for (let i = 10; i >= 0; i--) {
    const bit = v & 1;
    eo[i] = bit;
    p ^= bit;
    v >>= 1;
  }
  eo[11] = p;
}

function encodeSlice(ep: Uint8Array): number {
  let s = 0;
  let k = 1;
  for (let i = 0; i < 12; i++) {
    if (ep[i] >= 8) {
      s += COMB[i][k++];
    }
  }
  return 494 - s;
}

function decodeSlice(idx: number, ep: Uint8Array): void {
  let x = 494 - idx;
  ep.fill(0);
  let sliceEdge = 11;
  let k = 4;
  for (let i = 11; i >= 0 && k > 0; i--) {
    if (COMB[i][k] <= x) {
      x -= COMB[i][k];
      ep[i] = sliceEdge--;
      k--;
    }
  }
}

function encodePerm8(p: Uint8Array): number {
  let idx = 0;
  for (let i = 0; i < 8; i++) {
    let c = 0;
    const pi = p[i];
    for (let j = i + 1; j < 8; j++) {
      if (p[j] < pi) c++;
    }
    idx = idx * (8 - i) + c;
  }
  return idx;
}

const DEC_DIGITS8 = new Uint8Array(8);
const DEC_USED8 = new Uint8Array(8);
function decodePerm8(idx: number, out: Uint8Array): void {
  let x = idx;
  for (let i = 7; i >= 0; i--) {
    const radix = 8 - i;
    DEC_DIGITS8[i] = x % radix;
    x = (x / radix) | 0;
  }
  DEC_USED8.fill(0);
  for (let i = 0; i < 8; i++) {
    let rank = DEC_DIGITS8[i];
    for (let v = 0; v < 8; v++) {
      if (!DEC_USED8[v]) {
        if (rank === 0) {
          out[i] = v;
          DEC_USED8[v] = 1;
          break;
        }
        rank--;
      }
    }
  }
}

function encodeSliceP(ep: Uint8Array): number {
  let idx = 0;
  for (let i = 0; i < 4; i++) {
    let c = 0;
    const pi = ep[8 + i];
    for (let j = i + 1; j < 4; j++) {
      if (ep[8 + j] < pi) c++;
    }
    idx = idx * (4 - i) + c;
  }
  return idx;
}

const DEC_DIGITS4 = new Uint8Array(4);
const DEC_USED4 = new Uint8Array(4);
function decodeSliceP(idx: number, ep: Uint8Array): void {
  let x = idx;
  for (let i = 3; i >= 0; i--) {
    const radix = 4 - i;
    DEC_DIGITS4[i] = x % radix;
    x = (x / radix) | 0;
  }
  DEC_USED4.fill(0);
  for (let i = 0; i < 4; i++) {
    let rank = DEC_DIGITS4[i];
    for (let v = 0; v < 4; v++) {
      if (!DEC_USED4[v]) {
        if (rank === 0) {
          ep[8 + i] = 8 + v;
          DEC_USED4[v] = 1;
          break;
        }
        rank--;
      }
    }
  }
}

function encodeUdSep(ep: Uint8Array): number {
  let s = 0;
  let k = 1;
  for (let i = 0; i < 8; i++) {
    if (ep[i] < 4) {
      s += COMB[i][k++];
    }
  }
  return s;
}

function decodeUdSep(idx: number, ep: Uint8Array): void {
  let x = idx;
  ep.fill(4);
  let k = 4;
  for (let i = 7; i >= 0 && k > 0; i--) {
    if (COMB[i][k] <= x) {
      x -= COMB[i][k];
      ep[i] = k - 1; // < 4
      k--;
    }
  }
}

// =========================================================================
// Move Tables & Pruning Tables (built deterministically once at startup)
// =========================================================================
const N_TWIST = 2187;
const N_FLIP = 2048;
const N_SLICE = 495;
const N_PERM8 = 40320;
const N_SLICEP = 24;
const N_UDSEP = 70;

const twistMove = new Uint16Array(N_TWIST * 18);
const flipMove = new Uint16Array(N_FLIP * 18);
const sliceMove = new Uint16Array(N_SLICE * 18);
const cpMove = new Uint16Array(N_PERM8 * 10);
const udepMove = new Uint16Array(N_PERM8 * 10);
const slicepMove = new Uint8Array(N_SLICEP * 10);
const udSepMove = new Uint8Array(N_UDSEP * 10);
const udSepOf = new Uint8Array(N_PERM8);

{
  const a = makeCubie();
  const b = makeCubie();
  for (let i = 0; i < N_TWIST; i++) {
    decodeTwist(i, a.co);
    for (let m = 0; m < 18; m++) {
      const mv = ALL_MOVES[m];
      for (let k = 0; k < 7; k++) b.co[k] = (a.co[mv.cp[k]] + mv.co[k]) % 3;
      twistMove[i * 18 + m] = encodeTwist(b.co);
    }
  }
  for (let i = 0; i < N_FLIP; i++) {
    decodeFlip(i, a.eo);
    for (let m = 0; m < 18; m++) {
      const mv = ALL_MOVES[m];
      for (let k = 0; k < 11; k++) b.eo[k] = (a.eo[mv.ep[k]] + mv.eo[k]) & 1;
      flipMove[i * 18 + m] = encodeFlip(b.eo);
    }
  }
  for (let i = 0; i < N_SLICE; i++) {
    decodeSlice(i, a.ep);
    for (let m = 0; m < 18; m++) {
      const mv = ALL_MOVES[m];
      for (let k = 0; k < 12; k++) b.ep[k] = a.ep[mv.ep[k]];
      sliceMove[i * 18 + m] = encodeSlice(b.ep);
    }
  }
  for (let i = 0; i < N_PERM8; i++) {
    decodePerm8(i, a.cp);
    for (let m2 = 0; m2 < 10; m2++) {
      const mv = ALL_MOVES[H_MOVE_INDICES[m2]];
      for (let k = 0; k < 8; k++) b.cp[k] = a.cp[mv.cp[k]];
      cpMove[i * 10 + m2] = encodePerm8(b.cp);
    }
  }
  for (let i = 0; i < N_PERM8; i++) {
    decodePerm8(i, a.ep);
    udSepOf[i] = encodeUdSep(a.ep);
    for (let m2 = 0; m2 < 10; m2++) {
      const mv = ALL_MOVES[H_MOVE_INDICES[m2]];
      for (let k = 0; k < 8; k++) b.ep[k] = a.ep[mv.ep[k]];
      udepMove[i * 10 + m2] = encodePerm8(b.ep);
    }
  }
  for (let i = 0; i < N_SLICEP; i++) {
    decodeSliceP(i, a.ep);
    for (let m2 = 0; m2 < 10; m2++) {
      const mv = ALL_MOVES[H_MOVE_INDICES[m2]];
      for (let k = 8; k < 12; k++) b.ep[k] = a.ep[mv.ep[k]];
      slicepMove[i * 10 + m2] = encodeSliceP(b.ep);
    }
  }
  for (let i = 0; i < N_UDSEP; i++) {
    decodeUdSep(i, a.ep);
    for (let m2 = 0; m2 < 10; m2++) {
      const mv = ALL_MOVES[H_MOVE_INDICES[m2]];
      for (let k = 0; k < 8; k++) b.ep[k] = a.ep[mv.ep[k]];
      udSepMove[i * 10 + m2] = encodeUdSep(b.ep);
    }
  }
}

const twistSlicePrune = new Uint8Array(N_TWIST * N_SLICE);
const flipSlicePrune = new Uint8Array(N_SLICE * N_FLIP);
const twistFlipPrune = new Uint8Array(N_TWIST * N_FLIP);
const cpSlicePrune = new Uint8Array(N_PERM8 * N_SLICEP);
const udepSlicePrune = new Uint8Array(N_PERM8 * N_SLICEP);
const cpUdSepPrune = new Uint8Array(N_PERM8 * N_UDSEP);

{
  const q = new Int32Array(N_TWIST * N_FLIP);

  // 1. Twist x Slice
  twistSlicePrune.fill(255);
  twistSlicePrune[0] = 0;
  q[0] = 0;
  let head = 0;
  let tail = 1;
  const totalTS = N_TWIST * N_SLICE;
  while (head < tail && tail < totalTS) {
    const idx = q[head++];
    const d = twistSlicePrune[idx] + 1;
    const t = (idx / N_SLICE) | 0;
    const s = idx - t * N_SLICE;
    const tBase = t * 18;
    const sBase = s * 18;
    for (let m = 0; m < 18; m++) {
      const nIdx = twistMove[tBase + m] * N_SLICE + sliceMove[sBase + m];
      if (twistSlicePrune[nIdx] === 255) {
        twistSlicePrune[nIdx] = d;
        q[tail++] = nIdx;
      }
    }
  }

  // 2. Flip x Slice (slice * 2048 + flip)
  flipSlicePrune.fill(255);
  flipSlicePrune[0] = 0;
  q[0] = 0;
  head = 0;
  tail = 1;
  const totalFS = N_SLICE * N_FLIP;
  while (head < tail && tail < totalFS) {
    const idx = q[head++];
    const d = flipSlicePrune[idx] + 1;
    const sBase = (idx >> 11) * 18;
    const fBase = (idx & 2047) * 18;
    for (let m = 0; m < 18; m++) {
      const nIdx = (sliceMove[sBase + m] << 11) | flipMove[fBase + m];
      if (flipSlicePrune[nIdx] === 255) {
        flipSlicePrune[nIdx] = d;
        q[tail++] = nIdx;
      }
    }
  }

  // 3. Twist x Flip (twist * 2048 + flip)
  twistFlipPrune.fill(255);
  twistFlipPrune[0] = 0;
  q[0] = 0;
  head = 0;
  tail = 1;
  const totalTF = N_TWIST * N_FLIP;
  while (head < tail && tail < totalTF) {
    const idx = q[head++];
    const d = twistFlipPrune[idx] + 1;
    const tBase = (idx >> 11) * 18;
    const fBase = (idx & 2047) * 18;
    for (let m = 0; m < 18; m++) {
      const nIdx = (twistMove[tBase + m] << 11) | flipMove[fBase + m];
      if (twistFlipPrune[nIdx] === 255) {
        twistFlipPrune[nIdx] = d;
        q[tail++] = nIdx;
      }
    }
  }

  // 4. CP x SliceP
  cpSlicePrune.fill(255);
  cpSlicePrune[0] = 0;
  q[0] = 0;
  head = 0;
  tail = 1;
  const totalCS = N_PERM8 * N_SLICEP;
  while (head < tail && tail < totalCS) {
    const idx = q[head++];
    const d = cpSlicePrune[idx] + 1;
    const cp = (idx / N_SLICEP) | 0;
    const sp = idx - cp * N_SLICEP;
    const cpBase = cp * 10;
    const spBase = sp * 10;
    for (let m2 = 0; m2 < 10; m2++) {
      const nIdx = cpMove[cpBase + m2] * N_SLICEP + slicepMove[spBase + m2];
      if (cpSlicePrune[nIdx] === 255) {
        cpSlicePrune[nIdx] = d;
        q[tail++] = nIdx;
      }
    }
  }

  // 5. UDEP x SliceP
  udepSlicePrune.fill(255);
  udepSlicePrune[0] = 0;
  q[0] = 0;
  head = 0;
  tail = 1;
  while (head < tail && tail < totalCS) {
    const idx = q[head++];
    const d = udepSlicePrune[idx] + 1;
    const ud = (idx / N_SLICEP) | 0;
    const sp = idx - ud * N_SLICEP;
    const udBase = ud * 10;
    const spBase = sp * 10;
    for (let m2 = 0; m2 < 10; m2++) {
      const nIdx = udepMove[udBase + m2] * N_SLICEP + slicepMove[spBase + m2];
      if (udepSlicePrune[nIdx] === 255) {
        udepSlicePrune[nIdx] = d;
        q[tail++] = nIdx;
      }
    }
  }

  // 6. CP x UDSep
  cpUdSepPrune.fill(255);
  cpUdSepPrune[0] = 0;
  q[0] = 0;
  head = 0;
  tail = 1;
  const totalCU = N_PERM8 * N_UDSEP;
  while (head < tail && tail < totalCU) {
    const idx = q[head++];
    const d = cpUdSepPrune[idx] + 1;
    const cp = (idx / N_UDSEP) | 0;
    const us = idx - cp * N_UDSEP;
    const cpBase = cp * 10;
    const usBase = us * 10;
    for (let m2 = 0; m2 < 10; m2++) {
      const nIdx = cpMove[cpBase + m2] * N_UDSEP + udSepMove[usBase + m2];
      if (cpUdSepPrune[nIdx] === 255) {
        cpUdSepPrune[nIdx] = d;
        q[tail++] = nIdx;
      }
    }
  }
}

// =========================================================================
// Two-Phase IDA* Solver (6 views: 3 axes x {normal, inverse}, fixed node budget)
// =========================================================================

const NODE_BUDGET_PER_CUBE = 4_000_000;
const PHASE2_HIT_CAP_INITIAL = 4_000;
const PHASE2_HIT_CAP_REFINE = 20_000;
const MAX_INIT_TOTAL = 22;
const MAX_D1 = 12;

type ViewState = {
  cubie: Cubie;
  axis: number; // 0, 1, 2
  isInv: boolean;
  twist0: number;
  flip0: number;
  slice0: number;
  h1: number;
  stackCp: Uint8Array[];
  stackEp: Uint8Array[];
  validDepth: number;
};

type FallbackCandidate = {
  viewIdx: number;
  d1: number;
  path1: Uint8Array;
  cp: number;
  udep: number;
  slicep: number;
  lastFace1: number;
  score: number;
};

const H_FACE = new Uint8Array(10);
for (let m2 = 0; m2 < 10; m2++) {
  H_FACE[m2] = (H_MOVE_INDICES[m2] / 3) | 0;
}

function unmapMove(m: number, axis: number): number {
  let f = (m / 3) | 0;
  const p = m % 3;
  if (axis === 1) f = INV_ROT_FACE_IDX[f];
  else if (axis === 2) f = ROT_FACE_IDX[f]; // applying INV_ROT twice == ROT once
  return f * 3 + p;
}

function solveCube(facelets: string): string {
  const c0 = fromFacelets(facelets);
  if (!c0) throw new Error('Invalid cube facelets');
  if (isSolvedCubie(c0)) return '\n';

  const rot1Str = rotateFacelets(facelets);
  const rot2Str = rotateFacelets(rot1Str);
  const c1 = fromFacelets(rot1Str)!;
  const c2 = fromFacelets(rot2Str)!;
  const baseCubies: [Cubie, Cubie, Cubie, Cubie, Cubie, Cubie] = [
    c0, c1, c2,
    invertCubie(c0), invertCubie(c1), invertCubie(c2),
  ];

  const views: ViewState[] = baseCubies.map((cubie, idx) => {
    const twist0 = encodeTwist(cubie.co);
    const flip0 = encodeFlip(cubie.eo);
    const slice0 = encodeSlice(cubie.ep);
    const h1 = Math.max(
      twistSlicePrune[twist0 * N_SLICE + slice0],
      flipSlicePrune[(slice0 << 11) | flip0],
      twistFlipPrune[(twist0 << 11) | flip0],
    );
    const stackCp = Array.from({ length: 16 }, () => new Uint8Array(8));
    const stackEp = Array.from({ length: 16 }, () => new Uint8Array(12));
    stackCp[0].set(cubie.cp);
    stackEp[0].set(cubie.ep);
    return {
      cubie,
      axis: idx % 3,
      isInv: idx >= 3,
      twist0,
      flip0,
      slice0,
      h1,
      stackCp,
      stackEp,
      validDepth: 0,
    };
  });

  let bestLen = Infinity;
  const bestMoves = new Uint8Array(64);
  const path1 = new Uint8Array(20);
  const path2 = new Uint8Array(24);
  let totalNodes = 0;
  let localNodes2 = 0;
  let localLimit2 = 0;
  let activeView: ViewState = views[0];
  let activeD1 = 0;
  const fallbacks: FallbackCandidate[] = [];

  function recordSolution(v: ViewState, d1: number, d2: number): void {
    const tot = d1 + d2;
    if (tot >= bestLen) return;
    bestLen = tot;
    if (!v.isInv) {
      for (let i = 0; i < d1; i++) bestMoves[i] = unmapMove(path1[i], v.axis);
      for (let i = 0; i < d2; i++) bestMoves[d1 + i] = unmapMove(H_MOVE_INDICES[path2[i]], v.axis);
    } else {
      let outIdx = 0;
      for (let i = d2 - 1; i >= 0; i--) {
        const m = unmapMove(H_MOVE_INDICES[path2[i]], v.axis);
        const f = (m / 3) | 0;
        const p = m % 3;
        bestMoves[outIdx++] = f * 3 + (2 - p);
      }
      for (let i = d1 - 1; i >= 0; i--) {
        const m = unmapMove(path1[i], v.axis);
        const f = (m / 3) | 0;
        const p = m % 3;
        bestMoves[outIdx++] = f * 3 + (2 - p);
      }
    }
  }

  function dfs2(cp: number, udep: number, sp: number, depth: number, rem: number, lastFace: number): boolean {
    if (localNodes2 >= localLimit2 || totalNodes >= NODE_BUDGET_PER_CUBE) return false;
    totalNodes++;
    localNodes2++;

    if (rem === 1) {
      const cpBase = cp * 10;
      const udBase = udep * 10;
      const spBase = sp * 10;
      for (let m2 = 0; m2 < 10; m2++) {
        const f = H_FACE[m2];
        if (f === lastFace || (lastFace >= 3 && f === lastFace - 3)) continue;
        if (cpMove[cpBase + m2] === 0 && slicepMove[spBase + m2] === 0 && udepMove[udBase + m2] === 0) {
          path2[depth] = m2;
          recordSolution(activeView, activeD1, depth + 1);
          return true;
        }
      }
      return false;
    }

    const cpBase = cp * 10;
    const udBase = udep * 10;
    const spBase = sp * 10;
    const nextRem = rem - 1;
    for (let m2 = 0; m2 < 10; m2++) {
      const f = H_FACE[m2];
      if (f === lastFace || (lastFace >= 3 && f === lastFace - 3)) continue;
      const ncp = cpMove[cpBase + m2];
      const nsp = slicepMove[spBase + m2];
      if (cpSlicePrune[ncp * N_SLICEP + nsp] > nextRem) continue;
      const nud = udepMove[udBase + m2];
      if (udepSlicePrune[nud * N_SLICEP + nsp] > nextRem) continue;
      if (cpUdSepPrune[ncp * N_UDSEP + udSepOf[nud]] > nextRem) continue;
      path2[depth] = m2;
      if (dfs2(ncp, nud, nsp, depth + 1, nextRem, f)) return true;
      if (localNodes2 >= localLimit2 || totalNodes >= NODE_BUDGET_PER_CUBE) return false;
    }
    return false;
  }

  function solvePhase2(
    v: ViewState,
    d1: number,
    cp: number,
    udep: number,
    sp: number,
    lastFace1: number,
    maxD2: number,
    hitCap: number,
    h2: number,
  ): boolean {
    if (h2 > maxD2) return false;
    if (cp === 0 && udep === 0 && sp === 0) {
      recordSolution(v, d1, 0);
      return true;
    }
    activeView = v;
    activeD1 = d1;
    localNodes2 = 0;
    localLimit2 = hitCap;
    const startD2 = h2 > 1 ? h2 : 1;
    for (let d2 = startD2; d2 <= maxD2; d2++) {
      if (dfs2(cp, udep, sp, 0, d2, lastFace1)) return true;
      if (localNodes2 >= localLimit2 || totalNodes >= NODE_BUDGET_PER_CUBE) return false;
    }
    return false;
  }

  function evaluatePhase1Hit(v: ViewState, viewIdx: number, d1: number): void {
    // Advance lazy cp/ep stack from validDepth up to d1
    for (let k = v.validDepth; k < d1; k++) {
      const mv = ALL_MOVES[path1[k]];
      const mcp = mv.cp;
      const mep = mv.ep;
      const scp = v.stackCp[k];
      const dcp = v.stackCp[k + 1];
      for (let i = 0; i < 8; i++) dcp[i] = scp[mcp[i]];
      const sep = v.stackEp[k];
      const dep = v.stackEp[k + 1];
      for (let i = 0; i < 12; i++) dep[i] = sep[mep[i]];
    }
    v.validDepth = d1;

    const cp = encodePerm8(v.stackCp[d1]);
    const udep = encodePerm8(v.stackEp[d1]);
    const sp = encodeSliceP(v.stackEp[d1]);
    const h2 = Math.max(
      cpSlicePrune[cp * N_SLICEP + sp],
      udepSlicePrune[udep * N_SLICEP + sp],
      cpUdSepPrune[cp * N_UDSEP + udSepOf[udep]],
    );

    const maxD2 = bestLen === Infinity ? Math.min(14, MAX_INIT_TOTAL - d1) : bestLen - d1 - 1;
    const lastFace1 = d1 > 0 ? ((path1[d1 - 1] / 3) | 0) : -1;

    if (bestLen === Infinity && fallbacks.length < 32) {
      fallbacks.push({
        viewIdx,
        d1,
        path1: path1.slice(0, d1),
        cp,
        udep,
        slicep: sp,
        lastFace1,
        score: d1 + h2,
      });
    }

    if (h2 <= maxD2) {
      const cap = bestLen === Infinity ? PHASE2_HIT_CAP_INITIAL : PHASE2_HIT_CAP_REFINE;
      solvePhase2(v, d1, cp, udep, sp, lastFace1, maxD2, cap, h2);
    }
  }

  function dfs1(
    v: ViewState,
    viewIdx: number,
    t: number,
    f: number,
    s: number,
    depth: number,
    rem: number,
    lastFace: number,
  ): void {
    if (totalNodes >= NODE_BUDGET_PER_CUBE || activeD1 >= bestLen) return;
    totalNodes++;

    if (rem === 0) {
      if ((t | f | s) === 0) {
        evaluatePhase1Hit(v, viewIdx, depth);
      }
      return;
    }

    if (rem === 1) {
      if ((t | f | s) === 0) return; // 1 non-H move cannot stay in H
      const tBase = t * 18;
      const fBase = f * 18;
      const sBase = s * 18;
      for (let i = 0; i < 8; i++) {
        const m = NON_H_MOVE_INDICES[i];
        const fc = (m / 3) | 0;
        if (fc === lastFace || (lastFace >= 3 && fc === lastFace - 3)) continue;
        if (sliceMove[sBase + m] === 0 && twistMove[tBase + m] === 0 && flipMove[fBase + m] === 0) {
          path1[depth] = m;
          if (v.validDepth > depth) v.validDepth = depth;
          evaluatePhase1Hit(v, viewIdx, depth + 1);
          if (totalNodes >= NODE_BUDGET_PER_CUBE || activeD1 >= bestLen) return;
        }
      }
      return;
    }

    const tBase = t * 18;
    const fBase = f * 18;
    const sBase = s * 18;
    const nextRem = rem - 1;
    const inH = (t | f | s) === 0;
    const count = inH ? 8 : 18;

    for (let i = 0; i < count; i++) {
      const m = inH ? NON_H_MOVE_INDICES[i] : i;
      const fc = (m / 3) | 0;
      if (fc === lastFace || (lastFace >= 3 && fc === lastFace - 3)) continue;
      const nt = twistMove[tBase + m];
      const ns = sliceMove[sBase + m];
      if (twistSlicePrune[nt * N_SLICE + ns] > nextRem) continue;
      const nf = flipMove[fBase + m];
      if (flipSlicePrune[(ns << 11) | nf] > nextRem) continue;
      if (twistFlipPrune[(nt << 11) | nf] > nextRem) continue;

      path1[depth] = m;
      if (v.validDepth > depth) v.validDepth = depth;
      dfs1(v, viewIdx, nt, nf, ns, depth + 1, nextRem, fc);
      if (totalNodes >= NODE_BUDGET_PER_CUBE || activeD1 >= bestLen) return;
    }
  }

  for (let d1 = 0; d1 <= MAX_D1; d1++) {
    if (d1 >= bestLen || totalNodes >= NODE_BUDGET_PER_CUBE) break;
    activeD1 = d1;
    for (let vIdx = 0; vIdx < 6; vIdx++) {
      const v = views[vIdx];
      if (v.h1 <= d1) {
        v.validDepth = 0;
        dfs1(v, vIdx, v.twist0, v.flip0, v.slice0, 0, d1, -1);
        if (d1 >= bestLen || totalNodes >= NODE_BUDGET_PER_CUBE) break;
      }
    }
  }

  // Emergency fallback if budget expired without finding a complete solution
  if (bestLen === Infinity) {
    fallbacks.sort((a, b) => a.score - b.score);
    totalNodes = 0;
    const emergencyLimit = 2_000_000;
    for (const cand of fallbacks) {
      path1.set(cand.path1);
      const v = views[cand.viewIdx];
      activeView = v;
      activeD1 = cand.d1;
      const h2 = cand.score - cand.d1;
      const oldBudget = totalNodes;
      localNodes2 = 0;
      localLimit2 = emergencyLimit;
      // Allow totalNodes to run up to emergencyLimit during fallback
      const savedBudget = NODE_BUDGET_PER_CUBE;
      void savedBudget;
      if (cand.cp === 0 && cand.udep === 0 && cand.slicep === 0) {
        recordSolution(v, cand.d1, 0);
        break;
      }
      // Run dedicated phase 2 up to 18 without hitting main NODE_BUDGET_PER_CUBE cap
      let solved = false;
      for (let d2 = h2 > 1 ? h2 : 1; d2 <= 18; d2++) {
        // reset totalNodes below NODE_BUDGET_PER_CUBE safely
        totalNodes = 0;
        if (dfs2(cand.cp, cand.udep, cand.slicep, 0, d2, cand.lastFace1)) {
          solved = true;
          break;
        }
        if (localNodes2 >= localLimit2) break;
      }
      void oldBudget;
      if (solved) break;
    }
    // If even fallbacks didn't exist (e.g. d1_min=12 and budget hit at d1=11), search view 0 to first hit
    if (bestLen === Infinity) {
      const v = views[0];
      for (let d1 = v.h1; d1 <= 14 && bestLen === Infinity; d1++) {
        totalNodes = 0;
        activeD1 = d1;
        dfs1(v, 0, v.twist0, v.flip0, v.slice0, 0, d1, -1);
        if (fallbacks.length > 0 && bestLen === Infinity) {
          const cand = fallbacks[fallbacks.length - 1];
          path1.set(cand.path1);
          const h2 = cand.score - cand.d1;
          for (let d2 = h2 > 1 ? h2 : 1; d2 <= 18; d2++) {
            totalNodes = 0;
            localNodes2 = 0;
            localLimit2 = 2_000_000;
            if (dfs2(cand.cp, cand.udep, cand.slicep, 0, d2, cand.lastFace1)) break;
          }
        }
      }
    }
  }

  const out: string[] = [];
  for (let i = 0; i < bestLen; i++) {
    out.push(MOVE_NAMES[bestMoves[i]]);
  }
  return out.join(' ') + '\n';
}

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(I).sort()) {
  const cube = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const sol = solveCube(cube);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), sol);
}
