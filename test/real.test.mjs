// 실제 스냅샷(public/data/snap)으로 모든 쪽을 그려 본다. 바깥 호출은 없다.
// 스냅샷은 저장소에 싣지 않으므로(README 「자료를 다루는 법」) 없으면 건너뛴다: 먼저 npm run snapshot
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { handleFetch } from '../src/app.js';
import { diskAssets, ROOT } from './helpers.mjs';

const KEY = 'grk_test_SECRET_do_not_leak';
const env = { ASSETS: diskAssets(), GENRANK_API_KEY: KEY, ADMIN_TOKEN: 'admin-secret', SITE_ORIGIN: 'https://ganpan.example' };
const get = async (p, init) => { const res = await handleFetch(new Request('https://ganpan.example' + p, init), env, {}); return { res, text: await res.text() }; };
const SNAP = path.join(ROOT, 'public/data/snap');
const skip = fs.existsSync(path.join(SNAP, 'index.json')) ? false : '스냅샷이 없다(npm run snapshot 으로 만든다)';
const read = (f) => (skip ? {} : JSON.parse(fs.readFileSync(path.join(SNAP, f), 'utf8')));
const index = read('index.json'); const regions = read('regions.json'); const ids = read('ids.json');
const meta = (text, prop) => (new RegExp(`<meta (?:property|name)="${prop}" content="([^"]*)"`).exec(text) || [])[1];

function checkHead(text, p) {
  const title = (/<title>([^<]+)<\/title>/.exec(text) || [])[1];
  assert.ok(title && title.length > 10, p + ' 제목');
  assert.ok((meta(text, 'description') || '').length > 30, p + ' 설명');
  assert.equal((/<link rel="canonical" href="([^"]+)"/.exec(text) || [])[1], 'https://ganpan.example' + p.split('?')[0]);
  const img = meta(text, 'og:image');
  assert.match(img, /^https:\/\/ganpan\.example\/og\/.+\.png$/, p + ' 공유 그림');
  assert.ok(text.includes('출처: <a href="https://www.genrank.com"'), p + ' 출처 표기');
  assert.ok(!text.includes(KEY), p + ' 키가 화면에 없다');
  return { title, img };
}

test('실제 스냅샷 — 첫 화면: 한 줄 설명, 고르기, 이번 주 숫자와 GenRank.com 링크·측정 주', { skip }, async () => {
  const { res, text } = await get('/');
  assert.equal(res.status, 200); checkHead(text, '/');
  assert.match(text, /<h1[^>]*>AI가 추천한 병원/);
  assert.match(text, /<form class="pick pick--home" action="\/go"/);
  assert.match(text, /genrank\.com\/ko-kr\/c\/services-health-dermatology/);
  assert.match(text, /class="wk">2026년 \d+월 \d+일 주/);
});

