/* 책 페이지 사진 살펴보기: 글줄 방향, 한 쪽/두 쪽, 위아래, 흔들림. 폰 안에서만 계산한다. */
(function (root) {
  function gray(src, side) {
    const w0 = src.videoWidth || src.naturalWidth || src.width, h0 = src.videoHeight || src.naturalHeight || src.height, s = Math.min(1, side / Math.max(w0, h0));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * s)); c.height = Math.max(1, Math.round(h0 * s));
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data, g = new Float32Array(c.width * c.height);
    for (let i = 0; i < g.length; i++) g[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
    return { g, w: c.width, h: c.height };
  }
  const turn = (m, cw) => { const { g, w, h } = m, o = new Float32Array(g.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[cw ? x * h + (h - 1 - y) : (w - 1 - x) * h + y] = g[y * w + x]; return { g: o, w: h, h: w }; };
  // 칸(tile)마다 가로줄 무늬와 세로줄 무늬의 세기를 잰다
  function tiles(m, n) {
    const { g, w, h } = m, tw = Math.floor(w / n), rows = Math.floor(h / tw), out = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < n; c++) {
      const R = new Float32Array(tw), C = new Float32Array(tw); let mean = 0;
      for (let y = 0; y < tw; y++) for (let x = 0; x < tw; x++) { const v = g[(r * tw + y) * w + c * tw + x]; R[y] += v / tw; C[x] += v / tw; mean += v / tw / tw; }
      // 글자 획(가늘다)이 아니라 글줄 간격의 무늬만 남긴다
      const hp = a => { const z = new Float32Array(tw); for (let i = 0; i < tw; i++) { let q = 0, k = 0; for (let j = -2; j <= 2; j++) if (a[i + j] !== undefined) { q += a[i + j]; k++; } z[i] = q / k; }
        let sx = 0, sy = 0, xy = 0, xx = 0; for (let i = 0; i < tw; i++) { sx += i; sy += z[i]; xy += i * z[i]; xx += i * i; } const k = (tw * xy - sx * sy) / (tw * xx - sx * sx), q = (sy - k * sx) / tw;
        let e = 0, cr = 0, pv = 0; for (let i = 0; i < tw; i++) { const d = z[i] - q - k * i; e += d * d; const sg = d > 1.5 ? 1 : d < -1.5 ? -1 : 0; if (sg && sg !== pv) { cr++; pv = sg; } } return cr >= 4 ? Math.sqrt(e / tw) : 0; };
      out.push({ r, c, h: hp(R), v: hp(C), mean });
    }
    return { t: out, n, rows, tw };
  }
  function runs(a, min) { const o = []; let s = -1; for (let i = 0; i <= a.length; i++) { if (a[i]) { if (s < 0) s = i; } else if (s >= 0) { if (i - s >= min) o.push([s, i]); s = -1; } } return o; }
  function analyze(src, prev) {
    const look = m => {
      const S = tiles(m, Math.round(m.w / 52)), col = new Array(S.n).fill(0); let ink = 0;
      for (const t of S.t) { t.on = t.mean > 90 && t.h > 3 && t.h > t.v; if (t.on) { col[t.c]++; ink++; } }
      return { S, col, ink };
    };
    // 그대로 본 것과 옆으로 돌려 본 것 가운데 글줄이 더 많이 잡히는 쪽이 바른 방향이다
    const m0 = gray(src, 720), m90 = turn(m0, false), A = look(m0), B = look(m90), ca = A.ink / A.S.t.length, cb = B.ink / B.S.t.length;
    const side = cb > ca, m = side ? m90 : m0, L = side ? B : A, cov = Math.max(ca, cb), conf = cov / (ca + cb + 1e-6);
    const { col, S } = L, peak = Math.max(...col);
    // 가로로 넓으면 두 쪽. 다만 한가운데까지 글줄이 이어지면 한 쪽만 찍은 것
    const mid = col.slice(Math.floor(S.n * .42), Math.ceil(S.n * .58)), two = m.w > m.h * 1.05 && Math.min(...mid) < peak * .88;
    // 접힌 곳을 화소 단위로 다시 찾기: 글자 무늬가 가장 적은 세로 띠
    let gx = .5;
    if (two) {
      const e = new Float32Array(m.w); for (let x = 1; x < m.w; x++) { let s = 0; for (let y = Math.floor(m.h * .2); y < m.h * .8; y++) s += Math.min(40, Math.abs(m.g[y * m.w + x] - m.g[y * m.w + x - 1])); e[x] = s; }
      const k = Math.round(m.w * .012); let best = 1e18;
      for (let x = Math.floor(m.w * .34); x < m.w * .66; x++) { let s = 0; for (let j = -k; j <= k; j++) s += e[x + j]; s *= 1 + Math.abs(x / m.w - .5) * .8; if (s < best) { best = s; gx = x / m.w; } }
    }
    // 위아래: 문단의 마지막 줄은 오른쪽이 비므로, 바로 놓이면 왼쪽 끝이 더 꽉 찬다
    // 크기에 따라 흔들리는 값이라 세 가지 크기로 재서 합친다
    const cutAt = two ? [[0, gx], [gx, 1]] : [[0, 1]], fs = [560, 720, 960].map(z => { const q = z === 720 ? m : side ? turn(gray(src, z), false) : gray(src, z); return upside(q, cutAt); });
    const flip = (fs[0] + fs[1] + fs[2]) / 3, all = fs.every(v => v > 0) || fs.every(v => v < 0);
    // 흔들림: 글자가 있는 칸의 가장 센 경계
    const hi = gray(src, 1400); let sh = [];
    for (let y = 8; y < hi.h - 8; y += 3) for (let x = 8; x < hi.w - 8; x += 3) { const i = y * hi.w + x, l = Math.abs(4 * hi.g[i] - hi.g[i - 1] - hi.g[i + 1] - hi.g[i - hi.w] - hi.g[i + hi.w]); if (l > 12) sh.push(l); }
    sh.sort((p, q) => p - q);
    return { ok: cov > .1 && conf > .6, conf: +conf.toFixed(2), cov: +cov.toFixed(2), side, flip: side && (flip < -.085 && all ? true : flip > .05 ? false : !!prev), flipSure: side && (flip < -.085 && all || flip > .05), flipScore: +flip.toFixed(3), two, gx: +gx.toFixed(3), fs: fs.map(v => +v.toFixed(2)), all, sharp: Math.round(sh[Math.floor(sh.length * .9)] || 0) };
  }
  function upside(m, parts) {
    // 줄마다 글자의 왼쪽 끝·오른쪽 끝을 구해, 기준선에서 벗어난 줄이 어느 쪽에 많은지 본다
    let L = 0, R = 0, N = 0; const { g, w, h } = m;
    for (const [p, q] of parts) {
      const x0 = Math.floor(p * w), x1 = Math.floor(q * w), W = x1 - x0, band = Math.max(3, Math.round(h / 110)), le = [], re = [];
      for (let y = Math.floor(h * .12); y < h * .9 - band; y += band) {
        const on = [];
        for (let c = 0; c < W - 6; c += 6) { let mn = 255, mx = 0; for (let yy = y; yy < y + band; yy++) for (let x = x0 + c; x < x0 + c + 6; x++) { const v = g[yy * w + x]; if (v < mn) mn = v; if (v > mx) mx = v; } on.push(mx > 110 && mx - mn > 34); }
        const r = []; let s = -1, gap = 0; for (let i = 0; i < on.length; i++) { if (on[i]) { if (s < 0) s = i; gap = 0; } else if (s >= 0 && ++gap > 4) { r.push([s, i - gap]); s = -1; } } if (s >= 0) r.push([s, on.length - 1 - gap]);
        const big = r.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0]; if (big && big[1] - big[0] > on.length * .22) { le.push([y, big[0] * 6]); re.push([y, big[1] * 6]); }
      }
      if (le.length < 12) continue;
      const loc = (a, sgn) => { let c = 0; for (let i = 0; i < a.length; i++) { const z = a.slice(Math.max(0, i - 7), i + 8).map(v => v[1] * sgn).sort((x, y) => x - y); const ed = z[Math.floor(z.length * .25)]; if (a[i][1] * sgn - ed > W * .14) c++; } return c / a.length; };
      L += loc(le, 1) * le.length; R += loc(re, -1) * re.length; N += le.length;
    }
    return N ? (R - L) / N : 0;
  }
  // 바로 세워 줄이고 흑백으로 바꾼 사진과, 쪽마다 자른 사진을 만든다
  function prepare(src, a, max, color) {
    const w0 = src.videoWidth || src.naturalWidth || src.width, h0 = src.videoHeight || src.naturalHeight || src.height;
    const s = Math.min(1, max / Math.max(w0, h0)), w = Math.round(w0 * s), h = Math.round(h0 * s), q = ((a.side ? 3 : 0) + (a.flip ? 2 : 0)) % 4;
    const c = document.createElement('canvas'); c.width = q % 2 ? h : w; c.height = q % 2 ? w : h; const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high'; x.translate(c.width / 2, c.height / 2); x.rotate(q * Math.PI / 2); x.drawImage(src, -w / 2, -h / 2, w, h);
    x.setTransform(1, 0, 0, 1, 0, 0); const keep = color && document.createElement('canvas'); if (keep) { keep.width = c.width; keep.height = c.height; keep.getContext('2d').drawImage(c, 0, 0); } const im = x.getImageData(0, 0, c.width, c.height), d = im.data;
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; x.putImageData(im, 0, 0);
    const gx = a.flip ? 1 - a.gx : a.gx, cut = (p, r, c0 = c) => { const k = document.createElement('canvas'), x0 = Math.round(c.width * p); k.width = Math.round(c.width * r) - x0; k.height = c.height; k.getContext('2d').drawImage(c0, -x0, 0); return k; };
    return { whole: c, tint: keep, color: keep && (a.two ? [cut(0, Math.min(1, gx + .006), keep), cut(Math.max(0, gx - .006), 1, keep)] : [keep]), parts: a.two ? [cut(0, Math.min(1, gx + .006)), cut(Math.max(0, gx - .006), 1)] : [c] };
  }
  root.PageScan = { analyze, prepare };
})(typeof self !== 'undefined' ? self : this);
