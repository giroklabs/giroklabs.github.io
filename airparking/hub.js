// 첫 페이지: 공항 단추를 누르면 그 자리에서 남은 자리가 바뀐다(한 번 받은 전체 자료로).
// 고른 공항은 주소 #GMP 와 기기에 기억한다. 자료를 못 받으면 판을 숨기고 요금 안내 목록만 남는다.
(function () {
  var box = document.getElementById('hub');
  if (!box || !window.fetch) return;
  var api = 'https://parking-api.handlog.kr';
  if (location.hostname === '127.0.0.1') {
    var q = new URLSearchParams(location.search).get('api');
    if (q && /^http:\/\/127\.0\.0\.1:\d+$/.test(q)) api = q;
  }
  var STALE = 3 * 60 * 60 * 1000;
  var buttons = [].slice.call(box.querySelectorAll('.hub-tabs button'));
  var list = box.querySelector('.live-lots');
  var when = box.querySelector('.live-when');
  var title = box.querySelector('.hub-title');
  var empty = box.querySelector('.hub-empty');
  var more = box.querySelector('.hub-more a');
  var data = null;
  var codes = buttons.map(function (b) { return b.getAttribute('data-code'); });

  function saved() {
    var h = (location.hash || '').slice(1).toUpperCase();
    if (codes.indexOf(h) >= 0) return h;
    try { var s = localStorage.getItem('airparking.airport'); if (codes.indexOf(s) >= 0) return s; } catch (e) {}
    return codes[0];
  }
  var current = saved();

  function fmt(n) { return n.toLocaleString('ko-KR'); }
  function level(a, t) { var r = t ? a / t : 0; return r >= 0.3 ? 'ok' : r >= 0.1 ? 'mid' : 'low'; }
  function timeKo(iso) { return new Date(iso).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Seoul' }); }

  function show(code) {
    current = code;
    var btn = buttons[codes.indexOf(code)];
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
    title.textContent = btn.getAttribute('data-name') + ' 남은 자리';
    more.href = './' + btn.getAttribute('data-slug') + '.html';
    more.textContent = btn.getAttribute('data-name') + ' 요금·주차장 안내 보기';
    var a = data && data.airports && data.airports[code];
    var fresh = a && a.asOf && a.lots && a.lots.length && Date.now() - Date.parse(a.asOf) <= STALE;
    list.textContent = '';
    empty.hidden = !!fresh;
    when.textContent = fresh ? timeKo(a.asOf) + ' 기준' : '';
    if (fresh) a.lots.forEach(function (l) {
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
  }

  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      var code = b.getAttribute('data-code');
      show(code);
      try { localStorage.setItem('airparking.airport', code); } catch (e) {}
      if (history.replaceState) history.replaceState(null, '', '#' + code);
    });
  });
  window.addEventListener('hashchange', function () {
    var h = location.hash.slice(1).toUpperCase();
    if (codes.indexOf(h) >= 0 && h !== current) show(h);
  });

  function load() {
    var ctl = window.AbortController ? new AbortController() : null;
    var t = ctl && setTimeout(function () { ctl.abort(); }, 6000);
    fetch(api + '/v1/parking', ctl ? { signal: ctl.signal } : {})
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.airports) { if (!data) box.hidden = true; return; }
        data = d; box.hidden = false; show(current);
      })
      .catch(function () { if (!data) box.hidden = true; })
      .then(function () { if (t) clearTimeout(t); });
  }
  load();
  setInterval(function () { if (!document.hidden) load(); }, 120000);
})();