test('실제 스냅샷 — 질문 쪽 전부: 제목·설명·공유 그림이 쪽마다 다르고, 층마다 GenRank.com 링크와 측정 주가 있다', { skip }, async () => {
  const titles = new Set(); const imgs = new Set(); let floors = 0;
  for (const slug of Object.keys(index.qs)) {
    const p = `/q/${slug}`;
    const { res, text } = await get(p);
    assert.equal(res.status, 200, p);
    const h = checkHead(text, p); titles.add(h.title); imgs.add(h.img);
    assert.ok(text.includes(`https://www.genrank.com/ko-kr/q/${slug}`), p + ' 질문 쪽 링크');
    const n = (text.match(/<li class="floor /g) || []).length;
    const src = (text.match(/<p class="who">[\s\S]*?<\/p>/g) || []).filter((w) => /genrank\.com\/ko-kr\/(e|q)\//.test(w) && /class="wk">/.test(w)).length;
    assert.equal(src, n, p + ' 층마다 출처 링크와 측정 주');
    assert.equal(n > 0 || /class="empty"/.test(text), true, p + ' 층이 없으면 빈 결과 화면');
    floors += n;
  }
  assert.equal(titles.size, Object.keys(index.qs).length);
  assert.equal(imgs.size, Object.keys(index.qs).length);
  assert.ok(floors > 5000);
});

test('실제 스냅샷 — 카테고리·지역 쪽 전부가 열린다', { skip }, async () => {
  for (const k of Object.keys(index.leaves)) {
    const { res, text } = await get(`/c/${k}`);
    assert.equal(res.status, 200); checkHead(text, `/c/${k}`);
    assert.ok(text.includes(`https://www.genrank.com/ko-kr/c/${k}`));
  }
  for (const r of regions) {
    const { res, text } = await get(`/r/${r.slug}`);
    assert.equal(res.status, 200, r.slug); checkHead(text, `/r/${r.slug}`);
    assert.ok(text.includes(`https://www.genrank.com/ko-kr/r/${r.slug}`));
  }
});

test('실제 스냅샷 — 병원 쪽: 등록 자료, AI가 부른 질문마다 링크와 측정 주, 이어 할 일', { skip }, async () => {
  for (const id of [ids[0], ids[Math.floor(ids.length / 2)], ids[ids.length - 1]]) {
    const { res, text } = await get(`/h/${id}`);
    assert.equal(res.status, 200); checkHead(text, `/h/${id}`);
    assert.match(text, /<h2[^>]*>등록 자료<\/h2>/);
    assert.match(text, /<ul class="qlist"><li>[\s\S]*?genrank\.com\/ko-kr\/q\/[\s\S]*?class="wk">/);
    assert.match(text, /data-copy="안녕하세요/);
    assert.match(text, /data-save="[0-9a-f]{12}"/);
  }
});

test('실제 스냅샷 — 걸러 보기에 따라 결과가 달라지고, 걸러 본 쪽은 색인에서 뺀다', { skip }, async () => {
  const slug = 'services-health-dermatology--seoul-gangnam';
  const all = (await get(`/q/${slug}`)).text; const zero = (await get(`/q/${slug}?f=zero`)).text; const has = (await get(`/q/${slug}?f=has`)).text;
  const n = (t) => (t.match(/<li class="floor /g) || []).length;
  assert.equal(n(zero) + n(has), n(all));
  assert.ok(n(zero) > 0 && !/floor--on/.test(zero) && !/floor--off/.test(has));
  assert.match(zero, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(all, /name="robots"/);
});

test('실제 스냅샷 — 빈 결과·없는 주소·잘못된 값은 저마다의 화면으로 답한다', { skip }, async () => {
  const none = await get('/find?sgg=jeju.0&leaf=services-health-dermatology&q=' + encodeURIComponent('없는이름없는이름'));
  assert.equal(none.res.status, 200); assert.match(none.text, /class="empty"[\s\S]*등록 자료에 없습니다/);
  for (const p of ['/q/services-health-dermatology--nowhere', '/h/000000000000', '/c/unknown', '/r/unknown', '/nope']) {
    const r = await get(p);
    assert.equal(r.res.status, 404, p); assert.match(r.text, /이 주소에는 간판이 없습니다/); assert.match(r.text, /name="robots" content="noindex"/);
  }
  assert.equal((await get('/data/snap/index.json')).res.status, 404);          // 저장한 자료 파일은 밖으로 내주지 않는다
  assert.equal((await get('/api/near?leaf=x&sido=seoul&lat=37.5&lng=127')).res.status, 400);
  assert.equal((await get('/api/near?leaf=services-health-dermatology&sido=seoul&lat=0&lng=0')).res.status, 400);
  assert.equal((await get('/', { method: 'POST' })).res.status, 405);
});

test('실제 스냅샷 — 자료를 읽다 오류가 나면 오류 화면(번호만)으로 답한다', { skip }, async () => {
  const broken = { ...env, ASSETS: { fetch: async () => { throw new Error('boom ' + KEY); } } };
  const res = await handleFetch(new Request('https://ganpan.example/q/services-health-ent--busan'), broken, {});
  const text = await res.text();
  assert.equal(res.status, 500); assert.match(text, /자료를 읽지 못했습니다/); assert.match(text, /오류 번호 [0-9a-f]{8}/);
  assert.ok(!text.includes(KEY) && !text.includes('boom'));
});

test('실제 스냅샷 — 갱신 저장소가 느리면 저장해 둔 자료로 먼저 답하고 알린다', { skip }, async () => {
  const slow = { ...env, STORE: { idFromName: () => 'x', get: () => ({ overlay: () => new Promise(() => {}), status: async () => ({}) }) } };
  const res = await handleFetch(new Request('https://ganpan.example/c/services-health-ent'), slow, {});
  const text = await res.text();
  assert.equal(res.status, 200); assert.match(text, /새 주 자료를 읽는 데 시간이 걸려/);
});

test('실제 스냅샷 — 가까운 전문의 의원: 위치에 따라 순서가 달라진다', { skip }, async () => {
  const a = JSON.parse((await get('/api/near?leaf=services-health-dermatology&sido=seoul&lat=37.498&lng=127.028')).text);
  const b = JSON.parse((await get('/api/near?leaf=services-health-dermatology&sido=seoul&lat=37.654&lng=127.061')).text);
  assert.equal(a.items.length, 8); assert.ok(a.items[0].d <= a.items[7].d && a.items[0].d < 1500);
  assert.notEqual(a.items[0].id, b.items[0].id);
  assert.ok(a.items.every((x) => x.sp > 0));
});

test('실제 스냅샷 — 전문의 등록 기관 가운데 AI가 부른 곳: 적은 수가 목록과 맞고, 탈모·난임에서는 말하지 않는다', { skip }, async () => {
  const a = await get('/q/services-health-dermatology--seoul-gangnam');
  const m = /<p class="cover">강남구에 피부과 전문의가 등록된 곳은 <b>([\d,]+)곳<\/b>, 이 질문에 AI가 부른 곳은 그중 <b>([\d,]+)곳<\/b>/.exec(a.text);
  assert.ok(m, '질문 쪽 위에 몇 곳 중 몇 곳인지 적는다');
  const all = Number(m[1].replace(/,/g, '')); const called = Number(m[2].replace(/,/g, ''));
  assert.ok(called > 0 && all > called);
  const sec = /<section class="near"[\s\S]*?<\/section>/.exec(a.text)[0];
  const ids = (/data-called="([^"]*)"/.exec(sec) || ['', ''])[1].split(',').filter(Boolean);
  assert.equal(ids.length, called);                                   // 적은 수 = 표시해 둔 id 수
  assert.equal((sec.match(/class="near__i"/g) || []).length, 6);      // 부르지 않은 곳 여섯
  // AI가 부른 곳은 모두 이 질문의 층에 있다
  for (const id of ids) assert.ok(a.text.includes(`data-save="${id}"`), id);
  // 탈모·난임은 전문의 과목이 그 진료를 하는 곳 전체를 뜻하지 않으므로 「몇 곳 중 몇 곳」을 말하지 않는다
  for (const p of ['/q/services-health-hair-transplant--seoul-gangnam', '/q/services-health-fertility--seoul-gangnam']) {
    const r = await get(p);
    assert.equal(r.res.status, 200, p); assert.doesNotMatch(r.text, /class="cover"/, p); assert.match(r.text, /전화로 확인하세요/, p);
  }
  // 전문의 등록 기관을 AI가 모두 부른 지역에서는 그렇게 적고, 빈 목록 대신 안내를 보여 준다
  const g = await get('/q/services-health-dermatology--gg-gimpo');
  assert.match(g.text, /AI가 모두 불렀습니다/); assert.doesNotMatch(g.text, /부르지 않은 [\d,]+곳 보기/);
});

test('실제 스냅샷 — 지난 4주: 모든 질문에 4주 수가 있고, 층마다 적은 수와 구역의 수가 기록과 맞는다', { skip }, async () => {
  let fresh = 0;
  for (const slug of Object.keys(index.qs)) {
    const q = read(`q/${slug}.json`);
    assert.ok(q.w4 && q.w4.asked > 0 && q.w4.names >= q.w4.now && q.w4.now >= q.w4.fresh && q.w4.names >= q.w4.half, slug);
    for (const it of q.items) { assert.ok(it.w >= it.m.length && it.w <= q.w4.asked, slug + ' ' + it.n); if (it.w === it.m.length) fresh++; }
  }
  assert.ok(fresh > 0);
  const slug = 'services-health-dermatology--seoul-gangnam';
  const q = read(`q/${slug}.json`); const a = await get('/q/' + slug);
  const lines = [...a.text.matchAll(/<p class="w4">지난 4주 동안은 (\d+)번 물어 <b>(\d+)번<\/b>/g)];
  assert.equal(lines.length, (a.text.match(/<li class="floor /g) || []).length);            // 층마다 한 줄
  assert.ok(lines.every((m) => Number(m[1]) === q.w4.asked));
  assert.deepEqual(lines.map((m) => Number(m[2])), q.items.filter((it) => it.st === 'one').map((it) => it.w));
  const sec = /<section class="again"[\s\S]*?<\/section>/.exec(a.text)[0];
  assert.ok(sec.includes(`<b>${q.w4.asked}번</b> 답하면서 부른 병원 이름은 <b>${q.w4.names}개</b>`)); assert.ok(sec.includes(`이번 주 답에 나온 이름은 <b>${q.w4.now}개</b>`));
  assert.ok(sec.includes(`https://www.genrank.com/ko-kr/q/${slug}`));
  const home = await get('/');
  assert.ok(home.text.includes(`부른 병원 이름은 <b>${q.w4.names}개</b>, 이번 주에 부른 이름은 <b class="hl">${q.w4.now}개</b>`));
});

test('실제 스냅샷 — robots.txt 는 막는 것이 없고 sitemap 에 모든 쪽이 들어 있다', { skip }, async () => {
  const robots = (await get('/robots.txt')).text;
  assert.doesNotMatch(robots, /Disallow/); assert.match(robots, /Sitemap: https:\/\/ganpan\.example\/sitemap\.xml/);
  const list = (await get('/sitemap.xml')).text;
  const maps = [...list.matchAll(/<loc>https:\/\/ganpan\.example(\/sitemap-[a-z0-9-]+\.xml)<\/loc>/g)].map((m) => m[1]);
  assert.equal(maps.length, 18);
  let sm = '';
  for (const m of maps) { const r = await get(m); assert.equal(r.res.status, 200, m); sm += r.text; }
  const calledB = fs.existsSync(path.join(ROOT, 'public/data/grid/called-b.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/grid/called-b.json'), 'utf8')).length : 0;
  assert.equal(sm.match(/<loc>/g).length, 5 + Object.keys(index.leaves).length + regions.length + Object.keys(index.qs).length + ids.length + calledB);
  assert.ok(sm.includes('<loc>https://ganpan.example/q/services-health-dermatology--seoul-gangnam</loc>'));
});

test('실제 스냅샷 — 관리용 갱신 주소는 토큰 없이는 열리지 않는다', { skip }, async () => {
  assert.equal((await get('/admin/refresh', { method: 'POST' })).res.status, 401);
  assert.equal((await get('/admin/refresh', { method: 'POST', headers: { authorization: 'Bearer wrong' } })).res.status, 401);
  assert.equal((await get('/admin/refresh', { method: 'POST', headers: { authorization: 'Bearer admin-secret' } })).res.status, 503);
});

test('실제 스냅샷 — 병원 쪽의 「같은 건물」 링크가 그 병원이 든 건물 쪽으로 열린다', { skip: skip || !fs.existsSync(path.join(ROOT, 'public/data/grid/called-b.json')) }, async () => {
  let seen = 0;
  for (const id of [ids[0], ids[Math.floor(ids.length / 2)], ids[ids.length - 1]]) {
    const h = await get('/h/' + id);
    const m = /<a class="nb" href="(\/b\/[0-9a-f]{12})">같은 건물의 병·의원 보기<\/a>/.exec(h.text);
    if (!m) continue;                                             // 좌표가 없는 병원에는 링크를 달지 않는다
    const b = await get(m[1]);
    assert.equal(b.res.status, 200, m[1]); assert.ok(b.text.includes(`id="h-${id}"`), '건물 쪽에 그 병원의 층이 있다');
    checkHead(b.text, m[1]);
    seen++;
  }
  assert.ok(seen >= 2);
});
