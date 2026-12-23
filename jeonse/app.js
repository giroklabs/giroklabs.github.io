const $ = id => document.getElementById(id);
const { won, median } = JV;
let D, W = { gu: {}, all: null }, A = null, IDX = null, cur = { cd: '11680', s: null }, APTS = [], tab = 'now';
const loaded = {};
const info = q => (A && A.a[q]) || (IDX && IDX[q]) || null;
function loadRegion(cd) {
  return loaded[cd] || (loaded[cd] = fetch(`apt/${cd}.json?v=3390dc47`).then(r => r.ok ? r.json() : { a: {} }).then(x => {
    if (!A) A = { years: x.years, qi: x.qi, a: {} };
    Object.assign(A.a, x.a); APTS = Object.entries(A.a).filter(([, o]) => o.p); }).catch(() => {}));
}
const chk = id => document.querySelector(`#${id} [aria-checked="true"]`).dataset.v;
const H = () => +chk('yrs'), R = () => $('rate').value / 100, S = () => $('save').value / 100;
const X = () => ({ jg: $('jg').value / 100, my: $('my').value / 100, from: +$('from').value });
const pc = v => `${v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(1)}%`;
const p0 = v => `${Math.round(v * 100)}%`;
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const sidoOf = cd => (D.gu[cd] || {}).sido || '서울';
const areaOf = cd => ['서울', '경기', '인천'].includes(sidoOf(cd)) ? '수도권' : sidoOf(cd); // 지도 첫 화면: 수도권은 한 덩어리로
const sum = t => { const w = t.filter(x => x.v > 0).length; return { n: t.length, win: w, pct: t.length ? Math.round(w / t.length * 100) : null, med: median(t.map(x => x.v)) }; };
const guPast = cd => JV.series(D, cd, H(), R(), S());
const aptPast = q => A && A.a[q] && A.a[q].p ? JV.seriesG(D, JV.aptG(D, A, A.a[q]), H(), R(), S()) : [];
const CASH = () => $('cash').value * 10000, nowOpt = cd => ({ C: CASH(), cd, wol: W.gu[cd] || W.all });
const guNowOf = cd => JV.nowCase(D, D.gu[cd], false, H(), R(), S(), X().jg, X().from, null, nowOpt(cd));
const aptNowOf = q => JV.nowCase(D, A.a[q], true, H(), R(), S(), X().jg, X().from, A.years, nowOpt(A.a[q].g || cur.cd));
const eok = v => v >= 10000 ? `${(v / 10000).toFixed(1).replace(/\.0$/, '')}억` : `${Math.round(v).toLocaleString('ko-KR')}만`;

function condLine() {
  $('orate').textContent = `${(+$('rate').value).toFixed(1)}%`; $('osave').textContent = `${(+$('save').value).toFixed(1)}%`;
  $('ojg').textContent = pc(X().jg); $('omy').textContent = pc(X().my); $('ofrom').textContent = `${X().from}년부터`;
  $('ocash').textContent = CASH() ? eok(CASH()) : '전세금만큼';
  $('condTxt').textContent = `${H()}년 살기 · ${CASH() ? `가진 돈 ${eok(CASH())} · ` : ''}대출 ${(+$('rate').value).toFixed(1)}% · 예금 ${(+$('save').value).toFixed(1)}% · 전세 해마다 ${pc(X().jg)}`;
}
const meter = (label, w, t, pct) => `<div class="row"><span>${label}</span><b>${t}번 중 ${w}번${t >= 5 ? ` · ${pct}%` : ''}</b></div><div class="track"><div class="fill" style="width:${t ? Math.round(w / t * 100) : 0}%"></div></div>`;

