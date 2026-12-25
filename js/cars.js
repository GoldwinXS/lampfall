'use strict';
// The vehicles. Each is a set of numbers over the same sums in car.js, and a body, a cabin and an engine of its own.
// grip: how well it holds each surface beside the estate. plough: how hard snow lying on the road drags at it. sail: how much the wind finds to push.
const CARS = {
  wagon: { key: 'wagon', body: 'wagon', wb: 2.58, grip: {}, plough: 1, sail: 1, air: .42, up: 0, lamp: [.60, .655, -2.16], tail: [.80, 2.3], dial: { v: 160, vs: 20, r: 7, red: .83 }, glow: [.80, .60, .36] },
  // low, light, driven from behind: superb on a dry road, lost in a drift
  sport: { key: 'sport', body: 'sport', mass: 1130, inertia: [1500, 1760, 400], cg: .46, wheels: [[-.75, -1.24], [.75, -1.24], [-.76, 1.18], [.76, 1.18]], r: .31, spin: .95, spring: 31000, bump: 2500, rebound: 3300, rest: .235, bar: [12000, 7000],
    gears: [3.30, 2.05, 1.46, 1.12, .90], final: 4.05, idle: 950, red: 7200, power: 262, front: 0, brake: [1650, 800], hand: 1500, lock: .66, half: [.86, .60, 2.02], wb: 2.42, grip: { dry: 1.16, tar: 1.13, grit: 1.03, pack: .98, ice: .92, deep: .96, drift: .90, bank: 1.05 }, plough: 1.10, sail: .7, air: .34, up: -.19, lamp: [.58, .505, -2.10], tail: [.62, 2.02], dial: { v: 240, vs: 30, r: 8, red: .90 }, glow: [.95, .36, .17] },
  // tall and heavy, with nothing in the back: rides over the snow, slow to stop, and the tail comes round
  truck: { key: 'truck', body: 'truck', mass: 1930, inertia: [3900, 4200, 900], cg: .74, wheels: [[-.82, -1.42], [.82, -1.42], [-.82, 1.92], [.82, 1.92]], r: .39, spin: 2.0, spring: 34000, bump: 3000, rebound: 4000, rest: .46, loose: .85, bar: [13000, 3500],
    gears: [3.40, 1.95, 1.30, .95, .74], final: 3.90, idle: 700, red: 4700, power: 330, front: .12, brake: [2300, 1050], hand: 1800, lock: .60, half: [.95, .80, 2.62], wb: 3.34, grip: { dry: .84, tar: .86, grit: 1.04, pack: 1.04, ice: 1.03, deep: 1.22, drift: 1.42, bank: 1.25 }, plough: .30, sail: 1.35, air: .62, up: .30, lamp: [.70, .938, -2.40], tail: [.96, 2.85], dial: { v: 160, vs: 20, r: 5, red: .94 }, glow: [.40, .74, .42] }
};
const setCar = (() => { const base = Object.assign({}, CAR); Object.assign(CARS.wagon, base); return k => { const d = CARS[k] || CARS.wagon; for (const q in CAR) delete CAR[q]; Object.assign(CAR, base, d); CAR.g = {}; for (const s in GRIP) CAR.g[s] = [GRIP[s][0] * (d.grip[s] || 1), GRIP[s][1], GRIP[s][2]]; return CAR; }; })();
setCar('wagon');
