'use strict';
// The inside of the car: where every part sits, how it moves, and how it is drawn over the world.
const Cab = (() => {
  const A = {}, m = {}; let tD = null, flat = null, gl, nv, nx, tN;
  A.eye = [-.36, 1.235, .015]; // the driver's eyes when still
  A.made = {}; A.kind = 'wagon';
  // step into another vehicle: its body is built the first time it is wanted
  const own = {};
  A.use = k => { if (k === A.kind) return; A.kind = k; Object.assign(m, A.made[k] || (A.made[k] = Bodies[k]())); if (!own[k]) { const z = k === 'sport' ? 'S' : 'T', c = q => R.unpack(SHAPES[q]); if (!m.shell) m.shell = c('shell'); own[k] = { cab: m.shell, dash: c('dash' + z), helm: c('helm' + z), charm: c('charm' + z), tD: faces(CARS[k].dial) }; } const o = own[k]; m.cab = o.cab; m.dash = o.dash; m.helm = o.helm; m.charm = o.charm; tD = o.tD; };
  A.make = () => {
    gl = R.gl; for (const k of ['cab', 'pil', 'helm', 'hand', 'sleeve', 'lever', 'wiper', 'mir', 'charm', 'phone']) m[k] = R.unpack(SHAPES[k]); m.dash = null; own.wagon = { cab: m.cab, dash: null, helm: m.helm, charm: m.charm }; { const w = A.made.wagon = Bodies.wagon(); Object.assign(m, w); m.parked = w.body; m.parkedWheel = w.wheel; m.parkedExtra = w.extra; } A.m = m;
    // a mirrored hand for the right side
    m.handR = R.unpack(SHAPES.hand); m.handR.flip = 1;
    tD = own.wagon.tD = faces(CARS.wagon.dial); flat = panels(); nv = document.createElement('canvas'); nv.width = 384; nv.height = 192; nx = nv.getContext('2d'); nx.fillStyle = '#0b1018'; nx.fillRect(0, 0, 384, 192); tN = R.tex(384, 192, { canvas: nv });
  };
  // --- painted once: dial faces above, small lit signs below
  function faces(q) {
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.textAlign = 'center'; g.textBaseline = 'middle';
    const dial = (cx, cy, r, n, step, sub, lab, red) => { g.save(); g.translate(cx, cy); g.scale(.757, 1); g.strokeStyle = '#2b2b2b'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, r * 1.05, 0, TAU); g.stroke(); const a0 = -2.25, a1 = 2.25; for (let i = 0; i <= n * sub; i++) { const t = i / (n * sub), a = mix(a0, a1, t), big = i % sub === 0, on = red && t >= red; g.strokeStyle = on ? '#e2311c' : '#f2efe6'; g.lineWidth = big ? 4 : 2; g.beginPath(); g.moveTo(sin(a) * r * (big ? .84 : .91), -cos(a) * r * (big ? .84 : .91)); g.lineTo(sin(a) * r * .99, -cos(a) * r * .99); g.stroke(); if (big) { g.fillStyle = on ? '#e2311c' : '#f2efe6'; g.font = '600 ' + (r * .17 | 0) + 'px "Barlow Semi Condensed",sans-serif'; g.fillText(String(i / sub * step), sin(a) * r * .67, -cos(a) * r * .67); } } g.fillStyle = '#8f8d86'; g.font = '500 ' + (r * .115 | 0) + 'px "Barlow Semi Condensed",sans-serif'; g.fillText(lab, 0, r * .36); g.restore(); };
    dial(1024 * .275, 512 * .665, 176, q.v / q.vs, q.vs, 4, 'km/h'); dial(1024 * .725, 512 * .665, 176, q.r, 1, 4, 'x1000 r/min', q.red);
    // gears 1 to 5, neutral, then warning signs: 64 by 64 each
    ['1', '2', '3', '4', '5', 'N', 'R', 'D'].forEach((t, i) => { g.fillStyle = '#ffe9c8'; g.font = '600 50px "Barlow Semi Condensed",sans-serif'; g.fillText(t, i * 64 + 32, 512 + 66); });
    const cell = (i, f) => { g.save(); g.translate((8 + i) * 64 + 32, 512 + 64); g.lineWidth = 4; g.lineJoin = 'round'; f(); g.restore(); };
    cell(0, () => { g.strokeStyle = g.fillStyle = '#ffb000'; g.beginPath(); g.moveTo(0, -24); g.lineTo(26, 20); g.lineTo(-26, 20); g.closePath(); g.stroke(); g.fillRect(-2.5, -9, 5, 16); g.fillRect(-2.5, 11, 5, 5); }); // sliding
    cell(1, () => { g.strokeStyle = g.fillStyle = '#ff2a10'; g.beginPath(); g.arc(0, 0, 17, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 25, -.7, .7); g.stroke(); g.beginPath(); g.arc(0, 0, 25, PI - .7, PI + .7); g.stroke(); g.font = '700 26px sans-serif'; g.fillText('P', 0, 1); }); // handbrake
    cell(2, () => { g.strokeStyle = '#2f7bff'; g.beginPath(); g.arc(4, 0, 17, -PI / 2, PI / 2); g.closePath(); g.stroke(); for (let i = -2; i < 3; i++) { g.beginPath(); g.moveTo(-6, i * 7); g.lineTo(-26, i * 7); g.stroke(); } }); // main beam
    cell(3, () => { g.strokeStyle = '#ffb000'; g.lineWidth = 5; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.moveTo(0, 0); g.lineTo(cos(a) * 24, sin(a) * 24); } g.stroke(); }); // ice outside
    g.fillStyle = '#fff'; g.font = '600 46px "Barlow Semi Condensed",sans-serif'; g.textAlign = 'left'; g.fillText('FM 97.3', 24, 768 + 66); g.textAlign = 'right'; g.fillText('-9\u00b0C', 490, 768 + 66);
    return R.tex(1024, 1024, { canvas: c, mip: 1, an: 4 });
  }
  function panels() { // four corners each: place, texture, which
    const V = [], I = [], add = (p, k) => { const o = V.length / 8; p.forEach((q, i) => V.push(...q, 1, [0, 1, 1, 0][i], [1, 1, 0, 0][i], k, 0)); I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    const y0 = .846, y1 = .964, z = -.598; add([[-.516, y0, z + .012], [-.204, y0, z + .012], [-.204, y1, z - .022], [-.516, y1, z - .022]], 0); add([[-.056, .742, -.4805], [.082, .742, -.4805], [.082, .772, -.4815], [-.056, .772, -.4815]], 1);
    { const c = cos(.30), s = sin(.30), P = (a, b) => [a * c - .0155 * -s, 1.318 + b, -.385 - a * s * -1 * -1 + .0155 * c]; const q = (a, b) => { const xx = a, zz = .0150; return [xx * c - zz * s, 1.318 + b, -.385 + xx * s + zz * c]; }; add([q(-.109, -.0255), q(.109, -.0255), q(.109, .0255), q(-.109, .0255)], 2); }
    { const P = (a, b) => PH.map((o, i) => o + PX[i] * a + PY[i] * b + PZ[i] * .0006); add([P(-.0745, -.0362), P(.0745, -.0362), P(.0745, .0362), P(-.0745, .0362)], 3); }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16); const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: I.length };
  }
  // where the phone sits and which way it looks: at the driver
  const PH = [-.070, .998, -.600], PZ = [-.36, .27, .89], PX = [.927, 0, .375], PY = [-.101, .963, -.251];
  // the phone: the road ahead as the map knows it, the way you point at the top
  A.nav = (T, c, left, sig = 0) => { const g = nx, W = 384, H = 192, h = Math.atan2(c.Z[0], -c.Z[2]) * -1, ch = cos(h), sh = sin(h), sc = .62, X = 132, Y = 118; g.fillStyle = '#10171f'; g.fillRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round'; const path = (a, b) => { g.beginPath(); for (let s = max(0, a); s <= min(T.n - 1, b); s += 4) { const dx = T.X[s | 0] - c.p[0], dz = T.Z[s | 0] - c.p[2], r = dx * ch + dz * sh, f = dx * sh - dz * ch; g.lineTo(X + r * sc, Y - f * sc); } }; path(c.s - 200, c.s + 520); g.strokeStyle = '#2c3a4c'; g.lineWidth = 15; g.stroke(); path(c.s - 4, c.s + 520); g.strokeStyle = '#dfe7f0'; g.lineWidth = 9; g.stroke(); g.fillStyle = '#ffb02e'; g.beginPath(); g.moveTo(X, Y - 15); g.lineTo(X + 11, Y + 12); g.lineTo(X, Y + 6); g.lineTo(X - 11, Y + 12); g.closePath(); g.fill(); g.fillStyle = '#0b1016'; g.fillRect(262, 0, 122, H); g.fillStyle = '#e9eff6'; g.font = '600 50px "Barlow Semi Condensed",sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(left >= 950 ? (left / 1000).toFixed(1) : String(max(0, round(left / 10) * 10)), 276, 76); g.font = '500 23px "Barlow Semi Condensed",sans-serif'; g.fillStyle = '#93a2b4'; g.fillText(left >= 950 ? 'km' : 'm', 276, 102); for (let i = 0; i < 4; i++) { g.fillStyle = sig * 4 > i + .3 ? '#e9eff6' : '#33404f'; g.fillRect(276 + i * 13, 166 - i * 7 - 8, 9, 8 + i * 7); } if (sig < .08) { g.strokeStyle = '#ff6a4a'; g.lineWidth = 4; g.beginPath(); g.moveTo(336, 150); g.lineTo(352, 166); g.moveTo(352, 150); g.lineTo(336, 166); g.stroke(); } gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tN); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, nv); };
  const basis = (x, y, z, o) => new Float32Array([...x, 0, ...y, 0, ...z, 0, ...o, 1]);
  const norm = a => { const l = hypot(...a) || 1; return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  // --- pose everything for this moment. c: car, V: view state
  A.pose = (c, V) => {
    const S = A.S || (A.S = { solid: [], thin: [], out: [], u: {} }); for (const k in m) if (m[k] && !/^(body|lamps|tails|wheel|extra|parked|parkedWheel|parkedExtra)$/.test(k)) m[k].c = 0; const I4 = M4.pose(0, 0, 0);
    R.put(m.cab, I4); if (m.dash) R.put(m.dash, I4); R.put(m.pil, I4); R.put(m.bonnet, I4);
    const mx = A.mx = V.port ? -.275 : -.135; R.put(m.mir, M4.pose(mx, 0, 0)); { const [a, b] = V.sway || [0, 0], sx = sin(a), cx = cos(a), sz = sin(b), cz = cos(b); R.put(m.charm, V.port ? new Float32Array(16) : basis([cx * .74, sx * .74, 0], [-sx * cz * .74, cx * cz * .74, sz * .74], [sx * sz * .74, -cx * sz * .74, cz * .74], [mx - .012, 1.283, -.392])); } if (!V.port) R.put(m.phone, basis(PX, PY, PZ, PH));
    // steering wheel: leans back, turned by the hands
    const lean = .42, turn = V.wheel, hub = [-.36, .922, -.285], wz = [0, sin(lean), cos(lean)], wy0 = [0, cos(lean), -sin(lean)], wx0 = [1, 0, 0], ct = cos(turn), st = sin(turn); const wx = wx0.map((v, i) => v * ct - wy0[i] * st), wy = wy0.map((v, i) => v * ct + wx0[i] * st); R.put(m.helm, basis(wx, wy, wz, hub));
    // hands hold the rim at ten to three, slide round when it turns far
    for (const sd of [-1, 1]) { const g = V.grip[sd < 0 ? 0 : 1], a = g - turn; const dir = [0, 1, 2].map(i => wx0[i] * cos(a) + wy0[i] * sin(a)), tan = [0, 1, 2].map(i => -wx0[i] * sin(a) + wy0[i] * cos(a)); const pull = sd > 0 ? V.hb : 0; let o = hub.map((v, i) => v + dir[i] * .186), up = tan.map(v => v * sd), back = wz.slice();
      let to = [sd < 0 ? -.60 : -.10, .80, .36]; if (pull > .01) { const q = sm(0, 1, pull); o = o.map((v, i) => mix(v, [.02, .80 + .05 * V.hb, -.33][i], q)); up = norm(up.map((v, i) => mix(v, [0, .25, -1][i], q))); back = norm(back.map((v, i) => mix(v, [0, .9, .3][i], q))); to = to.map((v, i) => mix(v, [.02, .92, .40][i], q)); }
      // hand axes: y along the bar towards the thumb, z towards the wrist, x away from the wheel's middle
      const y = norm(up); let z = norm([0, 1, 2].map(i => mix(back[i], norm([to[0] - o[0], to[1] - o[1], to[2] - o[2]])[i], .45))); let x = norm(cross(y, z)); z = cross(x, y); const flip = sd > 0; if (flip) x = x.map(v => -v);
      R.put(flip ? m.handR : m.hand, basis(x, y, z, o)); // the forearm from the wrist to the elbow
      const w0 = [0, 1, 2].map(i => o[i] + x[i] * .027 + y[i] * -.046 + z[i] * .116), d = [to[0] + sd * .06 - w0[0], to[1] - .16 - w0[1], to[2] + .10 - w0[2]], L = hypot(...d), sz = norm(d), sx = norm(cross([0, 1, 0], sz)), sy = cross(sz, sx); R.put(m.sleeve, basis(sx, sy, sz.map(v => v * L), w0)); }
    { const a = .10 + .42 * V.hb; R.put(m.lever, basis([1, 0, 0], [0, cos(a), sin(a)], [0, -sin(a), cos(a)], [.02, .66, -.10])); }
    // wipers sweep together up from the right
    const n = [0, .8330, -.5533], t = [0, .5533, .8330], ang = 0.895 - .845 * cos(V.wipe); for (const [px, sc] of [[-.57, 1], [.00, .92]]) { const o = [px, .96 + n[1] * .016, -1.02 + n[2] * .016]; const dir = [cos(ang), t[1] * sin(ang), t[2] * sin(ang)], x = cross(dir, n); R.put(m.wiper, basis(x.map(v => v * sc), dir.map(v => v * sc), n.map(v => v * sc), o)); }
    S.inside = [m.cab, ...(m.dash ? [m.dash] : []), m.mir, m.charm, m.phone, m.helm, m.hand, m.handR, m.sleeve, m.lever]; S.out = [m.bonnet, m.wiper]; S.thin = [m.pil]; return S;
  };
  A.mask = S => { const u = R.use(R.P_.cabz); gl.uniformMatrix4fv(u.uCV, false, S.CV); for (const k of [...S.inside, ...S.out, ...S.thin]) R.send(k); gl.depthRange(0, .01); gl.colorMask(false, false, false, false); for (const k of [...S.inside, ...S.out]) { if (k === m.wiper) continue; gl.uniform1f(u.uS, k.s); gl.disable(gl.CULL_FACE); R.drawI(k); } gl.enable(gl.CULL_FACE); gl.colorMask(true, true, true, true); gl.depthRange(0, 1); };
  A.draw = S => { const T = R.T, FB = R.FB, W = R.W, H = R.H, q = S.u;
    // a soft copy of the world for the wet glass: one small blur
    { const u = R.use(R.P_.down); let src = T.j, w = W, h = H; for (let i = 0; i < 3; i++) { const t = T.bl[i]; gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.viewport(0, 0, t.w, t.h); R.bind(u.uT, 0, src); gl.uniform4f(u.uP, 1 / w, 1 / h, 0, 0); R.quad(); src = t.t; w = t.w; h = t.h; } }
    { gl.bindFramebuffer(gl.FRAMEBUFFER, FB.g); gl.viewport(0, 0, W, H); const u = R.use(R.P_.glass); R.bind(u.uT, 0, T.j); R.bind(u.uB, 1, T.bl[2].t); R.bind(u.uDr, 2, T.dr); R.bind(u.uNz, 3, T.nz); gl.uniformMatrix4fv(u.uCI, false, S.CI); gl.uniform3fv(u.uEye, q.eye); gl.uniform4fv(u.uWi, q.wi); gl.uniform4fv(u.uFz, q.fz); gl.uniform4fv(u.uSn, q.sn); R.quad(); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, FB.ms || FB.c); R.bind(null, 1, null); R.bind(null, 0, null); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.clearColor(0, 0, 0, 0); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT); gl.clearColor(0, 0, 0, 1);
    { const u = R.use(R.P_.cab); R.bind(u.uCl, 0, T.cl); R.bind(u.uSn, 1, T.sn); R.bind(u.uNz, 2, T.nz); gl.uniformMatrix4fv(u.uCV, false, S.CV); for (const k of ['uEye', 'uFr', 'uFrD', 'uSk', 'uUp', 'uDs', 'uRs']) if (u[k]) gl.uniform3fv(u[k], q[k.slice(1).toLowerCase()] || q[k]); gl.uniform4fv(u.uLp, q.lp); gl.uniform4fv(u.uLq, q.lq); gl.uniform1f(u.uAl, 1);
      for (const [l, out] of [[S.inside, 0], [S.out, 1]]) { gl.uniform1f(u.uOut, out); for (const k of l) { gl.uniform1f(u.uS, k.s); if (k.flip) gl.cullFace(gl.FRONT); R.drawI(k); if (k.flip) gl.cullFace(gl.BACK); } }
      { const v = R.use(R.P_.dial); R.bind(v.uDi, 0, tD); R.bind(v.uNz, 1, T.nz); R.bind(v.uMi, 2, T.mv || T.no); R.bind(v.uNv, 3, tN); gl.uniform1f(v.uBu, q.wi[3]); gl.uniform2f(v.uMo, A.mx, S.port ? 0 : 1); gl.uniformMatrix4fv(v.uCV, false, S.CV); gl.uniform4fv(v.uDl, q.dl); gl.uniform4fv(v.uDm, q.dm); gl.uniform3fv(v.uDs, q.ds); gl.uniform3fv(v.uRs, q.rs); gl.uniform3fv(v.uSk, q.sk); gl.uniform3fv(v.uRed, q.red); gl.disable(gl.CULL_FACE); gl.bindVertexArray(flat.vao); gl.drawElements(gl.TRIANGLES, flat.n, gl.UNSIGNED_SHORT, 0); gl.enable(gl.CULL_FACE); }
      { const u = R.use(R.P_.cab); gl.uniform1f(u.uOut, 0); gl.uniform1f(u.uAl, q.al); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); for (const k of S.thin) { gl.uniform1f(u.uS, k.s); R.drawI(k); } gl.disable(gl.BLEND); } }
    R.resolve(false); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.bindFramebuffer(gl.FRAMEBUFFER, FB.g); gl.viewport(0, 0, W, H); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); { const u = R.use(R.P_.lay); R.bind(u.uT, 0, T.c); R.quad(); } gl.disable(gl.BLEND); return T.g; };
  return A;
})();