function drawNow(o) {
  const src = o ? A && A.a[cur.s] : D.gu[cur.cd];
  const v = src && src.p ? (o ? aptNowOf(cur.s) : guNowOf(cur.cd)) : null, x = X(), h = H();
  const off = !v || v.be == null; $('nowTwo').hidden = off;
  if (off) { $('nowLabel').textContent = ''; $('nowAsk').textContent = o && !o.p ? '이 단지는 거래가 적어 계산할 수 없습니다. 지역 전체로 보세요.' : '이 조건에서는 계산할 수 없습니다.'; ['nowHist', 'scen', 'nowLoan', 'nowWol'].forEach(k => $(k).innerHTML = ''); $('nowWarn').textContent = ''; return; }
  $('nowLabel').textContent = `지금 매매 ${(v.P0 / 10000).toFixed(1)}억 · 전세 ${(v.J0 / 10000).toFixed(1)}억으로 ${h}년 산다면`;
  $('nowAsk').innerHTML = `앞으로 ${h}년, 집값이 해마다 <b class="b">${pc(v.be)}</b>보다 더 오를까요?`;
  const L = v.loan, cost = L.need + L.C; // 집값 + 취득세·중개비
  $('nowLoan').innerHTML = L.ok
    ? `가진 돈 ${eok(L.C)}${CASH() ? '' : '(전세금만큼)'}이면 ${L.need > 0 ? `대출 <b>${eok(L.need)}</b>으로 살 수 있습니다(한도 ${eok(L.lim)}).` : '대출 없이 살 수 있습니다.'}`
    : `가진 돈 ${eok(L.C)}${CASH() ? '' : '(전세금만큼)'}으로는 <b class="r">살 수 없습니다.</b> 세금·중개비까지 ${eok(cost)}이 드는데 대출은 ${eok(L.lim)}까지라, 가진 돈이 <b>${eok(cost - L.lim)}</b> 넘어야 합니다. 아래 계산은 그 돈을 빌릴 수 있다고 치고 냈습니다.`;
  const w = v.wol;
  $('nowWol').innerHTML = !w ? '' : `월세로 산다면(보증금 ${eok(w.B)} · 월 ${eok(w.M)}): ${h}년 뒤 재산이 전세보다 <b class="${w.gap >= 0 ? 'b' : 'r'}">${eok(Math.abs(w.gap))} ${w.gap >= 0 ? '많습니다' : '적습니다'}</b>.`
    + (w.be != null ? ` 월세와 비교하면 집값이 해마다 <b class="b">${pc(w.be)}</b>보다 더 오르면 사는 쪽이 낫습니다.` : '');
  $('nowHist').innerHTML = !v.t ? '과거에는 비교할 만큼 긴 기간이 없습니다.'
    : `참고로 과거 ${o ? '이 단지' : '이 지역'}에서 ${h}년 동안 그만큼 오른 때는 <b>${v.t}번 중 ${v.w}번</b>이었습니다.`
      + (v.sim.t && v.sim.t !== v.t ? ` 전세가율이 지금(${p0(v.jr)})과 비슷했던 때만 보면 <b>${v.sim.t}번 중 ${v.sim.w}번</b>입니다.` : '');
  const out = v.jr < v.jrMin - 0.02 ? `지금 전세가율 ${p0(v.jr)}는 과거 가장 낮았던 ${p0(v.jrMin)}보다 낮습니다. 과거에 이런 때는 없었습니다.`
    : v.jr > v.jrMax + 0.02 ? `지금 전세가율 ${p0(v.jr)}는 과거 가장 높았던 ${p0(v.jrMax)}보다 높습니다. 과거에 이런 때는 없었습니다.` : '';
  // 예측 적중 시험(research/stress-2026-12-22.md): 과거 횟수는 높을수록 덜 맞았다 → 확률로 읽지 않게 늘 적는다
  // 시·도별 2021년 시작 4년: [과거 횟수 평균 %, 실제 산 쪽 %] (miss-by-sido.mjs, 2026-12-24 자료). 울산(80→90)·세종(3건)은 빗나간 예가 아니거나 적어 서울 예를 쓴다
  const MISS = { 서울: [83, 32], 경기: [77, 43], 인천: [83, 48], 부산: [89, 68], 대구: [98, 47], 대전: [83, 21], 광주: [99, 75] };
  const ms = MISS[sidoOf(cur.cd)] ? sidoOf(cur.cd) : '서울', [mp, mr] = MISS[ms];
  const miss = `이 횟수는 앞일을 맞히지 못했습니다. 오래 오른 뒤인 2021년에 ${ms}에서 시작한 경우, 과거 횟수로는 평균 ${mp}%가 산 쪽이었지만 실제로 4년 뒤 산 쪽이 나았던 건 ${mr}%였습니다.`;
  $('nowWarn').textContent = [out, miss].filter(Boolean).join(' ');
  $('nowWarn').className = 'warn on';
  $('scenHead').textContent = `${h}년 뒤 재산 차이 · 집값이`;
  // 집값 경로(k분기 뒤 배수)·금리 더하기. 2022년처럼 = 1년 안에 집값 25% 내리고 대출·예금 금리 2%p 오름(그 뒤 그대로)
  const yr = g => k => Math.pow(1 + g, k / 4), crash = k => 1 - 0.25 * Math.min(k, 4) / 4;
  $('scen').innerHTML = [['그대로면', yr(0)], ['해마다 3% 오르면', yr(.03)], [`${h}년 동안 10% 내리면`, yr(Math.pow(.9, 1 / h) - 1)],
    ['금리만 2%p 오르면', yr(0), .02], ['2022년처럼(1년 안에 25% 내리고 금리 2%p 오름)', crash, .02], [`내 예상(해마다 ${pc(x.my)})이면`, yr(x.my)]]
    .map(([k, pm, up = 0]) => { const f = JV.forwardPath(v.P0, v.J0, h, R() + up, S() + up, pm, x.jg, { C: v.loan.C }); return `<tr><td>${k}</td><td class="${f >= 0 ? 'b' : 'r'}">${JV.side(f)} 더 많음</td></tr>`; }).join('');
}

