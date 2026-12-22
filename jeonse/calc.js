// 전세 대 매수 계산(브라우저·node 공용). D = data.json, g = D.gu[구 코드]
// diff: 시작 분기 i에 H년 보유했을 때 (매수 쪽 남은 돈 − 전세 쪽 남은 돈), 만원. 자료 없으면 null
(function (root) {
  function diff(D, g, i, H, r, d) {
    const end = i + H * 4; if (end >= D.quarters.length) return null;
    const P = g.p, J = g.j; if (!P[i] || !J[i] || !P[end]) return null;
    const L = P[i] - J[i]; if (L <= 0) return null;
    const grow = (x, yrs) => x * Math.pow(1 + d, yrs);
    let buy = grow(P[i] * 0.015, H);
    for (let y = 0; y < H; y++) buy += grow(L * r + (P[i + y * 4] || P[i]) * 0.002, H - y - 1);
    buy += P[end] * 0.004;
    let rent = 0, dep = J[i];
    for (let y = 0; y < H; y++) {
      if (y % 2 === 0) { const now = J[i + y * 4] || dep; dep = Math.max(dep, now); rent += grow(dep * 0.003, H - y); }
      rent += grow((dep - J[i]) * r, H - y - 1);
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
  const won = v => { const a = Math.abs(v), sg = v < 0 ? '−' : '+'; return a >= 10000 ? `${sg}${(a / 10000).toFixed(1)}억` : `${sg}${Math.round(a).toLocaleString('ko-KR')}만`; };
  const ql = ym => `${ym.slice(0, 4)}년 ${Math.ceil(+ym.slice(4) / 3)}분기`;
  const side = v => v >= 0 ? `산 쪽 ${won(v).slice(1)}` : `전세 쪽 ${won(v).slice(1)}`;
  root.JV = { diff, series, seriesG, aptG, median, summary, won, ql, side };
})(typeof window !== 'undefined' ? window : globalThis);
