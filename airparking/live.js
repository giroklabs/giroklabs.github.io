// 지금 남은 자리: 에어파킹 중계(parking-api.handlog.kr)에서 받아 보여 준다.
// 못 받거나 3시간 넘게 멈춘 자료면 칸을 숨긴 채 둔다(요금 안내는 그대로).
(function () {
  var box = document.getElementById('live');
  if (!box || !window.fetch) return;
  var code = box.getAttribute('data-airport');
  var api = 'https://parking-api.handlog.kr';
  if (location.hostname === '127.0.0.1') { // 미리보기 때만 로컬 중계
    var q = new URLSearchParams(location.search).get('api');
    if (q && /^http:\/\/127\.0\.0\.1:\d+$/.test(q)) api = q;
  }
  var list = box.querySelector('.live-lots');
  var when = box.querySelector('.live-when');
  var STALE = 3 * 60 * 60 * 1000;

  function fmt(n) { return n.toLocaleString('ko-KR'); }
  function timeKo(iso) {
    var d = new Date(iso);
    return d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Seoul' });
  }
  function level(a, t) {
    var r = t ? a / t : 0;
    return r >= 0.3 ? 'ok' : r >= 0.1 ? 'mid' : 'low';
  }
  function render(d) {
    if (!d || !d.asOf || !d.lots || !d.lots.length || Date.now() - Date.parse(d.asOf) > STALE) { box.hidden = true; return; }
    list.textContent = '';
    d.lots.forEach(function (l) {
      var li = document.createElement('li');
      var name = document.createElement('span'); name.className = 'live-name'; name.textContent = l.name;
      var val = document.createElement('span'); val.className = 'live-val ' + level(l.available, l.total);
      var strong = document.createElement('strong'); strong.textContent = fmt(l.available) + '대';
      var of = document.createElement('small'); of.textContent = ' / ' + fmt(l.total);
      val.appendChild(strong); val.appendChild(of);
      var bar = document.createElement('span'); bar.className = 'live-bar';
      var fill = document.createElement('i'); fill.style.width = Math.min(100, Math.round((l.available / l.total) * 100)) + '%';
      bar.appendChild(fill);
      li.appendChild(name); li.appendChild(val); li.appendChild(bar);
      list.appendChild(li);
    });
    when.textContent = timeKo(d.asOf) + ' 기준';
    box.hidden = false;
  }
  function load() {
    var ctl = window.AbortController ? new AbortController() : null;
    var t = ctl && setTimeout(function () { ctl.abort(); }, 6000);
    fetch(api + '/v1/parking?airport=' + code, ctl ? { signal: ctl.signal } : {})
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(render)
      .catch(function () { box.hidden = true; })
      .then(function () { if (t) clearTimeout(t); });
  }
  load();
  setInterval(function () { if (!document.hidden) load(); }, 120000);
})();
