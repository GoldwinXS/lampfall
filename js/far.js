'use strict';
// The road with no end. It starts dry on a clear evening and the storm grows with every kilometre, until nobody could go on.
// Everything here is a curve along the road: metres from the start, how much of it there is.
const FAR = (() => {
  const ramp = pts => s => { let i = 0; while (i < pts.length - 1 && s > pts[i + 1][0]) i++; const a = pts[i], b = pts[min(i + 1, pts.length - 1)]; return a === b || s <= a[0] ? a[1] : s >= b[0] ? b[1] : mix(a[1], b[1], (s - a[0]) / (b[0] - a[0])); };
  const F = {
    len: 22000,
    storm: ramp([[0, 0], [600, 0], [1200, .24], [2000, .46], [3300, .85], [3900, .95], [4400, .08], [5300, .08], [6000, 1.05], [8000, 1.35], [11200, 1.8], [12200, .10], [13400, .10], [14600, 1.9]]),
    cover: ramp([[0, .10], [500, .14], [1100, .42], [1800, .80], [2500, 1.2]]),          // snow on the land
    trees: ramp([[0, .22], [700, .28], [1500, .70], [2300, 1]]),                          // and on the branches
    wet: ramp([[0, 0], [450, .05], [900, .85], [1200, 1]]),
    bare: ramp([[0, 2.1], [1000, 2.0], [1500, 1.35], [2100, 1.0], [2700, .55], [3300, 0]]),  // how much tarmac still shows
    berm: ramp([[0, .10], [900, .16], [1500, .55], [2100, 1], [8000, 1.25]]),             // the ploughed banks
    deep: ramp([[0, 0], [2300, 0], [3300, 1], [8000, 1.6]]),
    ice: ramp([[0, 0], [3300, 0], [4300, .8], [5600, 1.15], [8000, 1.6], [12000, 2.3]]),
    grit: ramp([[0, 0], [1200, 0], [1700, 1], [5200, 1], [6800, 0]]),                     // after that nobody comes out to grit it
    wild: ramp([[0, 0], [2600, 0], [3600, .7], [6000, 1.2], [10000, 1.7]]),               // drifts and gusts
    haz: ramp([[0, 0], [2300, 0], [3300, .7], [6000, 1.1], [12000, 1.6]]),               // things lying on the road
    slump: 3000, meet: 2300,
    // about four kilometres in the storm stops for a minute and the northern lights come out over the ice. Then the worst of it,
    // a white dawn, and for the few who last twelve kilometres the sun comes up. It does not stay.
    // evening turns to dusk as the cloud comes over, and dusk to night
    stage: s => s < 2100 ? ['gold', 'dusk', sm(650, 2000, s)] : s < 3900 ? ['dusk', 'night', sm(2700, 3850, s)] : s < 4800 ? ['night', 'eye', sm(3900, 4450, s)] : s < 7000 ? ['eye', 'night', sm(5250, 5950, s)] : s < 11300 ? ['night', 'dawn', sm(7600, 9600, s)] : s < 12800 ? ['dawn', 'gold', sm(11500, 12300, s)] : s < 15500 ? ['gold', 'dusk', sm(13300, 14400, s)] : ['dusk', 'night', sm(15500, 17000, s)]
  };
  // the same kinds of country as the pass, in an order of its own, never the same kind twice running
  F.zones = seed => { const r = rngOf(seed * 131 + 7), by = {}; for (const z of ZONES) by[z.kind] = z; const out = [Object.assign({}, by.pass, { drop: 34 }), Object.assign({}, by.forest, { drop: 40, legs: [9e3] })]; let len = 1200, last = 'forest'; const bag = []; while (len < F.len) { if (!bag.length) { bag.push('cliff', 'swing', 'steep', 'forest', 'pass', 'cliff', 'swing'); for (let i = bag.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [bag[i], bag[j]] = [bag[j], bag[i]]; } } let i = bag.findIndex(k => k !== last); if (i < 0) { bag.length = 0; continue; } const k = bag.splice(i, 1)[0], z = by[k], d = z.drop * (.65 + r() * .6); out.push(Object.assign({}, z, { drop: d })); len += d / z.grade; last = k; } return out; };
  return F;
})();