function drawPast(o) {
  const s = o ? aptPast(cur.s) : guPast(cur.cd), ql = o ? (ym => `${ym.slice(0, 4)}년`) : JV.ql;
  $('pastLabel').textContent = `${H()}년 살았다면`;
  if (!s.length) { $('pastBig').textContent = ''; $('chart').innerHTML = ''; $('pastWarn').textContent = '';
    $('pastVerdict').textContent = o && !o.p ? '이 단지는 거래가 적어 계산할 수 없습니다.' : `${H()}년 넘게 이어진 거래 자료가 모자라 계산할 수 없습니다.`; return; }
  const m = sum(s), buy = m.pct >= 50;
  $('pastBig').innerHTML = `${buy ? m.pct : 100 - m.pct}<small>%</small>`; $('pastBig').className = 'big ' + (buy ? 'b' : 'r');
  $('pastVerdict').innerHTML = buy ? `${m.n}번 중 ${m.win}번은 <span class="b">집을 산 쪽</span>이 ${H()}년 뒤 재산이 더 많았습니다` : `${m.n}번 중 ${m.n - m.win}번은 <span class="r">전세로 산 쪽</span>이 ${H()}년 뒤 재산이 더 많았습니다`;
  $('pastWarn').textContent = `${ql(s[0].ym)}~${ql(s.at(-1).ym)}에 시작한 경우입니다. 2015~2021년 급등기가 들어 있어 산 쪽에 유리하게 나옵니다. 그래프 오른쪽(최근 시작)을 같이 보세요.`;
  const W = 700, Hh = 240, pad = 64, max = Math.max(...s.map(x => Math.abs(x.v))) || 1, bw = (W - pad) / s.length, y0 = (Hh - 24) / 2, k = (y0 - 12) / max, seen = {};
  let svg = `<line x1="${pad}" x2="${W}" y1="${y0}" y2="${y0}" stroke="var(--axis)"/><text x="${pad - 4}" y="20" font-size="20" text-anchor="end" fill="currentColor" opacity=".6">${won(max)}</text><text x="${pad - 4}" y="${Hh - 30}" font-size="20" text-anchor="end" fill="currentColor" opacity=".6">${won(-max)}</text>`;
  s.forEach((x, i) => { const h = Math.abs(x.v) * k, y = x.ym.slice(0, 4);
    svg += `<rect x="${pad + i * bw + 1}" y="${x.v > 0 ? y0 - h : y0}" width="${Math.max(bw - 2, 1)}" height="${h}" fill="${x.v > 0 ? 'var(--buy)' : 'var(--rent)'}"><title>${ql(x.ym)} 시작: ${JV.side(x.v)} 앞섬</title></rect>`;
    if (!seen[y] && +y % 3 === (o ? 1 : 2)) { seen[y] = 1; svg += `<text x="${pad + i * bw}" y="${Hh - 2}" font-size="20" fill="currentColor" opacity=".6">${y}</text>`; } });
  $('chart').innerHTML = svg;
}

