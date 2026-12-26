'use strict';
// The drive: a car, a road, places to start again from, and what counts as losing it. No drawing here.
// G.ev collects what happened, for the picture, the sound and the words on screen.
const GUST = 20; // metres a second at the height of a gust: about 1,200 newtons on the side of the car
function Game(T, o = {}) {
  const G = this; G.T = T; G.ev = []; G.t = 0; const C = G.c = new Car(T);
  const say = (k, d) => G.ev.push(Object.assign({ k }, d));
  // safe places: straight, not iced, about every 260 metres. After going off you begin again from the last one
  G.posts = [72]; if (!T.far) for (let s = 110; s < T.n - 160; s++) if (s - G.posts[G.posts.length - 1] > 250) { let b = 1e9, at = s; for (let q = s; q < min(T.n - 150, s + 90); q += 3) { let k = 0; for (let j = 0; j < 36; j += 4) k = max(k, abs(T.K[q + j]) * 30 + T.ice(q + j) * .8); k += T.HP[q] * 2; if (k < b) { b = k; at = q; } } G.posts.push(at); s = at; }
  G.finish = T.far ? 1e9 : T.n - 70; G.from = 72; // where the road without an end is measured from
  const SL = G.slide = new Slide(T); T.posts = G.posts;
  Object.assign(G, { mode: 'ready', time: 0, falls: 0, post: 0, lost: null, lostT: 0, stuckT: 0, top: 0, dist: 0, best: 0, done: 0, runs: 0, slides: 0, near: 0, high: 0, wind: [-2.4, -1.6, 1.0], gust: 0, still: 0 });
  G.wait = () => { G.mode = 'ready'; };
  G.start = (i, speed = 0) => { G.post = i; if (typeof Haz !== 'undefined') { if (i === 0 || !T.haz) { if (G.lays !== undefined || !T.haz) Haz.lay(T, T.far ? rngOf(T.far.run * 61 + 3) : G.rnd || random); G.lays = 1; } if (i) for (let j = T.haz.length - 1; j >= 0; j--) if (T.haz[j].took > 1) T.haz.splice(j, 1); /* twice is enough */ for (const q of T.haz) { q.near = q.brushed = q.clip = 0; if (q.balls) for (const b of q.balls) if (b.v) { b.v = 0; } } } const s = G.posts[i]; if (speed) { let k = 0; for (let j = 0; j < 50; j += 4) k = max(k, abs(T.K[min(T.n - 1, (s | 0) + j)])); speed *= 1 - .3 * sm(.010, .022, k); } C.place(s, T.at(T.HW, s) * .30, speed); C.ev.length = 0; C.dead = 0; G.lost = null; G.lostT = G.stuckT = 0; G.mode = 'drive'; G.high = C.p[1]; for (const r of T.rails) { r.push_ = 0; r.gone = 0; } for (const k in T.props) for (const p of T.props[k]) p.gone = 0; for (const k of C.trees) k.s = 0; G.go = 0; if (typeof Places !== 'undefined' && T.place) Places.reset(s); if (T.snow) T.snow.reset(s); SL.reset(s, G.ev); if (T.far) { G.dist = 0; G.km = 0; G.beat = 0; G.time = 0; G.falls = 0; } say('start', { i }); };
  let acc = 0; const STEP = 1 / 150;
  // trees within reach of the car
  let tKey = ''; const gather = () => { const a = floor(C.p[0] / 48), b = floor(C.p[2] / 48), k = a + ',' + b; if (k === tKey && C.trees.length) return; tKey = k; C.trees = []; if (T.place && T.place.lefts) for (const q of T.place.lefts) if (abs(q.s - C.s) < 160) C.trees.push(...q.pegs); if (T.tile) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const m = T.tile.get((a + i) + ',' + (b + j)); if (m && m.trees) C.trees.push(...m.trees); } if (!C.trees.length) tKey = ''; };
  const lose = (why, d) => { if (G.lost) return; if (T.haz) for (const q of T.haz) if (abs(q.s - C.s) < 9) q.took = (q.took || 0) + 1; G.lost = why; G.lostT = 0; G.falls++; if (why !== 'buried') SL.failed(); G.lostAt = { s: C.s, v: C.speed, y: C.p[1] }; say('lost', Object.assign({ why, s: C.s, v: C.speed }, d)); };
  G.lose = lose;
  G.update = (dt, I) => {
    G.t += dt; if (G.mode === 'ready') return; const storm = T.at(T.STORM, C.s); G.storm = storm;
    { // a light wind everywhere, and in the gaps long gusts. You see the snow start to run (G.see) most of a second before it leans on the car (G.gust)
      const op = T.open(C.s), g = T.gapNear(C.s), w = 1.8 + 3.2 * storm; G.gap = g; const q = g ? (G.t + g.t) % 6.4 : 0, near = g ? sm(130, 60, max(g.s0 - C.s, (C.s - g.s1) * 3)) : 0, pulse = sm(.0, 1.3, q) * sm(4.3, 3.0, q); G.see = near * pulse; const psh = g ? T.inGap(g, C.s) * sm(.9, 2.1, q) * sm(4.8, 3.4, q) : 0; G.gust = damp(G.gust, psh, 6, dt); const h = g ? T.at(T.H, cl(C.s, g.s0, g.s1)) : 0, gx = g ? cos(h) * g.to : 0, gz = g ? sin(h) * g.to : 0; G.gdir = [gx, gz]; const a = -.9; G.base = [cos(a) * -w * mix(.35, 1, op), sin(a) * w * -.6 * mix(.35, 1, op)]; G.wind = [G.base[0] + gx * GUST * G.gust, -1.5 - .4 * storm, G.base[1] + gz * GUST * G.gust]; G.blow = [G.base[0] + gx * GUST * G.see * .9, G.wind[1], G.base[1] + gz * GUST * G.see * .9]; }
    if (G.lost) { G.lostT += dt; C.dead = 1; I = { st: 0, gas: 0, brake: G.lost === 'crash' ? .3 : 0, hand: 0 }; } else if (G.mode === 'done') I = { st: cl(-C.u * .3 + 1.0, -1, 1) * 0, gas: 0, brake: .55, hand: 0 };
    gather(); acc = min(acc + dt, .06); I.wind = G.wind; let n = 0; while (acc >= STEP) { C.step(STEP, I); if (G.lost === 'buried') SL.push(STEP, G); I.shift = 0; I.auto = 0; acc -= STEP; n++; } for (const e of C.ev) G.ev.push(e); C.ev.length = 0;
    if (!isFinite(C.p[0] + C.p[1] + C.p[2] + C.speed)) { say('bad'); G.start(G.post); return; }
    if (T.snow) T.snow.step(dt, C.s, SL.st === 'run' ? SL.f : -999); SL.step(dt, G); if (C.speed > .8) G.go += dt; if (G.lost) return;
    if (G.mode === 'drive') { G.time += dt; G.top = max(G.top, C.speed); if (T.far) { G.dist = max(G.dist, C.s - G.from); const k = G.dist / 1000 | 0; if (k > (G.km || 0)) { G.km = k; say('km', { k }); } if (G.mark && !G.beat && C.s > G.mark) { G.beat = 1; say('best'); } if (C.s > T.n - 260) lose('buried'); } }
    // poles and markers snap off
    { const hw = T.at(T.HW, C.s), a = abs(C.u); if (a > hw - 1.2 && C.speed > 1) for (const k of ['pole', 'post', 'sign']) { const L = T.props[k]; for (let i = first(L, C.s - 3); i < L.length && L[i].s < C.s + 3; i++) { const q = L[i]; if (q.gone) continue; const dx = q.M[12] - C.p[0], dz = q.M[14] - C.p[2], f = -(dx * C.Z[0] + dz * C.Z[2]), r = dx * C.X[0] + dz * C.X[2]; if (abs(f) < 2.2 && abs(r) < .92) { q.gone = 1; say('snap', { what: k, at: [q.M[12], q.M[13] + 1, q.M[14]], M: q.M, v: C.speed }); if (abs(r) > .3) C.lampHit(r < 0 ? 0 : 1, cl(C.speed / 60) * (k === 'post' ? .5 : 1)); if (k === 'sign' && C.speed > 13) C.glassHit(r, .2); if (k === 'sign') for (let j = 0; j < 3; j++) C.v[j] *= .94; } } } }
    // --- what lies on the road: how close was that?
    if (T.haz) for (const q of T.haz) { if (q.s < C.s - 6) continue; if (q.s > C.s + 6) break; if (q.near || q.s > C.s + 1) continue; q.near = 1; const gap = (C.u - q.edge) * q.gap - .86; if (C.speed > 13) say('pass', { how: gap, v: C.speed, side: -q.gap, k: q.k }); }
    // --- has it gone wrong?
    const lv = T.level(C.s, cl(C.u, -4, 4)), hw = T.at(T.HW, C.s), out = abs(C.u) - hw, below = lv + .56 - C.p[1];
    if (G.mode === 'drive') {
      if (C.Y[1] < .25) lose('roll'); else if (out > 2.2 && below > 1.9 && T.falls(C.s, C.u) > .05) lose('over', { drop: 1 }); else if (C.dmg > .62 || (C.hitT > .2 && C.hitV > 9.5)) lose('crash');
      // off the road with the wheels turning and nothing happening
      if (out > .8 && C.speed < .7) { G.stuckT += dt; if (G.stuckT > 4) lose('stuck'); } else if (C.speed < .35 && out > .2) G.stuckT += dt * .5; else G.stuckT = max(0, G.stuckT - dt * 2);
      if (C.speed < .4 && C.s > 20) G.still += dt; else G.still = 0;
      const i = G.post + 1; if (i < G.posts.length && C.s > G.posts[i] && out < .3) { G.post = i; say('post', { i, s: G.posts[i] }); C.dmg = max(0, C.dmg - .25); } C.dmg = max(0, C.dmg - dt * .008);
      if (C.slide > 2.5 && abs(C.vs) > 1.8 && !G.sl) { G.sl = 1; G.slides++; } if (abs(C.vs) < .6) G.sl = 0;
      const z = T.ZN[C.s | 0]; if (z !== G.zone) { G.zone = z; say('zone', { z, name: T.zones[z].name }); }
      if (C.s > G.finish) { G.mode = 'done'; G.done = G.t; say('home'); }
    }
  };
  const first = (L, s) => { let a = 0, b = L.length; while (a < b) { const c = a + b >> 1; if (L[c].s < s) a = c + 1; else b = c; } return a; };
  C.place(G.posts[0], T.at(T.HW, G.posts[0]) * .30, 0);
}

