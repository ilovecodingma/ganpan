// 「지금 서 있는 건물」: 주소에서 건물과 층을 읽고, 좌표에서 가까운 건물을 세우고, 쪽으로 그린다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cellOf, cellsNear, inKorea, distance, splitAddr, shortAddr, floorOf, buildingsNear, buildingStats, buildingOf, buildingIndex, addrKey, bid, distanceLabel, HERE_FAR, CELL_LAT } from '../src/here.js';
import { signAll, hereBody, hereTally, demoPicks } from '../src/render.js';
import { handleFetch } from '../src/app.js';
import { row, miniAssets, HERE_ROWS, HERE_AT } from './helpers.mjs';

const site = await miniAssets();
const env = { ASSETS: site.assets, GENRANK_API_KEY: 'grk_test_SECRET', ADMIN_TOKEN: 'admin-secret', SITE_ORIGIN: 'https://ganpan.example' };
const get = async (p, init) => { const res = await handleFetch(new Request('https://ganpan.example' + p, init), env, {}); return { res, text: await res.text() }; };
const post = (body) => get('/here', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body });
const floors = (t) => (t.match(/<li class="floor /g) || []).length;

test('층 표기 읽기: 층·범위·여러 층·지하·호수, 읽지 못하면 비워 둔다', () => {
  const cases = {
    '3층': [3, '3F'], 'A동 3층': [3, '3F'], '5층 501호': [5, '5F'], '101동 3층': [3, '3F'],
    '3~5층': [5, '3~5F'], '3-4층': [4, '3~4F'], '2층~3층': [3, '2~3F'],
    '2,3층': [3, '2·3F'], '2층, 3층': [3, '2·3F'], '10,11층': [11, '10·11F'],
    '지하1층': [-1, 'B1'], 'B1층': [-1, 'B1'], 'B1~3(일부)층': [3, 'B1~3F'], '1일부층': [1, '1F'],
    '302호': [3, '3F'], '201~204호': [2, '2F'], '1201호': [12, '12F'], 'B101호': [-1, 'B1'],
    '': [null, ''], '상가2호': [null, ''], '2015층': [null, ''],
  };
  for (const [text, [top, label]] of Object.entries(cases)) assert.deepEqual(floorOf(text), { top, label }, text);
});

test('주소 가르기: 쉼표 앞이 건물, 뒤가 층·호수, 괄호 안 동 이름 뒤가 건물 이름', () => {
  assert.deepEqual(splitAddr('서울특별시 강남구 테헤란로 123, 5층 501호 (역삼동, 가나빌딩)'), { key: '서울특별시 강남구 테헤란로 123', detail: '5층 501호', name: '가나빌딩' });
  assert.deepEqual(splitAddr('부산광역시 사하구 다대로 263,  5층  (장림동)'), { key: '부산광역시 사하구 다대로 263', detail: '5층', name: '' });
  assert.deepEqual(splitAddr('강원특별자치도 어디군 무슨길 3 (어디리)'), { key: '강원특별자치도 어디군 무슨길 3', detail: '', name: '' });
  assert.deepEqual(splitAddr(''), { key: '', detail: '', name: '' });
  assert.equal(shortAddr('서울특별시 강남구 테헤란로 123'), '강남구 테헤란로 123');
  assert.equal(shortAddr('경기도 성남시 분당구 황새울로 12'), '성남시 분당구 황새울로 12');
});

test('격자: 좌표는 한 칸에 들고, 둘레 500m 는 우리나라 어디서나 많아야 네 칸', () => {
  const [a, g] = cellOf(HERE_AT.lat, HERE_AT.lng);
  assert.deepEqual(cellOf(HERE_AT.lat + CELL_LAT, HERE_AT.lng), [a + 1, g]);
  for (const [lat, lng] of [[37.50498, 127.04916], [35.15775, 129.0592], [33.5, 126.5], [37.5, 127.0], [38.6, 128.4], [37.5099, 127.0124], [37.5001, 127.0001]]) {
    const cells = cellsNear(lat, lng, HERE_FAR);
    assert.ok(cells.length >= 1 && cells.length <= 4, String(cells.length));
    assert.ok(cells.some((c) => c[0] === cellOf(lat, lng)[0] && c[1] === cellOf(lat, lng)[1]));
  }
  assert.ok(inKorea(37.5, 127)); assert.ok(!inKorea(35.6, 139.7)); assert.ok(!inKorea(NaN, 127)); assert.ok(!inKorea(0, 0));
  assert.ok(Math.abs(distance(37.5, 127, 37.501, 127) - 111) <= 1);
  assert.equal(distanceLabel(8), '바로 앞'); assert.equal(distanceLabel(44), '약 40m'); assert.equal(distanceLabel(318), '약 320m');
});

test('가까운 건물: 같은 도로명 주소를 한 건물로 묶고 높은 층부터 놓는다. 먼 건물은 뺀다', () => {
  const list = buildingsNear([...HERE_ROWS, HERE_ROWS[0]], HERE_AT.lat, HERE_AT.lng);   // 같은 병원이 두 칸에서 겹쳐 와도 한 번만
  assert.deepEqual(list.map((b) => b.key), ['서울특별시 강남구 시험로 10', '서울특별시 강남구 시험로 20']);
  const [b0, b1] = list;
  assert.equal(b0.name, '가람빌딩'); assert.equal(b0.total, 4); assert.ok(b0.d < 15);
  assert.deepEqual(b0.floors.map((f) => f.label), ['5F', '3F', '2F', '']);               // 층을 읽지 못한 곳은 맨 아래
  assert.deepEqual(b0.floors.map((f) => f.row[1]), ['가람피부과의원', '다솜의원', '시험내과의원', '시험치과의원']);
  assert.equal(b1.total, 1); assert.ok(b1.d > 100 && b1.d < 120, String(b1.d));
  // 옆 건물로 치는 거리를 줄이면 가장 가까운 한 채만
  assert.equal(buildingsNear(HERE_ROWS, HERE_AT.lat, HERE_AT.lng, { near: 50 }).length, 1);
  // 그릴 층 수를 줄여도 등록된 곳 수는 그대로 센다
  const cut = buildingsNear(HERE_ROWS, HERE_AT.lat, HERE_AT.lng, { floors: 2 })[0];
  assert.equal(cut.floors.length, 2); assert.equal(cut.total, 4);
  // 가장 가까운 건물이 500m 보다 멀면 아무것도 세우지 않는다. 그 건물 앞에서는 세운다
  assert.deepEqual(buildingsNear(HERE_ROWS, 37.52, 127.03), []);
  assert.deepEqual(buildingsNear(HERE_ROWS, 37.49, 127.07).map((b) => b.key), ['서울특별시 강남구 먼길 1']);
  // 좌표가 없는 행은 건너뛴다
  assert.deepEqual(buildingsNear([row('x1', '좌표없는의원', { x: 0, y: 0 })], HERE_AT.lat, HERE_AT.lng), []);
});

test('진료과를 정하지 않은 간판: 의원이 이름에 넣지 못한 진료과목은 모두 작은 글씨로', () => {
  const jr = String(signAll(row('x', '다솜의원', { subj: { 0: 0, 1: 0 } })));
  assert.match(jr, /class="sign sign--jr"/); assert.match(jr, /<span class="sign__jr">진료과목 <b>피부과·성형외과<\/b><\/span>/);
  const own = String(signAll(row('x', '가람피부과의원', { subj: { 0: 2, 1: 0 } })));
  assert.match(own, /<span class="sign__jr">진료과목 <b>성형외과<\/b><\/span>/);       // 이름에 든 피부과는 작은 글씨로 다시 적지 않는다
  assert.doesNotMatch(String(signAll(row('x', '가람피부과의원', { subj: { 0: 2 } }))), /sign__jr/);
  assert.doesNotMatch(String(signAll(row('x', '시험내과의원', { subj: {} }))), /sign__jr/);
  assert.doesNotMatch(String(signAll(row('x', '큰병원', { kind: '병원', subj: { 0: 1 } }))), /sign__jr/);   // 작은 글씨 규칙은 의원에만 적용해 그린다
  assert.ok(!String(signAll(row('x', '<img src=x>의원', { subj: { 0: 0 } }))).includes('<img'));
});

test('건물 쪽 그리기: 가까운 건물의 층마다 등록 사실과 AI가 부른 곳인지, 옆 건물은 접어 둔다', () => {
  const list = buildingsNear(HERE_ROWS, HERE_AT.lat + 0.0004, HERE_AT.lng);
  const called = new Set(['aaaaaaaaaa01', 'aaaaaaaaaa02']);
  const mentions = { aaaaaaaaaa01: { n: 2, slug: 'services-health-dermatology--seoul-gangnam', k: 3, of: 6, week: '2026-12-20', text: '강남구 피부과 추천' } };
  const o = { state: 'mine', list, called, mentions, week: '2026-12-20', regMonth: '2026-09', qCount: 646, exLabel: '예시 자리' };
  assert.deepEqual(hereTally(list[0], called), { shown: 4, ai: 2, jr: 1, fresh: 0 });
  assert.equal(hereTally(list[0], called, { aaaaaaaaaa02: { fresh: true }, cccccccccc01: { fresh: true } }).fresh, 1);   // 부르지 않은 곳은 세지 않는다
  const t = String(hereBody(o));
  assert.match(t, /가장 가까운 병원 건물은 <b>강남구 시험로 10<\/b> 가람빌딩, 여기서 <b>약 40m<\/b>입니다\./);
  assert.match(t, /등록된 병·의원 <b>4곳<\/b> 가운데 이번 주에 AI가 부른 곳은 <b>2곳<\/b>, 간판에 작은 글씨 「진료과목」이 붙는 의원은 <b class="hl">1곳<\/b>입니다/);
  assert.equal(floors(t), 5);
  // 부른 곳: 질문 이름, 부른 AI 수, GenRank.com 질문 쪽 링크, 측정 주, 담기
  assert.match(t, /<b class="ai">AI가 부른 곳<\/b> 「강남구 피부과 추천」에 AI 6곳 중 <b>3곳<\/b>, 부른 질문은 모두 2개\s+<a class="src" href="https:\/\/www\.genrank\.com\/ko-kr\/q\/services-health-dermatology--seoul-gangnam" rel="noopener">GenRank\.com에서 보기<\/a> <span class="wk">2026년 12월 20일 주<\/span>/);
  assert.match(t, /data-save="aaaaaaaaaa01"/);
  // 부른 곳인데 자세히 읽지 못한 층은 병원 쪽으로 잇는다
  assert.match(t, /<b class="ai">AI가 부른 곳<\/b> <a href="\/h\/aaaaaaaaaa02">부른 질문 보기<\/a>/);
  assert.equal((t.match(/이번 주 AI가 부르지 않은 곳/g) || []).length, 3);
  // 층 팻말은 등록 주소의 층, 창은 과목을 가리지 않은 전문의 수
  assert.match(t, /<span class="plate" aria-hidden="true">5F<\/span>/); assert.match(t, /<span class="plate" aria-hidden="true">–<\/span>/);
  assert.match(t, /aria-label="등록 전문의 2명"/); assert.match(t, /<b>피부과 전문의 등록 없음 · 성형외과 전문의 등록 없음<\/b>/);
  assert.match(t, /<b>전문의 1명<\/b> · 의사 1명/);                                       // 다루는 아홉 과목 밖(내과)
  assert.match(t, /<li class="floor floor--off" id="h-aaaaaaaaaa02">/);                  // 간판에 올린 두 과목 모두 전문의가 없는 의원
  assert.match(t, /<li class="floor floor--na" id="h-cccccccccc02">[\s\S]*?<b>치과의원입니다 · 의과 전문의 자료와 견주지 않음<\/b>/);   // 치과는 판단하지 않고 창도 그리지 않는다
  assert.equal((t.match(/class="win"/g) || []).length, 4);
  assert.match(t, /<details class="side__b"><summary><b>강남구 시험로 20<\/b> <span class="side__m">약 \d+m · 병·의원 1곳 · AI가 부른 곳 0곳<\/span><\/summary>/);
  assert.match(t, /name="lat" value=""/); assert.match(t, /지금 자리에서 다시 찾기/);
  // 바로 앞이면 거리 대신 「앞」이라고 적는다
  assert.match(String(hereBody({ ...o, list: buildingsNear(HERE_ROWS, HERE_AT.lat, HERE_AT.lng) })), /지금 서 있는 곳은 <b>강남구 시험로 10<\/b> 가람빌딩 앞입니다\./);
  // 가까운 건물이 없을 때
  const none = String(hereBody({ ...o, list: [] }));
  assert.match(none, /여기서 500m 안에 등록된 병·의원이 없습니다\./); assert.equal(floors(none), 0);
  // 한 곳뿐인 건물
  const one = String(hereBody({ ...o, list: buildingsNear(HERE_ROWS, 37.49, 127.07), called: new Set() }));
  assert.match(one, /이 건물에 등록된 병·의원은 한 곳이고, 이번 주에 AI가 부르지 않은 곳입니다\./);
});

test('/here: 위치 없이 열면 예시 자리의 건물, 위치를 보내면 그 자리의 건물. 위치는 화면과 주소에 남기지 않는다', async () => {
  const ex = await get('/here');
  assert.equal(ex.res.status, 200); assert.doesNotMatch(ex.text, /<meta name="robots" content="noindex/);
  assert.match(ex.text, /예시로 고른 자리\(서울 선릉역 사거리\)에서 가장 가까운 병원 건물은 <b>강남구 시험로 10<\/b>/);
  assert.equal(floors(ex.text), 5); assert.match(ex.text, /내 위치로 보기/);
  assert.match(ex.text, /「강남구 피부과 추천」에 AI 6곳 중 <b>1곳<\/b>/);                 // 지어낸 질문에서 가람피부과의원을 부른 AI는 한 곳
  assert.match(ex.text, /<link rel="canonical" href="https:\/\/ganpan\.example\/here">/);

  const mine = await post('lat=37.5059&lng=127.0492');                                     // 「시험로 20」 앞
  assert.equal(mine.res.status, 200); assert.equal(mine.res.headers.get('cache-control'), 'no-store');
  assert.match(mine.text, /<meta name="robots" content="noindex/);
  assert.match(mine.text, /(지금 서 있는 곳은|가장 가까운 병원 건물은) <b>강남구 시험로 20<\/b>/);
  assert.match(mine.text, /<details class="side__b"><summary><b>강남구 시험로 10<\/b> 가람빌딩/);
  assert.ok(!mine.text.includes('37.5059') && !mine.text.includes('127.0492'), '보낸 좌표를 화면에 되돌려 적지 않는다');

  const nopos = await post('lat=&lng=');
  assert.match(nopos.text, /위치를 받지 못해 예시를 보여 드립니다\./); assert.equal(floors(nopos.text), 5);
  const out = await post('lat=35.68&lng=139.76');
  assert.match(out.text, /우리나라 밖의 위치라 예시를 보여 드립니다\./);
  const bad = await post('lat=abc&lng=127');
  assert.match(bad.text, /위치를 받지 못해 예시를 보여 드립니다\./);
  const empty = await post('lat=36.0&lng=128.9');
  assert.equal(empty.res.status, 200); assert.match(empty.text, /여기서 500m 안에 등록된 병·의원이 없습니다\./);
  assert.equal((await get('/here', { method: 'PUT' })).res.status, 405);
});

test('첫 화면: 고르기 칸 아래에 위치 단추와, 강남 피부과 질문의 건물 세 층이 바로 서 있다', async () => {
  const { text } = await get('/');
  assert.match(text, /<form class="here" action="\/here" method="post" data-here>/);
  assert.match(text, /지금 서 있는 건물의 간판 보기/);
  assert.match(text, /<section class="demo" aria-labelledby="demo-h">\s*<h2 class="h2" id="demo-h">「강남 피부과 추천해 줘」에 AI가 부른 건물<\/h2>/);
  const demo = text.slice(text.indexOf('<section class="demo"'), text.indexOf('</section>', text.indexOf('<section class="demo"')));
  assert.equal(floors(demo), 2);                                                            // 지어낸 질문에는 맞은 병원이 두 곳뿐
  assert.match(demo, /href="\/q\/services-health-dermatology--seoul-gangnam#h-aaaaaaaaaa01"/);
  assert.match(demo, /GenRank\.com에서 보기<\/a> <span class="wk">2026년 12월 20일 주<\/span>/);
  assert.match(demo, /<a class="btn" href="\/q\/services-health-dermatology--seoul-gangnam">2층 모두 보기<\/a>/);
  assert.ok(text.indexOf('class="pick pick--home"') < text.indexOf('class="here"') && text.indexOf('class="here"') < text.indexOf('class="demo"'));
  assert.match(text, /<a href="\/here">지금 여기<\/a>/);
});

test('본보기 건물에 세울 층: 가장 여러 AI가 부른 두 곳과, 전문의 등록이 없는 곳 가운데 가장 여러 AI가 부른 한 곳', () => {
  const D = 'services-health-dermatology';
  const mk = (n, subj) => ({ id: 'h' + n, st: 'one', m: [0] });
  const hosp = {
    h1: row('h1', '가피부과의원', { subj: { 0: 1 } }), h2: row('h2', '나피부과의원', { subj: { 0: 1 } }), h3: row('h3', '다피부과의원', { subj: { 0: 2 } }),
    h4: row('h4', '라의원', { subj: { 0: 0 }, sp: 0, gp: 1, doctors: 1 }), h5: row('h5', '마의원', { subj: { 0: 0 }, sp: 0, gp: 1, doctors: 1 }),
  };
  const q = { leaf: D, hosp, items: [mk(1), mk(2), { id: 'skip', st: 'none' }, mk(3), mk(4), mk(5)] };
  assert.deepEqual(demoPicks(q).map((x) => [x.it.id, x.n, x.zero]), [['h1', 5, false], ['h2', 4, false], ['h4', 2, true]]);
  // 등록 없는 곳이 없으면 위에서 세 곳
  const all = { leaf: D, hosp, items: [mk(1), mk(2), mk(3)] };
  assert.deepEqual(demoPicks(all).map((x) => [x.it.id, x.n]), [['h1', 3], ['h2', 2], ['h3', 1]]);
  assert.deepEqual(demoPicks({ leaf: D, hosp, items: [] }), []);
});

test('건물 쪽의 층: 창에는 불이 켜졌는데 간판의 과목에는 전문의가 없으면 다른 과 전문의라고 적는다', () => {
  const rows = [
    row('d1', '라온의원', { subj: { 0: 0, 1: 0 }, sp: 1, doctors: 1, addr: '서울특별시 강남구 시험로 30, 2층 (역삼동)', x: 127.05, y: 37.51 }),
    row('d2', '새봄정형외과의원', { subj: { 2: 1, 7: 0 }, sp: 1, doctors: 1, addr: '서울특별시 강남구 시험로 30, 3층 (역삼동)', x: 127.05, y: 37.51 }),
    row('d3', '의사없는의원', { subj: { 0: 0 }, sp: 0, doctors: 0, addr: '서울특별시 강남구 시험로 30, 4층 (역삼동)', x: 127.05, y: 37.51 }),
    row('d4', '이름과다른피부과의원', { subj: { 0: 0 }, sp: 0, gp: 1, doctors: 1, addr: '서울특별시 강남구 시험로 30, 5층 (역삼동)', x: 127.05, y: 37.51 }),
  ];
  const t = String(hereBody({ state: 'mine', list: buildingsNear(rows, 37.51, 127.05), called: new Set(), mentions: {}, week: '2026-12-20', regMonth: '2026-09', qCount: 1, exLabel: '' }));
  assert.match(t, /<li class="floor floor--off" id="h-d1">[\s\S]*?aria-label="등록 전문의 1명"[\s\S]*?<b>피부과 전문의 등록 없음 · 성형외과 전문의 등록 없음<\/b> · 등록된 전문의 1명은 다른 과 전문의 · 의사 1명/);
  assert.match(t, /<li class="floor floor--on" id="h-d2">[\s\S]*?<b>정형외과 전문의 1명 · 소아청소년과 전문의 등록 없음<\/b> · 의사 1명/);
  assert.match(t, /<li class="floor floor--na" id="h-d3">[\s\S]*?<b>등록 자료에 의사 수가 0명으로 올라 있어 판단하지 않음<\/b>/);
  // 이름에는 피부과가 있는데 등록 전문의 수가 0: 자료가 어긋나 「없음」이라 말하지 않는다
  assert.match(t, /<li class="floor floor--na" id="h-d4">\s*<span class="plate"[^>]*>5F<\/span>\s*<span class="floor__sign">.*?<\/span>\s*<p class="facts"><b>간판에는 피부과, 등록 전문의 수는 0<\/b>/);
  assert.match(t, /물을 말 복사/);
});

test('주간 갱신 뒤의 /here: 새 주에 처음 불린 층은 넣고, 다시 받은 질문에서 빠진 층은 뺀다. 저장소가 멈추면 스냅샷 그대로', async () => {
  const G = 'services-health-dermatology--seoul-gangnam';
  const index = { ...site.index, week: '2026-12-27', qs: { ...site.index.qs, [G]: ['2026-12-27', ...site.index.qs[G].slice(1)] } };
  const asked = [];
  const obj = {
    overlay: async () => ({ week: '2026-12-27', fresh: { [G]: '2026-12-27' }, index }),
    // 새 주의 강남 피부과 답: 가람피부과의원(…01)은 그대로, 다솜의원(…02)은 빠지고, 시험내과의원(cc…01)이 새로 불렸다
    calledAmong: async (ids) => { asked.push(ids); return { aaaaaaaaaa01: [G], cccccccccc01: [G] }; },
    clinic: async (id) => (id === 'aaaaaaaaaa01' ? { row: null, sido: 'seoul', m: [[G, '가람피부과', [0, 1, 2]]] }
      : id === 'cccccccccc01' ? { row: HERE_ROWS[2], sido: 'seoul', m: [[G, '시험내과', [0, 3]]] } : null),
    question: async () => null, status: async () => ({}),
  };
  const fresh = { ...env, STORE: { idFromName: () => 'x', get: () => obj } };
  const res = await handleFetch(new Request('https://ganpan.example/here'), fresh, {});
  const t = await res.text();
  assert.equal(asked.length, 1); assert.ok(asked[0].includes('cccccccccc02') && asked[0].length === 5, '건물들의 층을 한 번에 묻는다');
  const li = (id) => t.slice(t.indexOf(`id="h-${id}"`), t.indexOf('</li>', t.indexOf(`id="h-${id}"`)));
  assert.match(li('aaaaaaaaaa01'), /AI가 부른 곳<\/b> 「강남구 피부과 추천」에 AI 6곳 중 <b>3곳<\/b>[\s\S]*2026년 12월 27일 주/);
  assert.match(li('aaaaaaaaaa02'), /이번 주 AI가 부르지 않은 곳/);
  assert.match(li('cccccccccc01'), /AI가 부른 곳<\/b> 「강남구 피부과 추천」에 AI 6곳 중 <b>2곳<\/b>/);
  assert.match(t, /이번 주에 AI가 부른 곳은 <b>2곳<\/b>/);

  // 저장소가 대답하지 않으면 정적 스냅샷의 표로 그린다(쪽은 그대로 열린다)
  const stuck = { ...env, STORE: { idFromName: () => 'x', get: () => ({ ...obj, calledAmong: () => new Promise(() => {}), clinic: () => new Promise(() => {}) }) } };
  const s = await (await handleFetch(new Request('https://ganpan.example/here'), stuck, {})).text();
  assert.equal(floors(s), 5); assert.match(s, /id="h-aaaaaaaaaa02"[\s\S]*?AI가 부른 곳/);
});

test('건물로 세기: AI가 부른 곳이 든 건물과, 같은 건물에서 부르지 않은 곳', () => {
  const s = buildingStats(HERE_ROWS, new Set(['aaaaaaaaaa01', 'aaaaaaaaaa02', 'cccccccccc03']));
  // 시험로 10(네 곳 중 둘을 부름), 시험로 20(한 곳, 부름), 먼길 1(한 곳, 부르지 않음)
  assert.deepEqual(s, { buildings: 3, shared: 1, withAi: 2, inAi: 5, aiIn: 3, notAi: 2, mixed: 1 });
  assert.deepEqual(buildingStats([], new Set()), { buildings: 0, shared: 0, withAi: 0, inAi: 0, aiIn: 0, notAi: 0, mixed: 0 });
  const o = { state: 'ex', list: buildingsNear(HERE_ROWS, HERE_AT.lat, HERE_AT.lng), called: new Set(), mentions: {}, week: '2026-12-27', regMonth: '2026-09', qCount: 4, exLabel: '시험 자리' };
  const t = String(hereBody({ ...o, sum: { week: '2026-12-20', regMonth: '2026-09', ...s } }));
  assert.match(t, /AI가 부른 병원 3곳은 건물 <b>2채<\/b>에 들어 있습니다\. 그 건물들에 등록된 병·의원은 5곳이고, 같은 건물의 나머지 <b class="hl">2곳\(40%\)<\/b>은 질문 4개의 AI 답에 한 번도 나오지 않았습니다\./);
  assert.match(t, /<span class="wk">2026년 12월 20일 주<\/span> · 등록 자료 2026년 9월 · 쉼표 앞/);                    // 센 주를 그대로 적는다(갱신된 주가 아니라)
  assert.match(t, /답에 나오지 않았다고 못한 곳이라는 뜻은 아닙니다/);
  assert.doesNotMatch(String(hereBody(o)), /전국의 건물로 세어 보면/);                          // 센 값이 없으면 그리지 않는다
});

test('건물 쪽 첫 문장: 부른 곳이나 작은 글씨 의원이 없으면 「0곳」이라 하지 않고 없다고 적는다', () => {
  const rows = [
    row('e1', '가온정형외과의원', { subj: { 2: 1 }, sp: 1, doctors: 1, addr: '서울특별시 강남구 시험로 40, 2층 (역삼동)', x: 127.05, y: 37.51 }),
    row('e2', '나래안과의원', { subj: { 3: 2 }, sp: 2, doctors: 2, addr: '서울특별시 강남구 시험로 40, 3층 (역삼동)', x: 127.05, y: 37.51 }),
  ];
  const o = { state: 'mine', list: buildingsNear(rows, 37.51, 127.05), called: new Set(), mentions: {}, week: '2026-12-20', regMonth: '2026-09', qCount: 1, exLabel: '' };
  assert.match(String(hereBody(o)), /병·의원 <b>2곳<\/b> 가운데 이번 주에 AI가 부른 곳은 <b>없고<\/b>, 간판에 작은 글씨 「진료과목」이 붙는 의원은 없습니다\./);
  assert.match(String(hereBody({ ...o, called: new Set(['e1']) })), /AI가 부른 곳은 <b>1곳<\/b>, 간판에 작은 글씨 「진료과목」이 붙는 의원은 없습니다\./);
});

test('건물 번호: 같은 도로명 주소면 같은 번호, 번호로 그 건물의 행을 다시 찾는다', () => {
  assert.equal(addrKey('서울특별시  강남구 시험로 10, 5층 501호 (역삼동, 가람빌딩)'), '서울특별시 강남구 시험로 10');
  assert.equal(addrKey('서울특별시 강남구 시험로 10 (역삼동)'), '서울특별시 강남구 시험로 10');           // 쉼표가 없으면 괄호 앞까지
  const id = bid('서울특별시 강남구 시험로 10');
  assert.match(id, /^[0-9a-f]{12}$/); assert.equal(id, bid(addrKey(HERE_ROWS[0][4]))); assert.notEqual(id, bid('서울특별시 강남구 시험로 20'));
  const b = buildingOf([...HERE_ROWS, HERE_ROWS[1]], id);                                      // 두 칸에서 겹쳐 와도 한 번만
  assert.equal(b.key, '서울특별시 강남구 시험로 10'); assert.equal(b.name, '가람빌딩'); assert.equal(b.total, 4);
  assert.deepEqual(b.floors.map((f) => f.label), ['5F', '3F', '2F', '']); assert.equal(b.lat, HERE_ROWS[0][12]);
  assert.equal(buildingOf(HERE_ROWS, '000000000000'), null);
  assert.equal(buildingOf([row('x1', '좌표없는의원', { addr: '서울특별시 강남구 시험로 10, 1층', x: 0, y: 0 })], id), null);   // 좌표가 없는 행은 건물 쪽에 세우지 않는다

  const idx = buildingIndex(HERE_ROWS, new Set(['aaaaaaaaaa01', 'cccccccccc04']));
  assert.equal(idx.count, 3);
  assert.deepEqual(idx.shards[id.slice(0, 2)][id], [cellOf(HERE_AT.lat, HERE_AT.lng)]);
  assert.deepEqual(idx.called, [id, bid('서울특별시 강남구 먼길 1')].sort());
});

test('/b/{번호}: 위치 없이 건물 한 채를 연다. AI가 부른 곳이 없는 건물은 검색에 내놓지 않는다', async () => {
  const id = bid('서울특별시 강남구 시험로 10'); const next = bid('서울특별시 강남구 시험로 20');
  const r = await get('/b/' + id);
  assert.equal(r.res.status, 200);
  assert.match(r.text, /<h1 class="h1">강남구 시험로 10 가람빌딩, <span class="nb">층마다 간판<\/span><\/h1>/);
  assert.match(r.text, /<title>강남구 시험로 10 가람빌딩 병·의원 4곳의 간판 — 이번 주 AI가 부른 곳 2곳 \| 간판의 작은 글씨<\/title>/);
  assert.match(r.text, new RegExp(`<link rel="canonical" href="https://ganpan\\.example/b/${id}">`));
  assert.doesNotMatch(r.text, /<meta name="robots" content="noindex/);
  assert.doesNotMatch(r.text, /data-here/);                                                  // 건물 쪽에는 위치를 묻는 단추가 없다
  // 화면 스크립트가 「지난번에 본 뒤 달라진 층」을 적을 자리와 열쇠(건물 번호·측정 주·이름). 위치로 연 /here 에는 없다
  assert.match(r.text, new RegExp(`<div class="notice since" id="since" role="status" hidden></div>\\s*<ol class="bldg bldg--here" data-b="${id}" data-week="2026-12-20" data-title="강남구 시험로 10 가람빌딩">`));
  assert.equal((r.text.match(/data-b="/g) || []).length, 1);                                 // 옆 건물에는 붙이지 않는다
  assert.match(r.text, /<p class="lead">등록 주소가 같은 병·의원을 층 순서대로 세웠습니다\.\s+이 건물에 등록된 병·의원 <b>4곳<\/b> 가운데 이번 주에 AI가 부른 곳은 <b>2곳<\/b>,/);
  assert.match(r.text, new RegExp(`data-copy="강남구 시험로 10 가람빌딩: 등록된 병·의원 4곳 가운데 이번 주에 AI가 부른 곳은 2곳\\. 층마다 간판 보기 https://ganpan\\.example/b/${id}"`));
  assert.match(r.text, /「강남구 피부과 추천」에 AI 6곳 중 <b>1곳<\/b>/);
  // 부른 층마다 지난 4주 답 가운데 몇 번 불렸는지, 지난 3주에는 없던 곳인지(매주 바뀌는 것을 건물에서도 보이게)
  assert.match(r.text, /<b class="ai">AI가 부른 곳<\/b> 「강남구 피부과 추천」에 AI 6곳 중 <b>1곳<\/b> · 지난 4주 답 24번 중 <b>6번<\/b>/);
  assert.match(r.text, /<b class="ai">AI가 부른 곳<\/b> <b class="new">지난 3주엔 없던 곳<\/b> 「강남구 피부과 추천」에 AI 6곳 중 <b>1곳<\/b> · 지난 4주 답 24번 중 <b>1번<\/b>/);
  assert.match(r.text, /AI가 부른 곳 가운데 <b>1곳<\/b>은 지난 3주 답에는 없던 곳입니다\./);
  // 옆 건물은 접어 두고, 그 건물 쪽으로 가는 링크를 단다
  assert.match(r.text, new RegExp(`<details class="side__b"><summary><b>강남구 시험로 20</b>[\\s\\S]*?<a href="/b/${next}">강남구 시험로 20만 따로 열기</a>`));
  assert.equal(floors(r.text), 5);

  const n = await get('/b/' + next);
  assert.equal(n.res.status, 200); assert.match(n.text, /<meta name="robots" content="noindex/);
  assert.match(n.text, /이 건물에 등록된 병·의원은 한 곳이고, 이번 주에 AI가 부르지 않은 곳입니다\./);
  assert.equal((await get('/b/000000000000')).res.status, 404);
  assert.equal((await get('/b/ZZZ')).res.status, 404);

  // /here 와 병원 쪽에서 건물 쪽으로 이어진다
  const ex = await get('/here');
  assert.doesNotMatch(ex.text, /data-b="|id="since"/);
  assert.match(ex.text, new RegExp(`<a class="btn" href="/b/${id}">이 건물만 따로 열기</a>`));
  const h = await get('/h/aaaaaaaaaa01');
  assert.match(h.text, /<a class="nb" href="\/b\/[0-9a-f]{12}">같은 건물의 병·의원 보기<\/a>/);
  const sm = await get('/sitemap-b.xml');
  assert.equal(sm.res.status, 200); assert.ok(sm.text.includes(`<loc>https://ganpan.example/b/${id}</loc>`)); assert.ok(!sm.text.includes(next));
});
