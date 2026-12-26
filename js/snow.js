'use strict';
// How the snow lies across the road, metre by metre, and the ploughs that clear it. Each lane has its own cover: 0 is scraped to the tarmac,
// one half is trodden snow, 1 is fresh and deep. It builds up along the way until a plough has been, and starts again from there.
// The picture reads it from S.write and the tyres from T.bare, T.deep, T.ice and T.rut, so what you see is what you drive on. No drawing here.
function Snow(T) {
  const S = this, n = T.n, A = T.far, r = rngOf((A ? A.run * 67 : T.seed * 41) + 19); S.ploughs = []; S.cur = null;
  const wet = A ? s => sm(1500, 2700, s) : () => 1; // on the road that starts out dry there is nothing to plough yet
  // --- where the ploughs are met. to: +1 going your way, in the right lane, -1 coming up at you in the left
  const cost = (s, dir) => { let k = 0; for (let j = dir > 0 ? -50 : -170; j <= (dir > 0 ? 220 : 60); j += 6) { const q = cl(s + j, 0, n - 1); k = max(k, T.roofed(q) > 0 ? 9 : abs(T.K[q])); } for (const c of T.crests) if (c > s - (dir > 0 ? 60 : 210) && c < s + (dir > 0 ? 200 : 40)) k += .0025; return k; };
  const add = (from, to0, dir) => { let at = 0, best = .0085; for (let s = from; s < to0; s += 6) { const k = max(.0040, cost(s, dir)) + (s - from) * 1e-6; if (k < best) { best = k; at = s; } } if (!at) return false; S.ploughs.push({ p0: at, s: at, dir, side: dir, sp: 0, on: 1, go: 0, hit: 0, a: dir > 0 ? at - 320 : at - 330, b: dir > 0 ? at + 420 : at + 480 }); return true; };
  if (A) { let s = 2650 + r() * 350, d = r() < .5 ? 1 : -1; while (s < n - 1500) { if (add(s | 0, s + 1000, d)) { d = r() < .75 ? -d : d; s = S.ploughs[S.ploughs.length - 1].p0; } s += 1900 + r() * 700; } }
  else { const e = T.valley - 700; let d = r() < .5 ? 1 : -1; for (const f of [.17, .43, .69]) { if (add(n * f | 0, min(e, n * (f + .16)), d)) d = -d; } }
  for (const p of S.ploughs) for (let i = max(0, p.p0 - 200); i < min(n, p.p0 + 220); i++) T.HW[i] += .55 * sm(200, 150, abs(i - p.p0 - 10));
  // the ploughs have been through these places: no drift reaches into the lane they keep open
  const inLane = d => S.ploughs.some(p => d.s > p.a - 12 && d.s < p.b + 12 && (d.side === p.side || d.reach > .60)); if (T.drifts.some(inLane)) { T.drifts = T.drifts.filter(d => !inLane(d)); T.driftMap(); }
  S.path = s => S.ploughs.some(p => p.dir > 0 ? s > p.p0 - 30 && s < p.p0 + 400 : s > p.p0 - 330 && s < p.p0 + 30); // where one is on the move: nothing else lies there

  // --- the snow as it was before any of them moved: stretches of one kind or another, picked by how long ago the road was last cleared
  // l, r: cover of each lane. c: where between them the edge runs. h: how sharp it is. t: one pair of tracks, and o how far from the middle. d: a pair in each lane
  const KIND = {
    old: () => ({ l: .5, r: .5, t: 1, o: (r() - .5) * .9 }),
    lanes: () => ({ l: .5, r: .5, d: 1 }),
    fresh: () => ({ l: .95, r: .95 }),
    one: () => ({ l: .85, r: .85, t: 1, o: (r() < .5 ? -1 : 1) * (.9 + r() * .8) }),
    half: () => { const q = r() < .5, c = (r() - .5) * 1.4; return { l: q ? .92 : .10, r: q ? .10 : .92, c }; },
    worn: () => { const q = r() < .5; return { l: q ? .5 : .22, r: q ? .22 : .5, d: 1, c: (r() - .5) * .8 }; }
  };
  const seg = []; { let s = 0, last = ''; while (s < n) { let from = 0, next = n; for (const p of S.ploughs) { if (p.b <= s + 1) from = max(from, p.b); if (p.p0 > s) next = min(next, p.p0); } const age = cl((s - from) / 1500), bag = age < .3 ? ['worn', 'lanes', 'half', 'old', 'worn'] : age < .65 ? ['lanes', 'half', 'old', 'one', 'half'] : ['one', 'fresh', 'half', 'one', 'lanes']; let k = bag[r() * 5 | 0]; if (k === last) k = bag[r() * 5 | 0]; if (k === last) k = bag[(bag.indexOf(k) + 1) % 5]; last = k; const L = 110 + r() * 170; seg.push(Object.assign({ s, k, l: .5, r: .5, c: 0, h: 0, t: 0, o: 0, d: 0 }, KIND[k]())); s += L; } }
  const KEY = ['l', 'r', 'c', 'h', 't', 'o', 'd'], out = {}; let si = 0;
  // what the road is like at s, right now
  S.at = (s, o = out) => { while (si > 0 && seg[si].s > s) si--; while (si < seg.length - 1 && seg[si + 1].s <= s) si++; const a = seg[si], b = seg[si + 1], k = b ? sm(b.s - 26, b.s, s) : 0, w = wet(s); for (const q of KEY) o[q] = k > 0 ? mix(a[q], b[q], k) : a[q]; o.l = mix(.5, o.l, w); o.r = mix(.5, o.r, w); o.t = mix(1, o.t, w); o.d *= w;
    if (T.roofed(s) > 0) { o.l = o.r = .5; }
    for (const p of S.ploughs) { if (s < p.a - 40 || s > p.b + 60) continue;
      // before it: a night's snow. Behind it: one lane down to the road, snowing over again the longer ago that was
      const ahead = p.dir > 0 ? s > p.s + 2.6 : s < p.s - 2.6, back = p.dir > 0 ? p.s - s : s - p.s, L = p.dir > 0 ? p.s - p.a : p.b - p.s, f = p.dir > 0 ? sm(p.b + 60, p.b - 30, s) : sm(p.a - 40, p.a + 40, s), g = p.dir > 0 ? sm(p.a - 40, p.a + 30, s) : sm(p.b + 60, p.b - 60, s);
      const oth = p.side > 0 ? 'l' : 'r', me = p.side > 0 ? 'r' : 'l'; if (ahead) { o.l = mix(o.l, .95, f); o.r = mix(o.r, .95, f); o.t *= 1 - f; o.d *= 1 - f; } else { const cov = .04 + .40 * pow(cl(back / max(60, L)), 1.3); o[me] = mix(o[me], cov, g); o[oth] = mix(o[oth], .92, g); o.c = mix(o.c, 0, g); o.h = mix(o.h, 1 - .6 * cl(back / 500), g); o.t *= 1 - g; o.d *= 1 - g; } }
    return o; };
  const Z = {}; let zs = -9, zn = 0; const at = s => { if (abs(s - zs) > .4 || zn !== S.moved) { S.at(s, Z); zs = s; zn = S.moved; } return Z; }; S.moved = 0;
  const cover = (s, u) => { const o = at(s), e = o.h > .5 ? .12 : .55, w = u - o.c - (noise(s / 9, 7.3) - .5) * mix(2.2, .3, o.h); return mix(o.l, o.r, sm(-e, e, w)); }; S.cover = cover;
  // salted where a plough is at work
  const salt = s => { let k = 1; for (const p of S.ploughs) { const a = p.dir > 0 ? p.p0 - 60 : p.p0 - 230, b = p.dir > 0 ? p.p0 + 300 : p.p0 + 40; if (s > a - 30 && s < b + 30) k = min(k, 1 - sm(a - 30, a, s) * sm(b + 30, b, s)); } return k; }, ice0 = T.ice, ice = s => ice0(s) * salt(s), bare = T.bare, deep = T.deep, sf = cl(.45 + .35 * (T.wx.deep === undefined ? 1 : T.wx.deep)), soft = A ? s => mix(.36, .90, sm(2600, 7000, s)) : () => sf; // the first snow lies thin
  T.ice = (s, u) => u === undefined ? ice(s) : ice(s) * (1 - sm(.36, .12, cover(s, u)));
  T.bare = (s, u) => u === undefined ? bare(s) : max(bare(s), 1.7 * sm(.36, .12, cover(s, u))) * (1 - .8 * sm(.6, .9, cover(s, u)) * sm(1.4, .6, bare(s)));
  T.deep = (s, u) => { if (u === undefined) return deep(s); const c = cover(s, u); return max(deep(s) * sm(.10, .45, c), soft(s) * sm(.62, .95, c) * wet(s) * (1 - .8 * T.grit(s)) * (1 - ice(s))); };
  // the tracks: how far from the middle of the nearest one, and how deep it is cut
  const R = { q: 9, k: 0 }; T.rut = (s, u) => { const o = at(s); R.q = 9; R.k = 0; const a = u - o.o * o.t; if (o.t > .1) { R.q = (abs(a) - .8) * sign(a); R.k = o.t; } if (o.d > .1) { const b = u - sign(u) * T.at(T.HW, s) * .48, q = (abs(b) - .8) * sign(b); if (abs(q) < abs(R.q) || o.d > o.t) { R.q = q; R.k = o.d; } } R.k *= sm(.25, .45, cover(s, u)); return R; };

  // --- the ploughs at work. They set off as you come in sight of them, and are lost with everything else once the avalanche has them
  const pose = p => { p.u = p.side * (T.at(T.HW, p.s) * .5 + .10); const w = T.pos(p.s, p.u); p.p = [w[0], T.level(p.s, p.u) - .06, w[2]]; p.h = T.at(T.H, p.s) + (p.dir > 0 ? 0 : PI); p.up = 0; };
  S.reset = s => { for (const p of S.ploughs) { p.s = p.p0; p.hit = p.go = p.sp = 0; p.on = p.p0 - s > 150 ? 1 : 0; pose(p); } S.cur = null; S.moved++; };
  S.step = (dt, s, front) => { S.cur = null; for (const p of S.ploughs) { if (!p.on || p.s > s + 700) continue; if (p.s < s - 260 || front > p.s + 3) { p.on = 0; continue; } if (!p.go && p.s - s < (p.dir > 0 ? 260 : 340)) p.go = 1; if (p.go) { p.sp = damp(p.sp, p.hit > 0 ? 0 : 9, 1.2, dt); if (p.hit > 0) p.hit -= dt; const q = p.s + p.dir * p.sp * dt; if (q > p.a + 14 && q < p.b - 14) { p.s = q; S.moved++; } else p.sp = 0; } pose(p); if (!S.cur || abs(p.s - s) < abs(S.cur.s - s)) S.cur = p; } };
  S.reset(0);
  // --- for the picture: LEN texels of two metres from s0, two rows of four numbers
  S.LEN = 512; S.buf = new Uint8Array(512 * 2 * 4); S.s0 = 0; const w = {}; S.write = s => { const b = S.buf, s0 = S.s0 = max(0, floor((s - 170) / 2) * 2); for (let i = 0; i < 512; i++) { const o = S.at(min(n - 1, s0 + i * 2), w), a = i * 4, e = a + 2048; b[a] = o.l * 255; b[a + 1] = o.r * 255; b[a + 2] = (o.c / 6 + .5) * 255; b[a + 3] = o.h * 255; b[e] = o.t * 255; b[e + 1] = (o.o / 6 + .5) * 255; b[e + 2] = o.d * 255; b[e + 3] = cl(T.at(T.HW, min(n - 1, s0 + i * 2)) / 8) * 255; } return b; };
}
