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
  assert.match(text, /<form class="pick pick--home" action="\/go"/);
  assert.ok(text.includes(`https://www.genrank.com/ko-kr/c/${D}`)); assert.match(text, /class="wk">2026년 12월 20일 주/);
  // 본보기 질문 하나에서 「전문의가 등록된 곳 가운데 AI가 부른 곳」을 세어 적고, 그 질문의 GenRank.com 쪽으로 잇는다
  const ex = (/<p class="fact__ex">([\s\S]*?)<\/p>\s*<p class="meta">([\s\S]*?)<\/p>/.exec(text) || []);
  assert.match(ex[1] || '', /강남구에 피부과 전문의가 등록된 곳은 <b>3곳<\/b>인데[\s\S]*그중 <b class="hl">1곳<\/b>/);
  assert.ok((ex[2] || '').includes(`https://www.genrank.com/ko-kr/q/${D}--seoul-gangnam`)); assert.match(ex[2] || '', /class="wk">2026년 12월 20일 주/);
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

test('질문 쪽: 지난 4주 동안 그 병원이 불린 수와, 4주 동안 답이 얼마나 바뀌었는지를 적는다', async () => {
  const r = await get(`/q/${D}--seoul-gangnam`);
  // 가람피부과의원: 이번 주 1번 + 지난 3주 2번·3번 = 6번. 다솜의원: 이번 주 1번뿐. 물은 수는 AI 6곳 × 4주 = 24번(패널 밖 AI의 칸은 세지 않는다)
  const w = [...r.text.matchAll(/<p class="w4">([\s\S]*?)<\/p>/g)].map((m) => m[1]);
  assert.deepEqual(w, ['지난 4주 동안은 24번 물어 <b>6번</b> 불렸습니다.', '지난 4주 동안은 24번 물어 <b>1번</b> 불렸고, <span class="w4__new">앞선 3주에는 나오지 않은 이름</span>입니다.']);
  const sec = (/<section class="again"[\s\S]*?<\/section>/.exec(r.text) || [])[0] || '';
  assert.match(sec, /id="again-h">이 답은 매주 바뀝니다</);
  // 4주 동안 불린 이름 6개(지금은 안 나오는 「지난주의원」 포함), 이번 주 5개, 그중 앞선 3주에 없던 이름 3개, 답의 절반(12번) 이상은 「지난주의원」 하나
  assert.match(sec, /AI 6곳이 이 질문에 <b>24번<\/b> 답하면서 부른 병원 이름은 <b>6개<\/b>입니다\. 이번 주 답에 나온 이름은 <b>5개<\/b>이고, 그 가운데 <b>3개<\/b>는 앞선 3주에는 나오지 않은 이름입니다\. 답의 절반 이상에 나온 이름은 <b>1개<\/b>입니다\./);
  assert.ok(sec.includes(`https://www.genrank.com/ko-kr/q/${D}--seoul-gangnam`)); assert.match(sec, /class="wk">2026년 11월 29일 주<[\s\S]*class="wk">2026년 12월 20일 주</);
  // 이번 주에만 불린 이름은 그렇다고 적는다
  const s2 = await get(`/q/${D}--busan-seomyeon`);
  assert.match(s2.text, /<p class="w4">지난 4주 동안은 24번 물어 <b>1번<\/b> 불렸고, <span class="w4__new">앞선 3주에는 나오지 않은 이름<\/span>입니다\.<\/p>/);
  assert.match(s2.text, /이번 주 답에 나온 이름은 <b>1개<\/b>이고, 그 가운데 <b>1개<\/b>는 앞선 3주에는 나오지 않은 이름입니다\. 답의 절반 이상에 나온 이름은 하나도 없습니다\./);
  // 4주 칸이 없는 응답(부산 전체)은 예전처럼 다음 주 안내만 한다
  const s3 = await get(`/q/${D}--busan`);
  assert.doesNotMatch(s3.text, /class="w4"/); assert.match(s3.text, /id="again-h">다음 주에 다시 볼 것</);
  // 첫 화면의 본보기 줄
  const home = await get('/');
  assert.match(home.text, /같은 질문에 지난 4주 동안 24번 답하면서 부른 병원 이름은 <b>6개<\/b>, 이번 주에 부른 이름은 <b class="hl">5개<\/b>이고 답의 절반 이상에 나온 이름은 1개입니다\. <a href="\/q\/services-health-dermatology--seoul-gangnam#again-h">/);
});

