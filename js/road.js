'use strict';
// The mountain and the road down it, worked out from a seed. No drawing here.
// The road is laid the way real ones are: it crosses the slope at a chosen gradient, bends round
// every spur and into every gully because the mountain does, and turns back on itself where it runs out of room.

// Each zone is a band of the mountain. drop: metres down. slope: how steep the mountainside is. grade: how steep the road is.
// legs: how far the road runs before a hairpin. wig: size and spacing of the spurs. half: half the ploughed width.
// cut, fill: how steeply the ground rises above and falls below the road. storm: how thick the snowfall is.
const ZONES = [
  { name: 'Lampfall Pass', kind: 'pass', drop: 44, slope: .15, grade: .056, legs: [9e3], wig: [30, 1], half: 4.0, cut: .5, fill: .5, storm: .66, trees: .05, rail: .1, crest: .7 },
  { name: 'The Balcony', kind: 'cliff', drop: 100, slope: .95, grade: .074, legs: [9e3], wig: [34, 1], half: 3.8, cut: 3.2, fill: 2.6, storm: .56, trees: .12, rail: .52, crest: .25 },
  { name: 'The Swings', kind: 'swing', drop: 92, slope: .34, grade: .070, legs: [9e3], wig: [14, 1], half: 4.0, cut: 1.2, fill: 1.0, storm: .70, trees: .42, rail: .30, swing: .62, crest: .2 },
  { name: 'Black Spruce', kind: 'forest', drop: 92, slope: .30, grade: .066, legs: [9e3], wig: [30, 1], half: 3.8, cut: .9, fill: .8, storm: .50, trees: 1, rail: .12, crest: .5 },
  { name: 'Brakeman\u2019s Mile', kind: 'steep', drop: 120, slope: .36, grade: .098, legs: [9e3], wig: [26, 1], half: 3.9, cut: 1.1, fill: .95, storm: .64, trees: .75, rail: .3, crest: 1 },
  { name: 'The Valley', kind: 'valley', drop: 26, slope: .085, grade: .042, legs: [9e3], wig: [20, 1], half: 3.8, cut: .4, fill: .4, storm: .42, trees: .35, rail: 0, crest: 0 }
];