// 순위: 10줄만, 더 보기
let showAll = false;
function drawRank() {
  const what = chk('rankWhat'), sd = chk('sido'), o = cur.s ? info(cur.s) : null, gcd = o ? o.g : cur.cd;
  $('sido').hidden = what === 'apt';
  $('rankApt').textContent = `${D.gu[gcd].name} 큰 단지`;
  $('rankHead').textContent = what === 'apt' ? '단지' : '지역';
  let rows = what === 'gu'
    ? Object.keys(D.gu).filter(c => sidoOf(c) === sd).map(c => ({ k: c, name: D.gu[c].name, nw: guNowOf(c), pa: sum(guPast(c)) }))
    : APTS.filter(([, a]) => a.g === gcd).map(([q, a]) => ({ k: q, name: a.n, sub: a.d, nw: aptNowOf(q), pa: sum(aptPast(q)) }));
  rows = rows.map(r => ({ ...r, be: r.nw && r.nw.be != null ? r.nw.be : 9 })).sort((a, b) => a.be - b.be);
  const on = what === 'gu' ? gcd : cur.s, list = showAll ? rows : rows.slice(0, 10);
  $('rank').innerHTML = list.map(r => `<tr data-k="${r.k}" class="${r.k === on ? 'on' : ''}"><td>${esc(r.name)}${r.sub ? ` <span class="tiny">${esc(r.sub)}</span>` : ''}</td><td>${r.be < 9 ? pc(r.be) : '—'}</td><td>${r.pa.n ? r.pa.pct + '%' : '—'}</td></tr>`).join('')
    || '<tr><td colspan="3">계산할 만큼 거래가 많은 단지가 없습니다.</td></tr>';
  $('more').hidden = rows.length <= 10; $('more').textContent = showAll ? '접기' : `${rows.length}곳 모두 보기`;
}

// 지도
let map, guLayer, dotLayer;
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const step = q => q >= 90 ? .8 : q >= 80 ? .58 : q >= 70 ? .38 : .2;
const tint = p => p == null ? { c: '#8e8e93', o: .08 } : p >= 50 ? { c: css('--buy'), o: step(p) } : { c: css('--rent'), o: step(100 - p) };
function initMap() {
  if (map) { map.invalidateSize(); return paintMap(); }
  map = L.map('map', { scrollWheelZoom: false }).setView([37.5, 127], 10);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
  fetch('gu-geo.json?v=3390dc47').then(r => r.json()).then(g => {
    guLayer = L.geoJSON(g, { onEachFeature: (f, l) => l.on('click', () => pick({ cd: f.properties.cd, s: null })) }).addTo(map);
    dotLayer = L.layerGroup().addTo(map); map.on('zoomend', paintMap); const b = L.latLngBounds([]); guLayer.eachLayer(l => { if (areaOf(l.feature.properties.cd) === areaOf(cur.cd)) b.extend(l.getBounds()); });
    map.fitBounds(b.isValid() ? b : guLayer.getBounds(), { padding: [4, 4] }); paintMap(); });
}
function paintMap() {
  if (!guLayer) return;
  const now = chk('mapMode') === 'now', o = cur.s ? info(cur.s) : null, gcd = o ? o.g : cur.cd;
  $('legend').innerHTML = (now ? '과거에 손익분기보다 더 오른 비율' : '과거에 산 쪽이 나았던 비율') + ` <i style="background:var(--buy);opacity:.2"></i>50%~<i style="background:var(--buy);opacity:.58"></i>80%~<i style="background:var(--buy);opacity:.8"></i>90%~ · 반이 안 되면 <i style="background:var(--rent);opacity:.58"></i>파랑`;
  guLayer.eachLayer(l => { const c = l.feature.properties.cd; if (!D.gu[c]) return;
    const v = now ? guNowOf(c) : null, p = now ? (v && v.be != null ? v.pct : null) : sum(guPast(c)).pct, t = tint(p);
    l.setStyle({ color: c === gcd ? css('--label') : '#ffffff', weight: c === gcd ? 3 : 1, fillColor: t.c, fillOpacity: t.o });
    l.bindTooltip(`${D.gu[c].name} · ${now ? (v && v.be != null ? `손익분기 연 ${pc(v.be)}, 그만큼 오른 때 ${p}%` : '—') : `산 쪽 ${p ?? '—'}%`}`, { sticky: true }); });
  dotLayer.clearLayers();
  if (map.getZoom() < 12 && !o) return;
  for (const [q, a] of APTS) { if (!a.ll || a.g !== gcd) continue;
    const v = now ? aptNowOf(q) : null, p = now ? (v && v.be != null ? v.pct : null) : sum(aptPast(q)).pct, t = tint(p), on = q === cur.s;
    L.circleMarker(a.ll, { radius: on ? 9 : 6, color: on ? css('--label') : '#fff', weight: on ? 3 : 1, fillColor: t.c, fillOpacity: .95 })
      .bindTooltip(`${esc(a.n)} · ${now ? (v && v.be != null ? `손익분기 연 ${pc(v.be)}` : '자료 모자람') : `산 쪽 ${p ?? '—'}%`}`).on('click', () => pick({ cd: a.g, s: q })).addTo(dotLayer); }
}

