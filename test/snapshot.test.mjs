import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQuestion, tally, aggregate, uniqueCounts, pairsAndMentions, placesOf, specialists, signHasSubject, judge, window4, pairValue, PAIR_SIGN, PAIR_CLINIC, signLabel } from '../src/snapshot.js';
import { MODEL_IDS } from '../src/subjects.js';
import { REG_INDEX, REGIONS, loadShard, result, row } from './helpers.mjs';

const gangnam = REGIONS[1];
const places = placesOf(REGIONS, REG_INDEX);

test('질문 하나를 등록 자료와 맞대어 기록으로 만든다', async () => {
  const res = result('services-health-dermatology--seoul-gangnam', 'r-gangnam', '2026-12-20', {
    0: ['가람피부과의원', '네이버 예약'], 1: ['가람피부과', '다솜피부과'], 5: ['다솜의원', '없는이름의원', '보람피부과의원'],
  }, '강남 피부과 추천해 줘');
  const q = await buildQuestion(res, gangnam, 'seoul', REG_INDEX, loadShard, places.seoul, new Set());
  assert.equal(q.week, '2026-12-20'); assert.equal(q.answers, 3); assert.equal(q.sido, 'seoul'); assert.equal(q.said, 3);
  const by = Object.fromEntries(q.items.map((it) => [it.n, it]));
  // 「가람피부과의원」과 「가람피부과」는 같은 기관으로 합쳐지고, 부른 AI 가 둘이 된다
  assert.equal(by['가람피부과의원'].m.length, 2); assert.deepEqual(by['가람피부과의원'].aka, ['가람피부과']);
  assert.equal(by['네이버 예약'].st, 'skip');
  assert.equal(by['없는이름의원'].st, 'none');
  // 이웃 구(서초구)에 있는 병원은 찾되 표시를 남긴다
  assert.equal(by['보람피부과의원'].st, 'one'); assert.equal(by['보람피부과의원'].out, 1);
  const t = tally(q);
  // 「다솜피부과」는 등록 이름 「다솜의원」과 잇지 않는다(못 찾은 이름으로 남는다)
  assert.equal(by['다솜피부과'].st, 'none'); assert.equal(by['다솜의원'].st, 'one');
  assert.equal(t.one, 3); assert.equal(t.has, 2); assert.equal(t.zero, 1); assert.equal(t.none, 2); assert.equal(t.skip, 1); assert.equal(t.renamed, 0);
  assert.deepEqual(t.byModel[MODEL_IDS[5]], { one: 2, zero: 1 });
});

test('동네 낱말 없이 이웃 시군구에서 찾은 의원은 가까울 때만 잇는다', async () => {
  const far = async (sido, i) => (sido === 'seoul' && i === 1
    ? { sido, sgg: '서초구', rows: [row('aaaaaaaaaa21', '먼곳의원', { subj: { 0: 0 }, x: 128.9, y: 35.1 }), row('aaaaaaaaaa22', '먼곳병원', { kind: '병원', subj: { 0: 1 }, x: 128.9, y: 35.1 }), row('aaaaaaaaaa23', '옆동네의원', { subj: { 0: 0 }, x: 127.06, y: 37.49 })] }
    : loadShard(sido, i));
  const res = result('services-health-dermatology--seoul-gangnam', 'r-gangnam', '2026-12-20', { 0: ['먼곳의원', '먼곳병원', '옆동네의원'] });
  const q = await buildQuestion(res, gangnam, 'seoul', REG_INDEX, far, places.seoul, new Set());
  const by = Object.fromEntries(q.items.map((it) => [it.n, it]));
  assert.equal(by['먼곳의원'].st, 'none');
  assert.equal(by['먼곳병원'].st, 'one'); assert.equal(by['먼곳병원'].out, 1);
  assert.equal(by['옆동네의원'].st, 'one'); assert.equal(by['옆동네의원'].out, 1);
});

test('있다·없다를 말할 수 없는 곳은 판단하지 않는다', () => {
  const D = 'services-health-dermatology';
  assert.deepEqual(judge(row('x', '가의원', { subj: { 0: 2 } }), D), { v: 1, why: '' });
  assert.deepEqual(judge(row('x', '가의원', { subj: { 0: 0 }, doctors: 2, gp: 2, sp: 0 }), D), { v: 0, why: '' });
  assert.deepEqual(judge(row('x', '가의원', { subj: {}, doctors: 1 }), D), { v: 0, why: '' });
  // 한의원·치과: 의과 전문의 자료와 견줄 수 없다
  assert.deepEqual(judge(row('x', '가한의원', { kind: '한의원', subj: {}, doctors: 1 }), D), { v: 2, why: 'alt' });
  // 등록 의사 수가 0
  assert.deepEqual(judge(row('x', '가의원', { subj: { 0: 0 }, doctors: 0, gp: 0, sp: 0 }), D), { v: 2, why: 'nodoc' });
  // 간판에는 피부과가 있는데 등록 전문의 수가 0
  assert.deepEqual(judge(row('x', '가피부과의원', { subj: { 0: 0 }, doctors: 1 }), D), { v: 2, why: 'sign' });
  const q = { leaf: D, models: ['a'], items: [{ n: '가한의원', st: 'one', id: 'h1', m: [0] }, { n: '나의원', st: 'one', id: 'h2', m: [0] }],
    hosp: { h1: row('h1', '가한의원', { kind: '한의원', subj: {}, doctors: 1 }), h2: row('h2', '나의원', { subj: { 0: 0 }, doctors: 1, gp: 1, sp: 0 }) } };
  const t = tally(q);
  assert.equal(t.one, 2); assert.equal(t.zero, 1); assert.equal(t.unsure, 1); assert.equal(t.has, 0);
  assert.deepEqual(t.byModel.a, { one: 2, zero: 1 });
});

