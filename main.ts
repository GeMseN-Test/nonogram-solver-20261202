// Nonogram solver: exact line DP + propagation + probing + line-branching DFS.
// Deterministic: no clock, no randomness. Work budget counted in line analyses.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const U = 0, F = 1, E = 2;
let BUDGET = 0;

function solvePuzzle(W, H, rows, cols) {
  const g = new Int8Array(W * H);
  const maxN = Math.max(W, H);
  let maxK = 1;
  for (const cl of [...rows, ...cols]) if (cl.length + 1 > maxK) maxK = cl.length + 1;
  const SW = maxN + 1;
  const pref = new Uint8Array(maxK * SW), suff = new Uint8Array(maxK * SW);
  const fc = new Float64Array(maxK * SW), bc = new Float64Array(maxK * SW);
  const ep = new Int16Array(SW), diff = new Float64Array(SW);
  const line = new Uint8Array(maxN), forced = new Uint8Array(maxN);
  const fill = new Float64Array(maxN);
  const getRow = (r) => { for (let x = 0; x < W; x++) line[x] = g[r * W + x]; };
  const getCol = (c) => { for (let y = 0; y < H; y++) line[y] = g[y * W + c]; };

  function tables(b, ln, n) {
    const k = b.length;
    ep[0] = 0;
    for (let j = 1; j <= n; j++) ep[j] = ep[j - 1] + (ln[j - 1] === E ? 1 : 0);
    pref[0] = 1;
    for (let i = 1; i <= k; i++) { pref[i * SW] = 0; suff[i * SW + n] = 0; }
    suff[k * SW + n] = 1;
    for (let j = 1; j <= n; j++) pref[j] = (pref[j - 1] && ln[j - 1] !== F) ? 1 : 0;
    for (let i = 1; i <= k; i++) {
      const len = b[i - 1], base = i * SW;
      for (let j = 1; j <= n; j++) {
        let v = 0;
        if (ln[j - 1] !== F && pref[base + j - 1]) v = 1;
        else if (j >= len && ep[j] - ep[j - len] === 0) {
          if (j - len === 0) v = pref[(i - 1) * SW] ? 1 : 0;
          else if (ln[j - len - 1] !== F && pref[(i - 1) * SW + j - len - 1]) v = 1;
        }
        pref[base + j] = v;
      }
    }
    suff[k * SW + n] = 1;
    for (let j = n - 1; j >= 0; j--) suff[k * SW + j] = (suff[k * SW + j + 1] && ln[j] !== F) ? 1 : 0;
    for (let i = k - 1; i >= 0; i--) {
      const len = b[i], base = i * SW;
      for (let j = n - 1; j >= 0; j--) {
        let v = 0;
        if (ln[j] !== F && suff[base + j + 1]) v = 1;
        else if (j + len <= n && ep[j + len] - ep[j] === 0) {
          if (j + len === n) v = suff[(i + 1) * SW + n] ? 1 : 0;
          else if (ln[j + len] !== F && suff[(i + 1) * SW + j + len + 1]) v = 1;
        }
        suff[base + j] = v;
      }
    }
    return !!pref[k * SW + n];
  }

  function analyze(b, ln, n) {
    if (!tables(b, ln, n)) return false;
    const k = b.length;
    for (let j = 0; j <= n; j++) diff[j] = 0;
    for (let i = 0; i < k; i++) {
      const len = b[i];
      for (let s = 0; s + len <= n; s++) {
        if (ep[s + len] - ep[s] !== 0) continue;
        const pre = s === 0 ? pref[i * SW] : (ln[s - 1] !== F && pref[i * SW + s - 1]);
        if (!pre) continue;
        const suf = s + len === n ? suff[(i + 1) * SW + n] : (ln[s + len] !== F && suff[(i + 1) * SW + s + len + 1]);
        if (!suf) continue;
        diff[s]++; diff[s + len]--;
      }
    }
    let run = 0;
    for (let j = 0; j < n; j++) {
      run += diff[j];
      forced[j] = 0;
      if (ln[j] !== U) continue;
      const canF = run > 0;
      let canE = 0;
      for (let i = 0; i <= k; i++) if (pref[i * SW + j] && suff[i * SW + j + 1]) { canE = 1; break; }
      if (canF && !canE) forced[j] = F;
      else if (canE && !canF) forced[j] = E;
    }
    return true;
  }

  // Forward counts only (cheap): returns capped #completions, -1 on contradiction.
  function countLine(b, ln, n, CAP) {
    if (!tables(b, ln, n)) return -1;
    const k = b.length;
    fc[0] = 1;
    for (let i = 1; i <= k; i++) fc[i * SW] = 0;
    for (let j = 1; j <= n; j++) fc[j] = (ln[j - 1] !== F && fc[j - 1]) ? fc[j - 1] : 0;
    for (let i = 1; i <= k; i++) {
      const len = b[i - 1], base = i * SW;
      for (let j = 1; j <= n; j++) {
        let c = (ln[j - 1] !== F) ? fc[base + j - 1] : 0;
        if (j >= len && ep[j] - ep[j - len] === 0) {
          if (j - len === 0) c += fc[(i - 1) * SW];
          else if (ln[j - len - 1] !== F) c += fc[(i - 1) * SW + j - len - 1];
        }
        fc[base + j] = c > CAP ? CAP + 1 : c;
      }
    }
    return fc[k * SW + n];
  }

  // Exact marginals of one line: fill[j] = capped #completions with cell j filled.
  // Returns total, or -1 on contradiction.
  function marginals(b, ln, n, CAP) {
    const total = countLine(b, ln, n, CAP);
    if (total === -1) return -1;
    const k = b.length;
    bc[k * SW + n] = 1;
    for (let i = 0; i < k; i++) bc[i * SW + n] = 0;
    for (let j = n - 1; j >= 0; j--) bc[k * SW + j] = (ln[j] !== F && bc[k * SW + j + 1]) ? bc[k * SW + j + 1] : 0;
    for (let i = k - 1; i >= 0; i--) {
      const len = b[i], base = i * SW;
      for (let j = n - 1; j >= 0; j--) {
        let c = (ln[j] !== F) ? bc[base + j + 1] : 0;
        if (j + len <= n && ep[j + len] - ep[j] === 0) {
          if (j + len === n) c += bc[(i + 1) * SW + n];
          else if (ln[j + len] !== F) c += bc[(i + 1) * SW + j + len + 1];
        }
        bc[base + j] = c > CAP ? CAP + 1 : c;
      }
    }
    for (let j = 0; j <= n; j++) diff[j] = 0;
    for (let i = 0; i < k; i++) {
      const len = b[i];
      for (let s = 0; s + len <= n; s++) {
        if (ep[s + len] - ep[s] !== 0) continue;
        const pre = s === 0 ? fc[i * SW] : (ln[s - 1] !== F ? fc[i * SW + s - 1] : 0);
        if (!pre) continue;
        const suf = s + len === n ? bc[(i + 1) * SW + n] : (ln[s + len] !== F ? bc[(i + 1) * SW + s + len + 1] : 0);
        if (!suf) continue;
        let w = pre * suf;
        if (w > CAP) w = CAP + 1;
        diff[s] += w; diff[s + len] -= w;
      }
    }
    let run = 0;
    for (let j = 0; j < n; j++) {
      run += diff[j];
      fill[j] = run > CAP ? CAP + 1 : run;
    }
    return total;
  }

  function enumLine(b, ln, n, cap, out) {
    const k = b.length;
    const starts = new Array(k);
    const rec = (i, j) => {
      if (out.length >= cap) return;
      if (i === k) {
        for (let t = j; t < n; t++) if (ln[t] === F) return;
        out.push(starts.slice());
        return;
      }
      const len = b[i];
      let rem = 0;
      for (let t = i; t < k; t++) rem += b[t] + (t > i ? 1 : 0);
      for (let s = j; s + rem <= n; s++) {
        if (s > j && ln[s - 1] === F) break;
        let ok = 1;
        for (let t = s; t < s + len; t++) if (ln[t] === E) { ok = 0; break; }
        if (!ok) { if (ln[s] === F) break; else continue; }
        if (s + len < n && ln[s + len] === F) { if (ln[s] === F) break; else continue; }
        starts[i] = s;
        rec(i + 1, s + len + 1);
        if (out.length >= cap) return;
        if (ln[s] === F) break;
      }
    };
    rec(0, 0);
    return out;
  }

  function propagate(seedR, seedC) {
    const qR = [], qC = [];
    const inR = new Uint8Array(H), inC = new Uint8Array(W);
    const sR = seedR || Array.from({ length: H }, (_, i) => i);
    const sC = seedC || Array.from({ length: W }, (_, i) => i);
    for (const r of sR) if (!inR[r]) { qR.push(r); inR[r] = 1; }
    for (const c of sC) if (!inC[c]) { qC.push(c); inC[c] = 1; }
    let unknown = 0;
    for (let i = 0; i < W * H; i++) if (g[i] === U) unknown++;
    while (qR.length || qC.length) {
      if (BUDGET-- <= 0) return 'budget';
      let isRow, idx;
      if (qR.length) { idx = qR.pop(); inR[idx] = 0; isRow = true; }
      else { idx = qC.pop(); inC[idx] = 0; isRow = false; }
      let b, n;
      if (isRow) { getRow(idx); b = rows[idx]; n = W; }
      else { getCol(idx); b = cols[idx]; n = H; }
      if (!analyze(b, line, n)) return 'bad';
      let changed = false;
      for (let j = 0; j < n; j++) {
        if (!forced[j]) continue;
        const gi = isRow ? idx * W + j : j * W + idx;
        if (g[gi] === U) { g[gi] = forced[j]; unknown--; changed = true; }
      }
      if (changed) {
        if (isRow) for (let cc = 0; cc < W; cc++) if (!inC[cc]) { qC.push(cc); inC[cc] = 1; }
        else for (let rr = 0; rr < H; rr++) if (!inR[rr]) { qR.push(rr); inR[rr] = 1; }
      }
    }
    return unknown === 0 ? 'solved' : 'stuck';
  }

  // Probe the given cell indices (both values, seeded propagation).
  // Returns 'solved' | -1 | fixed-count.
  function probe(cells) {
    let fixed = 0;
    const snap = g.slice();
    for (const idx of cells) {
      if (g[idx] !== U) continue;
      if (BUDGET <= 0) break;
      let badF = false, badE = false;
      const pr = Math.floor(idx / W), pc = idx % W;
      for (const v of [F, E]) {
        g.set(snap); g[idx] = v;
        const st = propagate([pr], [pc]);
        if (st === 'solved') return 'solved';
        if (st === 'bad') { if (v === F) badF = true; else badE = true; }
        if (st === 'budget') break;
      }
      g.set(snap);
      if (badF && !badE) { g[idx] = E; fixed++; snap[idx] = E; }
      else if (badE && !badF) { g[idx] = F; fixed++; snap[idx] = F; }
      else if (badF && badE) return -1;
      if (BUDGET <= 0) break;
    }
    return fixed;
  }

  // Unknown cell indices of one line, in line order.
  function unknownCells(isRow, idx, n) {
    const out = [];
    for (let j = 0; j < n; j++) {
      const gi = isRow ? idx * W + j : j * W + idx;
      if (g[gi] === U) out.push(gi);
    }
    return out;
  }

  let NODES = 0;
  function dfs(depth, seedR, seedC) {
    NODES++;
    const st = propagate(seedR, seedC);
    if (st === 'solved') return true;
    if (st === 'bad' || st === 'budget') return false;
    if (BUDGET <= 0) return false;
    // MRV line (fewest completions > 1).
    let best = null;
    for (let r = 0; r < H; r++) {
      getRow(r);
      const c = countLine(rows[r], line, W, 64);
      if (c === -1) return false;
      if (c > 1 && (!best || c < best.count)) best = { isRow: true, idx: r, count: c };
    }
    for (let c = 0; c < W; c++) {
      getCol(c);
      const n = countLine(cols[c], line, H, 64);
      if (n === -1) return false;
      if (n > 1 && (!best || n < best.count)) best = { isRow: false, idx: c, count: n };
    }
    if (!best) return false;
    // Few completions: branch on the whole line (strong).
    if (best.count <= 64) {
      let b, n;
      if (best.isRow) { getRow(best.idx); b = rows[best.idx]; n = W; }
      else { getCol(best.idx); b = cols[best.idx]; n = H; }
      const placements = enumLine(b, line, n, 64, []);
      if (placements.length === 0) return false;
      if (placements.length < 64) {
        const snap = g.slice();
        for (const p of placements) {
          g.set(snap);
          for (let i = 0; i < p.length; i++)
            for (let t = p[i]; t < p[i] + b[i]; t++)
              g[best.isRow ? best.idx * W + t : t * W + best.idx] = F;
          for (let j = 0; j < n; j++) {
            let cov = false;
            for (let i = 0; i < p.length; i++) if (j >= p[i] && j < p[i] + b[i]) { cov = true; break; }
            if (!cov) {
              const gi = best.isRow ? best.idx * W + j : j * W + best.idx;
              if (g[gi] === U) g[gi] = E;
            }
          }
          if (dfs(depth + 1, best.isRow ? [] : Array.from({ length: H }, (_, i) => i), best.isRow ? Array.from({ length: W }, (_, i) => i) : [])) return true;
          if (BUDGET <= 0) { g.set(snap); return false; }
        }
        g.set(snap);
        return false;
      }
    }
    // Root only: probe the MRV line's unknown cells (decimation).
    if (depth === 0) {
      const cells = unknownCells(best.isRow, best.idx, best.isRow ? W : H).slice(0, 48);
      const pf = probe(cells);
      if (pf === -1) return false;
      if (pf === 'solved') return true;
      if (pf > 0) return dfs(0);
      if (BUDGET <= 0) return false;
    }
    // Many completions: branch on the cell with marginal closest to 1/2.
    let b, n;
    if (best.isRow) { getRow(best.idx); b = rows[best.idx]; n = W; }
    else { getCol(best.idx); b = cols[best.idx]; n = H; }
    const total = marginals(b, line, n, 4096);
    if (total === -1) return false;
    let bj = -1, bScore = -1;
    for (let j = 0; j < n; j++) {
      if (line[j] !== U) continue;
      const f = fill[j], score = Math.min(f, total - f);
      if (score > bScore) { bScore = score; bj = j; }
    }
    if (bj < 0) return false;
    const gi = best.isRow ? best.idx * W + bj : bj * W + best.idx;
    const first = fill[bj] * 2 >= total ? F : E;
    const snap = g.slice();
    for (const v of [first, first === F ? E : F]) {
      g.set(snap); g[gi] = v;
      if (dfs(depth + 1, [Math.floor(gi / W)], [gi % W])) return true;
      if (BUDGET <= 0) return false;
    }
    g.set(snap);
    return false;
  }

  dfs(0);
  return g;
}

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(I).sort()) {
  const txt = readFileSync(join(I, id, 'puzzle.txt'), 'utf8').trim().split('\n');
  const [W, H] = txt[0].split(' ').map(Number);
  const parse = (s) => s.trim() === '0' ? [] : s.trim().split(/\s+/).map(Number);
  const rows = [], cols = [];
  for (let r = 0; r < H; r++) rows.push(parse(txt[1 + r]));
  for (let c = 0; c < W; c++) cols.push(parse(txt[1 + H + c]));
  BUDGET = 20000 + (W * H < 1000 ? 150 : 30) * W * H;
  const g = solvePuzzle(W, H, rows, cols);
  const out = [];
  for (let r = 0; r < H; r++) {
    let s = '';
    for (let x = 0; x < W; x++) s += g[r * W + x] === F ? '#' : '.';
    out.push(s);
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), out.join('\n') + '\n');
}
