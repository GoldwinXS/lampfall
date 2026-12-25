'use strict';
// The mountain letting go. In a few stretches of the road the snow above breaks and comes down across the road behind you,
// faster if you dawdle. Between them it is quiet. No drawing here.
// S.f: how far along the road the front of it has come. S.gap: metres between it and the back of the car.
function Slide(T) {
  const S = this, n = T.n; Object.assign(S, { on: -1, st: 'calm', t: 0, f: -200, v: 0, gap: 999, near: 0, dust: 0, lumps: [], fails: 0, side: 1, drop: 0, over: 0, hold: 0, seen: 0, flow: 0, wave: 0 });
  // --- how fast this road can sensibly be driven, metre by metre
  const P = T.par = new Float32Array(n); for (let i = 0; i < n; i++) { let k = 0; for (let j = -3; j <= 3; j++) k = max(k, abs(T.K[cl(i + j, 0, n - 1)])); P[i] = min(31, sqrt(((T.ice(i) > .4 ? .19 : T.bare(i) > .8 ? .9 : .60) * .74 + abs(T.BANK[i])) * 9.8 / max(k, .0028))); }
  for (let i = n - 2; i >= 0; i--) { const a = max(.25, (T.ice(i) > .4 ? .15 : .55) * 9.8 * .6 + T.G[i] * 9.8 * .8); P[i] = min(P[i], sqrt(P[i + 1] * P[i + 1] + 2 * a)); }
  for (let i = 1; i < n; i++) P[i] = min(P[i], sqrt(P[i - 1] * P[i - 1] + 2 * 2.0));
  // --- where it happens: [from, to, how hard it comes]
  const Z = k => { const i = T.zones.findIndex(z => z.kind === k); let a = 0; while (a < n && T.ZN[a] !== i) a++; let b = a; while (b < n && T.ZN[b] === i) b++; return [a, b]; };
  const R = S.runs = []; if (T.far) { const r = rngOf(T.seed * 61 + 9); let s = 3150; while (s < n - 300) { const k = sm(3000, 11000, s), L = mix(430, 1000, k) * (.8 + r() * .5); R.push([s, min(n - 200, s + L), mix(.80, 1.10, k)]); s += L + mix(620, 130, k) * (.75 + r() * .5); } } else { const p = Z('pass'), h = Z('swing'), f = Z('forest'), e = Z('steep'), g = T.gal; R.push([0, min(p[1] - 55, 400), .74]); if (g) R.push([max(p[1] + 45, g[0] - 300), g[0] + 4, .92, 'gal']); R.push([h[0] + 70, h[1] - 90, .92]); const m = (T.meet || f[0]) + 190; R.push([m, min(m + 470, f[1] - 90), .90]); R.push([e[0] + 25, e[1] + 130, .98]); }
  const upSide = s => -sign(T.at(T.SIDE, s) || 1);
  S.runAt = s => R.findIndex(r => s >= r[0] && s < r[1]);
  // put it where it belongs when a drive starts or starts again
  S.reset = (s, ev) => { S.lumps.length = 0; S.over = 0; S.near = 0; S.wave = 0; const i = S.runAt(s); if (i < 0) { S.on = -1; S.st = 'calm'; S.f = -999; S.gap = 999; S.dust = 0; S.v = 0; return; } if (S.on !== i || S.last !== i) S.fails = S.last === i ? S.fails : 0; S.last = i; S.on = i; S.st = i === 0 && s < 80 ? 'crack' : 'run'; S.t = 0; S.f = i === 0 && s < 80 ? s - 112 : s - 95; S.v = 0; S.hold = S.st === 'run' ? .8 : 0; S.dust = 1; S.side = upSide(s); };
  S.failed = () => { if (S.on >= 0) { S.last = S.on; S.fails++; } };
  S.start = (i, s, ev) => { S.on = i; if (S.last !== i) S.fails = 0; S.last = i; S.st = 'crack'; S.t = 0; S.f = s - 105; S.v = 0; S.side = upSide(s); ev.push({ k: 'crack', i }); };
  const lump = (s, u, v, r) => { const p = T.pos(cl(s, 0, n - 2), u), h = T.at(T.H, s), f = [sin(h), -cos(h)], sd = S.side; S.lumps.push({ p: [p[0], p[1] + 1 + random() * 2.5, p[2]], v: [f[0] * v - cos(h) * sd * (2 + random() * 4), random() * 3, f[1] * v - sin(h) * sd * (2 + random() * 4)], r, a: random() * 6, b: random() * 6, w: v / r * .5, t: 0, s }); };
  let la = 0; S.step = (dt, G) => { const c = G.c, ev = G.ev; S.t += dt;
    if (S.st === 'calm') { S.gap = 999; S.near = damp(S.near, 0, 1.2, dt); S.dust = damp(S.dust, 0, .3, dt); if (G.mode === 'drive' && !G.lost) for (let i = 0; i < R.length; i++) if (i !== S.on && c.s > R[i][0] && c.s < R[i][0] + 60 && i > (S.done === undefined ? -1 : S.done)) { S.start(i, c.s, ev); break; } }
    else { const r = R[S.on]; S.side = damp(S.side, upSide(max(0, S.f)), 1.2, dt);
      if (S.st === 'crack') { S.dust = damp(S.dust, 1, 1.4, dt); S.f += dt * 4; if (S.t > (S.on === 0 ? 1.4 : 1.5)) { S.st = 'run'; S.t = 0; ev.push({ k: 'roar', i: S.on }); } }
      else if (S.st === 'run') { if (S.hold > 0) S.hold -= dt; else { const g = S.gap, m = pow(.92, min(5, S.fails)); let v = T.at(P, max(0, S.f)) * r[2] * m; v = max(v, 6.5) * (g > 30 ? mix(1, 1.75, sm(30, 80, g)) : mix(.88, 1, sm(14, 30, g))); if (g < 26 && !G.lost) v = min(v, max(c.speed + mix(.9, 3.2, sm(8, 26, g)), 5.5)); if (g > 52 && !G.lost) v = max(v, min(36, c.speed + (g - 52) * .14)); if (r[3] === 'gal' && T.roofed(c.s) > .5) v = max(v, c.speed + 7); S.v = damp(S.v, v, 1.6, dt); }
        S.f += S.v * dt; if (S.f > r[1]) { S.f = r[1]; S.st = 'end'; S.t = 0; S.done = S.on; S.last = -1; S.fails = 0; ev.push({ k: 'spent', i: S.on, kind: r[3] }); } }
      else { S.v = damp(S.v, 0, 1.1, dt); S.f += S.v * dt * .4; S.dust = damp(S.dust, 0, .22, dt); if (S.t > 9) { S.st = 'calm'; S.on = -1; } }
      S.gap = c.s - 2.2 - S.f; if (abs(c.s - S.f) > 400) S.gap = 999; const nr = S.st === 'run' ? sm(75, 4, S.gap) : S.st === 'crack' ? .25 : sm(60, 0, S.gap) * max(0, 1 - S.t / 3.5); S.near = damp(S.near, nr, 3, dt);
      // the roof of the gallery takes it: for a while it pours past the open side
      const gl = T.gal && r[3] === 'gal' && S.f > r[0]; S.over = damp(S.over, gl && T.roofed(c.s) > .5 && (S.st === 'run' || S.st === 'end' && S.t < 6) ? 1 : 0, 2.2, dt);
      if (S.st === 'run' && !G.lost && G.mode === 'drive' && S.gap < .4) { S.failed(); G.lose('buried'); } }
    S.flow += S.v * dt;
    // blocks thrown ahead of it
    if (S.st === 'run' && S.hold <= 0) { la += dt * mix(3, 15, S.near); while (la > 1) { la--; if (S.lumps.length < 46) { const hw = T.at(T.HW, S.f), q = random(); lump(S.f + 2 + random() * mix(4, 16, S.near), S.side * (hw * (random() * 2.6 - .8)), S.v * (1.05 + random() * .65), .07 + q * q * q * .30); } } }
    for (const q of S.lumps) { q.t += dt; q.v[1] -= 9.8 * dt; for (let i = 0; i < 3; i++) q.p[i] += q.v[i] * dt; const y = T.height(q.p[0], q.p[2], cl(S.f + 8, 0, n - 2)) + q.r * .7; if (q.p[1] < y) { q.p[1] = y; if (q.v[1] < -1.5) { q.v[1] *= -.34; if (q.r > .3 && q.t < 6 && hypot(q.p[0] - c.p[0], q.p[2] - c.p[2]) < 9) ev.push({ k: 'lump', at: q.p.slice(), r: q.r }); } else q.v[1] = 0; const f = exp(-dt * (q.r > .3 ? .55 : 1.1)); q.v[0] *= f; q.v[2] *= f; } const v = hypot(q.v[0], q.v[2]); q.a += v / q.r * dt * .8; if (v > .3) q.h = atan2(q.v[0], -q.v[2]);
      // against the car: a thump, no more
      const dx = q.p[0] - c.p[0], dz = q.p[2] - c.p[2]; if (!q.hit && dx * dx + dz * dz < 3 && abs(q.p[1] - c.p[1]) < 1.2) { q.hit = 1; const k = min(1, q.r * 2.4); for (let i = 0; i < 3; i += 2) { c.v[i] += (q.v[i] - c.v[i]) * .05 * k; q.v[i] = q.v[i] * .3 + (i ? dz : dx) * 1.5; } ev.push({ k: 'thump', v: k, at: q.p.slice() }); } }
    if (S.lumps.length) S.lumps = S.lumps.filter(q => q.t < 9);
  };
  // the weight of it on the car once it has you: along the road and off the side
  S.push = (dt, G) => { const c = G.c, t = G.lostT; if (t > 2.6) { for (let i = 0; i < 3; i++) c.v[i] *= exp(-dt * 3.5); return; } const h = T.at(T.H, c.s), k = sm(0, .25, t) * sm(2.4, .9, t), want = [sin(h) * (S.v * .8 + 3) - cos(h) * S.side * 3.2, 0, -cos(h) * (S.v * .8 + 3) - sin(h) * S.side * 3.2]; for (const i of [0, 2]) c.v[i] += (want[i] - c.v[i]) * k * dt * 2.6; const y = c.Y; c.w[1] += (noise(t * 2.1, 4) - .5) * 5 * k * dt; c.w[0] += cos(h) * 0 + (noise(t * 3.3, 9) - .5) * 5 * k * dt; };
}
