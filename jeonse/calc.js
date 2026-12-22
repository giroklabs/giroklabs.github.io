// 전세 대 매수 계산(브라우저·node 공용). D = data.json, g = D.gu[구 코드]
// diff: 시작 분기 i에 H년 보유했을 때 (매수 쪽 남은 돈 − 전세 쪽 남은 돈), 만원. 자료 없으면 null
(function (root) {
  function avg(a, k) { let t = 0, n = 0; for (let q = k; q < k + 4; q++) if (a[q] != null) { t += a[q]; n++; } return n ? t / n : a.find(x => x != null); }
  function diff(D, g, i, H, r, d) {
    const end = i + H * 4; if (end >= D.quarters.length) return null;
    const P = g.p, J = g.j; if (!P[i] || !J[i] || !P[end]) return null;
    const L = P[i] - J[i]; if (L <= 0) return null;
    // r·d는 숫자(고정) 또는 분기별 배열(실제 금리 경로, rates.json). 배열이면 그해 넉 분기 평균·분기마다 복리
    const rA = Array.isArray(r), dA = Array.isArray(d);
    const ry = y => rA ? avg(r, i + y * 4) : r;
    const grow = (x, yrs) => { if (!dA) return x * Math.pow(1 + d, yrs);
      let v = x; for (let q = end - Math.round(yrs * 4); q < end; q++) v *= Math.pow(1 + (d[q] ?? d[q - 1] ?? 0.02), 0.25); return v; };
    let buy = grow(P[i] * 0.015, H);
    for (let y = 0; y < H; y++) buy += grow(L * ry(y) + (P[i + y * 4] || P[i]) * 0.002, H - y - 1);
    buy += P[end] * 0.004;
    let rent = 0, dep = J[i];
    for (let y = 0; y < H; y++) {
      if (y % 2 === 0) { const now = J[i + y * 4] || dep; dep = Math.max(dep, now); rent += grow(dep * 0.003, H - y); }
      rent += grow((dep - J[i]) * ry(y), H - y - 1);
    }
    return (P[end] - L - buy) - (J[i] - rent);
  }
  // g = { p: [], j: [] } (D.quarters 자리). 구는 D.gu[cd], 단지는 aptG로 만든다.
  function seriesG(D, g, H, r, d) { return D.quarters.map((ym, i) => ({ ym, v: diff(D, g, i, H, r, d) })).filter(x => x.v !== null); }
  function series(D, cd, H, r, d) { return seriesG(D, D.gu[cd], H, r, d); }
  // 단지(apt.json의 a[aptSeq]): 연 중간값을 그 해 6월 분기 자리에 놓아 해마다 한 번씩 시작하게 한다.
  function aptG(D, A, o) { const n = D.quarters.length, p = Array(n).fill(null), j = Array(n).fill(null);
    if (o.p) A.qi.forEach((q, k) => { if (q >= 0) { p[q] = o.p[k]; j[q] = o.j[k]; } }); return { name: o.n, p, j }; }
  function median(a) { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; }
  function summary(D, cd, H, r, d, g) {
    const s = g ? seriesG(D, g, H, r, d) : series(D, cd, H, r, d), win = s.filter(x => x.v > 0).length;
    return { s, n: s.length, win, pct: s.length ? Math.round(win / s.length * 100) : 0, med: median(s.map(x => x.v)),
      best: s.reduce((a, b) => b.v > a.v ? b : a, s[0]), worst: s.reduce((a, b) => b.v < a.v ? b : a, s[0]) };
  }
  // ── 앞으로(2026-12-22): 지금 값에서 집값이 해마다 gr, 전세 보증금이 jg씩 오른다고 놓고 같은 diff로 H년 뒤 재산 차이
  function forward(P0, J0, H, r, d, gr, jg) { const n = H * 4 + 1, p = [], j = [];
    for (let k = 0; k < n; k++) { p.push(P0 * Math.pow(1 + gr, k / 4)); j.push(J0 * Math.pow(1 + jg, k / 4)); }
    return diff({ quarters: Array(n) }, { p, j }, 0, H, r, d); }
  // 시나리오(2026-12-22): pm(k) = k분기 뒤 집값 배수, r·d는 숫자 또는 분기 배열. 2022년처럼 = 1년 안에 25% 내리고 금리 2%p 오름
  function forwardPath(P0, J0, H, r, d, pm, jg) { const n = H * 4 + 1, p = [], j = [];
    for (let k = 0; k < n; k++) { p.push(P0 * pm(k)); j.push(J0 * Math.pow(1 + jg, k / 4)); }
    return diff({ quarters: Array(n) }, { p, j }, 0, H, r, d); }
  // 손익분기 상승률: 산 쪽 재산이 전세 쪽과 같아지는 집값 연 상승률(이분법, −20%~30%). 계산이 안 되면 null
  function breakeven(P0, J0, H, r, d, jg) { let lo = -0.2, hi = 0.3; const f = g => forward(P0, J0, H, r, d, g, jg);
    const fh = f(hi); if (fh == null || fh < 0) return null; if (f(lo) > 0) return lo;
    for (let t = 0; t < 40; t++) { const m = (lo + hi) / 2; f(m) > 0 ? hi = m : lo = m; } return hi; }
  // 과거에 H년 동안 집값이 해마다 be보다 더 오른 비율. per = 1년의 칸 수(구 분기 4, 단지 연 1), ok(i) = 그 칸에서 시작해도 되나
  function riseFreq(p, per, H, be, ok) { let w = 0, t = 0;
    for (let i = 0; i + H * per < p.length; i++) { const a = p[i], b = p[i + H * per]; if (!a || !b || (ok && !ok(i))) continue; t++; if (Math.pow(b / a, 1 / H) - 1 >= be) w++; }
    return { w, t, pct: t ? Math.round(w / t * 100) : null }; }
  const lastOf = a => { for (let k = a.length - 1; k >= 0; k--) if (a[k]) return a[k]; return null; };
  // 지금 산다면: 지역(D.gu[cd]) 또는 단지(apt.json의 o, isApt=true). from = 과거를 볼 첫 해
  function nowCase(D, src, isApt, H, r, d, jg, from, years) {
    const P0 = lastOf(src.p), J0 = lastOf(src.j); if (!P0 || !J0) return null;
    const be = breakeven(P0, J0, H, r, d, jg); if (be == null) return { P0, J0, be: null };
    const ok = isApt ? (i => years[i] >= from) : (i => +D.quarters[i].slice(0, 4) >= from);
    // 지금과 전세가율(전세÷매매)이 BAND 안쪽이던 때에 시작한 경우만 따로 셈 + 지금 전세가율이 과거 범위 밖인지
    const jr = J0 / P0, per = isApt ? 1 : 4, rs = [];
    for (let i = 0; i + H * per < src.p.length; i++) if (src.p[i] && src.j[i] && src.p[i + H * per] && ok(i)) rs.push(src.j[i] / src.p[i]); // 결과가 나온 시작점만
    const sim = riseFreq(src.p, per, H, be, i => ok(i) && src.j[i] && Math.abs(src.j[i] / src.p[i] - jr) <= BAND);
    return { P0, J0, be, ...riseFreq(src.p, per, H, be, ok), jr, jrMin: rs.length ? Math.min(...rs) : null, jrMax: rs.length ? Math.max(...rs) : null, sim }; }
  const BAND = 0.07; // 전세가율 ±7%p
  const won = v => { const a = Math.abs(v), sg = v < 0 ? '−' : '+'; return a >= 10000 ? `${sg}${(a / 10000).toFixed(1)}억` : `${sg}${Math.round(a).toLocaleString('ko-KR')}만`; };
  const ql = ym => `${ym.slice(0, 4)}년 ${Math.ceil(+ym.slice(4) / 3)}분기`;
  const side = v => v >= 0 ? `산 쪽 ${won(v).slice(1)}` : `전세 쪽 ${won(v).slice(1)}`;
  root.JV = { diff, series, seriesG, aptG, forward, forwardPath, breakeven, riseFreq, nowCase, lastOf, BAND, median, summary, won, ql, side };
})(typeof window !== 'undefined' ? window : globalThis);
