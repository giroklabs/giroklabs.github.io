// 전세 대 매수 계산(브라우저·node 공용). D = data.json, g = D.gu[구 코드]
// diff: 시작 분기 i에 H년 보유했을 때 (매수 쪽 남은 돈 − 전세 쪽 남은 돈), 만원. 자료 없으면 null
(function (root) {
  function avg(a, k) { let t = 0, n = 0; for (let q = k; q < k + 4; q++) if (a[q] != null) { t += a[q]; n++; } return n ? t / n : a.find(x => x != null); }
  // ── 세금·비용(2026-12-22, 지금 세법을 모든 해에 그대로 씀, 1세대 1주택·전용 85㎡ 이하·그 집에 산다고 봄). 만원
  // 취득세(지방세법 제11조: 6억 이하 1%, 9억 초과 3%, 그 사이 직선) + 지방교육세 약 10%
  const acqTax = P => P * (P <= 60000 ? .01 : P <= 90000 ? (P / 10000 * 2 / 3 - 3) / 100 : .03) * 1.1;
  // 중개보수 상한(매매): 2억 미만 0.5%, 9억 미만 0.4%, 12억 미만 0.5%, 15억 미만 0.6%, 그 이상 0.7%
  const broker = P => P * (P < 20000 ? .005 : P < 90000 ? .004 : P < 120000 ? .005 : P < 150000 ? .006 : .007);
  const prog = (x, B) => { let t = 0, lo = 0; for (const [hi, rt] of B) { if (x <= lo) break; t += (Math.min(x, hi) - lo) * rt; lo = hi; } return t; };
  // 보유세: 공시가 = 시가 × 0.69. 재산세(과표 = 공시가 × 0.45, 도시지역분 0.14%, 지방교육세 20%) + 종부세(1주택 12억 공제, 공정시장가액 60%, 농특세 20%)
  const holdTax = P => { const K = P * 0.69, T = K * 0.45;
    const prop = prog(T, [[6000, .001], [15000, .0015], [30000, .0025], [Infinity, .004]]) * 1.2 + T * .0014;
    const comp = prog(Math.max(0, K - 120000) * 0.6, [[30000, .005], [60000, .007], [120000, .01], [250000, .013], [500000, .015], [940000, .02], [Infinity, .027]]) * 1.2;
    return prop + comp; };
  // 양도세: 1세대 1주택 12억 이하 비과세, 넘는 몫만 과세(장기보유특별공제 3년부터 보유·거주 해마다 4%+4%, 최대 80%), 지방소득세 10%
  const gainTax = (P0, P1, H, cost) => { const gain = P1 - P0 - cost; if (gain <= 0 || P1 <= 120000) return 0;
    const base = gain * (P1 - 120000) / P1 * (1 - (H >= 3 ? Math.min(.8, .08 * H) : 0)) - 250;
    return base > 0 ? prog(base, [[1400, .06], [5000, .15], [8800, .24], [15000, .35], [30000, .38], [50000, .40], [100000, .42], [Infinity, .45]]) * 1.1 : 0; };
  // 대출 한도(2025-10-15 대책, 수도권): LTV 규제지역 40%·그 밖 70%, 시가 15억 이하 6억·25억 이하 4억·초과 2억. DSR(소득)은 안 봄
  const REG = cd => /^11/.test(cd) || ['41290', '41210', '41131', '41133', '41135', '41111', '41115', '41117', '41173', '41465', '41430', '41450'].includes(cd);
  const maxLoan = (P, reg) => Math.min(P * (reg ? .4 : .7), P <= 150000 ? 60000 : P <= 250000 ? 40000 : 20000);
  // parts: 시작 분기 i에 H년 보유했을 때 산 쪽·전세 쪽 남은 돈. o.C = 가진 돈(기본 = 그때 전세금), o.tax = false면 예전 단순 비용
  function parts(D, g, i, H, r, d, o = {}) {
    const end = i + H * 4; if (end >= D.quarters.length) return null;
    const P = g.p, J = g.j; if (!P[i] || !J[i] || !P[end]) return null;
    const C = o.C ?? J[i], L = P[i] - C, tax = o.tax !== false; if (o.C == null && L <= 0) return null;
    // r·d는 숫자(고정) 또는 분기별 배열(실제 금리 경로, rates.json). 배열이면 그해 넉 분기 평균·분기마다 복리
    const rA = Array.isArray(r), dA = Array.isArray(d);
    const ry = y => rA ? avg(r, i + y * 4) : r;
    const grow = (x, yrs) => { if (!dA) return x * Math.pow(1 + d, yrs);
      let v = x; for (let q = end - Math.round(yrs * 4); q < end; q++) v *= Math.pow(1 + (d[q] ?? d[q - 1] ?? 0.02), 0.25); return v; };
    const c0 = tax ? acqTax(P[i]) + broker(P[i]) : P[i] * 0.015;
    let buy = grow(c0, H);
    for (let y = 0; y < H; y++) { const Py = P[i + y * 4] || P[i];
      buy += grow(Math.max(L, 0) * ry(y) + (tax ? holdTax(Py) + Py * 0.001 : Py * 0.002), H - y - 1); }
    buy += tax ? broker(P[end]) + gainTax(P[i], P[end], H, c0) : P[end] * 0.004;
    const buyW = P[end] - L - buy + (L < 0 ? grow(-L, H) + L : 0);
    let rent = 0, dep = J[i];
    for (let y = 0; y < H; y++) {
      if (y % 2 === 0) { const now = J[i + y * 4] || dep; dep = Math.max(dep, now); rent += grow(dep * 0.003, H - y); }
      rent += grow((dep - J[i]) * ry(y), H - y - 1);
    }
    const ex = C - J[i]; if (ex < 0) for (let y = 0; y < H; y++) rent += grow(-ex * ry(y), H - y - 1);
    const rentW = J[i] + (ex > 0 ? grow(ex, H) : ex) - rent;
    return { buyW, rentW, L, c0 };
  }
  // diff: (산 쪽 남은 돈 − 전세 쪽 남은 돈), 만원. 자료 없으면 null
  function diff(D, g, i, H, r, d, o) { const x = parts(D, g, i, H, r, d, o); return x ? x.buyW - x.rentW : null; }
  // 월세 쪽 − 전세 쪽(집값과 무관): 보증금 b×J0, 월세 = 전환율 c × (전세 − 보증금) ÷ 12, 2년마다 전세 오름폭(jg)만큼 오름. 중개 = (보증금 + 월세×100) × 0.3%
  function wolseGap(J0, H, r, d, jg, c, b, C) { C = C ?? J0; const B = J0 * b, g = (x, n) => x * Math.pow(1 + d, n);
    let cost = 0, M = 0;
    for (let y = 0; y < H; y++) { if (y % 2 === 0) { M = c * (J0 * Math.pow(1 + jg, y) - B) / 12; cost += g((B + M * 100) * 0.003, H - y); } cost += g(M * 12, H - y - 0.5); }
    const ex = C - B, wol = B + (ex > 0 ? g(ex, H) : ex * Math.pow(1 + r, H)) - cost;
    // 전세 쪽(같은 C, 같은 전세 경로)
    const n = H * 4 + 1, j = []; for (let k = 0; k < n; k++) j.push(J0 * Math.pow(1 + jg, k / 4));
    const pr = parts({ quarters: Array(n) }, { p: j.map(() => J0 * 2), j }, 0, H, r, d, { C, tax: false });
    return wol - pr.rentW; }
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
  function forward(P0, J0, H, r, d, gr, jg, o) { const n = H * 4 + 1, p = [], j = [];
    for (let k = 0; k < n; k++) { p.push(P0 * Math.pow(1 + gr, k / 4)); j.push(J0 * Math.pow(1 + jg, k / 4)); }
    return diff({ quarters: Array(n) }, { p, j }, 0, H, r, d, o); }
  // 시나리오(2026-12-22): pm(k) = k분기 뒤 집값 배수, r·d는 숫자 또는 분기 배열. 2022년처럼 = 1년 안에 25% 내리고 금리 2%p 오름
  function forwardPath(P0, J0, H, r, d, pm, jg, o) { const n = H * 4 + 1, p = [], j = [];
    for (let k = 0; k < n; k++) { p.push(P0 * pm(k)); j.push(J0 * Math.pow(1 + jg, k / 4)); }
    return diff({ quarters: Array(n) }, { p, j }, 0, H, r, d, o); }
  // 손익분기 상승률: 산 쪽 재산이 전세 쪽과 같아지는 집값 연 상승률(이분법, −20%~30%). 계산이 안 되면 null
  // o = { C, tax }, tgt = 비교 대상과의 차이(월세와 비교면 wolseGap)
  function breakeven(P0, J0, H, r, d, jg, o, tgt = 0) { let lo = -0.2, hi = 0.3; const f = g => { const v = forward(P0, J0, H, r, d, g, jg, o); return v == null ? null : v + tgt; };
    const fh = f(hi); if (fh == null || fh < 0) return null; if (f(lo) > 0) return lo;
    for (let t = 0; t < 40; t++) { const m = (lo + hi) / 2; f(m) > 0 ? hi = m : lo = m; } return hi; }
  // 과거에 H년 동안 집값이 해마다 be보다 더 오른 비율. per = 1년의 칸 수(구 분기 4, 단지 연 1), ok(i) = 그 칸에서 시작해도 되나
  function riseFreq(p, per, H, be, ok) { let w = 0, t = 0;
    for (let i = 0; i + H * per < p.length; i++) { const a = p[i], b = p[i + H * per]; if (!a || !b || (ok && !ok(i))) continue; t++; if (Math.pow(b / a, 1 / H) - 1 >= be) w++; }
    return { w, t, pct: t ? Math.round(w / t * 100) : null }; }
  const lastOf = a => { for (let k = a.length - 1; k >= 0; k--) if (a[k]) return a[k]; return null; };
  // 지금 산다면: 지역(D.gu[cd]) 또는 단지(apt.json의 o, isApt=true). from = 과거를 볼 첫 해
  // o = { C: 가진 돈(없으면 전세금만큼), cd: 지역 코드(대출 규제), wol: { c, b } 그 지역 월세 전환율·보증금 비율 }
  function nowCase(D, src, isApt, H, r, d, jg, from, years, o = {}) {
    const P0 = lastOf(src.p), J0 = lastOf(src.j); if (!P0 || !J0) return null;
    const C = o.C || J0, oo = { C }, need = P0 + acqTax(P0) + broker(P0) - C, lim = maxLoan(P0, REG(o.cd || '11'));
    const loan = { C, need, lim, ok: need <= lim, reg: REG(o.cd || '11') };
    const wg = o.wol ? wolseGap(J0, H, r, d, jg, o.wol.c, o.wol.b, C) : null;
    const wol = o.wol ? { gap: wg, B: J0 * o.wol.b, M: o.wol.c * J0 * (1 - o.wol.b) / 12, c: o.wol.c, be: breakeven(P0, J0, H, r, d, jg, oo, -wg) } : null;
    const be = breakeven(P0, J0, H, r, d, jg, oo); if (be == null) return { P0, J0, be: null, loan, wol };
    const ok = isApt ? (i => years[i] >= from) : (i => +D.quarters[i].slice(0, 4) >= from);
    // 지금과 전세가율(전세÷매매)이 BAND 안쪽이던 때에 시작한 경우만 따로 셈 + 지금 전세가율이 과거 범위 밖인지
    const jr = J0 / P0, per = isApt ? 1 : 4, rs = [];
    for (let i = 0; i + H * per < src.p.length; i++) if (src.p[i] && src.j[i] && src.p[i + H * per] && ok(i)) rs.push(src.j[i] / src.p[i]); // 결과가 나온 시작점만
    const sim = riseFreq(src.p, per, H, be, i => ok(i) && src.j[i] && Math.abs(src.j[i] / src.p[i] - jr) <= BAND);
    return { P0, J0, be, loan, wol, ...riseFreq(src.p, per, H, be, ok), jr, jrMin: rs.length ? Math.min(...rs) : null, jrMax: rs.length ? Math.max(...rs) : null, sim }; }
  const BAND = 0.07; // 전세가율 ±7%p
  const won = v => { const a = Math.abs(v), sg = v < 0 ? '−' : '+'; return a >= 10000 ? `${sg}${(a / 10000).toFixed(1)}억` : `${sg}${Math.round(a).toLocaleString('ko-KR')}만`; };
  const ql = ym => `${ym.slice(0, 4)}년 ${Math.ceil(+ym.slice(4) / 3)}분기`;
  const side = v => v >= 0 ? `산 쪽 ${won(v).slice(1)}` : `전세 쪽 ${won(v).slice(1)}`;
  root.JV = { diff, parts, wolseGap, acqTax, holdTax, gainTax, maxLoan, REG, series, seriesG, aptG, forward, forwardPath, breakeven, riseFreq, nowCase, lastOf, BAND, median, summary, won, ql, side };
})(typeof window !== 'undefined' ? window : globalThis);