// a careful driver for testing, and for the picture behind the title. care: 1 is prudent, more is reckless
function Hand(care = 1, r = rngOf(1), keys = false, slow = 0) { // slow: seconds late, as people are; they look further ahead to make up for it, and tap the keys
  let brk = 0, gas = 0, sd = 0; const I = { st: 0, gas: 0, brake: 0, hand: 0, analog: !keys };
  return G => { const C = G.c, T = G.T, v = C.speed; let vm = 34; for (let d = 0; d < 170; d += 4) { const s = min(T.n - 2, C.s + d), k = abs(T.at(T.K, s)), ice = T.ice(s), mu = (ice > .4 ? .19 : T.bare(s) > .8 ? .9 : .60) * .74 * care + abs(T.at(T.BANK, s)) * .8, vc = sqrt(mu * 9.8 / max(k, .0028)), a = max(.25, (ice > .4 ? .15 : .55) * 9.8 * .5 + T.at(T.G, s) * 9.8 * .8); vm = min(vm, sqrt(vc * vc + 2 * a * max(0, d - 3))); } if (C.s > T.n - 230) vm = min(vm, 9 + max(0, T.n - 130 - C.s) * .12);
    const pl = T.snow && T.snow.cur, sl = T.slumpNear(C.s + 13, 24), hz = T.haz && Haz.next(T, C.s - 5, 30 + v * (2.5 - slow)), la = min(5 + v * (.62 + slow * 2.6), hz ? max(12, hz.s - C.s) : 99), s = min(T.n - 1.2, C.s + la), h = T.at(T.H, s), side = T.at(T.SIDE, s), dr = T.driftAt(C.s + 9 + v * .35) || T.driftAt(C.s + 4), hq = T.at(T.HW, s), aim = hz ? hz.aim : !sl && dr && dr.reach < .56 ? -dr.side * max(.2, dr.reach * hq * .95) : sl ? -sl.side * T.at(T.HW, s) * .50 : pl && pl.s > C.s - 9 && pl.s < C.s + (pl.dir > 0 ? 110 : 170) ? -pl.side * T.at(T.HW, s) * .46 : -sign(side) * .35 + cl(-T.at(T.K, s) * 8, -.5, .5) * 0, px = T.at(T.X, s) + cos(h) * aim, pz = T.at(T.Z, s) + sin(h) * aim, dx = px - C.p[0], dz = pz - C.p[2], f = -(dx * C.Z[0] + dz * C.Z[2]), rr = dx * C.X[0] + dz * C.X[2], al = atan2(rr, f), want = Math.atan(2 * 2.58 * sin(al) / hypot(dx, dz)), lim = min(CAR.lock, .065 + 2.58 * 4.6 / max(16, v * v) * 1.25);
    I.st = cl((want * (hz ? 1.5 : pl && pl.s > C.s - 9 && pl.s < C.s + 120 ? 1.8 : 1) + (T.at(T.K, C.s + 6) * v * v * .0011)) / lim * 1.25 * (1 + .5 * max(0, abs(C.u - aim) - .9)), -1, 1); const e = vm - v; if (keys) { if (slow) { sd = cl(sd + I.st * .5, -1.6, 1.6); if (abs(I.st) < .10) sd *= .8; I.st = sd > .5 ? 1 : sd < -.5 ? -1 : 0; if (I.st) sd -= I.st * .5; } else if (abs(I.st) < .22) I.st = 0; else I.st = sign(I.st); I.gas = e > 1 ? 1 : 0; I.brake = e < -1 ? 1 : 0; if (I.brake && C.brk > .42) I.brake = 0; } else { I.gas = cl(e * .25); I.brake = cl(-e * .22, 0, .5); } return I; };
}