test('맞혀 보기: AI가 부른 이름만 보여 주고, 고른 뒤 펼칠 간판과 등록 사실을 함께 담는다', async () => {
  const r = await get(`/quiz/${D}--seoul-gangnam`);
  assert.equal(r.res.status, 200); checkHead(r.text, `/quiz/${D}--seoul-gangnam`);
  assert.match(r.text, /<meta name="robots" content="noindex/);
  assert.match(r.text, /<h1 class="h1">강남 피부과, <span class="nb">이름만 보고 맞혀 보기<\/span><\/h1>/);
  const qs = [...r.text.matchAll(/<li class="quiz__q" data-a="([01])">([\s\S]*?)<\/li>/g)].map((m) => ({ a: m[1], t: m[2] }));
  // 작은 시험 자료의 강남 질문: 등록 자료만으로 말할 수 있는 두 곳(전문의 있음 하나, 없음 하나)
  assert.equal(qs.length, 2); assert.deepEqual(qs.map((x) => x.a).sort(), ['0', '1']);
  for (const x of qs) {
    assert.match(x.t, /<button class="btn" type="button" data-g="1">전문의 있음<\/button><button class="btn" type="button" data-g="0">전문의 없음<\/button>/);
    // 답은 접어 둔다(스크립트가 없어도 「답 보기」로 펼 수 있다): 간판, 창, 등록 사실, 그 병원의 층으로 가는 링크
    assert.match(x.t, /<details class="quiz__ans"><summary>답 보기<\/summary>[\s\S]*class="sign[\s\S]*class="win"[\s\S]*<p class="facts"><b>피부과 전문의 (\d+명|등록 없음)<\/b>/);
    assert.match(x.t, new RegExp(`href="/q/${D}--seoul-gangnam#h-[0-9a-f]{12}">이 병원의 층 보기`));
  }
  const has = qs.find((x) => x.a === '1'); const zero = qs.find((x) => x.a === '0');
  assert.match(has.t, /<p class="quiz__nm"><span class="quiz__no">\d<\/span> 가람피부과의원<\/p>/); assert.match(zero.t, /> 다솜의원<\/p>/);
  assert.match(zero.t, /class="sign sign--jr"[\s\S]*진료과목 <b>피부과<\/b>/);      // 과목이 없는 의원은 작은 글씨 간판
  // 숫자의 출처, 맞힌 수를 적을 자리, 결과를 복사할 글
  assert.ok(r.text.includes(`https://www.genrank.com/ko-kr/q/${D}--seoul-gangnam`)); assert.match(r.text, /class="wk">2026년 12월 20일 주</);
  assert.match(r.text, /<div class="notice quiz__score" id="quizScore" role="status" aria-live="polite" hidden>/);
  assert.ok(r.text.includes(`data-share="AI가 추천한 「강남 피부과」 2곳을 이름만 보고 피부과 전문의가 등록된 곳인지 맞혀 봤습니다: 2곳 중 {n}곳 맞힘. https://ganpan.example/quiz/${D}--seoul-gangnam"`));
  assert.ok(!r.text.includes(KEY));
  // /quiz 는 본보기 질문으로 보낸다. 맞혀 볼 병원이 모자란 질문은 빈 결과 화면, 없는 질문은 404
  const z = await get('/quiz'); assert.equal(z.res.status, 302); assert.equal(z.res.headers.get('location'), `https://ganpan.example/quiz/${D}--seoul-gangnam`);
  const few = await get(`/quiz/${D}--busan-seomyeon`); assert.equal(few.res.status, 200); assert.match(few.text, /이 질문은 맞혀 볼 만큼 병원이 없습니다\./);
  // 문제를 낼 수 없는 질문에서는 낼 수 있는 질문(강남 피부과)으로 보낸다. 강남 피부과는 이 자료에서 하나뿐이라 다음 문제가 없다
  assert.ok(few.text.includes(`<a href="/quiz/${D}--seoul-gangnam">강남구 피부과 맞혀 보기</a>`)); assert.ok(!r.text.includes('다음 문제'));
  assert.equal((await get(`/quiz/${D}--nowhere`)).res.status, 404);
  // 첫 화면과 질문 쪽에서 가는 줄
  assert.match((await get('/')).text, /<a href="\/quiz">이름만 보고 맞혀 보기<\/a>/);
  assert.ok((await get(`/q/${D}--seoul-gangnam`)).text.includes(`<a href="/quiz/${D}--seoul-gangnam">이 질문의 병원을 이름만 보고 맞혀 보기</a>`));
  assert.ok(!(await get(`/q/${D}--seoul-gangnam?f=zero`)).text.includes('/quiz/'));
});

test('이름만 보고 알 수 있나: 등록 이름에 과목이 든 곳과 과목이 없는 의원을 갈라 센 수를 첫 화면·진료과 쪽·간판 읽는 법에 적는다', async () => {
  // 작은 시험 자료: 등록 이름에 「피부과」가 든 한 곳(전문의 등록), 과목이 없는 의원 두 곳(등록 없음)
  const line = '등록 이름에 「피부과」가 든 <b>1곳</b>은 모두 피부과 전문의가 등록돼 있고, 「○○의원」처럼 이름에 과목이 없는 의원 <b>2곳</b> 가운데 전문의가 등록된 곳은 <b class="hl">0곳';
  const home = await get('/');
  assert.ok(home.text.includes(`<p class="fact__ex">이름만 봐도 갈립니다. ${line}</b>입니다. <a href="/c/${D}#name-h">이름과 등록 견주기</a></p>`));
  const c = await get(`/c/${D}`);
  const sec = (/<section class="name"[\s\S]*?<\/section>/.exec(c.text) || [])[0] || '';
  assert.match(sec, /<h2 class="h2" id="name-h">이름만 보고 알 수 있나<\/h2>/);
  assert.ok(sec.includes(`AI가 부른 3곳을 등록 이름으로 갈랐습니다. 이름에 「피부과」가 든 <b>1곳</b>은 모두 피부과 전문의가 등록돼 있고`) && sec.includes('<b class="hl">0곳(0%)</b>입니다.'));
  assert.deepEqual([...sec.matchAll(/<li><span class="rows__n">([^<]*)<\/span><span class="rows__v">([\s\S]*?)<\/span><\/li>/g)].map((m) => [m[1], m[2]]),
    [['등록 이름에 「피부과」가 든 곳', '1곳 중 <b>1곳</b> 전문의 등록'], ['이름에 과목이 없는 의원', '2곳 중 <b>0곳</b> 전문의 등록']]);
  // 숫자 옆에 그 진료과의 GenRank.com 쪽과 측정 주
  assert.ok(sec.includes(`https://www.genrank.com/ko-kr/c/${D}`)); assert.match(sec, /class="wk">2026년 12월 20일 주</);
  const q = await get(`/q/${D}--seoul-gangnam`);
  assert.ok(q.text.includes(`<p class="how__n">이번 주에 AI가 부른 곳을 등록 이름으로 갈라 보면, 이름에 「피부과」가 든 <b>1곳</b>은 모두 피부과 전문의가 등록돼 있고, 이름에 과목이 없는 의원 <b>2곳</b> 가운데 전문의가 등록된 곳은 <b class="hl">0곳</b>입니다.`));
  // 부른 병원이 없는 진료과에는 이 구역이 없다
  assert.doesNotMatch((await get('/c/services-health-plastic-surgery')).text, /class="name"/);
});

test('질문 쪽: 다음 측정 뒤에 다시 보라는 달력 일정(.ics)을 내려 주고, 병원 쪽은 질문마다 지난 4주에 불린 수를 적는다', async () => {
  const r = await get(`/q/${D}--seoul-gangnam`);
  const sec = (/<section class="again"[\s\S]*?<\/section>/.exec(r.text) || [])[0] || '';
  // 측정 주 12월 20일(일) → 다음 측정 주 12월 27일(일) → 그 이튿날 월요일
  assert.ok(sec.includes(`<a class="btn" href="/q/${D}--seoul-gangnam.ics" rel="nofollow">달력에 넣기: 12월 28일(월)</a>`));
  assert.match(sec, /이번 답은 12월 20일\(일\) 오후에 측정됐습니다\. 다음 측정이 이 쪽에 반영된 뒤인 12월 28일\(월\) 낮 12시에 다시 보라는 일정 파일\(\.ics\)을 받습니다\. 기기 달력에만 들어가고 이 사이트에는 남지 않습니다\./);
  const c = await get(`/q/${D}--seoul-gangnam.ics`);
  assert.equal(c.res.status, 200); assert.match(c.res.headers.get('content-type'), /^text\/calendar; charset=utf-8/);
  assert.equal(c.res.headers.get('content-disposition'), `attachment; filename="ganpan-${D}--seoul-gangnam.ics"`);
  assert.equal(c.res.headers.get('x-robots-tag'), 'noindex');
  const flat = c.text.replace(/\r\n /g, '');       // 접힌 줄을 편다
  assert.match(flat, /\r\nDTSTART:20261228T030000Z\r\nDTEND:20261228T031500Z\r\nSUMMARY:강남 피부과 — AI가 부른 병원 다시 보기\r\n/);
  assert.ok(flat.includes(`\r\nUID:${D}--seoul-gangnam.2026-12-20@ganpan\r\n`));
  assert.ok(flat.includes(`\r\nURL:https://ganpan.example/q/${D}--seoul-gangnam\r\n`));
  assert.ok(flat.includes('AI에게 「강남 피부과 추천해 줘」라고 물은 답의 새 측정이 나왔습니다.') && flat.includes('AI 답 출처: GenRank.com'));
  assert.ok(!c.text.includes(KEY));
  // 없는 질문의 일정은 없다
  assert.equal((await get(`/q/${D}--nowhere.ics`)).res.status, 404);
  // 걸러 본 쪽에는 「다시 보기」 안내가 없으니 단추도 없다. 4주 칸이 없는 질문도 일정은 받을 수 있다
  assert.ok(!(await get(`/q/${D}--seoul-gangnam?f=zero`)).text.includes('.ics'));
  assert.match((await get(`/q/${D}--busan.ics`)).text, /DTSTART:20261228T030000Z/);
  // 병원 쪽: 이 병원을 부른 질문 줄에 「지난 4주 24번 중 몇 번」
  const h1 = await get('/h/aaaaaaaaaa01'); const h2 = await get('/h/aaaaaaaaaa02');
  assert.match(h1.text, /AI 1곳\(ChatGPT\), 지난 4주 24번 중 <b>6번<\/b>/);
  assert.match(h2.text, /AI 1곳\(네이버 AI탭\), 지난 4주 24번 중 <b>1번<\/b>/);
});

test('지난번 본 뒤 달라진 곳: 질문 쪽과 첫 화면에 화면 스크립트가 쓸 자리와 값이 있다(걸러 본 쪽에는 없다)', async () => {
  const p = `/q/${D}--seoul-gangnam`;
  const all = await get(p); const zero = await get(p + '?f=zero');
  assert.match(all.text, /<div class="notice since" id="since" role="status" hidden><\/div>/);
  assert.match(all.text, new RegExp(`<ol class="bldg" reversed data-q="${D}--seoul-gangnam" data-week="2026-12-20" data-title="강남 피부과">`));
  assert.doesNotMatch(zero.text, /id="since"/); assert.doesNotMatch(zero.text, /data-q=/);       // 걸러 본 쪽은 일부만 보여서 적어 두지 않는다
  assert.match(all.text, /다시 열면 지난번에 본 뒤 새로 불린 곳과 빠진 곳을 맨 위에 적습니다/);
  const home = await get('/');
  assert.match(home.text, /<section class="recent" id="recent" data-week="2026-12-20" aria-labelledby="recent-h" hidden>/);
  assert.match((await get('/about')).text, /본 질문\(지난번 본 뒤 달라진 곳을 알리는 데 씀\)은 이 기기에만 저장됩니다/);
  const js = await get('/static/app.js');
  if (js.res.status === 200) assert.match(js.text, /ganpan\.seen\.v1/);
});

test('질문 쪽: 이 지역에 전문의가 등록된 곳 가운데 AI가 부른 곳을 세고, 부르지 않은 곳을 보여 준다', async () => {
  const r = await get(`/q/${D}--seoul-gangnam`);
  // 강남구 조각에 피부과 전문의가 있는 곳은 셋(가람피부과의원 2명, 한빛대학교병원 9명, 더나인피부과의원 1명), AI가 부른 곳은 가람피부과의원 하나
  const cover = (/<p class="cover">([\s\S]*?)<\/p>/.exec(r.text) || [])[1] || '';
  assert.match(cover, /강남구에 피부과 전문의가 등록된 곳은 <b>3곳<\/b>, 이 질문에 AI가 부른 곳은 그중 <b>1곳<\/b>/);
  assert.match(cover, /<a href="#near">부르지 않은 2곳 보기<\/a>/);
  const sec = (/<section class="near"[\s\S]*?<\/section>/.exec(r.text) || [])[0] || '';
  assert.match(sec, /id="near-h">강남구에 피부과 전문의가 등록된 3곳 중 AI가 부른 곳은 1곳</);
  assert.match(sec, /data-called="aaaaaaaaaa01"/);
  const names = [...sec.matchAll(/class="near__nm">([^<]+)</g)].map((m) => m[1]);
  assert.deepEqual(names, ['한빛대학교병원', '더나인(The Nine)피부과의원']);   // AI가 부른 가람피부과의원은 빠지고, 전문의가 많은 순
  assert.match(sec, /추천이 아니라 등록 사실입니다/);
  assert.match(meta(r.text, 'description'), /강남구에 피부과 전문의가 등록된 3곳 중 AI가 부른 곳은 1곳/);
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
  assert.equal(maps.length, 18);                                   // 쪽 묶음 하나 + 건물 쪽 묶음 하나 + 병원 쪽 열여섯 묶음
  let sm = '';
  for (const m of maps) { const r = await get(m); assert.equal(r.res.status, 200, m); assert.match(r.res.headers.get('content-type'), /xml/); sm += r.text; }
  const n = Object.keys(site.index.leaves).length + site.files['regions.json'].length + Object.keys(site.index.qs).length + site.files['ids.json'].length;
  assert.equal(sm.match(/<loc>/g).length, 5 + n + site.mem['/data/grid/called-b.json'].length);   // 첫 화면·자료와 방법·이름으로 찾기·받은 답 확인·지금 서 있는 건물 + AI가 부른 곳이 든 건물
  assert.equal(site.mem['/data/grid/called-b.json'].length, 1);    // 지어낸 자료에서는 가람빌딩 한 채
  assert.ok(sm.includes('<loc>https://ganpan.example/check</loc>'));
  assert.ok(sm.includes(`<loc>https://ganpan.example/q/${D}--seoul-gangnam</loc>`)); assert.ok(sm.includes('<loc>https://ganpan.example/h/aaaaaaaaaa01</loc>'));
  assert.equal((await get('/sitemap-h-g.xml')).res.status, 404);
});

test('받은 답 확인: 붙여 넣은 글의 병원을 등록 자료와 맞대고, 이번 주 측정에서도 불린 곳인지 알려 준다', async () => {
  const form = await get('/check');
  assert.equal(form.res.status, 200); checkHead(form.text, '/check');
  assert.match(form.text, /<form class="pick pick--check" action="\/check#res" method="post">/);
  assert.match(form.text, /<textarea name="text"[^>]*maxlength="6000"[^>]*required/);
  assert.match(form.text, /<option value="seoul\.0" selected>서울 강남구<\/option>/);
  assert.doesNotMatch(form.text, /name="robots"/); assert.equal(floors(form.text), 0);
  assert.match((await get('/')).text, /<a href="\/check">받은 답을 붙여 넣어 간판으로 읽기<\/a>/);   // 첫 화면에서 바로 들어간다

  site.mem['/data/reg/dups.json'] = [];        // 전국에 둘 이상 있는 본이름 목록(시험 자료에는 겹치는 이름이 없다)
  const post = (fields, init = {}) => get('/check', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', ...(init.headers || {}) }, body: new URLSearchParams(fields).toString() });
  const text = ['강남 피부과를 찾으신다면 아래 병원을 참고하세요.', '1. **가람피부과의원** – 역삼역 근처', '2. 미금나래피부과는 미금동에 있습니다.', '3. 더나인피부과 (역삼점)',
    '4. 어디에도없는피부과', '유명한 피부과 전문의가 있는 대학병원도 고려해 보세요. <script>alert(1)</script>'].join('\n');
  const r = await post({ sgg: 'seoul.0', leaf: D, text });
  assert.equal(r.res.status, 200); assert.equal(r.res.headers.get('cache-control'), 'no-store');
  assert.match(r.text, /<meta name="robots" content="noindex">/);
  assert.equal(floors(r.text), 3);                                 // 가람피부과의원, 미금나래의원(글에는 「미금나래피부과」), 더나인피부과의원
  assert.match(r.text, /글에서 읽은 병원 이름 4개 중 서울 강남구 등록 자료와 맞은 <b>3곳<\/b> 가운데 <b class="hl">1곳<\/b>은 등록 자료에 피부과 전문의가 없습니다/);
  assert.match(r.text, /붙여 넣은 글의 이름: 미금나래피부과 — 등록 이름에는 「피부과」가 없습니다/);
  assert.match(r.text, /sign--jr[\s\S]*?진료과목 <b>피부과<\/b>/);
  // 이번 주 측정에서도 불린 병원에는 GenRank.com 질문 쪽 링크와 측정 주가 붙고, 아닌 병원은 그렇다고 적는다
  assert.match(r.text, /맞은 3곳 중 <b>1곳<\/b>은 이번 주 측정\(질문 4개\)에서도 AI가 부른 병원/);
  assert.match(r.text, /이번 주 측정에서도 AI가 부른 병원: 질문 <b>1개<\/b>, 「강남구 피부과 추천」에서는 AI 6곳 중 1곳\s+<a class="src" href="https:\/\/www\.genrank\.com\/ko-kr\/q\/services-health-dermatology--seoul-gangnam"[^>]*>GenRank\.com에서 보기<\/a> <span class="wk">2026년 12월 20일 주<\/span>/);
  assert.equal((r.text.match(/내가 받은 답에만 나온 곳입니다/g) || []).length, 2);
  assert.match(r.text, /href="\/h\/aaaaaaaaaa01"/); assert.doesNotMatch(r.text, /href="\/h\/aaaaaaaaaa07"/);   // 병원 쪽은 이번 주 측정에 있는 곳만 있다
  // 못 찾은 이름은 따로, 이름이 아닌 말(「강남 피부과」「대학병원」)은 세지 않는다
  assert.match(r.text, /서울 강남구 등록 자료에서 찾지 못함 1/); assert.match(r.text, /<a href="\/find\?sgg=seoul\.0&amp;leaf=services-health-dermatology&amp;q=[^"]+">어디에도없는피부과<\/a>/);
  assert.doesNotMatch(r.text, /대학병원<\/a>|강남피부과/);
  // 붙여 넣은 글은 글상자에 그대로 돌려주되 태그로 읽히지 않는다
  assert.ok(r.text.includes('&lt;script&gt;alert(1)&lt;/script&gt;')); assert.ok(!r.text.includes('<script>alert(1)'));
  assert.match(r.text, /data-save="aaaaaaaaaa05"/); assert.match(r.text, /data-copy="안녕하세요/);

  // 다른 진료과로 보면 같은 글도 결과가 달라진다
  const p2 = await post({ sgg: 'seoul.0', leaf: 'services-health-plastic-surgery', text: '다솜성형외과, 가람피부과의원' });
  assert.equal(floors(p2.text), 2); assert.match(p2.text, /가운데 <b class="hl">1곳<\/b>은 등록 자료에 성형외과 전문의가 없습니다/);
  // 이름이 없는 글, 너무 긴 글, 없는 시군구, 다른 주소
  const none = await post({ sgg: 'seoul.0', leaf: D, text: '피부과는 여러 곳을 비교해 보세요.' });
  assert.equal(floors(none.text), 0); assert.match(none.text, /글에서 병원 이름을 찾지 못했습니다/);
  assert.equal((await post({ sgg: 'seoul.0', leaf: D, text: '가'.repeat(5000) })).res.status, 413);
  assert.equal((await post({ sgg: 'nowhere.9', leaf: D, text: '가람피부과의원' })).res.status, 400);
  assert.equal((await get('/find', { method: 'POST', body: 'x' })).res.status, 405);
  // 예시: 이번 주 측정에서 AI가 부른 이름으로 채운 글
  const ex = await get('/check?ex=1');
  assert.equal(ex.res.status, 200); assert.match(ex.text, /예시입니다\. 이번 주 측정에서 「강남 피부과 추천해 줘」에 AI가 많이 부른 이름/);
  assert.equal(floors(ex.text), 2); assert.match(ex.text, /<meta name="robots" content="noindex">/);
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