function draw() {
  condLine();
  const o = cur.s ? info(cur.s) : null;
  $('place').textContent = o ? `${o.n} · ${D.gu[o.g].name} ${o.d}` : D.gu[cur.cd].name;
  $('toGu').hidden = !o;
  if (tab === 'now') drawNow(o); else if (tab === 'past') drawPast(o); else if (tab === 'rank') drawRank(); else initMap();
}
function setTab(t) {
  tab = t; document.querySelectorAll('[role=tab]').forEach(b => { const on = b.id === 't-' + t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $(b.getAttribute('aria-controls')).hidden = !on; });
  const u = new URL(location.href); t === 'now' ? u.searchParams.delete('tab') : u.searchParams.set('tab', t); history.replaceState(null, '', u); draw();
}
const setSido = cd => { const v = sidoOf(cd); document.querySelectorAll('#sido button').forEach(x => x.setAttribute('aria-checked', x.dataset.v === v)); };
async function pick(c) {
  if (c.cd !== cur.cd) setSido(c.cd);
  cur = c; await loadRegion(c.cd);
  const u = new URL(location.href); u.searchParams.delete('gu'); u.searchParams.delete('apt'); const ds = document.documentElement.dataset; if (c.s ? c.s !== ds.apt : (c.cd !== ds.gu || ds.apt)) u.searchParams.set(c.s ? 'apt' : 'gu', c.s || c.cd); history.replaceState(null, '', u);
  draw();
  if (map && tab === 'map') { const a = c.s && info(c.s); if (a?.ll) map.setView(a.ll, Math.max(map.getZoom(), 14)); else if (!c.s && guLayer) guLayer.eachLayer(l => { if (l.feature.properties.cd === c.cd) map.fitBounds(l.getBounds()); }); }
}

// 찾기: 지역 + 단지 한 칸
const norm = t => t.replace(/\s|아파트/g, '').toLowerCase();
let hits = [], sel = -1, idxP = null;
const loadIndex = () => idxP || (idxP = fetch('apt-index.json?v=3390dc47').then(r => r.json()).then(l => { IDX = {}; for (const [q, n, d, g, b] of l) IDX[q] = { n, d, g, p: b ? 1 : 0 }; }));
function suggest() {
  const v = norm($('q').value); sel = -1; hits = [];
  if (v && !IDX) loadIndex().then(suggest);
  if (v) {
    const gu = Object.entries(D.gu).map(([c, g]) => { const n = norm(g.name + (g.alias || '')); return n.includes(v) ? { gu: c, n: g.name, sc: n.indexOf(v) } : null; }).filter(Boolean).sort((a, b) => a.sc - b.sc).slice(0, 3);
    const ap = IDX ? Object.entries(IDX).map(([q, a]) => { const n = norm(a.n), i = n.indexOf(v); return i < 0 ? null : { q, a, sc: (i === 0 ? 0 : 2) + (a.p ? 0 : 1) + n.length / 100 }; }).filter(Boolean).sort((x, y) => x.sc - y.sc).slice(0, 8 - gu.length) : [];
    hits = [...gu, ...ap];
  }
  $('sugg').innerHTML = hits.map((h, i) => `<li role="option" id="o${i}" data-i="${i}" aria-selected="false">${esc(h.gu ? h.n : h.a.n)}<span>${h.gu ? `${sidoOf(h.gu)} · 지역 전체` : `${D.gu[h.a.g].name} ${esc(h.a.d)}${h.a.p ? '' : ' · 거래 적음'}`}</span></li>`).join('')
    || (v && IDX ? '<li aria-disabled="true">찾는 곳이 없습니다. 아직 계산하지 않은 지역일 수 있습니다.</li>' : '');
  $('q').setAttribute('aria-expanded', hits.length > 0);
}
function choose(i) { const h = hits[i]; if (!h) return; $('q').value = ''; hits = []; $('sugg').innerHTML = ''; $('q').setAttribute('aria-expanded', false); $('q').blur(); pick(h.gu ? { cd: h.gu, s: null } : { cd: h.a.g, s: h.q }); }
$('q').addEventListener('input', suggest);
$('q').addEventListener('focus', () => loadIndex().then(suggest), { once: true });
$('q').addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!hits.length) return; sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
    document.querySelectorAll('#sugg li').forEach((li, i) => li.setAttribute('aria-selected', i === sel)); $('q').setAttribute('aria-activedescendant', 'o' + sel); }
  else if (e.key === 'Enter') { e.preventDefault(); choose(sel < 0 ? 0 : sel); }
  else if (e.key === 'Escape') { hits = []; $('sugg').innerHTML = ''; }
});
$('sugg').addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) choose(+li.dataset.i); });
document.addEventListener('click', e => { if (!e.target.closest('.search')) { $('sugg').innerHTML = ''; $('q').setAttribute('aria-expanded', false); } });

