import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { SqlStore } from '../src/sqlstore.js';
import { allowance, pendingSlugs, latestCompleted, runStep, RECHECK_MS } from '../src/refresh.js';
import { buildQuestion, tally, aggregate, pairsAndMentions, placesOf } from '../src/snapshot.js';
import { MODEL_IDS } from '../src/subjects.js';
import { REG_INDEX, REGIONS, SHARDS, loadShard, result } from './helpers.mjs';

/** node:sqlite 를 Durable Object 의 sql.exec 모양으로 감싼다 */
function sqlOf(db) {
  return { exec(q, ...p) { const st = db.prepare(q); if (/^\s*select/i.test(q)) { const rows = st.all(...p); return { toArray: () => rows }; } st.run(...p); return { toArray: () => [] }; } };
}
const SLUG = 'services-health-dermatology--seoul-gangnam';
const KEY = 'grk_test_SECRET_do_not_leak';

async function fixture() {
  const places = placesOf(REGIONS, REG_INDEX);
  const q = await buildQuestion(result(SLUG, 'r-gangnam', '2026-12-13', { 0: ['가람피부과의원'], 1: ['다솜의원'] }), REGIONS[1], 'seoul', REG_INDEX, loadShard, places.seoul);
  q.tally = tally(q);
  const per = { [SLUG]: { week: q.week, answers: q.answers, said: q.said, tally: q.tally } };
  const pairs = { 'services-health-dermatology': { [SLUG]: pairsAndMentions(q, MODEL_IDS).pairs } };
  const agg = aggregate(per, pairs);
  const files = {
    'snap/index.json': { week: agg.week, built: 'x', regMonth: '2026-09', leaves: agg.leaves, qs: agg.qs },
    'snap/tallies.json': per, 'snap/pairs/services-health-dermatology.json': pairs['services-health-dermatology'],
    'snap/regions.json': REGIONS.map((r) => ({ id: r.id, slug: r.slug, level: r.level, parent: r.parent_id ? REGIONS.find((p) => p.id === r.parent_id).slug : null, name: r.name_ko, aliases: r.aliases, leaves: [] })),
    'reg/index.json': REG_INDEX,
  };
  for (const [k, v] of Object.entries(SHARDS)) files[`reg/${k}.json`] = v;
  return { asset: async (p) => files[p] ?? null, files };
}
function upstream(week, opt = {}) {
  const calls = [];
  const f = async (url, init) => {
    const u = new URL(url); calls.push({ path: u.pathname, auth: init.headers.Authorization, slugs: u.searchParams.get('slugs') });
    const h = { 'X-Quota-Remaining': String(opt.day ?? 900), 'X-Quota-Limit': '1000', 'X-Quota-Month-Remaining': '9000', 'X-Quota-Month-Limit': '10000', 'X-RateLimit-Remaining': '29' };
    if (opt.fail) return new Response(JSON.stringify({ code: opt.fail }), { status: 429, headers: { ...h, 'Retry-After': '120' } });
    if (u.pathname.endsWith('/runs')) return new Response(JSON.stringify({ runs: [{ week_start: week, status: 'completed' }, { week_start: '2099-01-01', status: 'running' }] }), { headers: h });
    return new Response(JSON.stringify({ results: [result(SLUG, 'r-gangnam', week, { 0: ['가람피부과의원', '다솜의원'], 2: ['미금나래의원'], 5: ['다솜의원'] })] }), { headers: h });
  };
  return { f, calls };
}

test('남은 한도에서 받아도 되는 질문 수', () => {
  assert.equal(allowance({ day: 1000, dayLimit: 1000, month: 10000, monthLimit: 10000 }), 150);
  assert.equal(allowance({ day: 100, dayLimit: 100, month: 1000, monthLimit: 1000 }), 80);      // 하루치 20% 는 남긴다
  assert.equal(allowance({ day: 15, dayLimit: 100, month: 1000, monthLimit: 1000 }), 0);
  assert.equal(allowance({ day: 500, dayLimit: 1000, month: 120, monthLimit: 1000 }), 20);      // 한 달치 10% 는 남긴다
  assert.equal(allowance(null), 40);
});

test('새 주보다 오래된 질문만, 오래된 순으로 고른다', () => {
  const qs = { 'services-health-ent--a': ['2026-12-13'], 'services-health-dermatology--a': ['2026-12-13'], 'services-health-dermatology--b': ['2026-12-20'], 'services-health-urology--c': ['2026-12-06'] };
  assert.deepEqual(pendingSlugs(qs, {}, '2026-12-20', 0), ['services-health-urology--c', 'services-health-dermatology--a', 'services-health-ent--a']);
  // 이미 새 주로 받은 것, 방금 확인한 것은 뺀다
  const fresh = { 'services-health-urology--c': { week: '2026-12-20', checked: 5 }, 'services-health-ent--a': { week: '', checked: 1000 } };
  assert.deepEqual(pendingSlugs(qs, fresh, '2026-12-20', 2000), ['services-health-dermatology--a']);
  assert.deepEqual(pendingSlugs(qs, fresh, '2026-12-20', 1000 + RECHECK_MS + 1), ['services-health-dermatology--a', 'services-health-ent--a']);
  assert.equal(latestCompleted([{ week_start: '2026-12-13', status: 'completed' }, { week_start: '2026-12-20', status: 'running' }]), '2026-12-13');
});