function Road(...a) { const it = roadJob(this, ...a); while (!it.next().done); }
// the same work a slice at a time: every yield is a place to stop for this frame
function* roadJob(T, seed = 1, wx = {}, zones = ZONES) { // wx: the weather. ice, deep, storm: how much of each, 1 is ordinary
  const rnd = rngOf(seed * 977 + 13), off = seed * 41.3, A = wx.far; T.far = A || null; // far: curves along an endless road
  T.seed = seed; T.zones = zones; T.wx = wx;

  // --- the bare mountain. w is how far down the fall line you are
  const edges = [0]; // where each zone starts, in w
  const top = [0];   // and how far below the summit that is
  zones.forEach((z, i) => { edges.push(edges[i] + z.drop / z.slope); top.push(top[i] + z.drop); });
  T.edges = edges; T.drop = top[top.length - 1];
  const zoneAt = w => { let i = 0; while (i < zones.length - 1 && w > edges[i + 1]) i++; return i; };
  const BL = 26; // zones melt into each other over this many metres
  const profile = w => { // height lost at w, with soft joins
    if (w <= 0) return w * zones[0].slope * -.6;
    let y = 0;
    for (let i = 0; i < zones.length; i++) {
      const a = edges[i], s = zones[i].slope, s0 = i ? zones[i - 1].slope : s, t = w - a;
      if (t < -BL) break;
      const soft = t > BL ? t : (t + BL) * (t + BL) / (4 * BL); // smooth ramp
      y += i ? (s - s0) * soft : s * w;
    }
    return y;
  };
  const blend = (k, w) => { let i = zoneAt(w), t = w - edges[i], v = zones[i][k]; if (i && t < 40) v = mix((zones[i - 1][k] + v) / 2, v, sm(0, 40, t)); else if (i < zones.length - 1 && edges[i + 1] - w < 40) v = mix((zones[i + 1][k] + v) / 2, v, sm(0, 40, edges[i + 1] - w)); return v; };
  const wigA = w => { const i = zoneAt(w), A = zones[i].wig[0], n = zones[i + 1], p = zones[i - 1]; return mix(p ? (p.wig[0] + A) / 2 : A, mix(n ? (n.wig[0] + A) / 2 : A, A, sm(0, 40, edges[i + 1] - w)), sm(0, 40, w - edges[i])); };
  T.spur = (x, w, fine) => { // spurs and gullies, as a shift up or down the slope
    const A = wigA(w);
    let b = (noise(x / 215 + off, w / 500 + 3) - .5) * 2.6 * A + (noise(x / 118 + off + 9, w / 320) - .5) * .8 * A; // long shoulders and wide gullies, so the road round them can be driven fast
    if (fine) b += (noise(x / 17 + off, w / 21) - .5) * 5;
    return b;
  };
  T.M = (x, z, fine) => { const w = -z; return -profile(w + T.spur(x, w, fine)); };

  // --- laying the road
  const X = [], Z = [], H = [], K = [], ZN = [], HP = []; // place, heading, bend, zone, hairpin
  let x = 0, z = -14, h = 0, k = 0, yr = T.M(0, -14), yp = yr, dir = rnd() < .5 ? 1 : -1, zi = 0, leg = 0, legI = 0, turning = 0;
  const grad = (px, pz) => { const e = 9; return [(T.M(px + e, pz) - T.M(px - e, pz)) / (2 * e), (T.M(px, pz + e) - T.M(px, pz - e)) / (2 * e)]; };
  const maxLen = A ? 40000 : 9000, HPR = T.HPR = []; let tight = 0, hpn = 0, sw = 0, swp = 0;
  for (let s = 0; s < maxLen; s++) {
    if (s % 50 === 49) yield; const w = -z, q = max(zi, zoneAt(w)), zn = zones[q];
    if (w > edges[edges.length - 1] - 6) break;
    if (q !== zi) { zi = q; legI = 0; leg = zn.kind === 'hairpin' ? zn.legs[0] * .5 : 0; }
    X.push(x); Z.push(z); H.push(h); K.push(k); ZN.push(q); HP.push(turning > 0 ? 1 : 0);
    if (turning <= 0) leg++;
    if (turning <= 0 && leg > zn.legs[legI % zn.legs.length] && zn.legs[0] < 1500) { dir = -dir; leg = 0; legI++; turning = 1; }
    // look a little way ahead and aim for the gradient this zone wants
    const look = turning > 0 ? 5 : 42, g = grad(x + sin(h) * look, z - cos(h) * look), m = hypot(g[0], g[1]) + 1e-5;
    const fall = atan2(-g[0], g[1]), gr = zn.grade * (.80 + .40 * noise(s / 130, seed + 7)), here = T.M(x, z), gp = max(gr * .32, gr + (here - yr) / 220); // a hairpin leaves the road above the ground; the next leg wins that back slowly
    yr -= gr; yp -= gp; if (turning > 0) yp = here;
    const want = gp + cl((here - yp) / 26, -.7 * m, .5 * m);
    const ang = Math.acos(cl(want / m, turning > 0 ? .06 : -.22, .999));
    // linked bends: the road is swung from side to side down an open slope
    if (zn.swing) sw = min(1, sw + .012); else sw = max(0, sw - .012); swp += TAU / mix(300, 390, noise(s / 260, seed + 71)); const aim = fall + dir * ang + (sw ? (zn.swing || .62) * sw * sin(swp) * mix(.75, 1.15, noise(s / 210, seed + 77)) : 0);
    // no two switchbacks alike: a tight gritted one, a wide one left to the snow
    if (turning > 0 && !tight) { hpn++; tight = zn.kind === 'pass' ? 36 : (zn.kind === 'hairpin' ? [24, 42, 33, 23, 44][(hpn + seed) % 5] : hpn % 2 ? 42 : 25); } if (turning <= 0) tight = 0; HPR.push(tight);
    const rmin = turning > 0 ? tight : (A ? mix(200, 112, sm(1900, 6000, s)) : 104) + 66 * noise(s / 260, seed + 31); // nothing asks for less than about 70 km/h // nothing but the switchbacks is tighter than this: bends to lean on, not to crawl round
    let err = wrapA(aim - h); if (turning > 0 && err * dir < 0 && abs(err) > 2) err += dir * TAU;
    const rate = turning > 0 ? .0034 : .00042, kt = sign(err) * min(1 / rmin, sqrt(2 * rate * abs(err)) * .8, abs(err) * (turning > 0 ? .2 : .028)); // ease in and out of the bend
    k += cl(kt - k, -rate, rate);
    if (turning > 0 && abs(err) < .25) turning = 0;
    h += k; x += sin(h); z -= cos(h);
  }
  const n = T.n = X.length; T.len = n - 1;
  const F = a => Float32Array.from(a);
  T.X = F(X); T.Z = F(Z); T.H = F(H); T.K = F(K); T.ZN = Uint8Array.from(ZN); T.HP = Uint8Array.from(HP);
  T.at = (A, s) => { s = cl(s, 0, n - 1.001); const i = floor(s); return mix(A[i], A[i + 1], s - i); };

  if (wx.probe) return; // only wanted to know how it winds

  // the bends, one by one: from, to, which way (+1 right), tightest radius, how far round
  T.bends = []; { let a = -1, p = 0, g = 0; const end = b => { if (a >= 0 && abs(g) > .30) T.bends.push({ a, b, dir: sign(p), R: 1 / abs(p), ang: abs(g) }); a = -1; g = 0; p = 0; }; for (let i = 2; i < n - 30; i++) { const k = K[i]; if (abs(k) > .0036) { if (a >= 0 && k * p < 0) end(i); if (a < 0) a = i; if (abs(k) > abs(p)) p = k; g += k; } else if (a >= 0) end(i); } }

  // --- its height: follow the ground, but never steeper than a road can be
  const raw = new Float32Array(n), Y = T.Y = new Float32Array(n), G = T.G = new Float32Array(n);
  for (let i = 0; i < n; i++) { raw[i] = T.M(X[i], Z[i]); if (i % 900 === 899) yield; }
  { const gm = i => (zones[ZN[i]].grade * 1.32 + .012) * (HP[i] ? 1.25 : 1), a = new Float32Array(n), b = new Float32Array(n);
    yield; a[0] = raw[0]; for (let i = 1; i < n; i++) a[i] = cl(raw[i], a[i - 1] - gm(i), a[i - 1] - .004);
    yield; b[n - 1] = raw[n - 1]; for (let i = n - 2; i >= 0; i--) b[i] = cl(raw[i], b[i + 1] + .004, b[i + 1] + gm(i));
    for (let i = 0; i < n; i++) Y[i] = (a[i] + b[i]) / 2;
    for (let p = 0; p < 4; p++) { const c = Float32Array.from(Y), r = 9; for (let i = 0; i < n; i++) { let v = 0, m = 0; for (let j = max(0, i - r); j <= min(n - 1, i + r); j++) { v += c[j]; m++; } Y[i] = v / m; if (i % 5000 === 4999) yield; } }
    // crests: the road humps over each shoulder where it runs straight, and a quick car goes light
    T.crests = []; { const r = rngOf(seed * 41 + 2); let last = 130; for (let i = 190; i < n - 500; i += 5) { const c = zones[ZN[i]].crest || 0; if (!c || i - last < 150 + 170 * r() / c) continue; let q = 0; for (let j = -40; j < 90; j += 5) q = max(q, abs(K[cl(i + j, 0, n - 1)])); if (q > .0058) continue; const L = 62 + r() * 26, hh = (1.0 + .75 * r()) * min(1, .55 + .5 * c); T.crests.push(i); for (let j = -L / 2 | 0; j <= L / 2; j++) { const e = cl(i + j, 0, n - 1); Y[e] += hh * (.5 + .5 * cos(j / L * TAU)); } last = i; } }
    yield; for (let i = 0; i < n; i++) { Y[i] += (noise(i / 31, seed) - .5) * .30 + (noise(i / 12, seed + 5) - .5) * .07; if (i % 2500 === 2499) yield; } // frost heave
  }
  yield; for (let i = 1; i < n - 1; i++) G[i] = (Y[i + 1] - Y[i - 1]) / 2; G[0] = G[1]; G[n - 1] = G[n - 2];
  const DEV = new Float32Array(n); for (let i = 0; i < n; i++) DEV[i] = Y[i] - raw[i];
  T.DEV = DEV;

  // --- things that change along the road
  const zb = k => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = zones[ZN[i]][k]; for (let p = 0; p < 2; p++) { const c = Float32Array.from(a), r = 14; let v = 0, m = 0; for (let i = -r; i < n; i++) { if (i + r < n) { v += c[i + r]; m++; } if (i - r - 1 >= 0) { v -= c[i - r - 1]; m--; } if (i >= 0) a[i] = v / m; } } return a; };
  yield; T.HW = zb('half'); yield; T.CUT = zb('cut'); yield; T.FILL = zb('fill'); yield; T.STORM = zb('storm'); yield; T.TREES = zb('trees'); yield;
  for (let i = 0; i < n; i++) { T.HW[i] += abs(K[i]) > .03 ? 0 : (noise(i / 60, seed + 21) - .5) * .5; if (HP[i]) for (let j = -10; j <= 10; j++) { const q = cl(i + j, 0, n - 1); T.HW[q] = max(T.HW[q], zones[ZN[i]].half + 2.3 * sm(11, 2, abs(j))); } if (i % 2500 === 2499) yield; }
  yield; // where the snow plough will be met: a straight stretch in the forest, opened out so that two can pass
  T.meet = 0; for (let s = A ? A.meet : n * .40 | 0; s < n - 700; s++) { let k = 0; for (let j = -115; j < 50; j += 5) k = max(k, abs(K[cl(s + j, 0, n - 1)])); if (zones[ZN[s]].kind === 'forest' && k < .0062 && !T.crests.some(c => c > s - 130 && c < s + 40)) { T.meet = s + 25; break; } }
  if (T.meet) for (let i = max(0, T.meet - 60); i < min(n, T.meet + 190); i++) T.HW[i] += .75 * sm(60, 35, abs(i - T.meet - 65) - 65);
  yield; T.BANK = new Float32Array(n); for (let i = 0; i < n; i++) { const q = HP[i] ? .135 : .08; T.BANK[i] = cl(K[i] * (HP[i] ? 3.4 : 6.5), -q, q); }
  yield; { const c = Float32Array.from(T.BANK); for (let i = 0; i < n; i++) { let v = 0, m = 0; for (let j = max(0, i - 11); j <= min(n - 1, i + 11); j++) { v += c[j]; m++; } T.BANK[i] = v / m; if (i % 4000 === 3999) yield; } }
  yield; // which side the mountain falls away on: +1 right, -1 left, and how far
  T.SIDE = new Float32Array(n); for (let i = 0; i < n; i++) { const c = cos(H[i]), s = sin(H[i]), e = 11; T.SIDE[i] = (T.M(X[i] - c * e, Z[i] - s * e) - T.M(X[i] + c * e, Z[i] + s * e)) / (2 * e); if (i % 600 === 599) yield; }

  // the worst of it, 0 to 1: see far.js. On a road with an end it waits on the last steep mile, unless the night is clear
  { const q = zones.findIndex(z => z.kind === 'steep'); let a = 0, b = 0; if (!A && !wx.probe && (wx.storm || 0) >= 1) { while (a < n && ZN[a] !== q) a++; b = a; while (b < n && ZN[b] === q) b++; } const H = T.hells = A ? A.hells || [] : b > a ? [[a - 60, b - 40]] : []; T.hell = s => { let k = 0; for (const h of H) if (s > h[0] - 160 && s < h[1] + 160) k = max(k, sm(h[0] - 160, h[0] + 90, s) * sm(h[1] + 160, h[1] - 60, s)); return k; }; }
  for (let i = 0; i < n; i++) T.STORM[i] = A ? A.storm(i) * mix(1, T.STORM[i] / .66, .30) : min(1.15, T.STORM[i] * (wx.storm === undefined ? 1 : wx.storm));
  // an avalanche gallery: a concrete roof over the road where the cliff sheds its snow. The straightest 55 metres of the Balcony
  T.gal = null; { let b = .035; for (let i = 20; i < n - 80; i += 3) { if (zones[ZN[i]].kind !== 'cliff' || zones[ZN[i + 55]].kind !== 'cliff' || i < 560) continue; let k = 0, m = 9; for (let j = -4; j < 60; j += 3) { k = max(k, abs(K[i + j])); m = min(m, abs(T.SIDE[i + j])); } if (m > .3 && k < b) { b = k; T.gal = [i, i + 55, T.SIDE[i + 25] > 0 ? 1 : -1]; } } }
  T.roofed = s => T.gal ? sm(T.gal[0] - 3, T.gal[0] + 5, s) * sm(T.gal[1] + 3, T.gal[1] - 5, s) : 0;
  yield; let DEAL = A ? { ice: new Float32Array(n), soft: new Float32Array(n) } : null;
  // --- what lies on the road. 0 to 1 each: ice, bare wet tarmac, deep loose snow, slush
  const patch = (f, sd, a, b) => s => sm(a, b, noise(s / f, seed * 3 + sd));
  const kind = s => zones[T.ZN[cl(s | 0, 0, n - 1)]].kind;
  // the turns are gritted, as they are on any road that has to stay open: sand on the snow, and no bare ice
  const GR = T.GRIT = new Float32Array(n); for (let i = 0; i < n; i++) if (HP[i]) for (let j = -26; j <= 16; j++) { const q = cl(i + j, 0, n - 1); GR[q] = max(GR[q], (HPR[i] > 29 && HPR[i] < 37 ? .22 : 1) * (j < 0 ? sm(-26, -12, j) : sm(16, 6, j))); }
  T.grit = s => T.at(GR, s);
  // ice lies where the road runs straight on after it, never just before you have to turn: it is there to be crossed at speed
  const FL = new Float32Array(n); for (let i = 0; i < n; i++) { let k = 0; for (let j = -6; j <= 60; j += 3) k = max(k, abs(K[cl(i + j, 0, n - 1)])); FL[i] = 1 - sm(.0045, .0080, k); } { const c = Float32Array.from(FL); for (let i = 0; i < n; i++) { let v = 0, m = 0; for (let j = max(0, i - 5); j <= min(n - 1, i + 5); j++) { v += c[j]; m++; } FL[i] = v / m; } }
  const iceN = patch(27, 60, .66, .78), bareN = patch(46, 70, .60, .80), deepN = patch(38, 80, .62, .80);
  const icy = A ? A.ice : () => wx.ice || 1;
  T.ice = A ? s => T.at(DEAL.ice, s) * (1 - T.roofed(s)) : s => { const q = kind(s); return s < 90 ? 0 : (1 - T.roofed(s)) * (1 - T.grit(s)) * (icy(s) > 1.8 ? mix(T.at(FL, s), 1, min(.7, icy(s) - 1.8)) : T.at(FL, s)) * min(1, icy(s)) * (icy(s) > 1 ? sm(.66 - (icy(s) - 1) * .3, .78 - (icy(s) - 1) * .3, noise(s / 27, seed * 3 + 60)) : iceN(s)) * (q === 'pass' ? .35 : q === 'cliff' ? .9 : q === 'steep' ? 1 : q === 'forest' ? .8 : q === 'hairpin' ? .8 * (T.HP[s | 0] ? .3 : 1) : .3); };
  T.bare = s => { const q = kind(s); return max(T.roofed(s) * 1.5, q === 'valley' ? sm(0, 160, s - T.valley) * .9 : 0, bareN(s) * (q === 'cliff' || q === 'steep' ? .75 : q === 'forest' ? .35 : .15) * (A ? sm(9000, 5000, s) : 1), A ? A.bare(s) : 0) * (1 - T.ice(s)); };
  T.deep = A ? s => (1 - T.roofed(s)) * min(1.6, A.deep(s)) * T.at(DEAL.soft, s) * (1 - T.ice(s)) : s => { const q = kind(s); return (1 - T.roofed(s)) * min(1.6, A ? A.deep(s) : wx.deep === undefined ? 1 : wx.deep) * deepN(s) * (q === 'pass' ? 1 : q === 'forest' ? .5 : q === 'swing' ? .45 : q === 'cliff' ? .3 : .2) * (1 - T.ice(s)) * (1 - .8 * T.grit(s)); };
  T.valley = 0; for (let i = 0; i < n; i++) if (zones[ZN[i]].kind === 'valley') { T.valley = i; break; } if (A) T.valley = n - 60;

  // --- tongues of old slides that have come down on to the road from above, half across it: drive round
  T.slumps = []; if (0) { const r = rngOf(seed * 19 + 4); let last = 0; for (let s = A ? A.slump : 260; s < T.valley - 30; s += 7) { const zk = zones[ZN[s]].kind; if (s - last < (A ? 260 : 470) || abs(T.SIDE[s]) < .1 || T.roofed(s - 25) > 0 || T.roofed(s + 25) > 0 || abs(s - T.meet) < 90) continue; let k = 0; for (let j = -75; j < 45; j += 3) k = max(k, abs(K[cl(s + j, 0, n - 1)])); if (k > .0075 || T.crests.some(c => s > c - 5 && s < c + 110) || T.ice(s - 12) > .3 || T.ice(s) > .3) continue; T.slumps.push({ s, side: T.SIDE[s] > 0 ? -1 : 1, h: .55 + r() * .32, l: 3.6 + r() * 2.6, w: r() * .35 }); last = s; } }
  if (T.meet) ; T.slumps.sort((a, b) => a.s - b.s);
  T.slumpNear = (s, r = 11) => { for (const q of T.slumps) if (abs(q.s - s) < r) return q; return null; };
  T.slump = (s, u) => { const q = T.slumpNear(s, 9); if (!q) return 0; const hw = T.at(T.HW, s), a = u * q.side, k = (s - q.s) / q.l, tip = -q.w + (noise(s * .9, q.s) - .5) * 1.1 + k * k * 2.6, d = sm(tip, tip + 2.9, a) * exp(-k * k * k * k * .9); if (d < .01) return 0; const l = (noise(s / .55, u / .5 + q.s) - .5) * .5 + (noise(s / .24, u / .22) - .5) * .2; return max(0, d * q.h * (1 + .5 * sm(hw - .5, hw + 1.5, a)) + l * d); };

  // --- the gaps: places with nothing to stop the wind, where it comes across the road in long gusts you can watch arriving.
  // to: which way it pushes, +1 right. On a road with a drop it always blows up from the valley, so it pushes you at the hill and not over the edge
  T.wild = A ? A.wild : () => wx.wild === undefined ? 0 : wx.wild; T.gaps = []; if (!A && wx.wild) { const r = rngOf(seed * 7 + 90), want = { pass: 2, cliff: 2, swing: 1, forest: 0, steep: 1, valley: 1 }, had = {}; let last = 60; for (let s = 150; s < T.valley + 300 && s < n - 200; s += 3) { const zk = zones[ZN[s]].kind; if (T.wild(s) < .3) continue; if (!A && (had[zk] || 0) >= want[zk] || !want[zk] || s - last < (A ? 420 - 120 * T.wild(s) : 210) || zones[ZN[s + 62]].kind !== zk) continue; let bad = 0; for (let j = -34; j < 80 && !bad; j += 3) { const q = cl(s + j, 0, n - 1); if (abs(K[q]) > .019 || HP[q] || T.roofed(q) > 0 || T.ice(q) > .4 && j > -5 && j < 66) bad = 1; } if (bad) continue; const drop = abs(T.SIDE[s + 30]); T.gaps.push({ s0: s, s1: s + 62, to: drop > .16 ? -sign(T.SIDE[s + 30]) : r() < .5 ? 1 : -1, t: r() * 7 }); had[zk] = (had[zk] || 0) + 1; last = s + 62; } }
  T.gapNear = s => { let b = null, d = 1e9; for (const g of T.gaps) { const e = s < g.s0 ? g.s0 - s : s > g.s1 ? (s - g.s1) * 1.6 : 0; if (e < d) { d = e; b = g; } } return b; };
  T.inGap = (g, s) => sm(g.s0 - 6, g.s0 + 8, s) * sm(g.s1 + 6, g.s1 - 8, s);
  // how open the road is to the wind, 0 to 1
  const OPEN = { pass: .62, cliff: .40, swing: .38, forest: .10, steep: .30, valley: .34 }; T.open = s => { const g = T.gapNear(s); return max(OPEN[zones[ZN[cl(s | 0, 0, n - 1)]].kind] * (1 - T.roofed(s)), g ? T.inGap(g, s) : 0); };

  // --- drifts: the same wind drops its snow in the lee of the banks, in tongues that reach across the road. Around one or through it
  T.drifts = []; const DI = new Int16Array(n).fill(-1), into = (s, r) => T.gapNear(s) && T.inGap(T.gapNear(s), s) > 0 ? T.gapNear(s).to : abs(T.SIDE[s]) > .16 ? -sign(T.SIDE[s]) : noise(s / 240, seed + 60) < .5 ? 1 : -1;
  if (!A && wx.wild) { const r = rngOf(seed * 23 + 8); let s = 118; while (s < T.valley + (A ? 420 : 0) && s < n - 160) { const op = min(1.4, T.open(s) * T.wild(s) * (wx.deep > 1 ? 1.35 : 1)); s += 5; if (r() > op * .34) continue; let bad = T.slumpNear(s, 27) || T.roofed(s - 12) > 0 || T.roofed(s + 12) > 0 || T.meet && abs(s - T.meet) < 60 ? 1 : 0; for (let j = -24; j < 16 && !bad; j += 4) { const q = cl(s + j, 0, n - 1); if (HP[q] || abs(K[q]) > .030 || T.ice(q) > .35) bad = 1; } if (bad) continue; const g = T.gapNear(s), ing = g && T.inGap(g, s) > 0, to = ing ? g.to : abs(T.SIDE[s]) > .16 ? -sign(T.SIDE[s]) : noise(s / 240, seed + 60) < .5 ? 1 : -1, big = r(), full = big > .86 && r() < .5; T.drifts.push({ s, side: -to, h: full ? .13 + r() * .06 : .14 + big * .20, l: 2.6 + r() * 2.4 + big * 1.4, reach: full ? 1.2 : .34 + r() * .30, k: (r() - .5) * .7 }); s += mix(46, 17, min(1, op)) + r() * 16; } T.drifts.forEach((d, i) => { for (let q = max(0, floor(d.s - 9)); q <= min(n - 1, d.s + 9); q++) DI[q] = i; }); }
  T.driftMap = () => { DI.fill(-1); T.drifts.forEach((d, i) => { for (let q = max(0, floor(d.s - 9)); q <= min(n - 1, d.s + 9); q++) DI[q] = i; }); };
  T.driftAt = s => { const i = DI[cl(s | 0, 0, n - 1)]; return i < 0 ? null : T.drifts[i]; };
  T.drift = (s, u) => { const d = T.driftAt(s); if (!d) return 0; const hw = T.at(T.HW, s), a = u * d.side, tip = hw - d.reach * 2 * hw, k = (s - d.s - (hw - a) * d.k) / (d.l * mix(.45, 1, sm(tip, hw, a))); if (abs(k) > 1.25) return 0; const e = a - tip + (noise(s * .7, d.s) - .5) * .8, f = sm(0, 1.9, e) * mix(.72, 1.15, sm(tip, hw, a)) * (k < 0 ? sm(-1.2, -.1, k) : sm(1.2, .35, k)); return f <= 0 ? 0 : d.h * f * (1 + .22 * (noise(s / .9, u / 2.2 + d.s) - .5)); };

  yield; // --- finding the road from any place
  const CS = 16, grid = new Map(), key = (a, b) => (a + 2048) * 4096 + b + 2048;
  for (let i = 0; i < n; i += 2) { const q = key(floor(X[i] / CS), floor(Z[i] / CS)); let g = grid.get(q); if (!g) grid.set(q, g = []); g.push(i); }
  const lists = new Map(); // what lies round each square, looked up once
  const N = { d: 0, i: 0, d2: 0, i2: 0, dev: 0, w: 0 };
  // nearest road, the nearest other leg of it, and how far the made road has pulled the ground up or down
  T.near = (px, pz, reach = 4) => {
    const a = floor(px / CS), b = floor(pz / CS); let d1 = 1e9, i1 = -1, ws = 0, dv = 0;
    const ck = key(a, b) * 8 + reach; let cells = lists.get(ck); if (!cells) { cells = []; for (let p = -reach; p <= reach; p++) for (let q = -reach; q <= reach; q++) { const g = grid.get(key(a + p, b + q)); if (g) cells.push(g); } if (lists.size > 4000) lists.clear(); lists.set(ck, cells); }
    for (const g of cells) for (const i of g) { const dx = X[i] - px, dz = Z[i] - pz, d = dx * dx + dz * dz; if (d < d1) { d1 = d; i1 = i; } const r = 1 / (d + 20), w = r * r; ws += w; dv += w * DEV[i]; }
    let d2 = 1e9, i2 = -1; for (const g of cells) for (const i of g) if (abs(i - i1) > 34) { const dx = X[i] - px, dz = Z[i] - pz, d = dx * dx + dz * dz; if (d < d2) { d2 = d; i2 = i; } }
    N.d = sqrt(d1); N.i = i1; N.d2 = sqrt(d2); N.i2 = i2; N.dev = ws ? dv / ws : 0; return N;
  };
  // exact place along (s) and across (u, right is plus), starting from a guess
  T.locate = (px, pz, s, out = {}) => { for (let q = 0; q < 5; q++) { const i = cl(s, 0, n - 1.001), a = floor(i), t = i - a, hh = H[a] + (H[min(n - 1, a + 1)] - H[a]) * t, x0 = T.at(T.X, i), z0 = T.at(T.Z, i), dx = px - x0, dz = pz - z0, f = dx * sin(hh) - dz * cos(hh); out.u = dx * cos(hh) + dz * sin(hh); s = i + f / max(.35, 1 - out.u * K[a]); if (abs(f) < .01) break; } out.s = cl(s, 0, n - 1.001); return out; };

  // --- the made road, across its width: crown, the two worn tracks, and the ridge of ploughed snow at each edge
  T.falls = (s, u) => T.at(T.SIDE, s) * sign(u); // more than nothing: the ground drops away on this side
  T.berm = (s, u) => { // height of the ploughed ridge
    const a = abs(u), hw = T.at(T.HW, s), sd = u < 0 ? 11 : 47, f = T.falls(s, u), open = sm(.12, .5, f);
    const ht = mix(.85, .34, open) * (.62 + .76 * noise(s / 13, sd)) * (1 - .75 * open * sm(.60, .72, noise(s / 21, sd + 30)));
    const c = a - hw - .15 - noise(s / 7, sd + 3) * .35;
    if (c < 0) return 0;
    // the plough throws it up in lumps: big ones, small ones, and bites out of the edge
    const lump = (noise(s / .85 + sd, u / .55) - .5) * .34 + (noise(s / .36 + sd, u / .30 + 7) - .5) * .17, body = sm(0, .55, c) - sm(.95, 2.3, c) * mix(.45, .85, open);
    return max(0, ht * body + lump * sm(.06, .60, c) * sm(2.6, 1.2, c) * (.35 + ht)) * (1 - T.roofed(s) * .92) * (A ? A.berm(s) : 1);
  };
  T.ruts = (s, u) => { const d = .055 * T.deep(s) + .034 * (1 - .6 * T.ice(s)) * (1 - min(1, T.bare(s))); const l = noise(s / 40, 91) * .5 - .25; return -d * (exp(-pow((abs(u - l) - .78) / .19, 2))) + d * .35 * exp(-pow((u - l) / .3, 2)); };
  T.level = (s, u) => { const c = cl(u, -9, 9); return T.at(Y, s) - T.at(T.BANK, s) * c - .012 * abs(c); };
  const berm0 = T.berm; T.berm = (s, u) => { const b = berm0(s, u), q = T.slump(s, u); return q ? max(b, b * .5 + q) : b; };

  T.top = (s, u) => { const d = T.drift(s, u); return T.ruts(s, u) * (d ? max(0, 1 - d * 12) : 1) + T.berm(s, u) + d; };

  // --- the ground anywhere
  const L = {};
  T.ground = (px, pz, o) => {
    const q = T.near(px, pz), m = T.M(px, pz, true); if (o) { o.d = q.d; o.i = q.i; }
    if (q.i < 0) return m + (fbm(px / 27, pz / 27, 3) - .5) * 7 + (noise(px / 5.5, pz / 5.5) - .5) * .7;
    const far = sm(7, 34, q.d), dv = q.dev * (1 - sm(26, 60, q.d)), d1 = q.d, i1 = q.i, d2 = q.d2, i2 = q.i2;
    let y = m + dv + ((fbm(px / 27, pz / 27, 3) - .5) * 7 + (noise(px / 5.5, pz / 5.5) - .5) * .7) * far;
    if (d1 > 60) return y;
    T.locate(px, pz, i1, L); const s = L.s, u = L.u, hw = T.at(T.HW, s), a = max(0, abs(u) - hw - 1.5);
    const lv = T.level(s, u), end = s < 1 || s > n - 2.5;
    // the other leg first, so the nearer one has the last word
    if (i2 >= 0 && d2 < 60) { const b = max(0, d2 - T.HW[i2] - 1.5); y = cl(y, Y[i2] - b * T.FILL[i2] * 1.2, Y[i2] + b * T.CUT[i2] * 1.2); }
    const rough = 1 + (noise(px / 3.1, pz / 3.1) - .5) * .5 * min(1, 3.5 / (a + .1)) + (noise(px / 23, pz / 23 + 40) - .5) * .5 * sm(3, 16, a) + (noise(px / 8.3 + 7, pz / 8.3) - .5) * .30 * min(1, 9 / (a + .1)) * sm(1, 6, a);
    y = cl(y, lv - a * T.at(T.FILL, s) * rough, lv + a * T.at(T.CUT, s) * rough);
    if (o) { o.s = s; o.u = u; }
    if (abs(u) < hw + 4.2 && !end) { const e = abs(u) - hw, top = lv + T.top(s, u); y = e < 1.5 ? top : mix(top, y, sm(1.5, 3.6, e)); y = e < 1.5 ? y : max(y, mix(top, y, sm(1.5, 3.6, e))); }
    return y;
  };
  // the same, quickly, for the car: on the road itself nothing but the road matters
  const LQ = {};
  T.height = (px, pz, guess) => { T.locate(px, pz, guess, LQ); const s = LQ.s, u = LQ.u; if (abs(u) < T.at(T.HW, s) + 1.4 && s > 2 && s < n - 4 && abs(s - guess) < 9) return T.level(s, u) + T.top(s, u); return T.ground(px, pz); };
  T.pos = (s, u = 0) => { const hh = T.at(T.H, s), px = T.at(T.X, s) + cos(hh) * u, pz = T.at(T.Z, s) + sin(hh) * u; return [px, T.ground(px, pz), pz]; };
  // on the road with no end all of this is dealt out from a recipe instead, once the road itself is known
  yield; if (A) { DEAL = yield* A.plan(T); const r = rngOf(A.run * 23 + 8); for (const s of DEAL.gusts) T.gaps.push({ s0: s, s1: s + 62, to: abs(T.SIDE[s + 30]) > .16 ? -sign(T.SIDE[s + 30]) : r() < .5 ? 1 : -1, t: r() * 7 });
    for (const s of DEAL.drifts) { const big = r(), full = big > .86 && r() < .5; T.drifts.push({ s, side: -into(s), h: full ? .13 + r() * .06 : .14 + big * .20, l: 2.6 + r() * 2.4 + big * 1.4, reach: full ? 1.2 : .34 + r() * .30, k: (r() - .5) * .7 }); } T.drifts.forEach((d, i) => { for (let q = max(0, floor(d.s - 9)); q <= min(n - 1, d.s + 9); q++) DI[q] = i; }); T.sites = DEAL.sites; T.owed = DEAL.left; }
  T.rut = (s, u) => ({ q: (abs(u) - .8) * sign(u), k: 1 }); if (typeof Snow !== 'undefined' && !wx.probe && (A || wx.storm !== undefined)) { yield; T.snow = new Snow(T); }
  { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < n; i++) { a = min(a, X[i]); b = max(b, X[i]); c = min(c, Z[i]); d = max(d, Z[i]); } T.bounds = [a, b, c, d]; }
}
