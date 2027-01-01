/* 책 페이지에 펜으로 한 표시 찾기: 파랑·빨강 세로줄(범위)과 밑줄(꼭 넣을 곳). 휘어진 글줄을 펴고, 줄마다 표시가 있는지 본다. 폰 안에서만 계산한다. */
(function (root) {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  function find(src, opt = {}) {
    const W = src.width, H = src.height, N = W * H, d = src.data; // src: ImageData
    // 1) 종이 밝기로 고르게: 조명과 그림자를 지운다
    const G = Math.max(24, Math.round(W / 36)), gw = Math.ceil(W / G), gh = Math.ceil(H / G), bg = [0, 1, 2].map(() => new Float32Array(gw * gh)), paper = new Uint8Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      const a = []; for (let y = gy * G; y < Math.min(H, gy * G + G); y += 3) for (let x = gx * G; x < Math.min(W, gx * G + G); x += 3) { const i = (y * W + x) * 4; a.push([d[i] + d[i + 1] + d[i + 2], i]); }
      a.sort((p, q) => q[0] - p[0]); const t = a.slice(Math.floor(a.length * .08), Math.max(1, Math.floor(a.length * .4)) + 1), k = gy * gw + gx; for (let c = 0; c < 3; c++) bg[c][k] = t.reduce((s, v) => s + d[v[1] + c], 0) / t.length || 1;
    }
    const lum = k => bg[0][k] * .3 + bg[1][k] * .59 + bg[2][k] * .11, ls = Array.from({ length: gw * gh }, (_, k) => lum(k)).sort((p, q) => p - q), hi = ls[Math.floor(ls.length * .85)];
    // 종이의 색(보통 살짝 노랗다)을 기준으로, 나무 책상과 손가락은 뺀다
    const med = c => { const a = []; for (let k = 0; k < gw * gh; k++) if (lum(k) > hi * .8) a.push(bg[c][k] / lum(k)); a.sort((p, q) => p - q); return a[a.length >> 1] || 1; }, pc = [med(0), med(1), med(2)];
    for (let k = 0; k < gw * gh; k++) { const l = lum(k); paper[k] = l > hi * .5 && Math.abs(bg[0][k] / l - pc[0]) < .11 && Math.abs(bg[2][k] / l - pc[2]) < .2 ? 1 : 0; }
    const ink = new Float32Array(N), col = new Uint8Array(N), sat = new Float32Array(N); // ink: 글자 진하기 0~1, col: 1 파랑 2 빨강
    for (let y = 0; y < H; y++) { const fy = clamp(y / G - .5, 0, gh - 1.001), iy = fy | 0, ty = fy - iy; for (let x = 0; x < W; x++) {
      const fx = clamp(x / G - .5, 0, gw - 1.001), ix = fx | 0, tx = fx - ix, k = iy * gw + ix, i = y * W + x; if (!paper[clamp(y / G | 0, 0, gh - 1) * gw + clamp(x / G | 0, 0, gw - 1)]) continue;
      const B = c => (bg[c][k] * (1 - tx) + bg[c][k + 1] * tx) * (1 - ty) + (bg[c][k + gw] * (1 - tx) + bg[c][k + gw + 1] * tx) * ty, r = d[i * 4] / B(0), g = d[i * 4 + 1] / B(1), b = d[i * 4 + 2] / B(2), l = r * .3 + g * .59 + b * .11;
      sat[i] = Math.abs(b - r); ink[i] = clamp(1 - l, 0, 1); const sh = 1 - l; if (sh > .035) { if (b - r > .055 && b - r > sh * .36 && b >= g - .02) col[i] = 1; else if (r - (g + b) / 2 > .06 && r - g > sh * .36) col[i] = 2; }
    } }
    // 2) 글줄 펴기: 세로 띠마다 글줄 무늬가 얼마나 밀렸는지 이어서 잰다
    const SW = Math.round(W / 22), ns = Math.floor(W / SW), prof = Array.from({ length: ns }, (_, s) => { const p = new Float32Array(H); for (let y = 0; y < H; y++) { let t = 0; for (let x = s * SW; x < s * SW + SW; x++) { const i = y * W + x; if (!col[i] && ink[i] > .28) t += ink[i]; } p[y] = t; } const o = new Float32Array(H); for (let y = 2; y < H - 2; y++) o[y] = (p[y - 2] + p[y - 1] * 2 + p[y] * 3 + p[y + 1] * 2 + p[y + 2]) / 9; return o; });
    const amt = prof.map(p => p.reduce((a, b) => a + b, 0)), am = Math.max(...amt); let c0 = Math.round(ns / 2); for (let s = 0; s < ns; s++) if (amt[s] > am * .55 && Math.abs(s - ns / 2) < Math.abs(c0 - ns / 2) || amt[c0] < am * .5) c0 = s;
    const ZN = Math.max(4, Math.round(H / (W / 9))), zh = H / ZN, D = Array.from({ length: ns }, () => new Float32Array(ZN + 1)), R = Math.round(SW * .24);
    for (const dir of [1, -1]) for (let s = c0 + dir; s >= 0 && s < ns; s += dir) {
      const P = prof[s - dir], Q = prof[s], raw = [], pD = D[s - dir], back = s - 2 * dir >= 0 && s - 2 * dir < ns && Math.abs(s - dir - c0) > 0 ? D[s - 2 * dir] : null;
      for (let z = 0; z <= ZN; z++) { const yc = z * zh, hw = zh * 1.1, a = Math.max(0, Math.round(yc - hw)), b = Math.min(H, Math.round(yc + hw)); let best = -1, bv = 0; const pr = back ? pD[z] - back[z] : 0;
        for (let t = -R; t <= R; t++) { let c = 0, n1 = 0, n2 = 0; for (let y = a; y < b; y += 2) { const y1 = Math.round(y + pD[z]), y2 = Math.round(y + pD[z] + pr + t); if (y1 < 0 || y2 < 0 || y1 >= H || y2 >= H) continue; const u = P[y1], v = Q[y2]; c += u * v; n1 += u * u; n2 += v * v; } const sc = n1 && n2 ? c / Math.sqrt(n1 * n2) * (1 - Math.abs(t) / R * .12) : 0; if (sc > best) { best = sc; bv = t; } }
        raw.push(best > .55 ? [pr + bv, best] : [pr * .8, .15]); }
      for (let z = 0; z <= ZN; z++) { let t = 0, w = 0; for (let j = -2; j <= 2; j++) { const q = raw[z + j]; if (q) { const k = q[1] * q[1] * (3 - Math.abs(j)); t += q[0] * k; w += k; } } D[s][z] = pD[z] + t / w; }
    }
    const shift = (x, y) => { const fs = clamp(x / SW - .5, 0, ns - 1.001), is = fs | 0, ts = fs - is, fz = clamp(y / zh, 0, ZN - .001), iz = fz | 0, tz = fz - iz; return (D[is][iz] * (1 - ts) + D[is + 1][iz] * ts) * (1 - tz) + (D[is][iz + 1] * (1 - ts) + D[is + 1][iz + 1] * ts) * tz; };
    const I = new Float32Array(N), C = new Uint8Array(N), pap = new Uint8Array(N); // 편 그림
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const sy = Math.round(y + shift(x, y)); if (sy < 0 || sy >= H) continue; const j = sy * W + x; I[y * W + x] = ink[j]; C[y * W + x] = col[j]; pap[y * W + x] = 1; }
    // 3) 글자 영역과 글줄
    const dark = i => I[i] > .3 && !C[i], area = () => {
      const vx = new Float32Array(W); for (let x = 0; x < W; x++) for (let y = 0; y < H; y += 2) if (dark(y * W + x)) vx[x]++;
      const sv = new Float32Array(W); for (let x = 0; x < W; x++) { let t = 0, k = 0; for (let j = -12; j <= 12; j++) if (vx[x + j] !== undefined) { t += vx[x + j]; k++; } sv[x] = t / k; } const mv = [...sv].sort((a, b) => a - b)[Math.floor(W * .6)]; let a = Math.round(W / 2), b = a, gap = 0;
      for (let x = a; x >= 0; x--) { if (sv[x] > mv * .3) { a = x; gap = 0; } else if (++gap > W * .035) break; } gap = 0; for (let x = b; x < W; x++) { if (sv[x] > mv * .3) { b = x; gap = 0; } else if (++gap > W * .035) break; }
      a = Math.max(0, a + 8); b = Math.min(W - 1, b - 8); const hp = new Float32Array(H); for (let y = 0; y < H; y++) { let t = 0; for (let x = a; x < b; x++) if (I[y * W + x] > .3) t++; hp[y] = t; } return [a, b, hp.map((_, y) => ((hp[y - 1] || 0) + hp[y] + (hp[y + 1] || 0)) / 3)]; };
    const gapOf = hs => { let p = 0, pb = 0; const mean = hs.reduce((a, b) => a + b, 0) / H; for (let L = Math.round(W / 45); L < W / 10; L++) { let c = 0; for (let y = 0; y < H - L; y++) c += (hs[y] - mean) * (hs[y + L] - mean); c /= H - L; if (c > pb * 1.08) { pb = c; p = L; } } return p; };
    let [tl, tr, hs] = area(), pitch = gapOf(hs); if (!pitch) return { ok: false, up: 0, rows: [], bars: [], unders: [], pitch: 0 };
    const I0 = I.slice(); // 긴 선을 지우기 전 그림: 검은 펜·연필 선은 여기서 찾는다
    { const kill = new Uint8Array(N), T = Math.round(pitch * 1.05), T2 = Math.round(pitch * 1.3); for (let x = 0; x < W; x++) { let r = 0; for (let y = 0; y <= H; y++) { if (y < H && I[y * W + x] > .22 && !C[y * W + x]) r++; else { if (r > T) for (let k = y - r; k < y; k++) for (let j = -4; j <= 4; j++) if (x + j >= 0 && x + j < W) kill[k * W + x + j] = 1; r = 0; } } }
      for (let y = 0; y < H; y++) { let r = 0; for (let x = 0; x <= W; x++) { if (x < W && I[y * W + x] > .22 && !C[y * W + x]) r++; else { if (r > T2) for (let k = x - r; k < x; k++) for (let j = -2; j <= 2; j++) if (y + j >= 0 && y + j < H) kill[(y + j) * W + k] = 1; r = 0; } } }
      for (let i = 0; i < N; i++) if (kill[i] && !C[i]) I[i] = 0; [tl, tr, hs] = area(); pitch = gapOf(hs) || pitch; }
    const rows = []; { const sm = new Float32Array(H), k = Math.round(pitch * .16); for (let y = 0; y < H; y++) { let t = 0; for (let j = -k; j <= k; j++) t += hs[y + j] || 0; sm[y] = t / (2 * k + 1); }
      for (let y = 1; y < H - 1; y++) { if (sm[y] < (tr - tl) * .012) continue; let top = true; for (let j = -Math.round(pitch * .45); j <= pitch * .45; j++) if (j && ((sm[y + j] || 0) > sm[y] || (sm[y + j] === sm[y] && j < 0))) { top = false; break; } if (top) rows.push({ c: y }); }
      const ext = (r, from, lo, hi) => { const has = x => { let n = 0; for (let y = r.y0; y <= r.y1; y++) { const i = y * W + x; if (I[i] > .4 && !C[i]) n++; } return n > 1 && n < (r.y1 - r.y0 + 1) * .86; }; let p = -1, q = -1;
        if (from !== null) { let g = 0; for (let x = from; x >= 0 && g < pitch * .8; x--) if (has(x)) { p = x; g = 0; } else g++; g = 0; for (let x = from; x < W && g < pitch * .8; x++) if (has(x)) { q = x; g = 0; } else g++; } else for (let x = Math.max(0, lo); x <= Math.min(W - 1, hi); x++) if (has(x)) { if (p < 0) p = x; q = x; } return [p, q]; };
      for (const r of rows) { let a = r.c, b = r.c; const th = sm[r.c] * .16; while (a > r.c - pitch * .5 && hs[a] > th) a--; while (b < r.c + pitch * .5 && hs[b] > th) b++; r.y0 = a; r.y1 = b; [r.x0, r.x1] = ext(r, (tl + tr) >> 1); }
      // 긴 줄로 왼쪽·오른쪽 끝의 기울기를 구하고, 짧은 줄은 그 안에서만 본다
      const long = rows.filter(r => r.x0 >= 0 && r.x1 - r.x0 > (tr - tl) * .8), ts = k => { if (long.length < 3) { const v = k === 'x0' ? tl : tr; return () => v; } const a = []; for (let p = 0; p < long.length; p++) for (let q = p + 1; q < long.length; q++) a.push((long[q][k] - long[p][k]) / (long[q].c - long[p].c)); a.sort((x, y) => x - y); const m = a[a.length >> 1], z = long.map(r => r[k] - m * r.c).sort((x, y) => x - y)[Math.floor((long.length - 1) * (k === 'x0' ? .65 : .35))]; return y => z + m * y; };
      var Lx = ts('x0'), Rx = ts('x1'); for (const r of rows) { const L = Math.round(Lx(r.c) - pitch * .5), Q = Math.round(Rx(r.c) + pitch * .5); [r.x0, r.x1] = ext(r, null, L, Q); if (r.x0 < 0) continue;
        // 글줄 앞뒤에 떨어져 있는 작은 덩어리는 펜 표시(「 」)이니 글로 보지 않는다
        const on = x => { let n = 0; for (let y = r.y0; y <= r.y1; y++) if (I[y * W + x] > .3) n++; return n > 0; }, trim = (from, to, d) => { let x = from, g = 0, end = from; while ((to - x) * d > 0 && g < pitch * .3) { if (on(x)) { end = x; g = 0; } else g++; x += d; } if ((end - from) * d > pitch * .8) return from; let z = end + d; while ((to - z) * d > 0 && !on(z)) z += d; return (z - end) * d > pitch * .7 ? z : from; }; r.x0 = trim(r.x0, r.x1, 1); r.x1 = trim(r.x1, r.x0, -1); }
      for (let k = rows.length - 1; k >= 0; k--) if (rows[k].x0 < 0 || rows[k].x1 - rows[k].x0 < 4 || rows[k].y1 - rows[k].y0 > pitch * .98) rows.splice(k, 1); }
    // 4) 펜 선 따라가기: 한 칸씩 이어지는 길의 길이
    const M = new Uint8Array(N); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (C[i]) { M[i] = C[i]; if (!M[i + 1]) M[i + 1] = C[i]; if (!M[i - 1]) M[i - 1] = C[i]; if (!M[i + W]) M[i + W] = C[i]; if (!M[i - W]) M[i - W] = C[i]; } }
    function strokes(vert, min, sel, M, gp = .28) {
      const A = new Uint16Array(N), B = new Uint16Array(N), GAP = Math.round(pitch * gp), on = new Uint8Array(N); const s1 = vert ? W : 1, s2 = vert ? 1 : W, n1 = vert ? H : W, n2 = vert ? W : H, at = (a, b) => vert ? a * W + b : b * W + a;
      const run = (T, f) => { const age = new Uint8Array(N); for (let q = 1; q < n1; q++) { const a = f > 0 ? q : n1 - 1 - q; for (let b = 2; b < n2 - 2; b++) { const i = at(a, b), p = i - f * s1; let m = 0, g = 255; for (let j = -1; j <= 1; j++) { const k = p + j * s2; if (T[k] > m || T[k] === m && age[k] < g) { m = T[k]; g = age[k]; } } if (M[i] === sel) { T[i] = m + 1; age[i] = 0; } else if (m && g < GAP) { T[i] = m; age[i] = g + 1; } } } };
      run(A, 1); run(B, -1); for (let i = 0; i < N; i++) if (M[i] === sel && A[i] + B[i] > min) on[i] = 1;
      const seen = new Uint8Array(N), out = [], st = [], rad = Math.max(2, GAP);
      for (let i = 0; i < N; i++) if (on[i] && !seen[i]) { st.push(i); seen[i] = 1; let n = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; const px = []; while (st.length) { const j = st.pop(), x = j % W, y = (j / W) | 0; n++; px.push(j); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let dy = -(vert ? rad : 1); dy <= (vert ? rad : 1); dy++) for (let dx = -(vert ? 1 : rad); dx <= (vert ? 1 : rad); dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const k = Y * W + X; if (on[k] && !seen[k]) { seen[k] = 1; st.push(k); } } } out.push({ n, x0, x1, y0, y1, px, c: sel }); }
      return out;
    }
    // 선이 곧은지: 길이 방향으로 가운데를 이어 본 것과 직선의 차이
    const bend = (s, vert) => { const m = new Map(); for (const j of s.px) { const x = j % W, y = (j / W) | 0, k = vert ? y : x, v = vert ? x : y, e = m.get(k) || [0, 0]; e[0] += v; e[1]++; m.set(k, e); } const P = [...m].map(([k, e]) => [k, e[0] / e[1]]); let sx = 0, sy = 0, xy = 0, xx = 0, n = P.length; for (const [a, b] of P) { sx += a; sy += b; xy += a * b; xx += a * a; } const k = (n * xy - sx * sy) / (n * xx - sx * sx || 1), q = (sy - k * sx) / n; return { dev: Math.sqrt(P.reduce((t, [a, b]) => t + (b - q - k * a) ** 2, 0) / n), k, q, thick: s.n / n, cov: n / (vert ? s.y1 - s.y0 + 1 : s.x1 - s.x0 + 1) }; };
    const bars = [], unders = [];
    for (const sel of [1, 2]) {
      for (const s of strokes(true, pitch * 1.15, sel, M)) { const h = s.y1 - s.y0, f = bend(s, true), cx = (s.x0 + s.x1) / 2; if (h < pitch * 1.15 || Math.abs(f.k) > .32 || f.dev > pitch * .16 || f.thick > pitch * .32 || f.cov < .6) continue;
        const ya = s.y0, yb = s.y1, xa = f.q + f.k * ya, xm = f.q + f.k * (ya + yb) / 2; const yc = (ya + yb) / 2, L = Lx(yc), Rr = Rx(yc), lf = xm > L - pitch * 1.7 && xm < L + pitch * .5 && opt.side !== 'R', rg = xm < Rr + pitch * 1.7 && xm > Rr - pitch * .5 && opt.side !== 'L'; if (!lf && !rg) continue; bars.push({ c: sel, y0: ya, y1: yb, x: xm, side: lf ? 'L' : 'R', px: s.px }); }
      for (const s of strokes(false, pitch * .95, sel, M)) { const w = s.x1 - s.x0, f = bend(s, false); if (w < pitch * .95 || Math.abs(f.k) > .2 || f.dev > pitch * .1 || f.thick > pitch * .24 || f.cov < .6) continue; const ym = f.q + f.k * (s.x0 + s.x1) / 2;
        // 바로 위 글줄
        let r = -1, bd = 1e9; rows.forEach((o, k) => { const e = ym - o.c; if (e > pitch * .12 && e < pitch * .95 && e < bd) { bd = e; r = k; } }); if (r < 0) continue; if (s.x1 < rows[r].x0 + 6 || s.x0 > rows[r].x1 - 6) continue; unders.push({ c: sel, row: r, x0: s.x0, x1: s.x1, y: ym, px: s.px }); }
    }
    // 검은 펜과 연필: 색이 없으니 글자 사이 빈자리를 지나는 길고 가는 선만 믿는다
    { const G = new Uint8Array(N); for (let i = 0; i < N; i++) if (I0[i] > .17) G[i] = 3; const low = (x, y) => { const k = Math.round(y) * W + Math.round(x); return I0[k] === undefined ? 1 : I0[k]; }, side = (pts, dx, dy) => pts.reduce((t, [x, y]) => t + (low(x + dx, y + dy) < .13 ? 1 : 0), 0) / pts.length, pick = (px, n) => { const o = []; for (let i = 0; i < px.length; i += Math.max(1, Math.floor(px.length / n))) o.push([px[i] % W, (px[i] / W) | 0]); return o; };
      for (const s of strokes(false, pitch * 1.5, 3, G, .07)) { const w = s.x1 - s.x0, f = bend(s, false); if (w < pitch * 1.5 || Math.abs(f.k) > .14 || f.dev > pitch * .1 || f.thick > pitch * .2 || f.cov < .8) continue; const ym = f.q + f.k * (s.x0 + s.x1) / 2, pts = pick(s.px, 60); if (side(pts, 0, pitch * .16) < .7) continue;
        let r = -1, bd = 1e9; rows.forEach((o, k) => { const e = ym - o.c; if (e > pitch * .3 && e < pitch * .95 && e < bd) { bd = e; r = k; } }); if (r < 0 || s.x1 < rows[r].x0 + 6 || s.x0 > rows[r].x1 - 6 || rows[r + 1] && ym > rows[r + 1].y0 && rows[r + 1].x0 < s.x1 && rows[r + 1].x1 > s.x0) continue;
        const a = Math.max(s.x0, rows[r].x0 - pitch * .3), b = Math.min(s.x1, rows[r].x1 + pitch * .3), old = unders.filter(u => u.row === r && u.x0 < b + pitch && u.x1 > a - pitch); if (old.length) { const u = old[0]; u.x0 = Math.min(u.x0, a); u.x1 = Math.max(u.x1, b); u.px = u.px.concat(s.px); for (const z of old.slice(1)) { u.x0 = Math.min(u.x0, z.x0); u.x1 = Math.max(u.x1, z.x1); u.px = u.px.concat(z.px); unders.splice(unders.indexOf(z), 1); } } else unders.push({ c: 3, row: r, x0: a, x1: b, y: ym, px: s.px }); }
      for (const s of strokes(true, pitch * 1.5, 3, G, .07)) { const h = s.y1 - s.y0, f = bend(s, true); if (h < pitch * 1.5 || Math.abs(f.k) > .3 || f.dev > pitch * .14 || f.thick > pitch * .16 || f.cov < .8) continue; if (s.y0 < rows[0].y0 - pitch * 1.3 || s.y1 > rows[rows.length - 1].y1 + pitch * 1.3) continue;
        const yc = (s.y0 + s.y1) / 2, xm = f.q + f.k * yc, lf = xm > Lx(yc) - pitch * 1.5 && xm < Lx(yc) - pitch * .08 && opt.side !== 'R', rg = xm < Rx(yc) + pitch * 1.5 && xm > Rx(yc) + pitch * .08 && opt.side !== 'L'; if (!lf && !rg) continue; const pts = pick(s.px, 60); if (side(pts, pitch * .16, 0) < .75 || side(pts, -pitch * .16, 0) < .75) continue;
        if (bars.some(b => b.side === (lf ? 'L' : 'R') && b.y0 < s.y1 && b.y1 > s.y0)) continue; bars.push({ c: 3, y0: s.y0, y1: s.y1, x: xm, side: lf ? 'L' : 'R', px: s.px, s: 1 }); } }
    // 끊긴 세로줄 잇기
    bars.sort((a, b) => a.side < b.side ? -1 : a.side > b.side ? 1 : a.y0 - b.y0); const BR = [];
    for (const b of bars) { const p = BR.find(q => q.c === b.c && q.side === b.side && Math.abs(q.x - b.x) < pitch * .6 && b.y0 - q.y1 < pitch * .45 && b.y0 > q.y0); if (p) { p.y1 = Math.max(p.y1, b.y1); p.x = (p.x + b.x) / 2; p.px = p.px.concat(b.px); } else BR.push(b); }
    for (let k = BR.length - 1; k >= 0; k--) { const b = BR[k]; if (BR.some(q => q !== b && q.side === b.side && q.c !== b.c && Math.abs(q.x - b.x) < pitch * .2 && q.y0 <= b.y0 + pitch * .5 && q.y1 >= b.y1 - pitch * .5 && q.y1 - q.y0 > b.y1 - b.y0)) BR.splice(k, 1); }
    for (const b of BR) { b.rows = rows.map((r, k) => r.c > b.y0 - pitch * .18 && r.c < b.y1 + pitch * .18 ? k : -1).filter(k => k >= 0); }
    // 「 로 시작해 」 로 끝낸 범위. 여백(글줄의 바깥 빈자리)에 있는 ㄱ·ㄴ 모양만 본다
    const line = new Uint8Array(N); for (const t of [...BR, ...unders]) for (const j of t.px) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const k = j + dy * W + dx; if (k >= 0 && k < N) line[k] = 1; }
    const pen = i => !line[i] && (C[i] || I0[i] > .2), corners = []; { const seen = new Uint8Array(N), st = [], y0 = Math.max(0, Math.round(rows[0].y0 - pitch)), y1 = Math.min(H - 1, Math.round(rows[rows.length - 1].y1 + pitch));
      const free = (x, y) => { const r = rows.reduce((p, q) => Math.abs(q.c - y) < Math.abs(p.c - y) ? q : p); const near = Math.abs(r.c - y) < pitch * .8; return x < (near ? r.x0 : Lx(y)) - pitch * .1 && x > Lx(y) - pitch * 1.6 || x > (near ? r.x1 : Rx(y)) + pitch * .12 && x < Rx(y) + pitch * 1.6; };
      for (let y = y0; y <= y1; y++) for (let x = 2; x < W - 2; x++) { const i = y * W + x; if (seen[i] || !pen(i) || !free(x, y)) continue; seen[i] = 1; st.push(i); const g = { x0: x, x1: x, y0: y, y1: y, px: [] }; while (st.length) { const j = st.pop(), X = j % W, Y = (j / W) | 0; g.px.push(j); g.x0 = Math.min(g.x0, X); g.x1 = Math.max(g.x1, X); g.y0 = Math.min(g.y0, Y); g.y1 = Math.max(g.y1, Y); for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const A = X + dx, B = Y + dy, k = B * W + A; if (A < 0 || B < 0 || A >= W || B >= H || seen[k] || !pen(k)) continue; seen[k] = 1; st.push(k); } if (g.px.length > pitch * pitch * 3) { st.length = 0; } }
        const w = g.x1 - g.x0 + 1, h = g.y1 - g.y0 + 1; if (w < pitch * .18 || h < pitch * .28 || w > pitch * 1.1 || h > pitch * 1.3 || h > w * 4.5 || w > h * 2.5) continue;
        const cell = new Uint8Array(100); for (const j of g.px) cell[Math.min(9, ((((j / W) | 0) - g.y0) * 10 / h) | 0) * 10 + Math.min(9, ((j % W - g.x0) * 10 / w) | 0)] = 1;
        const cov = (xs, ys, byX) => { const q = new Set(); for (const a of xs) for (const b of ys) if (cell[b * 10 + a]) q.add(byX ? a : b); return q.size / (byX ? xs.length : ys.length); }, all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], fill = (xs, ys) => { let t = 0; for (const a of xs) for (const b of ys) t += cell[b * 10 + a]; return t / xs.length / ys.length; };
        const open = cov(all, [0, 1, 2, 3], true) > .75 && cov([0, 1, 2, 3, 4], all, false) > .8 && fill([6, 7, 8, 9], [5, 6, 7, 8, 9]) < .15, close = cov(all, [6, 7, 8, 9], true) > .75 && cov([5, 6, 7, 8, 9], all, false) > .75 && fill([0, 1, 2, 3], [0, 1, 2, 3, 4]) < .15;
        if (opt.dbg) opt.dbg.push([Math.round(g.x0), Math.round(g.y0), w, h, open, close, +cov(all, [0, 1, 2, 3], true).toFixed(2), +cov([0, 1, 2, 3, 4], all, false).toFixed(2), +fill([6, 7, 8, 9], [5, 6, 7, 8, 9]).toFixed(2), +cov(all, [6, 7, 8, 9], true).toFixed(2), +cov([5, 6, 7, 8, 9], all, false).toFixed(2), +fill([0, 1, 2, 3], [0, 1, 2, 3, 4]).toFixed(2)]);
        if (open === close) continue; const mx = (g.x0 + g.x1) / 2, lr = mx < (tl + tr) / 2; if (open !== lr) continue; if (BR.some(b => b.side === (lr ? 'L' : 'R') && Math.abs(b.x - mx) < pitch * .7 && g.y1 > b.y0 + pitch * .1 && g.y0 < b.y1 + pitch * (open ? -.1 : .6))) continue; const gut = !!opt.side && (lr ? 'L' : 'R') !== opt.side;
        { const q = Math.round(pitch * .3), own = new Set(g.px); let t = 0; for (let b = Math.max(0, g.y0 - q); b <= Math.min(H - 1, g.y1 + q); b++) for (let a = Math.max(0, g.x0 - q); a <= Math.min(W - 1, g.x1 + q); a++) { const k = b * W + a; if (pen(k) && !own.has(k) && free(a, b)) t++; } if (t > g.px.length * .25) continue; } corners.push({ open, gut, x: (g.x0 + g.x1) / 2, y: (g.y0 + g.y1) / 2, y0: g.y0, y1: g.y1, px: g.px, c: g.px.filter(j => C[j] === 2).length > g.px.length * .4 ? 2 : g.px.filter(j => C[j] === 1).length > g.px.length * .4 ? 1 : 3 }); } }
    // 바깥 여백의 표시는 믿고, 책 안쪽(제본선 쪽)의 표시는 잘린 글자일 수 있어 바깥쪽 짝이나 문단 처음·끝과 맞을 때만 쓴다
    { const brk = k => Rx(rows[k].c) - rows[k].x1 > pitch * 1.1 || !rows[k + 1] || rows[k + 1].c - rows[k].c > pitch * 1.45 || rows[k + 1].x0 - Lx(rows[k + 1].c) > pitch * .45, first = k => !k || brk(k - 1);
      const paraEnd = k => { while (!brk(k)) k++; return k; }, paraTop = k => { while (!first(k)) k--; return k; }, sRow = a => rows.findIndex(r => r.c > a.y - pitch * .3), eRow = e => rows.reduce((p, r, k) => r.c < e.y + pitch * .4 ? k : p, -1);
      corners.sort((a, b) => a.y - b.y); const used = new Set(), add = (a, e, s0, s1, weak) => { if (s0 < 0 || s1 < s0 || s1 - s0 > 15) return; const g = a || e; if (e) used.add(e); if (a) used.add(a);
        if (BR.some(b => (b.rows || []).filter(k => k >= s0 && k <= s1).length >= (s1 - s0 + 1) * .6)) return;
        BR.push({ c: g.c, br: 1, weak, s: 1, y0: rows[s0].y0, y1: rows[s1].y1, x: a ? a.x : Lx(rows[s0].c) - pitch * .3, box: [a, e].filter(Boolean).map(g => [g.x0, g.x1, g.y0, g.y1]), side: a || g.x < (tl + tr) / 2 ? 'L' : 'R', px: (a ? a.px : []).concat(e ? e.px : []), rows: Array.from({ length: s1 - s0 + 1 }, (_, k) => s0 + k) }); };
      corners.forEach((a, i) => { if (!a.open || a.gut) return; const s0 = sRow(a); if (s0 < 0) return; let e = null; for (const z of corners.slice(i + 1)) { if (z.open && !z.gut) break; if (z.open) continue; const r = eRow(z); if (r < s0 || z.gut && !brk(r)) continue; e = z; break; } add(a, e, s0, e ? eRow(e) : paraEnd(s0), !e); });
      corners.forEach((e, i) => { if (e.open || e.gut || used.has(e)) return; const s1 = eRow(e); if (s1 < 0) return; let a = null; for (const z of corners.slice(0, i).reverse()) { if (!z.open) { if (!z.gut) break; continue; } const r = sRow(z); if (r >= 0 && r <= s1 && !used.has(z) && first(r)) { a = z; break; } } add(a, e, a ? sRow(a) : paraTop(s1), s1, !a); }); }
    // 위아래: 문단 끝 줄은 오른쪽이 비고, 밑줄은 글줄 아래쪽에 붙는다 (+면 바로 놓임)
    let up = 0; for (const r of rows) { const a = Math.max(0, r.x0 - Lx(r.c)) / pitch, b = Math.max(0, Rx(r.c) - r.x1) / pitch; up += Math.min(b, 8) - Math.min(a, 8) * 1.1; }
    for (const u of unders) { const r = rows[u.row], n = rows[u.row + 1], da = u.y - r.y1, db = n ? n.y0 - u.y : 99; if (n && n.c - r.c < pitch * 1.4) up += (db - da) / pitch * 14; }
    // 펜이 옅어 끊긴 밑줄 잇기
    unders.sort((a, b) => a.row - b.row || a.x0 - b.x0); for (let k = unders.length - 1; k > 0; k--) { const a = unders[k - 1], b = unders[k]; if (a.row === b.row && a.c === b.c && b.x0 - a.x1 < pitch * 1.1 && Math.abs(a.y - b.y) < pitch * .22) { a.x1 = Math.max(a.x1, b.x1); a.px = a.px.concat(b.px); unders.splice(k, 1); } }
    for (const b of BR) { if (b.c === 3) continue; const a = b.px.filter(j => C[j] === b.c).map(j => { const x = j % W, y = (j / W) | 0, sy = clamp(Math.round(y + shift(x, y)), 0, H - 1); return sat[sy * W + x]; }).sort((p, q) => p - q); b.s = a.length ? a[Math.floor(a.length * .7)] : 0; }
    for (let k = BR.length - 1; k >= 0; k--) if (BR[k].c !== 3 && BR[k].s < (BR[k].c === 2 ? .13 : .06)) BR.splice(k, 1);
    return { ok: true, up, W, H, pitch, tl, tr, rows, bars: BR.filter(b => b.rows.length).sort((a, b) => a.y0 - b.y0), unders: unders.sort((a, b) => a.y - b.y), I, C, I0, shift, L: Lx, R: Rx };
  }
  // 펴고 펜 선을 지운 그림: 글자 인식에 넘긴다
  function straight(m, rows, pad = .5) {
    const { W, I, C, pitch } = m, erase = new Uint8Array(I.length); for (const s of [...m.bars, ...m.unders]) for (const j of s.px) for (const k of [j, j + 1, j - 1, j + W, j - W, j + 2 * W, j - 2 * W]) if (C[k]) erase[k] = 1;
    const a = Math.max(0, Math.round(m.rows[rows[0]].y0 - pitch * pad)), b = Math.min(m.H, Math.round(m.rows[rows[rows.length - 1]].y1 + pitch * pad)), g = new Uint8Array(W * (b - a)).fill(255);
    for (let y = a; y < b; y++) { const L = m.L(y) - pitch * .45, R = m.R(y) + pitch * .45; for (let q = Math.max(0, Math.ceil(L)); q < Math.min(W, R); q++) { const i = y * W + q; if (!erase[i]) g[(y - a) * W + q] = 255 * (1 - clamp(I[i] * 1.25 - .08, 0, 1)); } }
    return { w: W, h: b - a, g };
  }
  // 세로줄 바깥 여백에 적은 글자(P C S D Q E)를 찾는다: 펜 색 덩어리 가운데 글자 크기만 한 것
  function letters(m) {
    const { W, H, I0, pitch } = m, used = new Uint8Array(W * H); for (const s of [...m.bars, ...m.unders]) for (const j of s.px) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const k = j + dy * W + dx; if (k >= 0 && k < used.length) used[k] = 1; }
    m.bars.forEach(b => { b.let = (b.br ? ['L', 'R'] : [b.side]).flatMap(sd => { const C = b.c === 3 || b.br ? m.C.map((v, i) => v || (I0[i] > .2 ? 3 : 0)) : m.C, yc = (b.y0 + b.y1) / 2;
      const bx = b.br ? (sd === 'L' ? m.L(yc) - pitch * .1 : m.R(yc) + pitch * .1) : b.x; const L = sd === 'L', xa = Math.max(0, Math.round(L ? bx - pitch * 2.8 : bx + pitch * .08)), xb = Math.min(W - 1, Math.round(L ? bx - pitch * .08 : bx + pitch * 2.8)), ya = Math.max(0, Math.round(b.y0 - pitch * .5)), yb = Math.min(H - 1, Math.round(b.y1)), G = [], seen = new Set(), st = [], r = 4;
      for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const i = y * W + x; if (!C[i] || used[i] || seen.has(i)) continue; seen.add(i); st.push(i); const g = { x0: x, x1: x, y0: y, y1: y, n: 0, red: 0, px: [] }; while (st.length) { const j = st.pop(), X = j % W, Y = (j / W) | 0; g.n++; g.px.push(j); if (C[j] === 2) g.red++; g.x0 = Math.min(g.x0, X); g.x1 = Math.max(g.x1, X); g.y0 = Math.min(g.y0, Y); g.y1 = Math.max(g.y1, Y); for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const A = X + dx, B = Y + dy, k = B * W + A; if (A < xa || A > xb || B < ya || B > yb || !C[k] || used[k] || seen.has(k)) continue; seen.add(k); st.push(k); } } G.push(g); }
      return G.filter(g => { const w = g.x1 - g.x0, h = g.y1 - g.y0, z = pitch * .15; if ((b.box || []).some(q => g.x0 < q[1] + z && g.x1 > q[0] - z && g.y0 < q[3] + z && g.y1 > q[2] - z)) return false; if (b.br && m.rows.some(r => g.y0 < r.y1 && g.y1 > r.y0 && g.x1 > r.x0 - z && g.x0 < r.x1 + z)) return false; return h > pitch * .3 && h < pitch * 1.5 && w > pitch * .16 && w < pitch * 1.5 && g.n > pitch * .6; }); }).sort((p, q) => p.y0 - q.y0).slice(0, 3);
    });
  }
  // 줄마다 [번호]를 앞에 찍어 한 장으로 늘어놓는다. 글자 인식이 줄을 합쳐도 번호로 다시 나눌 수 있다
  function numbered(m, draw) {
    const { pitch, rows } = m, all = straight(m, rows.map((_, i) => i), 0), top = Math.round(rows[0].y0), gut = Math.round(pitch * 2.4), rh = Math.round(pitch * 1.5), x0 = Math.max(0, Math.min(...rows.map(r => r.x0)) - 12), w = Math.min(m.W, Math.max(...rows.map(r => r.x1)) + 12) - x0, W = gut + w, H = rh * rows.length + 20, g = new Uint8Array(W * H).fill(255);
    rows.forEach((r, k) => { const c = Math.round((r.y0 + r.y1) / 2), h = Math.round(pitch * .56), lo = k ? Math.round((rows[k - 1].y1 + r.y0) / 2) : 0, hi = rows[k + 1] ? Math.round((r.y1 + rows[k + 1].y0) / 2) : m.H; for (let y = Math.max(lo, c - h); y < Math.min(hi, c + h); y++) { const Y = k * rh + (rh >> 1) + y - c; if (Y < 0 || Y >= H || y - top < 0 || y - top >= all.h) continue; for (let x = Math.max(0, r.x0 - x0 - 6); x < Math.min(w, r.x1 - x0 + 8); x++) g[Y * W + gut + x] = all.g[(y - top) * all.w + x0 + x]; } });
    letters(m); const ex = []; m.bars.forEach((b, k) => b.let.forEach((t, q) => ex.push({ k: k * 3 + q, t })));
    if (ex.length) { const H2 = H + rh * ex.length, g2 = new Uint8Array(W * H2).fill(255); g2.set(g); ex.forEach((e, n) => { const t = e.t, z = pitch * .72 / (t.y1 - t.y0), cy = H + n * rh + (rh >> 1) - 10, X0 = gut + 6; for (const j of t.px) { const X = j % m.W - t.x0, Y = ((j / m.W) | 0) - t.y0; for (let a = 0; a <= Math.ceil(z); a++) for (let b = 0; b <= Math.ceil(z); b++) { const xx = Math.round(X0 + X * z + a), yy = Math.round(cy - pitch * .36 + Y * z + b); if (xx < W && yy < H2) g2[yy * W + xx] = 0; } } });
      return { w: W, h: H2, g: g2, tags: [...rows.map((r, k) => [k, gut + r.x0 - x0 - Math.round(pitch * .3), k * rh + (rh >> 1)]), ...ex.map((e, n) => [60 + e.k - 10, gut - Math.round(pitch * .1), H + n * rh + (rh >> 1) - 10])], size: Math.round(pitch * .58) }; }
    return { w: W, h: H, g, tags: rows.map((r, k) => [k, gut + r.x0 - x0 - Math.round(pitch * .3), k * rh + (rh >> 1)]), size: Math.round(pitch * .58) };
  }
  root.PageMark = { find, straight, numbered };
  // 화면이 멈추지 않게 뒤에서 계산한다
  if (typeof document === 'undefined' && typeof postMessage === 'function') root.onmessage = e => { const { id, op, img, side } = e.data; try {
    const m = find(img, { side }); if (!m.ok || op === 'up') return root.postMessage({ id, r: { ok: m.ok, up: m.up || 0 } });
    const sheet = numbered(m), { rows, pitch } = m, pk = ({ c, side, rows: r, s, br, weak, let: l }) => ({ c, side, rows: r, s, br: !!br, weak: !!weak, n: (l || []).length });
    root.postMessage({ id, r: { ok: true, up: m.up, sheet, bars: m.bars.map(pk), rows: rows.map((r, k) => ({ x0: r.x0, x1: r.x1, end: m.R(r.c) - r.x1 > pitch * 1.1 || !rows[k + 1] || rows[k + 1].c - r.c > pitch * 1.45 || rows[k + 1].x0 - m.L(rows[k + 1].c) > pitch * .45 })), unders: m.unders.map(u => ({ c: u.c, row: u.row, x0: u.x0, x1: u.x1 })) } });
  } catch (x) { root.postMessage({ id, err: String(x) }); } };
})(typeof self !== 'undefined' ? self : this);
