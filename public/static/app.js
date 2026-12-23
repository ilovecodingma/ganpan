// 간판의 작은 글씨 — 화면에서 바로 이어 하는 일: 물을 말 복사, 후보 담기, 내 위치에서 가까운 전문의 의원, 지난번 본 뒤 달라진 곳.
// 내용은 서버가 그린 HTML 에 이미 있고, 이 파일이 없어도 읽고 전화·지도 연결은 된다.
(function () {
  'use strict';
  var KEY = 'ganpan.saved.v1';
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function store(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function count() {
    var b = document.getElementById('savedCount'); if (!b) return;
    var n = Object.keys(load()).length; b.hidden = n === 0; b.textContent = String(n);
  }
  function flash(btn, text) {
    if (btn._t) clearTimeout(btn._t); else btn._old = btn.textContent;
    btn.textContent = text;
    btn._t = setTimeout(function () { btn.textContent = btn._old; btn._t = null; }, 2200);
  }
  function fetchJson(url, onSlow) {
    var ctl = new AbortController();
    var slow = setTimeout(onSlow, 4000);
    var kill = setTimeout(function () { ctl.abort(); }, 12000);
    return fetch(url, { signal: ctl.signal, headers: { accept: 'application/json' } }).then(function (r) {
      if (!r.ok) throw new Error('http');
      return r.json();
    }).finally(function () { clearTimeout(slow); clearTimeout(kill); });
  }

  // 맞혀 보기: 이름만 보고 고르면 그 병원의 간판을 펼치고, 다 고르면 맞힌 수를 적는다
  var quiz = document.getElementById('quiz');
  if (quiz) {
    var qDone = 0, qOk = 0, qTotal = quiz.querySelectorAll('.quiz__q').length;
    quiz.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-g]'); if (!b) return;
      var li = b.closest('.quiz__q'); if (!li || li.getAttribute('data-done')) return;
      var right = b.getAttribute('data-g') === li.getAttribute('data-a');
      li.setAttribute('data-done', '1'); li.classList.add(right ? 'quiz__q--ok' : 'quiz__q--no');
      b.setAttribute('aria-pressed', 'true');
      Array.prototype.forEach.call(li.querySelectorAll('[data-g]'), function (x) { x.disabled = true; });
      var r = li.querySelector('.quiz__r'); r.hidden = false; r.textContent = right ? '맞혔습니다.' : '아닙니다.';
      var det = li.querySelector('details'); det.open = true;
      try { det.querySelector('summary').focus({ preventScroll: true }); } catch (e) { /* 초점을 못 옮겨도 답은 펼쳐져 있다 */ }
      qDone++; if (right) qOk++;
      if (qDone < qTotal) return;
      var box = document.getElementById('quizScore'); if (!box) return;
      box.querySelector('.quiz__n').textContent = qTotal + '곳 중 ' + qOk + '곳을 맞혔습니다.';
      document.getElementById('quizShare').setAttribute('data-copy', (quiz.getAttribute('data-share') || '').replace('{n}', String(qOk)));
      box.hidden = false;
    });
  }

  // 전화로 물을 말 복사
  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-copy]'); if (!btn) return;
    var text = btn.getAttribute('data-copy');
    var done = function () { flash(btn, '복사했습니다'); };
    // 복사가 막힌 브라우저에서는 문장을 단추 아래에 펼쳐 고른 채로 보여 준다
    var fail = function () {
      var box = btn.parentNode.querySelector('.copybox');
      if (!box) { box = document.createElement('textarea'); box.className = 'copybox'; box.readOnly = true; box.rows = 3; box.setAttribute('aria-label', '복사할 글'); btn.parentNode.appendChild(box); }
      box.value = text; box.focus(); box.select();
      flash(btn, '아래에서 복사');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fail); else fail();
  });

  // 후보에 담기 / 빼기
  function paint(btn, on) { btn.setAttribute('aria-pressed', on ? 'true' : 'false'); btn.textContent = on ? '담음' : '담기'; btn.title = on ? '다시 누르면 후보에서 뺍니다' : '내 후보에 담습니다'; }
  var saved = load();
  Array.prototype.forEach.call(document.querySelectorAll('[data-save]'), function (b) { paint(b, !!saved[b.getAttribute('data-save')]); });
  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-save]'); if (!btn) return;
    var all = load(); var id = btn.getAttribute('data-save');
    if (all[id]) delete all[id]; else all[id] = { name: btn.getAttribute('data-name'), slug: btn.getAttribute('data-slug') || '', at: Date.now() };
    if (!store(all)) { flash(btn, '이 기기에 저장하지 못했습니다'); return; }
    paint(btn, !!all[id]); count();
  });
  count();

  // 지금 서 있는 건물: 위치를 한 번 받아 소수 넷째 자리(약 10m)까지만 본문에 실어 /here 로 보낸다. 주소창에는 남지 않는다
  document.addEventListener('submit', function (ev) {
    var form = ev.target.closest('[data-here]'); if (!form) return;
    var lat = form.elements.lat; var lng = form.elements.lng;
    if (lat.value && lng.value) return;
    ev.preventDefault();
    var st = form.querySelector('.geo__st'); var btn = form.querySelector('button');
    if (!navigator.geolocation) { st.textContent = '이 브라우저는 위치를 알려 주지 않습니다.'; st.appendChild(exLink()); return; }
    btn.disabled = true; st.textContent = '위치를 묻는 중…';
    navigator.geolocation.getCurrentPosition(function (pos) {
      lat.value = pos.coords.latitude.toFixed(4); lng.value = pos.coords.longitude.toFixed(4);
      st.textContent = '가장 가까운 병원 건물을 찾는 중…';
      form.submit();
    }, function (err) {
      btn.disabled = false;
      st.textContent = err && err.code === 1 ? '위치를 허용하지 않았습니다. 허용하지 않아도 예시는 볼 수 있습니다.' : '위치를 받지 못했습니다. 잠시 뒤 다시 눌러 주세요.';
      st.appendChild(exLink());
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  });
  function exLink() { var a = el('a', '', '예시 보기'); a.href = '/here'; a.style.marginLeft = '6px'; return a; }
  // 뒤로 돌아왔을 때 지난번 위치가 그대로 다시 가지 않게 비운다
  window.addEventListener('pageshow', function () {
    var forms = document.querySelectorAll('[data-here]');
    for (var i = 0; i < forms.length; i++) { forms[i].elements.lat.value = ''; forms[i].elements.lng.value = ''; var b = forms[i].querySelector('button'); if (b) b.disabled = false; }
  });

  // 내 위치에서 가까운 순
  function dist(d) { return d < 1000 ? d + 'm' : (d / 1000).toFixed(1) + 'km'; }
  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-geo]'); if (!btn) return;
    var sec = btn.closest('.near'); var st = sec.querySelector('.geo__st'); var list = sec.querySelector('.near__l');
    var called = (sec.dataset.called || '').split(',');
    if (!navigator.geolocation) { st.textContent = '이 브라우저는 위치를 알려 주지 않습니다. 아래는 전문의가 많은 순입니다.'; return; }
    btn.disabled = true; st.textContent = '위치를 묻는 중…';
    navigator.geolocation.getCurrentPosition(function (pos) {
      st.textContent = '가까운 곳을 찾는 중…';
      // 거리 계산에만 쓰도록 소수 셋째 자리(약 100m)까지만 보낸다
      var url = '/api/near?leaf=' + encodeURIComponent(sec.dataset.leaf) + '&sido=' + encodeURIComponent(sec.dataset.sido) + '&lat=' + pos.coords.latitude.toFixed(3) + '&lng=' + pos.coords.longitude.toFixed(3);
      fetchJson(url, function () { st.textContent = '오래 걸리고 있습니다. 계속 기다리는 중…'; }).then(function (d) {
        btn.disabled = false;
        if (!d.items || !d.items.length) { st.textContent = '가까운 곳을 찾지 못했습니다. 아래는 전문의가 많은 순입니다.'; return; }
        list.textContent = '';
        d.items.forEach(function (it) {
          var li = el('li', 'near__i');
          li.appendChild(el('span', 'near__nm', it.name)); li.appendChild(document.createTextNode(' '));
          li.appendChild(el('span', 'near__sp', d.word + ' 전문의 ' + it.sp + '명'));
          if (called.indexOf(it.id) >= 0) { li.appendChild(document.createTextNode(' ')); li.appendChild(el('span', 'near__ai', 'AI가 부른 곳')); }
          var ad = el('span', 'near__ad', it.addr + ' · '); ad.appendChild(el('b', '', dist(it.d))); li.appendChild(ad);
          var tel = String(it.tel || '').replace(/[^0-9]/g, '');
          if (tel.length >= 8 && (tel[0] === '0' || tel[0] === '1')) { var a = el('a', 'btn btn--sm', '전화'); a.href = 'tel:' + tel; li.appendChild(a); }
          var m = el('a', 'btn btn--sm', '지도'); m.href = 'https://map.naver.com/p/search/' + encodeURIComponent(it.name); m.rel = 'noopener nofollow'; li.appendChild(m);
          list.appendChild(li);
        });
        st.textContent = '내 위치에서 가까운 순 ' + d.items.length + '곳(AI가 부른 곳 포함). 위치는 저장하지 않습니다.';
      }, function () {
        btn.disabled = false; st.textContent = '목록을 받지 못했습니다. 잠시 뒤 다시 눌러 주세요. 아래는 전문의가 많은 순입니다.';
      });
    }, function (err) {
      btn.disabled = false;
      st.textContent = err && err.code === 1 ? '위치 권한이 꺼져 있습니다. 아래는 전문의가 많은 순입니다.' : '위치를 받지 못했습니다. 다시 눌러 보세요. 아래는 전문의가 많은 순입니다.';
    }, { timeout: 8000, maximumAge: 300000 });
  });

  function weekLabel(d) { var p = String(d).split('-'); return p.length === 3 ? Number(p[0]) + '년 ' + Number(p[1]) + '월 ' + Number(p[2]) + '일 주' : String(d); }

  // 지난번 본 뒤 달라진 곳: 질문 쪽을 볼 때 그 주에 불린 병원을 이 기기에만 적어 두고, 새 주 측정을 보면 새로 불린 곳과 빠진 곳을 알린다
  var SEEN = 'ganpan.seen.v1';
  function loadSeen() { try { return JSON.parse(localStorage.getItem(SEEN) || '{}') || {}; } catch (e) { return {}; } }
  function storeSeen(v) {
    var keys = Object.keys(v).sort(function (a, b) { return (v[b].at || 0) - (v[a].at || 0); });
    keys.slice(12).forEach(function (k) { delete v[k]; });          // 질문·건물 12개까지만 적어 둔다
    try { localStorage.setItem(SEEN, JSON.stringify(v)); } catch (e) { /* 저장이 막힌 브라우저에서는 알림만 없다 */ }
  }
  // 건물 쪽(/b/{번호})도 같은 방식으로 적는다: 열쇠는 b/{번호}, 적는 것은 그 건물에서 AI가 부른 층(위치로 연 /here 는 적지 않는다)
  var bldg = document.querySelector('.bldg[data-q], .bldg[data-b]');
  if (bldg) {
    var isB = bldg.hasAttribute('data-b');
    var seen = loadSeen(); var slug = isB ? 'b/' + bldg.getAttribute('data-b') : bldg.getAttribute('data-q'); var week = bldg.getAttribute('data-week');
    var now = {};
    if (isB) {
      Array.prototype.forEach.call(bldg.querySelectorAll('li.floor'), function (li) {
        if (!li.querySelector('.who .ai')) return;
        var nm = li.querySelector('.sign__nm');
        now[li.id.replace(/^h-/, '')] = (nm && nm.textContent) || '이름 없음';
      });
    } else Array.prototype.forEach.call(bldg.querySelectorAll('[data-save]'), function (b) { now[b.getAttribute('data-save')] = b.getAttribute('data-name'); });
    var prev = seen[slug]; var box = document.getElementById('since');
    if (prev && prev.w && prev.w < week && box) {
      var added = Object.keys(now).filter(function (id) { return !prev.ids[id]; });
      var gone = Object.keys(prev.ids).filter(function (id) { return !now[id]; });
      var p = el('p', '', (isB ? '지난번에 이 건물을 본 것은 ' : '지난번에 이 쪽을 본 것은 ') + weekLabel(prev.w) + ' 측정이었습니다. ');
      if (!added.length && !gone.length) p.appendChild(document.createTextNode('그 뒤 새 측정이 나왔지만 AI가 부른 곳은 같습니다.'));
      else {
        p.appendChild(document.createTextNode('그 뒤 새로 불린 곳 ')); p.appendChild(el('b', '', added.length + '곳'));
        p.appendChild(document.createTextNode(', 빠진 곳 ')); p.appendChild(el('b', '', gone.length + '곳')); p.appendChild(document.createTextNode('.'));
      }
      box.appendChild(p);
      if (gone.length) box.appendChild(el('p', '', '빠진 곳: ' + gone.slice(0, 8).map(function (id) { return prev.ids[id]; }).join(', ') + (gone.length > 8 ? ' 외 ' + (gone.length - 8) + '곳' : '')));
      added.forEach(function (id) {
        var li = document.getElementById('h-' + id); var who = li && li.querySelector('.who');
        if (who) li.insertBefore(el('p', 'floor__new', '지난번 본 뒤 새로 불림'), who);
      });
      box.hidden = false;
    }
    // 같은 주를 다시 보면 본 때만 고치고, 새 주를 보면 그 주의 목록으로 바꿔 적는다
    seen[slug] = { w: week, t: bldg.getAttribute('data-title') || '', ids: now, at: Date.now() };
    storeSeen(seen);
  }
  // 첫 화면: 지난번에 본 질문. 그 뒤 새 주 측정이 나왔으면 그렇다고 적는다
  var recent = document.getElementById('recent');
  if (recent) {
    var all = loadSeen(); var cur = recent.getAttribute('data-week') || '';
    var list = Object.keys(all).sort(function (a, b) { return (all[b].at || 0) - (all[a].at || 0); }).slice(0, 4);
    list.forEach(function (k) {
      var s = all[k]; var isBk = /^b\/[0-9a-f]{12}$/.test(k);
      if (!s || !s.w || (!isBk && !/^[a-z0-9-]+--[a-z0-9-]+$/.test(k))) return;
      var li = el('li'); var a = el('a', 'rows__a'); a.href = isBk ? '/' + k : '/q/' + k;
      a.appendChild(el('span', 'rows__n', s.t || k));
      var v = el('span', 'rows__v', weekLabel(s.w) + ' 측정을 봄');
      if (cur && s.w < cur) { v.appendChild(document.createTextNode(' · ')); v.appendChild(el('b', '', '새 측정이 나왔습니다')); }
      a.appendChild(v); li.appendChild(a); document.getElementById('recent-l').appendChild(li);
    });
    if (document.getElementById('recent-l').children.length) recent.hidden = false;
  }

  // 내 후보
  var my = document.querySelector('[data-my]');
  function renderMy() {
    var all = load(); var ids = Object.keys(all);
    my.textContent = '';
    if (!ids.length) { my.appendChild(document.getElementById('my-empty').content.cloneNode(true)); return; }
    my.appendChild(el('p', 'empty__t', '담아 둔 병원 ' + ids.length + '곳을 읽는 중…'));
    fetchJson('/api/h?ids=' + ids.join(','), function () { my.firstChild.textContent = '오래 걸리고 있습니다. 계속 기다리는 중…'; }).then(function (d) {
      my.textContent = '';
      d.items.forEach(function (it) {
        var s = all[it.id] || {}; var box = el('div', 'my__i');
        if (it.gone) {
          box.appendChild(el('p', 'empty__t', (s.name || '담아 둔 병원') + ' — 이번 주 자료에 없습니다'));
        } else {
          var a = el('a', 'near__nm', it.name); a.href = '/h/' + it.id + (s.slug ? '?from=' + encodeURIComponent(s.slug) : ''); box.appendChild(a);
          box.appendChild(el('p', 'facts', it.subj.length ? it.subj.join(' · ') : '등록된 전문의 과목 없음'));
          box.appendChild(el('p', 'who', it.addr + (it.tel ? ' · ' + it.tel : '')));
          var sig = it.mentions.map(function (m) { return m.slug + ':' + m.ai; }).sort().join('|');
          // 자료를 보여 주는 곳마다 GenRank.com 의 그 질문 쪽 링크와 측정 주를 붙인다
          var line = el('p', 'who', 'AI가 부른 질문 ' + it.mentions.length + '개');
          if (it.mentions.length) {
            line.appendChild(document.createTextNode(' · 출처: '));
            var g = el('a', '', 'GenRank.com에서 보기'); g.href = 'https://www.genrank.com/ko-kr/q/' + encodeURIComponent(it.mentions[0].slug); g.rel = 'noopener'; line.appendChild(g);
            line.appendChild(document.createTextNode(' ')); line.appendChild(el('span', 'wk', weekLabel(it.mentions[0].week)));
          }
          box.appendChild(line);
          if (s.sig !== undefined && s.sig !== sig) box.appendChild(el('p', 'my__chg', '지난번 본 뒤 AI가 부른 질문이 바뀌었습니다'));
          s.sig = sig; s.week = d.week; all[it.id] = s;
        }
        var rm = el('button', 'btn btn--sm', '빼기'); rm.type = 'button';
        rm.addEventListener('click', function () { var cur = load(); delete cur[it.id]; store(cur); count(); renderMy(); });
        box.appendChild(rm); my.appendChild(box);
      });
      store(all);
    }, function () {
      my.textContent = '';
      var box = el('div', 'empty'); box.appendChild(el('p', 'empty__t', '담아 둔 병원을 읽지 못했습니다.'));
      var again = el('button', 'btn', '다시 읽기'); again.type = 'button'; again.addEventListener('click', renderMy); box.appendChild(again);
      my.appendChild(box);
    });
  }
  if (my) renderMy();
})();
