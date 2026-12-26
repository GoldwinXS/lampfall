'use strict';
// WebGL 2, by hand. The order of a picture: textures of tyre marks, headlight shadows, the world, the lit air at half size,
// flakes and puffs, the windscreen, the cabin, glow, last pass.
const R = (() => {
  let gl, cv, W = 0, H = 0, AW = 0, AH = 0, maxS = 0, hf = false, aniso = null;
  const P = {}, T = {}, FB = {}, B = {};
  const Q = { scale: 1, air: .5, ms: 4, flakes: 1, sh: true };

  // the shared block of numbers
  const O = {}; let size4 = 0;
  for (const [t, n, k] of FIELDS) { const len = (t === 'mat4' ? 16 : 4) * (k || 1); O[n] = size4; size4 += len; }
  const U = new Float32Array(size4), set = (n, v, at = 0) => U.set(v, O[n] + at);

  const prog = (vs, fs, name) => { const p = gl.createProgram(), sh = []; for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); sh.push(x); } gl.linkProgram(p); return { p, name, u: {}, sh }; };
  const check = o => { if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) throw new Error(o.name + ': ' + gl.getProgramInfoLog(o.p) + '\n' + o.sh.map(x => gl.getShaderInfoLog(x)).join('\n')); const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(o.p, i); o.u[a.name.replace('[0]', '')] = gl.getUniformLocation(o.p, a.name); } const b = gl.getUniformBlockIndex(o.p, 'F'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(o.p, b, 0); };
  let cur = null; const use = o => { if (cur !== o) { gl.useProgram(o.p); cur = o; } return o.u; };
  const bind = (loc, unit, t, kind) => { if (loc === undefined) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind || gl.TEXTURE_2D, t); if (loc) gl.uniform1i(loc, unit); };

  function tex(w, h, o = {}) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    if (o.depth) gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    else if (o.canvas) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, o.canvas);
    else if (o.hdr) gl.texImage2D(gl.TEXTURE_2D, 0, hf ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, hf ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, o.data || null);
    const f = o.near ? gl.NEAREST : gl.LINEAR, wr = o.rep ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, o.repS ? gl.REPEAT : wr); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
    if (o.cmp) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
    if (o.mip && !o.later) mips(t, o.an); return t;
  }
  const mips = (t, an) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); if (an && aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, an); };
  const fbo = (c, d) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (c) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0); if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0); return f; };
  const quad = () => { gl.bindVertexArray(B.none); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  // --- textures made in code
  function noiseTextures() {
    const N = 256, a = new Uint8Array(N * N * 4);
    const per = (x, y, f, sd) => { const i = floor(x * f), j = floor(y * f); let u = x * f - i, v = y * f - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const g = (p, q) => hash2((p % f + f) % f + sd * 57, (q % f + f) % f + sd * 131); return mix(mix(g(i, j), g(i + 1, j), u), mix(g(i, j + 1), g(i + 1, j + 1), u), v); };
    const pf = (x, y, f, o, sd) => { let s = 0, n = 0, k = .5; for (let i = 0; i < o; i++) { s += k * per(x, y, f, sd + i); n += k; k *= .55; f *= 2; } return s / n; }, c = v => cl((v - .5) * 1.9 + .5) * 255, r = rngOf(8);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = (j * N + i) * 4, x = i / N, y = j / N; a[q] = c(pf(x, y, 4, 6, 1)); a[q + 1] = c(pf(x, y, 8, 5, 11)); a[q + 2] = c(pf(x, y, 16, 4, 23)); a[q + 3] = r() * 255; }
    T.nz = tex(N, N, { data: a, rep: 1, mip: 1 });
    const V = 32, b = new Uint8Array(V * V * V), p3 = (x, y, z, f, sd) => { const i = floor(x * f), j = floor(y * f), k = floor(z * f); let u = x * f - i, v = y * f - j, w = z * f - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); const m = q => ((q % f) + f) % f, g = (p, q, s) => hash2(m(p) + m(s) * 71 + sd * 13, m(q) + sd * 29); return mix(mix(mix(g(i, j, k), g(i + 1, j, k), u), mix(g(i, j + 1, k), g(i + 1, j + 1, k), u), v), mix(mix(g(i, j, k + 1), g(i + 1, j, k + 1), u), mix(g(i, j + 1, k + 1), g(i + 1, j + 1, k + 1), u), v), w); };
    for (let k = 0; k < V; k++) for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { const x = i / V, y = j / V, z = k / V; b[(k * V + j) * V + i] = cl((p3(x, y, z, 4, 1) * .55 + p3(x, y, z, 8, 2) * .3 + p3(x, y, z, 16, 3) * .15 - .5) * 1.7 + .5) * 255; }
    T.n3 = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, T.n3); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, V, V, V, 0, gl.RED, gl.UNSIGNED_BYTE, b); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.REPEAT); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }
  function bakeTextures(small) {
    const vs = FULL.replace('DEPTH', '0.');
    for (const k in BAKE) { const [n0, body, st] = BAKE[k], n = small ? n0 >> 1 : n0, p = prog(vs, bakeFS(body, st), 'bake ' + k); check(p); T[k] = tex(n, n, { rep: 1, mip: 1, later: 1 }); const f = fbo(T[k]); gl.viewport(0, 0, n, n); gl.disable(gl.DEPTH_TEST); const u = use(p); gl.uniform1f(u.uN, n); quad(); gl.deleteFramebuffer(f); gl.bindFramebuffer(gl.FRAMEBUFFER, null); mips(T[k], 8); gl.deleteProgram(p.p); cur = null; }
  }

  // --- meshes
  const attr = (loc, n, type, norm, stride, off, div) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, type, norm, stride, off); gl.vertexAttribDivisor(loc, div || 0); };
  const buf = (data, kind, how) => { const b = gl.createBuffer(); gl.bindBuffer(kind || gl.ARRAY_BUFFER, b); gl.bufferData(kind || gl.ARRAY_BUFFER, data, how || gl.STATIC_DRAW); return b; };
  const instanced = m => { m.ib = gl.createBuffer(); m.cap = 0; m.d = new Float32Array(0); m.c = 0; gl.bindVertexArray(null); return m; };
  // baked solids: place and material, normal and shade, colour. 16 bytes a point
  function solid(vb, ib, s) { const m = { s, n: ib.length, big: ib.BYTES_PER_ELEMENT > 2, vao: gl.createVertexArray() }; gl.bindVertexArray(m.vao); buf(vb); attr(0, 4, gl.SHORT, true, 16, 0); attr(1, 4, gl.BYTE, true, 16, 8); attr(2, 4, gl.UNSIGNED_BYTE, true, 16, 12); buf(ib, gl.ELEMENT_ARRAY_BUFFER); return instanced(m); }
  // V: rows of [x,y,z, nx,ny,nz, shade, r,g,b (0..255), material]
  function pack(V, I) { let s = .001; for (const v of V) s = max(s, abs(v[0]), abs(v[1]), abs(v[2])); const b = new ArrayBuffer(V.length * 16), d = new DataView(b); V.forEach((v, i) => { const p = i * 16; for (let a = 0; a < 3; a++) d.setInt16(p + a * 2, round(v[a] / s * 32767), true); d.setInt16(p + 6, v[10] || 0, true); const l = hypot(v[3], v[4], v[5]) || 1; for (let a = 0; a < 3; a++) d.setInt8(p + 8 + a, round(v[3 + a] / l * 127)); d.setInt8(p + 11, round(cl(v[6]) * 127)); for (let a = 0; a < 3; a++) d.setUint8(p + 12 + a, round(cl(v[7 + a], 0, 255))); d.setUint8(p + 15, 255); }); return solid(b, V.length > 65535 ? Uint32Array.from(I) : Uint16Array.from(I), s); }
  function unpack(o) { const f = t => { const q = atob(t), a = new Uint8Array(q.length); for (let i = 0; i < q.length; i++) a[i] = q.charCodeAt(i); return a.buffer; }; return solid(f(o.v), new Uint16Array(f(o.i)), o.s); }
  // leaves: V rows of [x,y,z, nx,ny,nz, shade, u,v, sway, foliage(1) or bark(0)]
  function leaf(V, I) { const f = new ArrayBuffer(V.length * 32), F = new Float32Array(f), N = new Int8Array(f); V.forEach((v, i) => { const p = i * 8; F[p] = v[0]; F[p + 1] = v[1]; F[p + 2] = v[2]; const l = hypot(v[3], v[4], v[5]) || 1; for (let a = 0; a < 3; a++) N[i * 32 + 12 + a] = round(v[3 + a] / l * 127); N[i * 32 + 15] = round(cl(v[6]) * 127); F[p + 4] = v[7]; F[p + 5] = v[8]; F[p + 6] = v[9]; F[p + 7] = v[10]; }); const ib = V.length > 65535 ? Uint32Array.from(I) : Uint16Array.from(I), m = { n: ib.length, big: ib.BYTES_PER_ELEMENT > 2, vao: gl.createVertexArray() }; gl.bindVertexArray(m.vao); buf(f); attr(0, 3, gl.FLOAT, false, 32, 0); attr(1, 4, gl.BYTE, true, 32, 12); attr(2, 4, gl.FLOAT, false, 32, 16); buf(ib, gl.ELEMENT_ARRAY_BUFFER); return instanced(m); }
  // land: 12 floats a point: x,y,z, normal and shade packed, s,u,e,cos sign, ice,bare,deep,sin heading
  function land(V, I) { const m = { n: I.length, big: I.BYTES_PER_ELEMENT > 2, vao: gl.createVertexArray() }; gl.bindVertexArray(m.vao); m.b = [buf(V), buf(I, gl.ELEMENT_ARRAY_BUFFER)]; attr(0, 3, gl.FLOAT, false, 48, 0); attr(1, 4, gl.BYTE, true, 48, 12); attr(2, 4, gl.FLOAT, false, 48, 16); attr(3, 4, gl.FLOAT, false, 48, 32); gl.bindVertexArray(null); return m; }
  const free = m => { if (m.b) m.b.forEach(b => gl.deleteBuffer(b)); gl.deleteVertexArray(m.vao); };

  // instances: rows of a 3x4 placing matrix, then four free numbers
  const INST = 16;
  function put(m, M, a = 0, b = 0, c = 0, d = 0) { if ((m.c + 1) * INST > m.d.length) { const n = new Float32Array(max(INST * 8, m.d.length * 2)); n.set(m.d); m.d = n; } const o = m.c++ * INST, D = m.d; D[o] = M[0]; D[o + 1] = M[4]; D[o + 2] = M[8]; D[o + 3] = M[12]; D[o + 4] = M[1]; D[o + 5] = M[5]; D[o + 6] = M[9]; D[o + 7] = M[13]; D[o + 8] = M[2]; D[o + 9] = M[6]; D[o + 10] = M[10]; D[o + 11] = M[14]; D[o + 12] = a; D[o + 13] = b; D[o + 14] = c; D[o + 15] = d; }
  function send(m) { gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.ib); const n = m.c * INST * 4; if (n > m.cap) { m.cap = max(n, m.cap * 2); gl.bufferData(gl.ARRAY_BUFFER, m.cap, gl.DYNAMIC_DRAW); for (let i = 0; i < 4; i++) attr(4 + i, 4, gl.FLOAT, false, 64, i * 16, 1); } gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.d, 0, m.c * INST); }
  const drawI = (m, n = m.c) => { gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.n, m.big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0, n); };
  const stream = (n, k) => { const o = { vao: gl.createVertexArray(), d: new Float32Array(n * k * 4), k, max: n }; gl.bindVertexArray(o.vao); o.b = buf(o.d.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); for (let i = 0; i < k; i++) attr(i, 4, gl.FLOAT, false, k * 16, i * 16, 1); return o; };
  const drawStream = (o, n) => { n = min(n, o.max); if (!n) return; gl.bindVertexArray(o.vao); gl.bindBuffer(gl.ARRAY_BUFFER, o.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, o.d, 0, n * o.k * 4); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); };

  function init(c, small) {
    cv = c; gl = c.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) return false;
    hf = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); gl.getExtension('OES_texture_float_linear'); aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    { const s = hf ? gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) : null; maxS = s && s.length ? s[0] : 0; }
    for (const k in SH) P[k] = prog(SH[k][0], SH[k][1], k); for (const k in P) check(P[k]);
    B.f = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, B.f); gl.bufferData(gl.UNIFORM_BUFFER, U.byteLength, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, B.f); B.none = gl.createVertexArray();
    noiseTextures(); bakeTextures(small);
    T.sh = tex(1024, 1024, { depth: 1, cmp: 1 }); FB.sh = fbo(null, T.sh); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    T.rw = tex(512, 2, {}); T.tr = tex(2048, 256, { repS: 1 }); FB.tr = fbo(T.tr); wipe();
    { const N = 46000, a = new Float32Array(N * 4), r = rngOf(3); for (let i = 0; i < a.length; i++) a[i] = r(); B.fl = gl.createVertexArray(); B.flN = N; gl.bindVertexArray(B.fl); buf(a); attr(0, 4, gl.FLOAT, false, 16, 0, 1); }
    B.puff = stream(900, 2); T.mi = tex(384, 108, { hdr: 1 }); T.md = tex(384, 108, { depth: 1, near: 1 }); FB.mi = fbo(T.mi, T.md); T.m2 = tex(384, 108, { hdr: 1 }); FB.m2 = fbo(T.m2); T.no = tex(2, 2, {});
    { const n = 128 * 6, o = B.mark = { vao: gl.createVertexArray(), d: new Float32Array(n * 4), max: n }; gl.bindVertexArray(o.vao); o.b = buf(o.d.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); attr(0, 4, gl.FLOAT, false, 16, 0); gl.bindVertexArray(null); }
    return true;
  }
  function size(w, h, q) {
    Object.assign(Q, q || {}); w = max(2, round(w * Q.scale)); h = max(2, round(h * Q.scale)); const tag = [w, h, Q.ms, Q.air].join(); if (Q.done === tag) return; Q.done = tag; W = w; H = h; cv.width = W; cv.height = H; AW = max(2, round(W * Q.air)); AH = max(2, round(H * Q.air));
    for (const k of ['c', 'd', 'a', 'a2', 'j', 'g']) if (T[k]) gl.deleteTexture(T[k]); for (const k of ['c', 'a', 'a2', 'j', 'g', 'ms']) if (FB[k]) gl.deleteFramebuffer(FB[k]); for (const k of ['rc', 'rd']) if (B[k]) { gl.deleteRenderbuffer(B[k]); B[k] = null; } if (T.bl) T.bl.forEach(t => { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); });
    T.c = tex(W, H, { hdr: 1 }); T.d = tex(W, H, { depth: 1, near: 1 }); FB.c = fbo(T.c, T.d); FB.ms = null; const ms = min(Q.ms, maxS);
    if (ms > 1) { FB.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, FB.ms); B.rc = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, B.rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, gl.RGBA16F, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, B.rc); B.rd = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, B.rd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, gl.DEPTH_COMPONENT24, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, B.rd); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) FB.ms = null; }
    T.a = tex(AW, AH, { hdr: 1 }); FB.a = fbo(T.a); T.a2 = tex(AW, AH, { hdr: 1 }); FB.a2 = fbo(T.a2); T.j = tex(W, H, { hdr: 1 }); FB.j = fbo(T.j, T.d); T.g = tex(W, H, { hdr: 1 }); FB.g = fbo(T.g);
    T.bl = []; let bw = W, bh = H; for (let i = 0; i < 6; i++) { bw = max(2, bw >> 1); bh = max(2, bh >> 1); const t = tex(bw, bh, { hdr: 1 }); T.bl.push({ t, f: fbo(t), w: bw, h: bh }); }
  }

  // --- tyre marks: a strip of road 164 m long that rolls along with the car. list: [s0,u0,s1,u1,half width]
  const TL = 164;
  function marks(list, n, s) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, FB.tr); gl.viewport(0, 0, 2048, 256); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.SCISSOR_TEST); gl.clearColor(0, 0, .5, 1); const a = floor(((s + 72) % TL) / TL * 2048); for (const [x, w] of a + 240 > 2048 ? [[a, 2048 - a], [0, a + 240 - 2048]] : [[a, 240]]) { gl.scissor(x, 0, w, 256); gl.clear(gl.COLOR_BUFFER_BIT); } gl.disable(gl.SCISSOR_TEST); if (!n) return;
    const o = B.mark, D = o.d; let c = 0; for (let i = 0; i < n && c + 12 <= o.max; i++) { const [s0, u0, s1, u1, hw] = list[i], ds = s1 - s0, du = u1 - u0, l = hypot(ds, du) || 1, nx = -du / l * hw, ny = ds / l * hw, base = floor(s0 / TL) * TL; for (const sh of [0, TL]) { const f = (p, q, e, g) => { D[c * 4] = (p - base - sh) / TL; D[c * 4 + 1] = q / 14 + .5; D[c * 4 + 2] = e; D[c * 4 + 3] = g; c++; }; if (sh && max(s0, s1) - base < TL) continue; f(s0 + nx, u0 + ny, 1, s0); f(s0 - nx, u0 - ny, -1, s0); f(s1 + nx, u1 + ny, 1, s1); f(s1 + nx, u1 + ny, 1, s1); f(s0 - nx, u0 - ny, -1, s0); f(s1 - nx, u1 - ny, -1, s1); } }
    use(P.mark); gl.bindVertexArray(o.vao); gl.bindBuffer(gl.ARRAY_BUFFER, o.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, c * 4); gl.drawArrays(gl.TRIANGLES, 0, c);
  }
  const wipe = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, FB.tr); gl.clearColor(0, 0, .5, 1); gl.clear(gl.COLOR_BUFFER_BIT); };

  const resolve = depth => { if (!FB.ms) return; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, FB.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, FB.c); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); if (depth) gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); };

  // how the snow lies, lane by lane: see snow.js
  const lanes = b => { gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, T.rw); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 512, 2, gl.RGBA, gl.UNSIGNED_BYTE, b); };
  // the mirror: the same world the other way, small and simple. Call after filling S for that view, before filling it for the main one
  function mirror(S) {
    gl.bindBuffer(gl.UNIFORM_BUFFER, B.f); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, U); cur = null; const solids = S.solids.filter(m => m.c > 0), leaves = S.leaves.filter(m => m.c > 0); for (const m of solids) send(m); for (const m of leaves) send(m);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.clearColor(0, 0, 0, 1); for (let i = 0; i < 8; i++) bind(null, i, null); gl.bindFramebuffer(gl.FRAMEBUFFER, FB.mi); gl.viewport(0, 0, 384, 108); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT); const common = u => { bind(u.uSh, 0, T.sh); bind(u.uNz, 1, T.nz); bind(u.uSn, 2, T.sn); bind(u.uCl, 3, T.cl); bind(u.uRd, 4, T.rd); bind(u.uRk, 5, T.rk); bind(u.uTr, 6, T.tr); bind(u.uAt, 7, T.at); bind(u.uSg, 8, T.sg); bind(u.uRw, 9, T.rw); };
    { const u = use(P.solid); common(u); for (const m of solids) { gl.uniform1f(u.uS, m.s); if (m.two) gl.disable(gl.CULL_FACE); drawI(m); if (m.two) gl.enable(gl.CULL_FACE); } }
    { const u = use(P.leaf); common(u); gl.uniform1f(u.uCov, 0); gl.disable(gl.CULL_FACE); for (const m of leaves) drawI(m); gl.enable(gl.CULL_FACE); }
    { const u = use(P.land); common(u); for (const m of S.lands) { gl.uniform3f(u.uOff, 0, 0, 0); gl.uniform1f(u.uFar, m.far ? 1 : 0); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, m.big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0); } }
    { gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.disable(gl.CULL_FACE); common(use(P.sky)); quad(); gl.depthMask(true); gl.depthFunc(gl.LESS); }
    gl.disable(gl.DEPTH_TEST); { gl.bindFramebuffer(gl.FRAMEBUFFER, FB.m2); const u = use(P.haze); bind(u.uT, 0, T.mi); bind(u.uD, 1, T.md); bind(u.uA, 2, T.no); quad(); }
    if (S.nPuff) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, FB.m2); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, FB.mi); gl.blitFramebuffer(0, 0, 384, 108, 0, 0, 384, 108, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, FB.mi); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); bind(null, 0, null); bind(null, 1, null); const u = use(P.puff); bind(u.uNz, 1, T.nz); gl.activeTexture(gl.TEXTURE0); drawStream(B.puff, S.nPuff); gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST); T.mv = T.mi; } else T.mv = T.m2;
    for (let i = 0; i < 8; i++) bind(null, i, null);
  }

  // S: what to draw. solids, leaves, lands, flake settings, puffs, cab
  function frame(S) {
    gl.bindBuffer(gl.UNIFORM_BUFFER, B.f); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, U); cur = null;
    const solids = S.solids.filter(m => m.c > 0), leaves = S.leaves.filter(m => m.c > 0); for (const m of solids) send(m); for (const m of leaves) send(m);
    gl.disable(gl.BLEND); if (S.marks) marks(S.marks, S.nMarks, S.s);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.clearColor(0, 0, 0, 1);
    if (U[O.hR + 3] > .5) { gl.bindFramebuffer(gl.FRAMEBUFFER, FB.sh); gl.viewport(0, 0, 1024, 1024); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); { const u = use(P.solidSh); for (const m of solids) if (!m.noSh) { gl.uniform1f(u.uS, m.s); drawI(m); } } { const u = use(P.leafSh); bind(u.uAt, 0, T.at); for (const m of leaves) if (!m.noSh) drawI(m); } gl.disable(gl.POLYGON_OFFSET_FILL); gl.enable(gl.CULL_FACE); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, FB.ms || FB.c); gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    if (S.cab) Cab.mask(S.cab);
    const common = u => { bind(u.uSh, 0, T.sh); bind(u.uNz, 1, T.nz); bind(u.uSn, 2, T.sn); bind(u.uCl, 3, T.cl); bind(u.uRd, 4, T.rd); bind(u.uRk, 5, T.rk); bind(u.uTr, 6, T.tr); bind(u.uAt, 7, T.at); bind(u.uSg, 8, T.sg); bind(u.uRw, 9, T.rw); };
    { const u = use(P.solid); common(u); for (const m of solids) { gl.uniform1f(u.uS, m.s); if (m.two) gl.disable(gl.CULL_FACE); drawI(m); if (m.two) gl.enable(gl.CULL_FACE); } }
    { const u = use(P.leaf); common(u); gl.uniform1f(u.uCov, FB.ms ? 1 : 0); gl.disable(gl.CULL_FACE); if (FB.ms) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); for (const m of leaves) drawI(m); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.enable(gl.CULL_FACE); }
    { const u = use(P.land); common(u); for (const m of S.lands) { gl.uniform3f(u.uOff, 0, 0, 0); gl.uniform1f(u.uFar, m.far ? 1 : 0); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, m.big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0); } }
    { gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.disable(gl.CULL_FACE); common(use(P.sky)); quad(); gl.depthMask(true); gl.depthFunc(gl.LESS); }
    resolve(true);
    // the air
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    { gl.bindFramebuffer(gl.FRAMEBUFFER, FB.a); gl.viewport(0, 0, AW, AH); const u = use(P.air); bind(u.uD, 0, T.d); bind(u.uNz, 1, T.nz); bind(u.uN3, 2, T.n3, gl.TEXTURE_3D); quad(); }
    { gl.bindFramebuffer(gl.FRAMEBUFFER, FB.a2); const u = use(P.soft); bind(u.uA, 0, T.a); bind(u.uD, 1, T.d); quad(); }
    { gl.bindFramebuffer(gl.FRAMEBUFFER, FB.g); gl.viewport(0, 0, W, H); const u = use(P.haze); bind(u.uT, 0, T.c); bind(u.uD, 1, T.d); bind(u.uA, 2, T.a2); quad(); }
    // flakes and puffs go over it, hidden by whatever stands in front
    gl.bindFramebuffer(gl.FRAMEBUFFER, FB.j); gl.disable(gl.BLEND); copy(T.g); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); bind(null, 1, null); bind(null, 0, null);
    if (S.nPuff) { const u = use(P.puff); bind(u.uNz, 1, T.nz); gl.activeTexture(gl.TEXTURE0); drawStream(B.puff, S.nPuff); }
    if (S.flake) { const u = use(P.flake), k = S.flake; gl.uniform4fv(u.uBox, k.box); gl.uniform3fv(u.uVel, k.vel); gl.uniform1f(u.uShut, k.shut); gl.uniform1f(u.uSize, k.size); gl.uniformMatrix4fv(u.uCar, false, k.car); gl.uniform4fv(u.uCab, k.cab); gl.bindVertexArray(B.fl); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, round(B.flN * Q.flakes * k.n)); }
    gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
    let out = T.j; if (S.cab) out = Cab.draw(S.cab);
    // glow
    let src = out, sw = W, shh = H; { const u = use(P.down); T.bl.forEach((t, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.viewport(0, 0, t.w, t.h); bind(u.uT, 0, src); gl.uniform4f(u.uP, 1 / sw, 1 / shh, i ? 0 : 1, 0); quad(); src = t.t; sw = t.w; shh = t.h; }); }
    { const u = use(P.up); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = T.bl.length - 1; i > 0; i--) { const t = T.bl[i], d = T.bl[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, d.f); gl.viewport(0, 0, d.w, d.h); bind(u.uT, 0, t.t); gl.uniform4f(u.uP, .5 / t.w, .5 / t.h, .85, 0); quad(); } gl.disable(gl.BLEND); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); { const u = use(P.post); bind(u.uT, 0, out); bind(u.uB, 1, T.bl[0].t); bind(u.uNz, 2, T.nz); gl.uniform4fv(u.uFx, S.fx); quad(); }
  }
  const copy = t => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, FB.g); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, FB.j); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, FB.j); };

  return { P_: P, init, size, frame, set, U, O, Q, T, FB, B, pack, unpack, leaf, land, free, put, wipe, tex, mips, use, bind, prog, check, quad, send, drawI, resolve, mirror, lanes, get gl() { return gl; }, get W() { return W; }, get H() { return H; } };
})();