test('전문의 수와 간판 낱말', () => {
  assert.equal(specialists(row('x', '가의원', { subj: { 0: 0 } }), 'services-health-dermatology'), 0);
  assert.equal(specialists(row('x', '가의원', { subj: {} }), 'services-health-dermatology'), null);
  assert.equal(specialists(row('x', '가의원', { subj: { 0: 1, 1: 2 } }), 'services-health-hair-transplant'), 3);
  assert.equal(signHasSubject('가람비뇨기과의원', 'services-health-urology'), true);
  assert.equal(signHasSubject('가람의원', 'services-health-dermatology'), false);
  // 과목으로 치는 낱말과 뒤에 붙일 조사
  assert.deepEqual(signLabel('services-health-dermatology'), { text: '「피부과」', josa: '가' });
  assert.deepEqual(signLabel('services-health-obgyn'), { text: '「산부인과」·「여성」', josa: '이' });
  // 짝의 값: 전문의 있음·없음·판단 안 함(0·1·2)에 「등록 이름에 과목이 듦」(4)과 「의원」(8)을 더한다
  const D = 'services-health-dermatology';
  assert.equal(pairValue(row('x', '가람피부과의원', { subj: { 0: 2 }, doctors: 2, sp: 2 }), D), 1 + PAIR_SIGN + PAIR_CLINIC);
  assert.equal(pairValue(row('x', '가람의원', { subj: { 0: 0 }, doctors: 1, gp: 1, sp: 0 }), D), 0 + PAIR_CLINIC);
  assert.equal(pairValue(row('x', '가람병원', { kind: '병원', subj: { 0: 1 }, doctors: 9, sp: 9 }), D), 1);
});

test('진료과별 집계와 중복 없는 병원 수', () => {
  const tl = (one, zero) => ({ names: one, one, has: one - zero, zero, many: 0, none: 0, skip: 0, renamed: 0, hidden: 0, byModel: { a: { one, zero } } });
  const per = {
    'services-health-dermatology--a': { week: '2026-12-13', answers: 6, said: 4, tally: tl(2, 1) },
    'services-health-dermatology--b': { week: '2026-12-20', answers: 6, said: 5, tally: tl(2, 2) },
  };
  const pairs = { 'services-health-dermatology': { 'services-health-dermatology--a': [['h1', 1], ['h2', 0]], 'services-health-dermatology--b': [['h2', 0], ['h3', 0]] } };
  const a = aggregate(per, pairs);
  assert.equal(a.week, '2026-12-20');
  const d = a.leaves['services-health-dermatology'];
  assert.equal(d.q, 2); assert.equal(d.one, 4); assert.equal(d.zero, 3); assert.equal(d.answers, 12); assert.deepEqual(d.byModel.a, { one: 4, zero: 3 });
  assert.deepEqual(d.uniq, { one: 3, zero: 2, unsure: 0 });     // h2 는 두 질문에 나와도 한 곳
  assert.deepEqual(uniqueCounts({}), { one: 0, zero: 0, unsure: 0 });
  // 판단하지 않은 곳(2)은 「없는 곳」에 넣지 않는다
  assert.deepEqual(uniqueCounts({ q1: [['h1', 1], ['h2', 0], ['h3', 2]] }), { one: 3, zero: 1, unsure: 1 });
  // 이름으로 가르기: 등록 이름에 과목이 든 곳(s), 과목이 없는 의원(c), 그 밖(o). 같은 병원은 한 번만, 판단하지 않은 곳은 수에만 넣는다
  const S = PAIR_SIGN + PAIR_CLINIC; const C = PAIR_CLINIC;
  assert.deepEqual(uniqueCounts({ q1: [['h1', 1 + S], ['h2', 0 + C], ['h3', 1 + C], ['h4', 1]], q2: [['h2', 0 + C], ['h5', 0], ['h6', 2 + S], ['h7', 2 + C]] }),
    { one: 7, zero: 2, unsure: 2, nm: { s: [2, 1], c: [3, 1, 1], o: [2, 1, 1] } });
  // 질문 줄: [주, 이름 수, 하나로 맞은 곳, 전문의 없는 곳, 여럿, 못 찾음, 답 수, 전문의 있는 곳]
  assert.deepEqual(a.qs['services-health-dermatology--a'], ['2026-12-13', 2, 2, 1, 0, 0, 6, 1]);
});

