'use strict';
// Maths, noise, matrices. World: metres, y up, the fall line runs towards -z. Heading 0 faces -z, positive turns right.
const { sin, cos, tan, abs, min, max, sqrt, floor, ceil, hypot, atan2, exp, pow, PI, sign, round, random } = Math;
const TAU = PI * 2;
const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const mix = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const damp = (a, b, k, dt) => b + (a - b) * exp(-k * dt); // framerate-proof easing
const wrapA = a => { a = (a + PI) % TAU; return a < 0 ? a + PI : a - PI; };
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(v => pow(v / 255, 2.2)); // sRGB to linear
const rngOf = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash2 = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const noise = (x, y) => { // the same corners as hash2, worked out together, because the whole mountain is made of this
  const i = floor(x), j = floor(y); let u = x - i, v = y - j; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); const a = Math.imul(i, 374761393), b = Math.imul(j, 668265263), a1 = a + 374761393 | 0, b1 = b + 668265263 | 0; let p = a + b | 0, q = a1 + b | 0, r = a + b1 | 0, s = a1 + b1 | 0;
  p = Math.imul(p ^ p >>> 13, 1274126177); q = Math.imul(q ^ q >>> 13, 1274126177); r = Math.imul(r ^ r >>> 13, 1274126177); s = Math.imul(s ^ s >>> 13, 1274126177); p = (p ^ p >>> 16) >>> 0; q = (q ^ q >>> 16) >>> 0; r = (r ^ r >>> 16) >>> 0; s = (s ^ s >>> 16) >>> 0; const t = p + (q - p) * u; return (t + (r + (s - r) * u - t) * v) / 4294967296; };
const fbm = (x, y, o = 4) => { let a = .5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); n += a; a *= .5; const t = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6 + 7.3; x = t + 3.1; } return s / n; };
const ridge = (x, y, o = 5) => { let a = .5, s = 0, n = 0, w = 1; for (let i = 0; i < o; i++) { let r = 1 - abs(noise(x, y) * 2 - 1); r *= r; s += a * r * w; n += a; w = cl(r * 1.6); a *= .5; const t = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6 + 5.7; x = t + 1.9; } return s / n; };

const M4 = {
  persp(fy, as, n, f) { const t = 1 / tan(fy / 2), o = new Float32Array(16); o[0] = t / as; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; },
  look(e, c, u) { let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2], l = 1 / hypot(zx, zy, zz); zx *= l; zy *= l; zz *= l; let xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx; l = 1 / hypot(xx, xy, xz); xx *= l; xy *= l; xz *= l; const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx; return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]); },
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  inv(m) { const o = new Float32Array(16), [a, b, c, d, e, f, g, h, i, j, k, l, p, q, r, s] = m; const A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f, E = b * h - d * f, F = c * h - d * g, G = i * q - j * p, H = i * r - k * p, I = i * s - l * p, J = j * r - k * q, K = j * s - l * q, L = k * s - l * r; const t = 1 / (A * L - B * K + C * J + D * I - E * H + F * G); o[0] = (f * L - g * K + h * J) * t; o[1] = (c * K - b * L - d * J) * t; o[2] = (q * F - r * E + s * D) * t; o[3] = (k * E - j * F - l * D) * t; o[4] = (g * I - e * L - h * H) * t; o[5] = (a * L - c * I + d * H) * t; o[6] = (r * C - p * F - s * B) * t; o[7] = (i * F - k * C + l * B) * t; o[8] = (e * K - f * I + h * G) * t; o[9] = (b * I - a * K - d * G) * t; o[10] = (p * E - q * C + s * A) * t; o[11] = (j * C - i * E - l * A) * t; o[12] = (f * H - e * J - g * G) * t; o[13] = (a * J - b * H + c * G) * t; o[14] = (q * B - p * D - r * A) * t; o[15] = (i * D - j * B + k * A) * t; return o; },
  // place a model: position, yaw (heading), pitch (nose up), roll, scale
  pose(x, y, z, h = 0, p = 0, r = 0, s = 1) { const ch = cos(h), sh = sin(h), cp = cos(p), sp = sin(p), cr = cos(r), sr = sin(r); const R = [ch, 0, sh], F = [sh * cp, sp, -ch * cp], U = [-sh * sp, cp, ch * sp]; const X = [0, 1, 2].map(i => R[i] * cr - U[i] * sr), Y = [0, 1, 2].map(i => U[i] * cr + R[i] * sr); return new Float32Array([X[0] * s, X[1] * s, X[2] * s, 0, Y[0] * s, Y[1] * s, Y[2] * s, 0, -F[0] * s, -F[1] * s, -F[2] * s, 0, x, y, z, 1]); },
  pt(m, x, y, z) { return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; }
};
