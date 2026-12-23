// 지어낸 자료로 만든 작은 사이트에서 주소마다 쪽을 그려 본다(실제 스냅샷·바깥 호출 없이 언제나 돈다).
// 실제 스냅샷 전체(질문 646쪽)를 도는 시험은 test/real.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleFetch, mixOf, scrub } from '../src/app.js';
import { miniAssets } from './helpers.mjs';

const KEY = 'grk_test_SECRET_do_not_leak';
const D = 'services-health-dermatology';
const site = await miniAssets();
const env = { ASSETS: site.assets, GENRANK_API_KEY: KEY, ADMIN_TOKEN: 'admin-secret', SITE_ORIGIN: 'https://ganpan.example' };
const get = async (p, init, e = env) => { const res = await handleFetch(new Request('https://ganpan.example' + p, init), e, {}); return { res, text: await res.text() }; };
const meta = (text, prop) => (new RegExp(`<meta (?:property|name)="${prop}" content="([^"]*)"`).exec(text) || [])[1];
const floors = (t) => (t.match(/<li class="floor /g) || []).length;

function checkHead(text, p) {
  const title = (/<title>([^<]+)<\/title>/.exec(text) || [])[1];
  assert.ok(title && title.length > 10, p + ' 제목');
  assert.ok((meta(text, 'description') || '').length > 30, p + ' 설명');
  assert.equal((/<link rel="canonical" href="([^"]+)"/.exec(text) || [])[1], 'https://ganpan.example' + p.split('?')[0]);
  assert.match(meta(text, 'og:image'), /^https:\/\/ganpan\.example\/og\/.+\.png$/, p + ' 공유 그림');
  assert.ok(text.includes('출처: <a href="https://www.genrank.com"'), p + ' 출처 표기');
  assert.ok(!text.includes(KEY), p + ' 키가 화면에 없다');
  return title;
}

test('첫 화면은 서버가 그린 HTML 에 한 줄 설명·고르기·이번 주 숫자를 담는다', async () => {
  const { res, text } = await get('/');
  assert.equal(res.status, 200); assert.match(res.headers.get('content-type'), /text\/html/); checkHead(text, '/');
  assert.match(text, /<h1[^>]*>AI가 추천한 병원/);
  assert.match(text, /<form class="pick" action="\/go"/);
  assert.ok(text.includes(`https://www.genrank.com/ko-kr/c/${D}`)); assert.match(text, /class="wk">2026년 12월 20일 주/);
});

test('고르기 폼은 그 질문 쪽으로 보낸다', async () => {
  const { res } = await get(`/go?region=seoul-gangnam&leaf=${D}`);
  assert.equal(res.status, 302); assert.equal(res.headers.get('location'), `https://ganpan.example/q/${D}--seoul-gangnam`);
  assert.equal((await get('/go?region=nowhere&leaf=x')).res.status, 404);
});

test('질문 쪽: 층마다 등록 사실과 GenRank.com 링크·측정 주, 걸러 보기에 따라 결과가 달라진다', async () => {
  const p = `/q/${D}--seoul-gangnam`;
  const all = await get(p); const zero = await get(p + '?f=zero'); const has = await get(p + '?f=has');
  assert.equal(all.res.status, 200);
  const title = checkHead(all.text, p);
  assert.match(title, /강남 피부과 추천/);
  assert.equal(meta(all.text, 'og:image'), `https://ganpan.example/og/q/${D}--seoul-gangnam.png`);
  assert.ok(all.text.includes(`https://www.genrank.com/ko-kr/q/${D}--seoul-gangnam`));
  assert.equal(floors(all.text), 2);                              // 가람피부과의원, 다솜의원(「다솜피부과」와 같은 곳으로 묶임)
  assert.equal(floors(zero.text) + floors(has.text), 2); assert.equal(floors(zero.text), 1);
  const who = all.text.match(/<p class="who">[\s\S]*?<\/p>/g) || [];
  assert.equal(who.filter((w) => /genrank\.com\/ko-kr\/(e|q)\//.test(w) && /class="wk">2026년 12월 20일 주/.test(w)).length, 2);
  assert.match(all.text, /sign--jr[\s\S]*?진료과목 <b>피부과<\/b>/);  // 전문의가 개설하지 않은 의원의 작은 글씨
  assert.match(all.text, /어디에도없는의원/);                       // 등록 자료에서 못 찾은 이름은 따로 보여 준다
  assert.match(all.text, /대한피부과학회/);                         // 병원이 아닌 이름
  assert.match(zero.text, /<meta name="robots" content="noindex">/); assert.doesNotMatch(all.text, /name="robots"/);
  assert.match(all.text, /href="tel:020000000"/); assert.match(all.text, /data-copy="안녕하세요/); assert.match(all.text, /data-save="aaaaaaaaaa02"/);
});

test('AI가 아무 병원도 부르지 않은 질문은 빈 결과 화면으로 답한다', async () => {
  const { res, text } = await get('/q/services-health-plastic-surgery--seoul-gangnam');
  assert.equal(res.status, 200); assert.equal(floors(text), 0); assert.match(text, /class="empty"/);
});

test('카테고리·지역·병원 쪽이 저마다의 주소로 열린다', async () => {
  const c = await get(`/c/${D}`); assert.equal(c.res.status, 200); checkHead(c.text, `/c/${D}`);
  assert.ok(c.text.includes(`https://www.genrank.com/ko-kr/c/${D}`)); assert.ok(c.text.includes(`/q/${D}--busan-seomyeon`));
  for (const r of ['seoul-gangnam', 'seoul', 'busan']) {
    const x = await get(`/r/${r}`); assert.equal(x.res.status, 200, r); checkHead(x.text, `/r/${r}`);
    assert.ok(x.text.includes(`https://www.genrank.com/ko-kr/r/${r}`));
  }
  const h = await get('/h/aaaaaaaaaa02'); assert.equal(h.res.status, 200); checkHead(h.text, '/h/aaaaaaaaaa02');
  assert.match(h.text, /<h2[^>]*>등록 자료<\/h2>/); assert.match(h.text, /일반의 3/);
  assert.match(h.text, /<ul class="qlist"><li>[\s\S]*?genrank\.com\/ko-kr\/q\/[\s\S]*?class="wk">/);
});

test('숫자를 보여 주는 줄마다 그 숫자가 나온 GenRank.com 쪽 링크가 첫 HTML 에 있다', async () => {
  const rowsOf = (t) => (t.match(/<a class="rows__a" /g) || []).length;
  const srcOf = (t, kind) => (t.match(new RegExp(`<a class="rows__src" href="https://www\\.genrank\\.com/ko-kr/${kind}/[^"]+" rel="noopener" aria-label="GenRank\\.com에서 [^"]+ 원문 보기">GenRank\\.com</a>`, 'g')) || []).length;
  // 첫 화면: 진료과 줄 → GenRank.com 진료과 쪽
  const home = await get('/'); assert.ok(rowsOf(home.text) > 0); assert.equal(srcOf(home.text, 'c'), rowsOf(home.text));
  // 진료과 쪽: 지역 줄 → GenRank.com 의 그 질문 쪽
  const c = await get(`/c/${D}`); assert.ok(rowsOf(c.text) > 0); assert.equal(srcOf(c.text, 'q'), rowsOf(c.text));
  assert.ok(c.text.includes(`href="https://www.genrank.com/ko-kr/q/${D}--seoul-gangnam"`));
  // 지역 쪽: 진료과 줄 → GenRank.com 의 그 질문 쪽
  const r = await get('/r/seoul-gangnam'); assert.ok(rowsOf(r.text) > 0); assert.equal(srcOf(r.text, 'q'), rowsOf(r.text));
});

test('질문 쪽은 다음 측정 주와 다시 볼 곳(내 후보)을 알려 준다', async () => {
  const q = await get(`/q/${D}--seoul-gangnam`);
  const week = (/<span class="wk">(\d+)년 (\d+)월 (\d+)일 주<\/span>/.exec(q.text) || []).slice(1).map(Number);
  assert.equal(week.length, 3);
  const nx = new Date(Date.UTC(week[0], week[1] - 1, week[2] + 7));
  assert.ok(q.text.includes(`<b class="nb">${nx.getUTCFullYear()}년 ${nx.getUTCMonth() + 1}월 ${nx.getUTCDate()}일 주</b> 측정이 끝나면`), '다음 측정 주');
  assert.match(q.text, /<section class="again"[\s\S]*?<a href="\/my">내 후보<\/a>/);
  // 걸러 보는 중에는 목록만 보여 준다
  assert.ok(!(await get(`/q/${D}--seoul-gangnam?f=zero`)).text.includes('class="again"'));
});

test('이름으로 찾기: 등록 자료에서 찾고, 없으면 빈 결과 화면', async () => {
  const hit = await get(`/find?sgg=seoul.0&leaf=${D}&q=` + encodeURIComponent('가람'));
  assert.equal(hit.res.status, 200); assert.equal(floors(hit.text), 1); assert.match(hit.text, /가람피부과의원/);
  const none = await get(`/find?sgg=seoul.0&leaf=${D}&q=` + encodeURIComponent('없는이름'));
  assert.equal(none.res.status, 200); assert.match(none.text, /class="empty"[\s\S]*등록 자료에 없습니다/);
});

test('없는 주소·잘못된 값·다른 메서드', async () => {
  for (const p of [`/q/${D}--nowhere`, '/h/000000000000', '/c/unknown', '/r/unknown', '/nope']) {
    const r = await get(p);
    assert.equal(r.res.status, 404, p); assert.match(r.text, /이 주소에는 간판이 없습니다/); assert.match(r.text, /name="robots" content="noindex"/);
  }
  assert.equal((await get('/data/snap/index.json')).res.status, 404);          // 저장한 자료 파일은 밖으로 내주지 않는다
  assert.equal((await get('/data/reg/index.json')).res.status, 404);
  assert.equal((await get('/api/near?leaf=x&sido=seoul&lat=37.5&lng=127')).res.status, 400);
  assert.equal((await get(`/api/near?leaf=${D}&sido=seoul&lat=0&lng=0`)).res.status, 400);
  assert.equal((await get('/', { method: 'POST' })).res.status, 405);
});

test('가까운 전문의 의원은 위치에 따라 순서가 달라진다', async () => {
  const a = JSON.parse((await get(`/api/near?leaf=${D}&sido=seoul&lat=37.5&lng=127.03`)).text);
  const b = JSON.parse((await get(`/api/near?leaf=${D}&sido=seoul&lat=37.5&lng=127.09`)).text);
  assert.ok(a.items.length >= 3 && a.items.every((x) => x.sp > 0));
  assert.equal(a.items[0].id, 'aaaaaaaaaa01'); assert.notEqual(a.items[0].id, b.items[0].id);
  assert.ok(a.items[0].d <= a.items[1].d);
});

test('자료를 읽다 오류가 나면 번호만 든 오류 화면, 갱신 저장소가 느리면 저장해 둔 자료로 답한다', async () => {
  const broken = { ...env, ASSETS: { fetch: async () => { throw new Error('boom ' + KEY); } } };
  const e = await get(`/q/${D}--seoul-gangnam`, undefined, broken);
  assert.equal(e.res.status, 500); assert.match(e.text, /자료를 읽지 못했습니다/); assert.match(e.text, /오류 번호 [0-9a-f]{8}/);
  assert.ok(!e.text.includes(KEY) && !e.text.includes('boom'));
  // 서버 로그에도 키를 남기지 않는다
  assert.equal(scrub('boom ' + KEY + ' admin-secret', env), 'boom [비밀값] [비밀값]');
  const lines = []; const orig = console.error; console.error = (...a) => lines.push(a.join(' '));
  try { await get(`/q/${D}--seoul-gangnam`, undefined, broken); } finally { console.error = orig; }
  assert.equal(lines.length, 1); assert.ok(!lines[0].includes(KEY)); assert.match(lines[0], /^page-error [0-9a-f]{8} /);
  const slow = { ...env, STORE: { idFromName: () => 'x', get: () => ({ overlay: () => new Promise(() => {}), status: async () => ({}) }) } };
  const s = await get(`/c/${D}`, undefined, slow);
  assert.equal(s.res.status, 200); assert.match(s.text, /새 주 자료를 읽는 데 시간이 걸려/);
});

test('robots.txt 는 막는 것이 없고 sitemap 에 모든 쪽이 들어 있다', async () => {
  const robots = (await get('/robots.txt')).text;
  assert.doesNotMatch(robots, /Disallow/); assert.match(robots, /Sitemap: https:\/\/ganpan\.example\/sitemap\.xml/);
  const list = (await get('/sitemap.xml')).text;
  const maps = [...list.matchAll(/<loc>https:\/\/ganpan\.example(\/sitemap-[a-z0-9-]+\.xml)<\/loc>/g)].map((m) => m[1]);
  assert.equal(maps.length, 17);                                   // 쪽 묶음 하나 + 병원 쪽 열여섯 묶음
  let sm = '';
  for (const m of maps) { const r = await get(m); assert.equal(r.res.status, 200, m); assert.match(r.res.headers.get('content-type'), /xml/); sm += r.text; }
  const n = Object.keys(site.index.leaves).length + site.files['regions.json'].length + Object.keys(site.index.qs).length + site.files['ids.json'].length;
  assert.equal(sm.match(/<loc>/g).length, 3 + n);
  assert.ok(sm.includes(`<loc>https://ganpan.example/q/${D}--seoul-gangnam</loc>`)); assert.ok(sm.includes('<loc>https://ganpan.example/h/aaaaaaaaaa01</loc>'));
  assert.equal((await get('/sitemap-h-g.xml')).res.status, 404);
});

test('관리용 갱신 주소는 토큰 없이는 열리지 않는다', async () => {
  assert.equal((await get('/admin/refresh', { method: 'POST' })).res.status, 401);
  assert.equal((await get('/admin/refresh', { method: 'POST', headers: { authorization: 'Bearer wrong' } })).res.status, 401);
  assert.equal((await get('/admin/refresh', { method: 'POST', headers: { authorization: 'Bearer admin-secret' } })).res.status, 503);
});

test('새 주를 받는 동안에는 묶음 쪽에 두 주가 섞였다고 알린다', async () => {
  const index = structuredClone(site.index);
  assert.equal(mixOf(index), null);
  index.week = '2026-12-27'; index.qs[`${D}--busan`][0] = '2026-12-27';
  assert.deepEqual(mixOf(index), { n: 4, old: 3, week: '2026-12-27' });
  assert.deepEqual(mixOf(index, (q) => q.endsWith('--busan')), null);
  const store = { idFromName: () => 'x', get: () => ({ overlay: async () => ({ week: index.week, fresh: { [`${D}--busan`]: index.week }, index }), question: async () => null, clinic: async () => null, status: async () => ({}) }) };
  const { text } = await get(`/c/${D}`, undefined, { ...env, STORE: store });
  assert.match(text, /새 주\(2026년 12월 27일 주\) 자료를 받는 중입니다\. 이 쪽의 질문 3개 가운데 2개는 아직 그 전 주 측정분/);
  const q = await get(`/q/${D}--seoul-gangnam`, undefined, { ...env, STORE: store });
  assert.match(q.text, /이 질문은 2026년 12월 20일 주 측정분입니다\. 새 주\(2026년 12월 27일 주\) 자료는 받는 중입니다/);
});
