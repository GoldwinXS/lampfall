'use strict';
// The mountain letting go. The snow above breaks as you set off and comes down the road after you, all the way.
// In some stretches it surges and is right behind. Between them it drops back as far as you can outrun it: a lead, and one you lose by dawdling. No drawing here.
// S.f: how far along the road the front of it has come. S.gap: metres between it and the back of the car.
function Slide(T) {
  const S = this, n = T.n; Object.assign(S, { on: -1, st: 'calm', t: 0, f: -200, v: 0, gap: 999, near: 0, dust: 0, lumps: [], fails: 0, side: 1, drop: 0, over: 0, hold: 0, heat: 0, far: 0, slip: 0, seen: 0, flow: 0, wave: 0 });
  // --- how fast this road can sensibly be driven, metre by metre
  const P = T.par = new Float32Array(n); for (let i = 0; i < n; i++) { let k = 0; for (let j = -3; j <= 3; j++) k = max(k, abs(T.K[cl(i + j, 0, n - 1)])); P[i] = min(31, sqrt(((T.ice(i) > .4 ? .19 : T.bare(i) > .8 ? .9 : .60) * .74 + abs(T.BANK[i])) * 9.8 / max(k, .0028))); }
  for (let i = n - 2; i >= 0; i--) { const a = max(.25, (T.ice(i) > .4 ? .15 : .55) * 9.8 * .6 + T.G[i] * 9.8 * .8); P[i] = min(P[i], sqrt(P[i + 1] * P[i + 1] + 2 * a)); }
  for (let i = 1; i < n; i++) P[i] = min(P[i], sqrt(P[i - 1] * P[i - 1] + 2 * 2.0));
  // --- where it happens: [from, to, how hard it comes]
  const Z = k => { const i = T.zones.findIndex(z => z.kind === k); let a = 0; while (a < n && T.ZN[a] !== i) a++; let b = a; while (b < n && T.ZN[b] === i) b++; return [a, b]; };
  const R = S.runs = []; if (T.far) { for (const q of T.far.slides) if (q[0] < n - 400) R.push([q[0], min(n - 200, q[1]), q[2]]); } else { const p = Z('pass'), h = Z('swing'), f = Z('forest'), e = Z('steep'), g = T.gal; R.push([0, min(p[1] - 55, 400), .74]); if (g) R.push([max(p[1] + 45, g[0] - 300), g[0] + 4, .92, 'gal']); R.push([h[0] + 70, h[1] - 90, .92]); const m = (T.meet || f[0]) + 190; R.push([m, min(m + 470, f[1] - 90), .90]); R.push([e[0] + 25, e[1] + 130, .98]); }
  const upSide = s => -sign(T.at(T.SIDE, s) || 1);
  S.runAt = s => R.findIndex(r => s >= r[0] && s < r[1]);
  const END = T.far ? 1e9 : R[R.length - 1][1], g0 = T.gal && !T.far ? T.gal[0] : 1e9, g1 = T.gal && !T.far ? T.gal[1] : 1e9; S.end = END;
  // put it where it belongs when a drive starts or starts again
  S.reset = (s, ev) => { S.lumps.length = 0; S.over = S.near = S.far = S.wave = S.slip = S.t = S.v = 0; const i = S.runAt(s), top = s < 80; if (s >= END) { S.on = -1; S.st = 'calm'; S.f = -999; S.gap = 999; S.dust = 0; return; } if (S.last !== i) S.fails = 0; S.last = i; S.on = i; S.st = top ? 'crack' : 'run'; S.f = s - (top ? 100 : 105); S.hold = top ? 0 : .8; S.dust = 1; S.heat = i < 0 ? 0 : 1; S.side = upSide(s); if (S.f < g1 + 2 && s > g1) S.f = min(s - 60, g1 + 2); };
  S.failed = () => { S.fails++; };
  const lump = (s, u, v, r) => { const p = T.pos(cl(s, 0, n - 2), u), h = T.at(T.H, s), f = [sin(h), -cos(h)], sd = S.side; S.lumps.push({ p: [p[0], p[1] + 1 + random() * 2.5, p[2]], v: [f[0] * v - cos(h) * sd * (2 + random() * 4), random() * 3, f[1] * v - sin(h) * sd * (2 + random() * 4)], r, a: random() * 6, b: random() * 6, w: v / r * .5, t: 0, s }); };
  let la = 0; S.step = (dt, G) => { const c = G.c, ev = G.ev; S.t += dt; S.gap = c.s - 2.2 - S.f;
    if (S.st === 'calm') { S.gap = 999; S.near = damp(S.near, 0, 1.2, dt); S.far = damp(S.far, 0, 1, dt); S.dust = damp(S.dust, 0, .3, dt); }
    else { S.side = damp(S.side, upSide(max(0, S.f)), 1.2, dt); const i = S.runAt(c.s); if (i !== S.on && G.mode === 'drive' && !G.lost) { if (i >= 0) { S.last = i; S.fails = 0; ev.push({ k: 'crack', i, far: S.gap }); S.wave = 1.5; } S.on = i; }
      S.heat = damp(S.heat, i >= 0 ? 1 : 0, i >= 0 ? .9 : .5, dt); S.wave = max(0, S.wave - dt); S.slip = c.speed > 14 ? 5 : max(0, S.slip - dt);
      if (S.st === 'crack') { S.f += dt * 4; if (S.t > 1.4) { S.st = 'run'; S.t = 0; ev.push({ k: 'roar', i: 0 }); } }
      else if (S.st === 'run') { const g = S.gap, under = c.s > g0 - 4 && c.s < g1 + 46;
        if (S.hold > 0) S.hold -= dt; else if (S.f < 0 && g < 40 && (G.go || 0) < .5 && S.t < 16) S.v = damp(S.v, 0, 1.2, dt); // it lets a newcomer find the pedal
        else { const m = pow(.92, min(5, S.fails)), r = i >= 0 ? R[i] : null, calm = T.far ? T.far.calm(c.s) : 0, P0 = T.at(P, max(0, S.f)), near = mix(.88, 1, sm(14, 30, g));
          const hot = max(P0 * (r ? r[2] : .9) * m, 6.5) * (g > 30 ? mix(1, 1.75, sm(30, 80, g)) : near), cap = mix(T.far ? mix(105, 170, sm(1200, 2600, c.s)) : 170, 280, calm), easy = max(13, P0 * mix(.74, .60, calm) * m) * near * mix(.62, 1, sm(60, 700, c.s - G.from + (T.far ? 0 : 700)));
          let v = mix(easy, hot, r ? 1 : 0); if (g < 26 && !G.lost) v = min(v, max(c.speed + mix(.9, 3.2, sm(8, 26, g)), 5.5)); { const k = r ? 52 : cap; if (g > k && !G.lost) v = max(v, min(r ? 36 : 40, c.speed + (g - k) * .14)); }
          if (T.snow && g > 14) v *= 1 - .16 * sm(.6, .95, T.snow.cover(c.s, c.u)) * (T.far ? sm(1500, 2700, c.s) : 1); // deep snow holds you both back
          if (c.speed < 9 && S.slip > 0 && !G.lost) v *= .62; // a spin costs you some of the lead, not all of it
          if (r && r[3] === 'gal' && T.roofed(c.s) > .5) v = max(v, c.speed + 7); S.v = damp(S.v, v, 1.6, dt); }
        if (S.hold <= 0) S.f += S.v * dt;
        // the gallery: the roof takes it, and it lands on the road again behind you on the other side. Stay inside too long and it finds its way in
        if (S.f > g0 + 4 && S.f < g1) { if (c.s > g1 + 42) { S.f = g1 + 2; S.v = 9; ev.push({ k: 'roar', i }); S.wave = 1; } else { if (!S.took) { S.took = 1; S.tk = 0; ev.push({ k: 'spent', i, kind: 'gal' }); } S.tk += dt; S.f = min(S.f, g0 + 4 + max(0, S.tk - 14) * 7); } } else S.took = 0;
        if (S.f > END) { S.f = END; S.st = 'end'; S.t = 0; ev.push({ k: 'spent', i }); } }
      else { S.v = damp(S.v, 0, 1.1, dt); S.f += S.v * dt * .4; S.dust = damp(S.dust, 0, .22, dt); if (S.t > 9) { S.st = 'calm'; S.on = -1; } }
      S.gap = c.s - 2.2 - S.f; const nr = S.st === 'run' ? sm(75, 4, S.gap) : S.st === 'crack' ? .25 : sm(60, 0, S.gap) * max(0, 1 - S.t / 3.5); S.near = damp(S.near, nr, 3, dt); S.far = damp(S.far, S.st === 'end' ? max(0, 1 - S.t / 5) * .5 : sm(330, 40, S.gap), 2, dt);
      S.over = damp(S.over, S.took && T.roofed(c.s) > .5 ? 1 : 0, 2.2, dt);
      if (S.st === 'run' && !G.lost && G.mode === 'drive' && S.gap < .4) { S.failed(); G.lose('buried'); } }
    S.flow += S.v * dt;
    // blocks thrown ahead of it
    if (S.st === 'run' && S.hold <= 0) { la += dt * mix(3, 15, S.near); while (la > 1) { la--; if (S.lumps.length < 46) { const hw = T.at(T.HW, S.f), q = random(); lump(S.f + 2 + random() * mix(4, 16, S.near), S.side * (hw * (random() * 2.6 - .8)), S.v * (1.05 + random() * .65), .07 + q * q * q * .30); } } }
    for (const q of S.lumps) { q.t += dt; q.v[1] -= 9.8 * dt; for (let i = 0; i < 3; i++) q.p[i] += q.v[i] * dt; const y = T.height(q.p[0], q.p[2], cl(S.f + 8, 0, n - 2)) + q.r * .7; if (q.p[1] < y) { q.p[1] = y; if (q.v[1] < -1.5) { q.v[1] *= -.34; if (q.r > .3 && q.t < 6 && hypot(q.p[0] - c.p[0], q.p[2] - c.p[2]) < 9) ev.push({ k: 'lump', at: q.p.slice(), r: q.r }); } else q.v[1] = 0; const f = exp(-dt * (q.r > .3 ? .55 : 1.1)); q.v[0] *= f; q.v[2] *= f; } const v = hypot(q.v[0], q.v[2]); q.a += v / q.r * dt * .8; if (v > .3) q.h = atan2(q.v[0], -q.v[2]);
      // against the car: a thump, but enough of them and a window goes
      const dx = q.p[0] - c.p[0], dz = q.p[2] - c.p[2]; if (!q.hit && dx * dx + dz * dz < 3 && abs(q.p[1] - c.p[1]) < 1.2) { q.hit = 1; const k = min(1, q.r * 2.4); for (let i = 0; i < 3; i += 2) { c.v[i] += (q.v[i] - c.v[i]) * .05 * k; q.v[i] = q.v[i] * .3 + (i ? dz : dx) * 1.5; } ev.push({ k: 'thump', v: k, at: q.p.slice() }); if (c.sideHit) c.sideHit(dx * c.X[0] + dz * c.X[2] < 0 ? 0 : 1, k * .20); } }
    if (S.lumps.length) S.lumps = S.lumps.filter(q => q.t < 9);
  };
  // the weight of it on the car once it has you: along the road and off the side
  S.push = (dt, G) => { const c = G.c, t = G.lostT; if (t > 2.6) { for (let i = 0; i < 3; i++) c.v[i] *= exp(-dt * 3.5); return; } const h = T.at(T.H, c.s), k = sm(0, .25, t) * sm(2.4, .9, t), want = [sin(h) * (S.v * .8 + 3) - cos(h) * S.side * 3.2, 0, -cos(h) * (S.v * .8 + 3) - sin(h) * S.side * 3.2]; for (const i of [0, 2]) c.v[i] += (want[i] - c.v[i]) * k * dt * 2.6; const y = c.Y; c.w[1] += (noise(t * 2.1, 4) - .5) * 5 * k * dt; c.w[0] += cos(h) * 0 + (noise(t * 3.3, 9) - .5) * 5 * k * dt; };
}