test('시도 묶음이 있으면 등록 자료 조각을 하나씩 읽지 않는다', async () => {
  const { files } = await fixture();
  // 조각을 시도마다 한 파일로 묶는다(scripts/bundles.mjs 가 만드는 꼴)
  const packs = {};
  for (const k of Object.keys(SHARDS)) { const [sido, i] = k.split('/'); (packs[sido] || (packs[sido] = []))[Number(i)] = SHARDS[k]; }
  for (const [sido, arr] of Object.entries(packs)) files[`reg/${sido}/all.json`] = arr;
  const read = [];
  const asset = async (p) => { read.push(p); return files[p] ?? null; };
  const run = async () => { const store = new SqlStore(sqlOf(new DatabaseSync(':memory:'))); const up = upstream('2026-12-20'); const out = await runStep(store, { env: { GENRANK_API_KEY: KEY }, fetch: up.f, asset, now: 1000 }); return { out, q: store.question(SLUG) }; };
  const a = await run();
  assert.equal(a.out.state, 'fetched');
  const regReads = read.filter((p) => /^reg\/[a-z]+\//.test(p));
  assert.deepEqual(regReads, ['reg/seoul/all.json']);
  // 한 걸음이 읽는 파일 수는 무료 요금제의 호출 한도(50)보다 한참 적다
  assert.ok(read.length < 20, String(read.length));
  // 묶음이 없을 때와 결과가 같다
  for (const k of Object.keys(files)) if (k.endsWith('/all.json')) delete files[k];
  read.length = 0;
  const b = await run();
  assert.deepEqual(a.q.tally, b.q.tally);
  assert.ok(read.some((p) => /^reg\/seoul\/\d+\.json$/.test(p)));
});

test('새 주 측정이 끝나면 저장한 질문을 다시 읽어 덮는다', async () => {
  const store = new SqlStore(sqlOf(new DatabaseSync(':memory:')));
  const { asset } = await fixture();
  const up = upstream('2026-12-20');
  const out = await runStep(store, { env: { GENRANK_API_KEY: KEY }, fetch: up.f, asset, now: 1000 });
  assert.equal(out.state, 'fetched'); assert.equal(out.got, 1); assert.equal(out.left, 0);
  assert.deepEqual(up.calls.map((c) => c.path.split('/').pop()), ['runs', 'results']);
  assert.ok(up.calls.every((c) => c.auth === 'Bearer ' + KEY));
  const q = store.question(SLUG);
  assert.equal(q.week, '2026-12-20'); assert.equal(q.tally.one, 3);
  const ov = store.meta('overlay');
  assert.equal(ov.week, '2026-12-20'); assert.equal(ov.fresh[SLUG], '2026-12-20');
  // 건물 한 채의 층들을 한 번에 물으면(/here) 갱신분에서 불린 곳만, 부른 질문과 함께 돌려준다. id 꼴이 아닌 값은 버린다
  const ids = store.pairsOf(SLUG).map((x) => x[0]);
  const among = store.calledAmong([...ids, 'ffffffffffff', "x' OR 1=1 --", ...ids]);
  assert.deepEqual(Object.keys(among).sort(), ids.slice().sort()); assert.ok(ids.length === 3 && ids.every((id) => among[id].length === 1 && among[id][0] === SLUG));
  assert.deepEqual(store.calledAmong([]), {});
  assert.deepEqual(ov.index.qs[SLUG].slice(0, 4), ['2026-12-20', 3, 3, 2]);
  // 이름으로 가른 수(nm): 등록 이름에 과목이 든 한 곳은 전문의 등록, 과목이 없는 의원 두 곳은 등록 없음
  assert.deepEqual(ov.index.leaves['services-health-dermatology'].uniq, { one: 3, zero: 2, unsure: 0, nm: { s: [1, 1], c: [2, 0, 2], o: [0, 0, 0] } });
  assert.equal(store.clinic('aaaaaaaaaa05').m[0][0], SLUG);
  // 다시 돌면 받을 것이 없고, /runs 도 6시간 안에는 다시 묻지 않는다
  const again = await runStep(store, { env: { GENRANK_API_KEY: KEY }, fetch: up.f, asset, now: 2000 });
  assert.equal(again.state, 'current'); assert.equal(up.calls.length, 2);
  // 저장소 어디에도 키가 들어가지 않는다
  assert.ok(!JSON.stringify([store.meta('state'), store.meta('quota'), store.meta('overlay')]).includes(KEY));
});

test('키가 없으면 부르지 않고, 한도가 없으면 쉬고, 429 면 기다린다', async () => {
  const { asset } = await fixture();
  let store = new SqlStore(sqlOf(new DatabaseSync(':memory:')));
  let up = upstream('2026-12-20');
  assert.equal((await runStep(store, { env: {}, fetch: up.f, asset, now: 1 })).state, 'no-key');
  assert.equal(up.calls.length, 0);
  up = upstream('2026-12-20', { day: 150 });   // 하루 1000 중 150 남음 → 20%(200)를 못 지키므로 받지 않는다
  const nb = await runStep(store, { env: { GENRANK_API_KEY: KEY }, fetch: up.f, asset, now: 10 });
  assert.equal(nb.state, 'no-budget'); assert.equal(nb.left, 1); assert.equal(up.calls.length, 1);
  store = new SqlStore(sqlOf(new DatabaseSync(':memory:')));
  up = upstream('2026-12-20', { fail: 'RATE_LIMITED' });
  const er = await runStep(store, { env: { GENRANK_API_KEY: KEY }, fetch: up.f, asset, now: 100 });
  assert.equal(er.state, 'error'); assert.equal(er.error, 'rate'); assert.equal(store.meta('retryAt'), 100 + 120000);
  assert.equal((await runStep(store, { env: { GENRANK_API_KEY: KEY }, fetch: up.f, asset, now: 200 })).state, 'waiting');
  assert.equal(up.calls.length, 1);
});
