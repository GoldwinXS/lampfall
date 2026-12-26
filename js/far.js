'use strict';
// The road with no end. It starts dry and clear and the storm grows with every kilometre, until nobody could go on.
// Every run is a new one, made to one recipe: each stretch of the way holds the same amount of bends, ice, drifts, gusts, avalanche and things
// in the road, but where they lie, what country they lie in and when the weather lets you breathe is dealt out afresh.
const FAR = (() => {
  const ramp = pts => s => { let i = 0; while (i < pts.length - 1 && s > pts[i + 1][0]) i++; const a = pts[i], b = pts[min(i + 1, pts.length - 1)]; return a === b || s <= a[0] ? a[1] : s >= b[0] ? b[1] : mix(a[1], b[1], (s - a[0]) / (b[0] - a[0])); };
  const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // what every run is made of
  const ALL = {
    len: 22000,
    cover: ramp([[0, .10], [500, .14], [1100, .42], [1800, .80], [2500, 1.2]]),          // snow on the land
    trees: ramp([[0, .22], [700, .28], [1500, .70], [2300, 1]]),                          // and on the branches
    wet: ramp([[0, 0], [450, .05], [900, .85], [1200, 1]]),
    bare: ramp([[0, 2.1], [1000, 2.0], [1500, 1.35], [2100, 1.0], [2700, .55], [3300, 0]]),  // how much tarmac still shows
    berm: ramp([[0, .10], [900, .16], [1500, .55], [2100, 1], [8000, 1.25]]),             // the ploughed banks
    deep: ramp([[0, 0], [2300, 0], [3300, 1], [8000, 1.6]]),
    wild: ramp([[0, 0], [2600, 0], [3600, .7], [6000, 1.2], [10000, 1.7]]),               // how hard the wind blows where it can
    slump: 3000, meet: 2300,
    // and how much of each thing to a kilometre: metres of ice and of deep snow, then drifts, gusts, and things to steer round
    per: {
      ice: ramp([[3000, 0], [3600, 25], [4500, 95], [6000, 150], [8000, 195], [11000, 250], [16000, 300]]),
      soft: ramp([[2200, 0], [3200, 55], [5000, 95], [8000, 130], [12000, 100]]),
      drift: ramp([[2500, 0], [3300, 5], [5000, 8], [7000, 11], [12000, 11]]),
      gust: ramp([[2300, 0], [3000, 1], [5000, 1.8], [8000, 2.1], [14000, 2.4]]),
      haz: ramp([[1300, 0], [1800, .8], [3500, 1.5], [7000, 2.2], [12000, 3], [18000, 3.6]])
    }
  };
  // the mountains: each number is one, picked out of many thousands because its bends come in the usual amounts all the way down
  const SEEDS = [1020,1041,1198,1212,1392,1523,1556,1628,1671,1674,1728,1776,1878,1886,1899,1939,2086,2305,2415,2432,2501,3054,3132,3150,3181,3191,3207,3220,3227,3282,3357,3380,3482,3492,3535,3559,3577,3587,3609,3757,3768,3770,3771,3776,3814,3838,3956,3977,4053,4317,4411,4433,4457,4467,4697,4710,4957,5109,5113,5249,5356,5362,5520,5526,5576,5716,5752,5809,5898,5956,20131,20147,20149,20241,20358,20385,20435,20439,20441,20585,20693,20817,20824,20883,20940,21037,21071,21091,21130,21171,21181,21225,21248,21297,21331,21449,21491,21493,21497,21541,21594,21632,21657,21997,22024,22029,22048,22057,22098,22186,22197,22198,22217,22225,22256,22342,22417,22455,22473,22502,22705,22756,22931,22945,22988,22991];
  // the country the road runs through: every two kilometres has one stretch of linked bends in it and two of something else
  const zones = seed => { const r = rngOf(seed * 131 + 7), by = {}; for (const z of ZONES) by[z.kind] = z; const put = (k, m) => { const z = by[k]; out.push(Object.assign({}, z, { drop: m * z.grade })); len += m; last = k; }, out = []; let len = 0, last = '', bag = []; put('pass', 620); put('forest', 560); while (len < ALL.len) { const two = []; while (two.length < 2) { if (!bag.length) bag = shuffle(['cliff', 'steep', 'forest', 'pass'], r); const i = bag.findIndex(k => k !== last && k !== two[0]); two.push(bag.splice(max(0, i), 1)[0]); } const three = shuffle(['swing', ...two], r); if (three[0] === last) three.push(three.shift()); const cut = [.9 + r() * .2, .9 + r() * .2, .9 + r() * .2]; three.forEach((k, i) => put(k, (k === 'swing' ? 720 : 660) * cut[i])); } return out; };

  // one run. Everything below the mountain itself comes from its number
  const make = (run, seed) => {
    const r = rngOf(run * 7919 + 17), F = Object.assign({}, ALL, { run, seed: seed || SEEDS[r() * SEEDS.length | 0] }); F.zones = zones(F.seed);
    // now and then the storm stops for a while: northern lights, a moon, a sunrise. Five times in all, never quite where it was last time
    const kinds = shuffle(['eye', 'gold', 'full', 'rose'], r), open = ['gold', 'gold', 'rose', 'full', 'eye'][r() * 5 | 0]; if (kinds[0] === open) kinds.reverse(); kinds.push(kinds[0] === 'eye' ? 'gold' : 'eye'); const calms = F.calms = [3350, 6900, 10500, 14100, 17700].map((a, i) => { const s = a + r() * 1150, L = 720 + r() * 380; return { s, e: s + L, k: kinds[i] }; });
    // the sky: a list of changes, each starting somewhere and taking a while
    const K = [{ s: -1, w: 1, k: open }, { s: 650, w: 1350, k: 'dusk' }, { s: 2350, w: 850, k: 'night' }]; F.open = open;
    calms.forEach((c, i) => { const day = c.k === 'gold' || c.k === 'rose', next = calms[i + 1] ? calms[i + 1].s : ALL.len + 2e3; K.push({ s: c.s - 420, w: 560, k: c.k }, { s: c.e - 60, w: 760, k: day ? 'dusk' : 'night' }); const m = mix(c.e, next, .42 + r() * .12); if (day) K.push({ s: m, w: 900, k: 'night' }); else if (r() < .6) K.push({ s: m, w: 900, k: r() < .5 ? 'dawn' : 'dusk' }); });
    F.stage = s => { let i = K.length - 1; while (i > 0 && s < K[i].s) i--; return [K[max(0, i - 1)].k, K[i].k, i ? sm(K[i].s, K[i].s + K[i].w, s) : 1]; };
    // the snowfall: it swells and slackens between the calms, a little higher every time. The same swells in every run, in another order
    const P = [[0, 0], [600, 0], [1200, .24], [2000, .46], [2700, .80]], top = [.98, 1.22, 1.55, 1.85, 1.95, 2.05]; let a = 2700; for (let i = 0; i <= calms.length; i++) { const e = i < calms.length ? calms[i].s : ALL.len + 2e3, L = top[i], w = shuffle([.78, 1.12, .95], r), d = e - 480 - a; for (let j = 0; j < 3; j++) P.push([a + d * (j + .5) / 3, L * w[j]]); if (i < calms.length) { P.push([e - 460, L * w[2] * .9], [e, .06], [calms[i].e, .06]); a = calms[i].e + 520; } } F.storm = ramp(P);
    F.calm = s => { let q = 0; for (const c of calms) q = max(q, sm(c.s - 120, c.s + 60, s) * sm(c.e + 60, c.e - 120, s)); return q; };
    // and three times in twenty kilometres it goes further than weather should: a dark red sky, thunder, and lightning coming down on the mountain. Always with a calm waiting at the end of it
    const H = F.hells = shuffle([2, 3, 4], r).slice(0, 2).concat(1).sort((p, q) => p - q).map(i => { const e = calms[i].s - 470, L = 820 + r() * 260; return [e - L, e]; });
    // where the mountain lets go: never in a calm. The share of the way it takes is the same for all
    const share = ramp([[3000, .44], [5000, .64], [8000, .80], [11000, .90], [16000, .94]]), S = F.slides = []; a = 2960; for (let i = 0; i <= calms.length; i++) { const b = i < calms.length ? calms[i].s - 60 : ALL.len, m = (a + b) / 2, L0 = mix(430, 980, sm(3000, 11000, m)), all = b - a, tot = all * share(m), n = max(1, round(tot / L0)), wL = [], wG = []; for (let j = 0; j < n; j++) wL.push(.75 + r() * .5); for (let j = 0; j <= n; j++) wG.push(.5 + r()); const sL = wL.reduce((p, q) => p + q), sG = wG.reduce((p, q) => p + q); let s = a; for (let j = 0; j < n; j++) { s += (all - tot) * wG[j] / sG; const e = s + tot * wL[j] / sL; S.push([round(s), round(e), mix(.80, 1.10, sm(3000, 11000, s))]); s = e; } if (i < calms.length) a = calms[i].e + 240; }
    // things to come across: a lit house, a few lamps, cars that were left. One about every kilometre, and always people's lights in two of the calms
    const bag = []; F.finds = []; for (let s = 1500 + r() * 500; s < ALL.len - 400; s += 760 + r() * 520) { if (!bag.length) bag.push(...shuffle(['lamps', 'car', 'house', 'car', 'hamlet'], r)); F.finds.push([bag.pop(), s | 0]); } for (const i of shuffle([0, 1, 2, 3, 4], r).slice(0, 2)) F.finds.push(['hamlet', (calms[i].s + calms[i].e) / 2 | 0]);
    F.plan = T => plan(T, F); return F;
  };

  // deal it all out along the road. T: the road so far, with its bends, slopes and roofs known
  function* plan(T, F) {
    const r = rngOf(F.run * 104729 + 5), n = T.n, K = T.K, O = { ice: new Float32Array(n), soft: new Float32Array(n), gusts: [], sites: [], drifts: [] }, used = new Uint8Array(n), B = 1000, owe = { ice: 0, soft: 0, drift: 0, gust: 0, haz: 0 };
    const bend = new Float32Array(n), on = new Float32Array(n), W = (a, b, out) => { for (let i = 0; i < n; i++) { let k = 0; for (let j = a; j <= b; j += 3) k = max(k, abs(K[cl(i + j, 0, n - 1)])); out[i] = k; } }; W(-60, 21, bend); yield; W(-6, 60, on); yield; // the sharpest bend you come through on the way to a place, and the sharpest just after it
    const free = (a, b, m) => { for (let i = max(0, a | 0); i <= min(n - 1, b); i++) if (used[i] & m) return false; return true; }, take = (a, b, m) => { for (let i = max(0, a | 0); i <= min(n - 1, b); i++) used[i] |= m; }, roof = s => T.roofed(s) > 0, kind = s => T.zones[T.ZN[cl(s | 0, 0, n - 1)]].kind;
    const ICE = 1, SOFT = 2, GUST = 4, HAZ = 8, DRIFT = 16;
    for (let b = B; b < n - 300; b += B) { const e = min(b + B, n - 260), m = b + B / 2, f = (e - b) / B; for (const k in owe) owe[k] += F.per[k](m) * f;
      const some = (k, calm, ok, put, tries = 140) => { for (let t = 0; t < tries && owe[k] >= (k === 'ice' || k === 'soft' ? 8 : 1); t++) { const s = b + r() * (e - b) | 0; if (r() < F.calm(s) * (1 - calm) || !ok(s)) continue; owe[k] -= put(s); } };
      // the open places where the wind gets at you
      some('gust', 0, s => kind(s) !== 'forest' && kind(s) === kind(s + 62) && !roof(s - 20) && !roof(s + 70) && on[cl(s, 0, n - 1)] < .016 && free(s - 190, s + 250, GUST), s => { O.gusts.push(s); take(s, s + 62, GUST); return 1; });
      // something in the road: on a straight you can see along, and nothing else to think about there
      some('haz', .5, s => bend[s] < .0088 && !roof(s - 30) && !roof(s + 12) && !(T.meet && abs(s - T.meet) < 170) && free(s - 62, s + 62, HAZ) && free(s - 45, s + 25, GUST) && clear(T, s), s => { O.sites.push(s); take(s - 46, s + 26, HAZ); return 1; }, 220);
      // ice, where the road runs straight on after it. Far down it no longer keeps to the straights
      const lim = mix(.0070, .012, sm(8000, 14000, m)); some('ice', .35, s => on[s] < lim && !roof(s - 4) && !roof(s + 40) && free(s - 8, s + 24, ICE | HAZ | GUST), s => { let L = 15 + r() * 34 | 0; while (L > 8 && !(on[cl(s + L, 0, n - 1)] < lim * 1.2 && free(s, s + L + 5, HAZ | ICE | GUST))) L -= 4; for (let i = s; i < min(n, s + L); i++) O.ice[i] = max(O.ice[i], sm(0, 5, i - s) * sm(0, 5, s + L - i)); take(s, s + L, ICE); return L - 4; }, 600);
      some('soft', .5, s => !roof(s) && !roof(s + 40) && free(s - 6, s + 46, ICE | SOFT | HAZ), s => { const L = 16 + r() * 36 | 0; for (let i = s; i < min(n, s + L); i++) O.soft[i] = max(O.soft[i], sm(0, 7, i - s) * sm(0, 7, s + L - i)); take(s, s + L, SOFT); return L; });
      some('drift', .4, s => r() < T.open(s) * 1.5 + .12 && !roof(s - 12) && !roof(s + 12) && !(T.meet && abs(s - T.meet) < 60) && abs(K[s]) < .03 && free(s - 10, s + 10, HAZ | ICE) && free(s - 20, s + 20, DRIFT), s => { O.drifts.push(s); take(s, s, DRIFT); return 1; }, 300); for (const k in owe) owe[k] = min(owe[k], max(1, F.per[k](m))); yield; }
    O.left = owe; for (const k of ['gusts', 'sites', 'drifts']) O[k].sort((p, q) => p - q); return O;
  }
  // can you see something lying here in time, from the speed the road invites?
  const clear = (T, s) => { let k = .0028; for (let j = -110; j < 10; j += 5) k = max(k, abs(T.K[cl(s + j, 0, T.n - 1)])); const v = min(33, 1.08 * min(31, sqrt(.52 * 9.8 / k))) * Haz.time; for (const u of [-1, 1]) { let ok = true; for (let d = v; d > 22 && ok; d -= 6) ok = Haz.sees(T, s, u, .95, d); if (ok) return true; } return false; };
  return { make, zones, SEEDS, ALL };
})();