const radio = (id, fn) => document.querySelectorAll(`#${id} button`).forEach(b => b.addEventListener('click', () => { document.querySelectorAll(`#${id} button`).forEach(x => x.setAttribute('aria-checked', x === b)); fn(); }));
Promise.all([fetch('data.json?v=3390dc47').then(r => r.json()), fetch('wolse.json?v=3390dc47').then(r => r.ok ? r.json() : W).catch(() => W)]).then(([d, w]) => {
  D = d; W = w;
  document.querySelectorAll('#sido button').forEach(b => { if (!Object.keys(d.gu).some(c => sidoOf(c) === b.dataset.v)) b.hidden = true; });
  if ([...document.querySelectorAll('#sido button')].filter(b => !b.hidden).length < 2) $('sido').dataset.one = 1;
  $('made').textContent = `자료: 국토교통부 실거래가 ${JV.ql(d.quarters[0])}~${JV.ql(d.quarters.at(-1))} · ${d.made} 갱신`;
  ['cash', 'rate', 'save', 'jg', 'my', 'from'].forEach(id => $(id).addEventListener('input', draw));
  radio('yrs', draw); radio('mapMode', paintMap); radio('rankWhat', () => { showAll = false; drawRank(); }); radio('sido', () => { showAll = false; drawRank(); });
  $('condBtn').addEventListener('click', () => { const open = $('condPanel').hidden; $('condPanel').hidden = !open; $('condBtn').setAttribute('aria-expanded', open); $('condBtn').lastElementChild.textContent = open ? '접기' : '바꾸기'; });
  document.querySelectorAll('[role=tab]').forEach(b => b.addEventListener('click', () => setTab(b.id.slice(2))));
  $('more').addEventListener('click', () => { showAll = !showAll; drawRank(); });
  $('rank').addEventListener('click', e => { const tr = e.target.closest('tr[data-k]'); if (!tr) return; const k = tr.dataset.k; pick(D.gu[k] ? { cd: k, s: null } : { cd: A.a[k].g, s: k }); setTab('now'); scrollTo({ top: 0 }); });
  $('toGu').addEventListener('click', () => pick({ cd: (info(cur.s) || {}).g || cur.cd, s: null }));
  const qs = new URLSearchParams(location.search), ds = document.documentElement.dataset, want = qs.get('apt') || (!qs.get('gu') && ds.apt);
  cur.cd = qs.get('gu') || (want ? want.slice(0, 5) : ds.gu || cur.cd);
  if (!D.gu[cur.cd]) cur.cd = '11680';
  setSido(cur.cd);
  const t = qs.get('tab');
  loadRegion(cur.cd).then(async () => {
    if (want && !info(want)) await loadIndex();
    if (want && info(want)) cur = { cd: info(want).g, s: want };
    setTab(['now', 'past', 'map', 'rank'].includes(t) ? t : 'now');
  });
});
