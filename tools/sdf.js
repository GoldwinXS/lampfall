'use strict';
// Solid shapes as distance functions, turned into light meshes. Used once, ahead of time, by bake.js.
const { min, max, abs, hypot, sqrt, sin, cos, PI, floor } = Math;
const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; }, smax = (a, b, k) => -smin(-a, -b, k);
const box = (x, y, z, a, b, c, r = 0) => { const p = abs(x) - a + r, q = abs(y) - b + r, s = abs(z) - c + r; return hypot(max(p, 0), max(q, 0), max(s, 0)) + min(max(p, q, s), 0) - r; };
const box2 = (x, y, a, b, r = 0) => { const p = abs(x) - a + r, q = abs(y) - b + r; return hypot(max(p, 0), max(q, 0)) + min(max(p, q), 0) - r; };
const ell = (x, y, z, a, b, c) => { const k = hypot(x / a, y / b, z / c), m = hypot(x / a / a, y / b / b, z / c / c); return m < 1e-6 ? -min(a, b, c) : k * (k - 1) / m; };
const cap = (x, y, z, ax, ay, az, bx, by, bz, r, r2 = r) => { const dx = bx - ax, dy = by - ay, dz = bz - az, t = cl(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)); return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - mix(r, r2, t); };
const cyl = (u, v, w, r, h, e = 0) => { const p = hypot(u, v) - r + e, q = abs(w) - h + e; return min(max(p, q), 0) + hypot(max(p, 0), max(q, 0)) - e; }; // axis is w
const tor = (u, v, w, R, r) => hypot(hypot(u, v) - R, w) - r;

function mesh(f, b, res) { // surface nets, points pulled on to the surface
  const n = [0, 1, 2].map(i => Math.ceil((b[i + 3] - b[i]) / res) + 1), [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz).fill(NaN), B = 6, hd = res * B * .5 * 1.7321 * 1.25 + res;
  const at = (i, j, k) => { const o = i + nx * (j + ny * k); let d = D[o]; if (d !== d) d = D[o] = f(b[0] + i * res, b[1] + j * res, b[2] + k * res); return d; };
  const id = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [], cells = [];
  for (let k0 = 0; k0 < nz - 1; k0 += B) for (let j0 = 0; j0 < ny - 1; j0 += B) for (let i0 = 0; i0 < nx - 1; i0 += B) {
    if (abs(f(b[0] + (i0 + B / 2) * res, b[1] + (j0 + B / 2) * res, b[2] + (k0 + B / 2) * res)) > hd) continue;
    for (let k = k0; k < min(nz - 1, k0 + B); k++) for (let j = j0; j < min(ny - 1, j0 + B); j++) for (let i = i0; i < min(nx - 1, i0 + B); i++) {
      const c = []; let m = 0; for (let q = 0; q < 8; q++) { c.push(at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))); if (c[q] < 0) m++; } if (!m || m === 8) continue;
      let x = 0, y = 0, z = 0, w = 0; for (let q = 0; q < 8; q++) for (const e of [1, 2, 4]) if (!(q & e)) { const a = c[q], d = c[q | e]; if ((a < 0) !== (d < 0)) { const t = a / (a - d); x += (q & 1) + (e === 1 ? t : 0); y += (q >> 1 & 1) + (e === 2 ? t : 0); z += (q >> 2) + (e === 4 ? t : 0); w++; } }
      id[i + nx * (j + ny * k)] = P.length / 3; cells.push(i, j, k); P.push(b[0] + (i + x / w) * res, b[1] + (j + y / w) * res, b[2] + (k + z / w) * res);
    }
  }
  const quad = (a, b2, c, d, s) => { if (a < 0 || b2 < 0 || c < 0 || d < 0) return; if (s) I.push(a, b2, c, a, c, d); else I.push(a, c, b2, a, d, c); };
  for (let q = 0; q < cells.length; q += 3) { const i = cells[q], j = cells[q + 1], k = cells[q + 2], g = (a, c, e) => a < 0 || c < 0 || e < 0 ? -1 : id[a + nx * (c + ny * e)], s = at(i, j, k) < 0;
    if (s !== at(i + 1, j, k) < 0) quad(g(i, j - 1, k - 1), g(i, j, k - 1), g(i, j, k), g(i, j - 1, k), s);
    if (s !== at(i, j + 1, k) < 0) quad(g(i - 1, j, k - 1), g(i - 1, j, k), g(i, j, k), g(i, j, k - 1), s);
    if (s !== at(i, j, k + 1) < 0) quad(g(i - 1, j - 1, k), g(i, j - 1, k), g(i, j, k), g(i - 1, j, k), s); }
  const e = res * .25; for (let v = 0; v < P.length; v += 3) for (let it = 0; it < 3; it++) { const [x, y, z] = [P[v], P[v + 1], P[v + 2]], d = f(x, y, z), g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = hypot(...g) || 1, st = cl(d, -res * .5, res * .5); P[v] -= g[0] / l * st; P[v + 1] -= g[1] / l * st; P[v + 2] -= g[2] / l * st; }
  return { P: Float64Array.from(P), I: Int32Array.from(I) };
}

