'use strict';
// What lies on the road: a spruce blown down, fallen rock, a car somebody left. Never where it cannot be seen in time, always with a way past,
// and laid out afresh for every drive.
const Haz = (() => {
  const H = {}, EYE = 1.22;
  // can the thing at s (its top `top` above the road, `u` across) be seen from d metres back, over the crests and round the inside of the bend?
  H.sees = (T, s, u, top, d) => { const a = s - d; if (a < 2) return false; const h = T.at(T.H, a), ex = T.at(T.X, a) + cos(h) * .8, ez = T.at(T.Z, a) + sin(h) * .8, ey = T.level(a, .8) + EYE, h1 = T.at(T.H, s), tx = T.at(T.X, s) + cos(h1) * u, tz = T.at(T.Z, s) + sin(h1) * u, ty = T.level(s, u) + top, dx = tx - ex, dz = tz - ez, off = abs(atan2(dx * cos(h) + dz * sin(h), dx * sin(h) - dz * cos(h))); if (off > .40) return false; // outside the lamps and half behind the pillar
    for (let k = 4; k < d - 3; k += 4) { const q = a + k, f = k / d, x = ex + dx * f, z = ez + dz * f, hh = T.at(T.H, q), lu = (x - T.at(T.X, q)) * cos(hh) + (z - T.at(T.Z, q)) * sin(hh), y = ey + (ty - ey) * f, w = T.at(T.HW, q); if (abs(lu) > w + 3.2) return false; if (y < T.level(q, cl(lu, -w, w)) + (abs(lu) > w - .2 ? .95 : .10)) return false; } return true; };
  H.time = 2.7; // seconds of clear sight, at the speed a bold driver brings
  H.speed = (T, s) => min(33, T.par[max(0, s | 0)] * 1.08);
  H.fair = (T, s, u, top) => { const v = H.speed(T, s - 40), far = v * H.time; for (let d = far; d > 22; d -= 5) if (!H.sees(T, s, u, top, d)) return false; return true; };
  const quiet = (T, s) => { if (T.roofed(s - 30) > 0 || T.roofed(s + 12) > 0 || T.snow && T.snow.path(s)) return false; const far = T.far, i0 = far ? -40 : -80; for (let j = i0; j < (far ? 12 : 30); j += 5) { const q = cl(s + j, 0, T.n - 1); if (T.ice(q) > (far ? .8 : .35) && j > (far ? -25 : -99) || j > -45 && abs(T.K[q]) > .0088 || T.driftAt(q)) return false; } if (T.posts) for (const p of T.posts) if (s > p - 25 && s < p + 115) return false; return true; };
  // gap: which side is open, +1 right. lo, hi: how much of the road it takes, measured across
  const make = (T, s, r, kind, gap) => { const hw = T.at(T.HW, s), q = { s, k: kind, gap, id: r(), near: 0 }; const need = 3.9; // a car is 1.7 wide
    if (kind === 'tree') { q.tip = gap * (hw - need - r() * .5); q.root = -gap * (hw + 2.6 + r()); q.lean = (r() - .5) * .5; q.top = .95; q.solid = q.tip - gap * .9; }
    else if (kind === 'rock') { const n = 2 + (r() * 2 | 0); q.balls = []; for (let i = 0; i < n; i++) { const R = i ? .32 + r() * .34 : .80 + r() * .28; q.balls.push({ u: -gap * (1.05 + i * 1.15 + r() * .5), ds: (r() - .5) * 3.2, r: R, a: r() * 6, b: r() * 6 }); } q.top = 1.0; }
    else { q.u = -gap * (hw - 1.05); q.turn = (r() - .5) * .5; q.top = 1.1; q.tone = r(); }
    q.edge = kind === 'tree' ? q.tip : kind === 'rock' ? max(...q.balls.map(b => b.u * gap + b.r)) * gap : q.u + gap * .98; q.aim = (q.edge + gap * hw) / 2; q.room = abs(gap * hw - q.edge);
    const at = (a, u) => { const h = T.at(T.H, a), x = T.at(T.X, a) + cos(h) * u, z = T.at(T.Z, a) + sin(h) * u; return [x, T.level(a, u), z]; }; const h = T.at(T.H, s); q.h = h;
    if (kind === 'tree') { q.p0 = at(s - q.lean * 3, q.root); q.p1 = at(s + q.lean * 2, q.tip); q.ps = at(s + q.lean * 1.5, q.solid); } else if (kind === 'rock') for (const b of q.balls) b.p = at(s + b.ds, b.u); else { q.p = at(s, q.u); q.hh = h + q.turn; }
    // whoever came up last left a flare burning at the end you steer round
    if (kind !== 'car') q.fl = at(s - 1.6, q.edge + gap * .15);
    return q; };
  // on the road with no end the places are chosen already, as many to a kilometre in every run. What lies there, and which way round it, is settled here
  const deal = (T, r) => { const L = []; let lastKind = '', lastGap = r() < .5 ? 1 : -1; for (const at of T.sites) { if (T.snow && T.snow.path(at)) continue; // a plough is enough to steer round
    const z = T.zones[T.ZN[at]].kind, kinds = r() < .45 ? ['tree', 'rock', 'car'] : r() < .6 ? ['rock', 'car', 'tree'] : ['car', 'rock', 'tree']; if (kinds[0] === lastKind && r() < .8) kinds.push(kinds.shift()); let ok = null; for (const d of [0, -7, 7, -13, 13]) { const s = at + d; for (let k of kinds) { if (k === 'tree' && T.TREES[s] < .08) k = 'rock'; const g0 = r() < .62 ? -lastGap : lastGap; for (const g of [g0, -g0]) { const q = make(T, s, r, k, g); if (q.room >= 3.5 && H.fair(T, s, q.edge - g, q.top)) { ok = q; break; } } if (ok) break; } if (ok) break; } if (!ok) continue; L.push(ok); lastKind = ok.k; lastGap = ok.gap; } T.haz = L; lamps(T, L); return L; };
  const lamps = (T, L) => { T.hazLamps = L.filter(q => q.k === 'car' || q.fl).map(q => { const f = q.fl, l = { s: q.s, p: f ? [f[0], f[1] + .45, f[2]] : [q.p[0], q.p[1] + 1.2, q.p[2]], r: f ? 8 : 9, c: [0, 0, 0] }; q.lamp = l; return l; }); };
  // more: 0 to 2, how thick on the ground
  H.lay = (T, r = random, more = () => 1) => { if (T.sites) return deal(T, r); const L = [], end = T.far ? T.n - 200 : T.n - 420; let s = T.far ? 1500 : 480, lastKind = '', lastGap = r() < .5 ? 1 : -1; while (s < end) { const m = more(s); if (m <= .02) { s += 60; continue; } s += (T.far ? 200 + r() * 260 : 250 + r() * 330) / m; let ok = null; for (let t = 0; t < (T.far ? 90 : 60) && s < end; t++, s += 6) { if (!quiet(T, s)) continue; let k; do k = r() < .45 ? 'tree' : r() < .62 ? 'rock' : 'car'; while (k === lastKind && r() < .8); const z = T.zones[T.ZN[s | 0]].kind; if (k === 'tree' && T.TREES[s | 0] < .08) k = 'rock'; if (k === 'rock' && z === 'forest' && r() < .6) k = 'tree'; const g = r() < .62 ? -lastGap : lastGap, q = make(T, s, r, k, g); if (q.room < 3.5 || !H.fair(T, s, (q.edge - g * 1), q.top)) continue; ok = q; break; } if (!ok) continue; L.push(ok); lastKind = ok.k; lastGap = ok.gap;
      // now and then a second one soon after, on the other side: one swing into the next
      if (r() < .24 * m) { const v = H.speed(T, s), d = v * (3.6 + r() * .8); for (let t = 0; t < 8; t++) { const s2 = ok.s + d + t * 7; if (s2 > end || !quiet(T, s2)) continue; const k = ok.k === 'rock' ? 'tree' : 'rock', q = make(T, s2, r, T.TREES[s2 | 0] < .08 ? 'rock' : k, -ok.gap); if (q.room >= 3.5 && H.fair(T, s2, (q.edge + ok.gap), q.top)) { L.push(q); s = s2; lastGap = q.gap; break; } } } }
    T.haz = L; lamps(T, L); return L; };
  H.next = (T, s, r) => { const L = T.haz; if (!L) return null; for (const q of L) if (q.s > s && q.s < s + r) return q; return null; };
  return H;
})();