test('질문 기록에서 병원별 언급을 뽑는다', async () => {
  const res = result('services-health-dermatology--seoul-gangnam', 'r-gangnam', '2026-12-20', { 2: ['다솜의원'] });
  const q = await buildQuestion(res, gangnam, 'seoul', REG_INDEX, loadShard, []);
  const pm = pairsAndMentions(q, MODEL_IDS);
  // 짝의 값: 전문의 없음(0) + 등록 이름에 과목 없음(0) + 종별이 의원(8)
  assert.deepEqual(pm.pairs, [['aaaaaaaaaa02', PAIR_CLINIC]]);
  assert.deepEqual(pm.mentions[0].m, ['services-health-dermatology--seoul-gangnam', '다솜의원', [2]]);
  assert.equal(q.items[0].r, undefined);       // 답 안의 나열 순서는 저장하지 않는다
});

test('지난 4주 칸(cells_4w): 패널 AI의 답만 세고, 한 기관의 여러 이름은 더하되 AI 한 곳이 답한 수를 넘기지 않는다', async () => {
  const panel = ['a', 'b'];
  const w = window4({ from_week: '2026-11-29', to_week: '2026-12-20', cells: [
    { entity_id: 'x', model_id: 'a', trials: 4, mentions: 3 }, { entity_id: 'x', model_id: 'b', trials: 3, mentions: 0 },
    { entity_id: 'y', model_id: 'a', trials: 4, mentions: 0 }, { entity_id: 'y', model_id: 'b', trials: 3, mentions: 1 },
    { entity_id: 'z', model_id: 'c', trials: 1, mentions: 1 },                    // 패널 밖
  ] }, panel);
  assert.equal(w.asked, 7); assert.equal(w.by.size, 2); assert.ok(!w.by.has('z'));
  assert.equal(window4(null, panel), null); assert.equal(window4({ cells: [] }, panel), null);

  // 「다솜피부과」와 「다솜의원」은 같은 기관으로 묶인다. 한 AI가 4번 답했는데 두 이름을 합쳐 5번이면 4번으로 센다
  const res = result('services-health-dermatology--seoul-gangnam', 'r-gangnam', '2026-12-20',
    { 0: ['다솜피부과', '다솜의원'], 1: ['가람피부과의원'] }, '강남 피부과 추천해 줘', { 다솜피부과: [3], 다솜의원: [3], 가람피부과의원: [0, 0, 2] });
  const q = await buildQuestion(res, gangnam, 'seoul', REG_INDEX, loadShard, places.seoul, new Set());
  const by = Object.fromEntries(q.items.map((it) => [it.n, it]));
  const dasom = q.items.find((it) => it.id === 'aaaaaaaaaa02');
  assert.equal(dasom.w, 4);                                 // (3+1) + (3+1) = 8 이지만 그 AI가 답한 수는 4
  assert.equal(by['가람피부과의원'].w, 3);                    // 이번 주 1 + 다른 AI가 지난 3주에 2
  assert.deepEqual(q.w4, { from: '2026-11-29', to: '2026-12-20', asked: 24, names: 3, now: 3, fresh: 0, half: 0 });
  assert.ok(q.items.every((it) => it.x === undefined));     // 이름 번호는 계산에만 쓰고 저장하지 않는다
  // 4주 칸이 없는 응답은 예전 모양 그대로다
  const q0 = await buildQuestion(result('services-health-dermatology--seoul-gangnam', 'r-gangnam', '2026-12-20', { 0: ['가람피부과의원'] }), gangnam, 'seoul', REG_INDEX, loadShard, places.seoul, new Set());
  assert.equal(q0.w4, undefined); assert.equal(q0.items[0].w, undefined);
});

test('부른 병원 표: 병원마다 그 병원을 부른 질문을 번호로 적고, 질문 이름은 한 번만 적는다', async () => {
  const { calledTable } = await import('../src/snapshot.js');
  const clinics = new Map([
    ['bbbbbbbbbbbb', { m: [['q-b', '나', [0]], ['q-a', '나', [1]]] }],
    ['aaaaaaaaaaaa', { m: [['q-a', '가', [0]], ['q-a', '가의원', [2]]] }],
  ]);
  assert.deepEqual(calledTable(clinics), { slugs: ['q-a', 'q-b'], m: { aaaaaaaaaaaa: [0], bbbbbbbbbbbb: [1, 0] } });
});