function simplify(m, target, maxErr = 1e9) { // edge collapse, keeping the shape
  const { P } = m, n = P.length / 3, F = Array.from({ length: m.I.length / 3 }, (_, i) => [m.I[i * 3], m.I[i * 3 + 1], m.I[i * 3 + 2]]), Qd = new Float64Array(n * 10), adj = Array.from({ length: n }, () => new Set()), alive = new Uint8Array(F.length).fill(1), ver = new Int32Array(n); let live = F.length;
  const nrm = (a, b, c) => { const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
  F.forEach((t, i) => { const g = nrm(...t), l = hypot(...g); t.forEach(v => adj[v].add(i)); if (l < 1e-12) return; const [a, b, c] = g.map(q => q / l), d = -(a * P[t[0] * 3] + b * P[t[0] * 3 + 1] + c * P[t[0] * 3 + 2]), w = l; const q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d]; for (const v of t) for (let k = 0; k < 10; k++) Qd[v * 10 + k] += q[k] * w; });
  const err = (q, x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const cost = (a, b) => { const q = []; for (let k = 0; k < 10; k++) q.push(Qd[a * 10 + k] + Qd[b * 10 + k]); const A = q; const det = A[0] * (A[4] * A[7] - A[5] * A[5]) - A[1] * (A[1] * A[7] - A[5] * A[2]) + A[2] * (A[1] * A[5] - A[4] * A[2]); const pa = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]], pb = [P[b * 3], P[b * 3 + 1], P[b * 3 + 2]], len = hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]); let best = null, be = 1e30; const tr = p => { const e = err(q, ...p); if (e < be) { be = e; best = p; } }; tr(pa); tr(pb); tr(pa.map((v, i) => (v + pb[i]) / 2));
    if (abs(det) > 1e-14) { const r = [-A[3], -A[6], -A[8]]; const s = [(r[0] * (A[4] * A[7] - A[5] * A[5]) - A[1] * (r[1] * A[7] - A[5] * r[2]) + A[2] * (r[1] * A[5] - A[4] * r[2])) / det, (A[0] * (r[1] * A[7] - A[5] * r[2]) - r[0] * (A[1] * A[7] - A[5] * A[2]) + A[2] * (A[1] * r[2] - r[1] * A[2])) / det, (A[0] * (A[4] * r[2] - r[1] * A[5]) - A[1] * (A[1] * r[2] - r[1] * A[2]) + r[0] * (A[1] * A[5] - A[4] * A[2])) / det]; if (hypot(s[0] - pa[0], s[1] - pa[1], s[2] - pa[2]) < len * 1.5) tr(s); }
    return { a, b, p: best, e: max(be, 0) + len * len * 1e-7, va: ver[a], vb: ver[b] }; };
  const h = [], up = c => { let i = h.length; h.push(c); while (i) { const p = i - 1 >> 1; if (h[p].e <= c.e) break; h[i] = h[p]; i = p; } h[i] = c; }, pop = () => { const r = h[0], c = h.pop(); if (h.length) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= h.length) break; if (k + 1 < h.length && h[k + 1].e < h[k].e) k++; if (h[k].e >= c.e) break; h[i] = h[k]; i = k; } h[i] = c; } return r; };
  const nb = v => { const s = new Set(); for (const f of adj[v]) for (const w of F[f]) if (w !== v) s.add(w); return s; };
  for (let v = 0; v < n; v++) for (const w of nb(v)) if (w > v) up(cost(v, w));
  while (live > target && h.length) { const c = pop(); if (c.va !== ver[c.a] || c.vb !== ver[c.b]) continue; if (c.e > maxErr) break; const { a, b, p } = c; const na = nb(a), nbv = nb(b); let sh = 0; for (const v of na) if (nbv.has(v)) sh++; if (sh > 2) continue;
    let ok = true; const old = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]], ob = [P[b * 3], P[b * 3 + 1], P[b * 3 + 2]]; const T = [...new Set([...adj[a], ...adj[b]])].filter(f => !(F[f].includes(a) && F[f].includes(b))), N0 = T.map(f => nrm(...F[f])); P.set(p, a * 3); P.set(p, b * 3);
    for (let i = 0; i < T.length && ok; i++) { const g = nrm(...F[T[i]]), k = N0[i], l = hypot(...g), l0 = hypot(...k); if (l < 1e-12 || (g[0] * k[0] + g[1] * k[1] + g[2] * k[2]) < .55 * l * l0) ok = false; }
    if (!ok) { P.set(old, a * 3); P.set(ob, b * 3); continue; }
    for (const f of adj[b]) { if (F[f].includes(a)) { alive[f] = 0; live--; for (const v of F[f]) if (v !== b) adj[v].delete(f); } else { F[f] = F[f].map(v => v === b ? a : v); adj[a].add(f); } } adj[b].clear(); for (let k = 0; k < 10; k++) Qd[a * 10 + k] += Qd[b * 10 + k]; ver[b] = -1; ver[a]++;
    for (const w of nb(a)) up(cost(a, w)); }
  const map = new Map(), P2 = [], I2 = []; F.forEach((t, i) => { if (alive[i]) for (const v of t) { if (!map.has(v)) { map.set(v, map.size); P2.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } I2.push(map.get(v)); } }); return { P: P2, I: I2 };
}
// parts: {f, b, res, tris, col:[r,g,b] 0-255 or function, mat}; whole: distance to everything, for the soft shade in corners
function build(parts, whole, aoS = 1) {
  const V = [], I = []; for (const p of parts) { let m = mesh(p.f, p.b, p.res); const full = m.I.length / 3; if (!full) { console.warn('empty part', p); continue; } m = simplify(m, p.tris || full * .3, p.err); const base = V.length, e = p.res * .3;
    for (let v = 0; v < m.P.length; v += 3) { const [x, y, z] = [m.P[v], m.P[v + 1], m.P[v + 2]], g = [p.f(x + e, y, z) - p.f(x - e, y, z), p.f(x, y + e, z) - p.f(x, y - e, z), p.f(x, y, z + e) - p.f(x, y, z - e)], l = hypot(...g) || 1, nn = g.map(q => q / l); let ao = 0, w = 0; for (const [h, k] of [[.06, 1], [.16, .8], [.36, .65], [.7, .5]]) { const q = h * aoS; ao += k * cl(whole(x + nn[0] * q, y + nn[1] * q, z + nn[2] * q) / q); w += k; } const c = typeof p.col === 'function' ? p.col(x, y, z, nn) : p.col; V.push([x, y, z, ...nn, .12 + .88 * ao / w, ...c, p.mat || 0]); }
    for (let i = 0; i < m.I.length; i++) I.push(m.I[i] + base); }
  return { V, I };
}
module.exports = { cl, mix, smin, smax, box, box2, ell, cap, cyl, tor, mesh, simplify, build };
