import test from 'node:test';
import assert from 'node:assert/strict';
import { html, esc, weekLabel, monthLabel, pct } from '../src/html.js';
import { sign, windows, factsOf, askLine, floor, questionBody, errorBody, grEntity, quizPicks, quizBody, quizNext, hash32 } from '../src/render.js';
import { fetchUpstream, UpstreamError } from '../src/upstream.js';
import { row } from './helpers.mjs';

const D = 'services-health-dermatology';

test('바깥에서 온 글자는 전부 이스케이프한다', () => {
  assert.equal(esc('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
  assert.equal(String(html`<p>${'<b>'}${html`<i>${'&'}</i>`}${[1, '<']}</p>`), '<p>&lt;b&gt;<i>&amp;</i>1&lt;</p>');
  assert.ok(!String(sign(row('x', '<img src=x onerror=1>의원', { subj: { 0: 0 } }), D)).includes('<img'));
  assert.equal(weekLabel('2026-12-20'), '2026년 12월 20일 주'); assert.equal(monthLabel('2026-09'), '2026년 9월'); assert.equal(pct(1, 3), 33);
});

test('간판: 이름에 과목이 없는 의원은 「진료과목」을 작은 글씨로 적는다', () => {
  const jr = String(sign(row('x', '다솜의원', { subj: { 0: 0 } }), D));
  assert.match(jr, /class="sign sign--jr"/);
  assert.match(String(sign(row('x', '아름다운나라피부과의원', { subj: { 0: 2 } }), D)), /class="sign sign--l"/);          // 긴 이름은 글자를 줄인다
  assert.match(String(sign(row('x', '범어아이자람 소아청소년과의원', { subj: { 7: 1 } }), D)), /class="sign sign--xl"/); assert.match(jr, /<span class="sign__jr">진료과목 <b>피부과<\/b><\/span>/);
  const full = String(sign(row('x', '가람피부과의원', { subj: { 0: 2 } }), D));
  assert.doesNotMatch(full, /sign__jr/);
  // 과목을 올리지 않은 의원, 병원급은 작은 글씨를 그리지 않는다
  assert.doesNotMatch(String(sign(row('x', '바른의원', { subj: {} }), D)), /sign__jr/);
  assert.doesNotMatch(String(sign(row('x', '한빛병원', { kind: '병원', subj: { 0: 0 } }), D)), /sign__jr/);
  const f = factsOf(row('x', '다솜의원', { subj: { 0: 1 } }), D);
  assert.equal(f.has, true); assert.equal(f.small, true);          // 간판에는 없지만 고용된 전문의가 있는 곳
});

test('창문: 전문의 한 명에 불 켜진 창 하나, 없으면 꺼진 창 셋', () => {
  const lit = (s) => (String(s).match(/class="on"/g) || []).length;
  assert.equal(lit(windows(2, '피부과')), 2);
  assert.equal(lit(windows(0, '피부과')), 0); assert.equal((String(windows(0, '피부과')).match(/<i /g) || []).length, 3);
  assert.equal(lit(windows(9, '피부과')), 6); assert.match(String(windows(9, '피부과')), /<em>\+3<\/em>/);
  assert.match(String(windows(null, '피부과')), /aria-label="피부과 전문의 0명"/);
});

test('전화로 물을 말은 진료과마다 다르다', () => {
  assert.match(askLine(D), /피부과 전문의신가요/);
  assert.match(askLine('services-health-fertility'), /난임시술 의료기관으로 지정/);
  assert.match(askLine('services-health-hair-transplant'), /피부과나 성형외과 전문의/);
});

test('층: 등록 사실, 부른 AI, GenRank.com 링크, 측정 주, 이어 할 일', () => {
  const r = [...row('aaaaaaaaaa02', '다솜의원', { subj: { 0: 0 }, gp: 3, sp: 0, doctors: 3, tel: '02-555-0000' }), '강남구'];
  const q = { slug: D + '--seoul-gangnam', leaf: D, sido: 'seoul', week: '2026-12-20', models: ['openai/gpt-6-luna', 'serpapi/naver-ai-mode'], hosp: { aaaaaaaaaa02: r } };
  const out = String(floor({ n: '다솜피부과', e: '다솜피부과-seoul-gangnam', m: [1], r: 2, st: 'one', id: 'aaaaaaaaaa02', lv: 'C', rn: 1 }, q, 3));
  assert.match(out, /floor--off/); assert.match(out, /피부과 전문의 등록 없음/); assert.match(out, /의사 3명\(일반의 3\)/);
  assert.match(out, /AI가 부른 이름: 다솜피부과 — 등록 이름에는 「피부과」가 없습니다/);
  assert.match(out, /AI 2곳 중 <b>1곳<\/b>이 부름: 네이버 AI탭/);
  assert.ok(out.includes(grEntity('다솜피부과-seoul-gangnam'))); assert.match(out, /class="wk">2026년 12월 20일 주/);
  assert.match(out, /href="tel:025550000"/); assert.match(out, /data-copy=/); assert.match(out, /data-save="aaaaaaaaaa02"/);
});

test('빈 결과와 오류 화면', () => {
  const q = { slug: D + '--x', leaf: D, region: 'x', sido: 'seoul', week: '2026-12-20', text: '가상 피부과 추천해 줘', models: ['a'], answers: 0, items: [], hosp: {}, tally: { names: 0, one: 0, has: 0, zero: 0, many: 0, none: 0, skip: 0 } };
  const out = String(questionBody(q, { region: { name: '가상구' }, filter: 'all', regMonth: '2026-09', nearby: '' }));
  assert.match(out, /class="empty"/); assert.match(out, /이 주에는 AI가 부른 병원을 등록 자료에서 찾지 못했습니다/);
  assert.match(String(errorBody(404)), /이 주소에는 간판이 없습니다/);
  assert.match(String(errorBody(500, { id: 'abcd1234' })), /오류 번호 abcd1234/);
});

test('API 호출: 키는 머리말로만 가고 오류문에 실리지 않는다', async () => {
  const KEY = 'grk_test_SECRET_do_not_leak';
  await assert.rejects(fetchUpstream({}, '/runs'), (e) => e instanceof UpstreamError && e.kind === 'no-key');
  let seen;
  const ok = await fetchUpstream({ GENRANK_API_KEY: KEY }, '/runs', { language: 'ko' }, { fetch: async (url, init) => { seen = { url, init }; return new Response('{"runs":[]}', { headers: { 'X-Quota-Remaining': '12', 'X-Quota-Limit': '100' } }); } });
  assert.equal(seen.init.headers.Authorization, 'Bearer ' + KEY); assert.ok(!seen.url.includes(KEY));
  assert.deepEqual([ok.quota.day, ok.quota.dayLimit, ok.quota.month], [12, 100, null]);
  for (const [status, body, kind] of [[429, '{"code":"QUOTA_EXCEEDED"}', 'quota'], [429, '{"code":"RATE_LIMITED"}', 'rate'], [500, 'x', 'http'], [200, 'not json', 'shape']]) {
    await assert.rejects(fetchUpstream({ GENRANK_API_KEY: KEY }, '/runs', {}, { fetch: async () => new Response(body, { status, headers: { 'Retry-After': '30' } }) }),
      (e) => e.kind === kind && !String(e.message).includes(KEY) && !JSON.stringify(e).includes(KEY));
  }
  await assert.rejects(fetchUpstream({ GENRANK_API_KEY: KEY }, '/runs', {}, { fetch: async () => { throw new TypeError('fetch failed ' + KEY); } }), (e) => e.kind === 'network' && !e.message.includes(KEY));
});

test('맞혀 보기에 낼 병원: 등록 자료만으로 말할 수 있는 곳에서 있는 곳·없는 곳을 반씩, 같은 주에는 같은 문제', () => {
  const has = (i) => row('h' + i, `가${i}피부과의원`, { subj: { 0: 1 }, doctors: 1, sp: 1 });
  const zero = (i) => row('z' + i, `나${i}의원`, { subj: { 0: 0 }, doctors: 1, gp: 1, sp: 0 });
  const mk = (nh, nz, week = '2026-12-20') => {
    const hosp = {}; const items = [];
    for (let i = 0; i < nh; i++) { hosp['h' + i] = has(i); items.push({ n: `가${i}피부과`, st: 'one', id: 'h' + i, m: [0] }); }
    for (let i = 0; i < nz; i++) { hosp['z' + i] = zero(i); items.push({ n: `나${i}의원`, st: 'one', id: 'z' + i, m: [0] }); }
    hosp.k = row('k', '다한의원', { kind: '한의원', subj: {}, doctors: 1 }); items.push({ n: '다한의원', st: 'one', id: 'k', m: [0] });   // 판단하지 않는 곳
    items.push({ n: '어디의원', st: 'none', m: [0] });
    return { slug: `${D}--x`, leaf: D, week, items, hosp };
  };
  const count = (q, p) => [p.length, p.filter((it) => it.id.startsWith('h')).length];
  const a = mk(10, 10); const pa = quizPicks(a);
  assert.deepEqual(count(a, pa), [6, 3]);
  assert.deepEqual(quizPicks(mk(10, 10)).map((it) => it.id), pa.map((it) => it.id));          // 같은 질문·같은 주는 같은 문제
  assert.notDeepEqual(quizPicks(mk(10, 10, '2026-12-27')).map((it) => it.id), pa.map((it) => it.id));   // 주가 바뀌면 문제가 바뀐다
  assert.ok(pa.every((it) => it.id !== 'k' && it.st === 'one'));                              // 판단하지 않는 곳·못 찾은 이름은 내지 않는다
  assert.deepEqual(count(null, quizPicks(mk(10, 1))), [6, 5]);      // 없는 곳이 모자라면 있는 곳으로 채운다
  assert.deepEqual(count(null, quizPicks(mk(1, 10))), [6, 1]);
  assert.deepEqual(count(null, quizPicks(mk(2, 1))), [3, 2]);
  assert.deepEqual(quizPicks(mk(0, 0)), []);
  // 화면: 있는 곳과 없는 곳이 함께 있어야 문제를 낸다. 한쪽뿐이면 그 사실을 적고 문제를 내지 않는다
  const body = (q) => String(quizBody({ ...q, text: '가상 피부과 추천해 줘' }, { region: { name: '가상구' }, regMonth: '2026-09', origin: 'https://ganpan.example' }));
  const mixed = body(mk(4, 1));
  assert.equal((mixed.match(/<li class="quiz__q"/g) || []).length, 5); assert.equal((mixed.match(/<li class="quiz__q" data-a="0"/g) || []).length, 1);
  assert.match(mixed, /되도록 반씩 골랐습니다\(한쪽이 모자라면 다른 쪽으로 채웁니다\./);
  const allHas = body(mk(7, 0));
  assert.ok(!allHas.includes('quiz__q')); assert.match(allHas, /가릴 수 있는 7곳은 모두 피부과 전문의가 등록된 곳입니다\. 가를 것이 없어 문제를 내지 않습니다\./);
  const allZero = body(mk(0, 3));
  assert.ok(!allZero.includes('quiz__q')); assert.match(allZero, /가릴 수 있는 3곳은 모두 피부과 전문의 등록이 없는 곳입니다\./);
  assert.match(body(mk(1, 0)), /이 질문은 맞혀 볼 만큼 병원이 없습니다\./); assert.match(body(mk(0, 0)), /이 질문은 맞혀 볼 만큼 병원이 없습니다\./);
  assert.equal(hash32('abc'), 0x1a47e90b);                          // FNV-1a 32비트
});

test('다음 문제: 같은 지역의 남은 진료과가 먼저, 다 돌면 다음 지역으로, 한쪽뿐인 질문은 건너뛴다', () => {
  const P = 'services-health-plastic-surgery'; const O = 'services-health-orthopedics';
  const r = (zero, has) => ['2026-12-20', 9, 9, zero, 0, 0, 6, has];
  const old = ['2026-12-20', 9, 9, 2, 0, 0, 6];                             // 예전 꼴(있는 곳 수가 없음)은 낼 수 없는 것으로 본다
  const index = { qs: {
    [`${D}--a`]: r(2, 3), [`${P}--a`]: r(0, 5), [`${O}--a`]: r(1, 4),      // 지역 a: 성형외과는 없는 곳이 0이라 건너뛴다
    [`${D}--b`]: r(3, 3), [`${D}--c`]: r(0, 6), [`${D}--d`]: old,
    [`${P}--c`]: r(2, 2),
  } };
  const next = (s) => (quizNext(index, s) || {}).slug;
  assert.deepEqual(quizNext(index, `${D}--a`), { slug: `${O}--a`, leaf: O, region: 'a' });
  assert.equal(next(`${O}--a`), `${D}--b`);        // 지역 a 를 다 돌면 다음 지역
  assert.equal(next(`${D}--b`), `${P}--c`);
  assert.equal(next(`${P}--c`), `${D}--a`);        // 끝에서는 처음으로
  assert.equal(next(`${D}--c`), `${P}--c`);        // 문제를 낼 수 없는 질문에서도 자기 자리의 다음 것으로 간다
  assert.equal(next(`${P}--a`), `${O}--a`);
  assert.equal(next(`${D}--d`), `${D}--a`);
  assert.equal(quizNext({ qs: { [`${D}--a`]: r(2, 3) } }, `${D}--a`), null);                  // 자기 말고는 없으면 없다
  assert.equal(quizNext({ qs: { [`${D}--a`]: r(2, 3), [`${D}--d`]: old } }, `${D}--a`), null);
  // 화면: 다음 문제가 있으면 맞힌 수 옆과 아래 줄에 적는다
  const hosp = { h0: row('h0', '가피부과의원', { subj: { 0: 1 }, doctors: 1, sp: 1 }), z0: row('z0', '나의원', { subj: { 0: 0 }, doctors: 1, gp: 1, sp: 0 }) };
  const q = { slug: `${D}--a`, leaf: D, week: '2026-12-20', text: '가상 피부과 추천해 줘', hosp, items: [{ n: '가피부과', st: 'one', id: 'h0', m: [0] }, { n: '나의원', st: 'one', id: 'z0', m: [0] }] };
  const out = String(quizBody(q, { region: { name: '가상구' }, regMonth: '2026-09', origin: 'https://ganpan.example', next: { slug: `${O}--a`, label: '가상구 정형외과' } }));
  assert.ok(out.includes(`<a class="btn" href="/quiz/${O}--a">다음 문제: 가상구 정형외과</a>`)); assert.ok(out.includes(`<a href="/quiz/${O}--a">다른 문제: 가상구 정형외과</a>`));
  assert.ok(!String(quizBody(q, { region: { name: '가상구' }, regMonth: '2026-09', origin: 'https://ganpan.example' })).includes('다음 문제'));
});
