// 주간 갱신: GenRank.com 의 새 주 측정이 끝나면 저장해 둔 질문을 다시 읽는다.
// 저장소(Store)와 바깥 호출(fetch)을 받아서 돌기 때문에 서버(Durable Object)와 시험이 같은 코드를 쓴다.
//
// 흐름 (cron 한 시간에 한 번 → src/index.js scheduled → src/store.js WeekStore.tick → 여기 runStep):
//   1) GET /runs 를 6시간에 한 번 읽어 completed 인 가장 새 주를 찾는다            → latestCompleted()
//   2) 저장해 둔 질문 가운데 그 주보다 오래된 것을 오래된 순으로 고른다              → pendingSlugs()
//   3) 남은 한도에서 지금 받아도 되는 수를 정한다(하루치 20%, 한 달치 10%는 남김)    → allowance()
//   4) GET /questions/results 로 12개씩 다시 받아 등록 자료와 다시 맞추고 저장한다   → buildQuestion(), store.putQuestion()
//   5) 묶음 숫자(진료과·지역 줄)를 새 주 값으로 다시 센다                          → rebuild()
//   6) 받을 것이 남으면 WeekStore.tick 이 20초 뒤 알람으로 다음 묶음을 받는다. 다 받으면 state 는 'current'
import { fetchUpstream, UpstreamError } from './upstream.js';
import { buildQuestion, tally, placesOf, aggregate, pairsAndMentions, leafOf } from './snapshot.js';
import { LEAVES, MODEL_IDS } from './subjects.js';

export const RUNS_EVERY_MS = 6 * 3600 * 1000;      // 새 주가 나왔는지는 하루 4번만 묻는다
export const RECHECK_MS = 20 * 3600 * 1000;        // 아직 새 주가 안 나온 질문은 20시간 뒤에 다시
export const BATCH = 12;                           // 한 걸음에 받는 질문 수(API 상한 50). 등록 자료와 맞추는 계산이 한 걸음에 몰리지 않게 조금씩

/** 지금 받아도 되는 질문 수. 하루치의 20%, 한 달치의 10%는 남겨 둔다. 남은 양을 모르면 조금만. */
export function allowance(quota, cap = 150) {
  const q = quota || {};
  const dayKeep = Math.ceil((q.dayLimit ?? 100) * 0.2);
  const monthKeep = Math.ceil((q.monthLimit ?? 1000) * 0.1);
  const day = (q.day ?? 60) - dayKeep;
  const month = (q.month ?? 300) - monthKeep;
  return Math.max(0, Math.min(day, month, cap));
}

/** 새 주보다 오래된 질문을 오래된 순(같으면 진료과 순)으로 */
export function pendingSlugs(qs, fresh, latestWeek, now) {
  const order = Object.keys(LEAVES);
  const out = [];
  for (const slug of Object.keys(qs)) {
    const f = fresh[slug];
    const week = f && f.week ? f.week : qs[slug][0];
    if (week >= latestWeek) continue;
    if (f && f.checked && now - f.checked < RECHECK_MS) continue;
    out.push([week, order.indexOf(leafOf(slug)[0]), slug]);
  }
  out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1] || (a[2] < b[2] ? -1 : 1)));
  return out.map((x) => x[2]);
}

export function latestCompleted(runs) {
  let w = '';
  for (const r of runs || []) if (r.status === 'completed' && r.week_start > w) w = r.week_start;
  return w;
}

/**
 * 갱신 한 걸음. 많아야 /runs 1번 + /questions/results 1번을 부른다.
 * @param {object} store meta/setMeta/fresh/putQuestion/tallies/pairs 를 가진 저장소
 * @param {{env: object, fetch?: Function, asset: (path: string) => Promise<any>, now: number, force?: boolean, reread?: number}} deps
 * @returns {Promise<{state: string, got?: number, left?: number, week?: string, error?: string}>}
 */
export async function runStep(store, deps) {
  const now = deps.now;
  if (!deps.env.GENRANK_API_KEY) { store.setMeta('state', { state: 'no-key', at: now }); return { state: 'no-key' }; }
  const retryAt = store.meta('retryAt') || 0;
  if (now < retryAt && !deps.force) return { state: 'waiting', until: retryAt };
  store.setMeta('startedAt', now);                 // 걸음이 서버 한도로 끊기면 state 가 안 바뀌므로, 시작한 때를 따로 적어 둔다
  let quota = store.meta('quota') || null;
  let latest = store.meta('latestWeek') || '';
  try {
    const checked = store.meta('runsCheckedAt') || 0;
    if (!latest || deps.force || now - checked > RUNS_EVERY_MS) {
      const r = await fetchUpstream(deps.env, '/runs', { language: 'ko', scope: 'regional', weeks: 3 }, { fetch: deps.fetch });
      quota = r.quota; store.setMeta('quota', quota); store.setMeta('runsCheckedAt', now);
      const w = latestCompleted(r.body.runs);
      if (w && w > latest) { latest = w; store.setMeta('latestWeek', latest); }
    }
    const base = await deps.asset('snap/index.json');
    let pending = latest ? pendingSlugs(base.qs, store.fresh(), latest, now) : [];
    // 관리용: 새 주가 없어도 앞의 몇 문항을 다시 읽어, 서버에서 한 걸음이 끝까지 도는지 확인한다
    if (!pending.length && deps.reread > 0) pending = Object.keys(base.qs).sort().slice(0, Math.min(BATCH, deps.reread));
    if (!pending.length) { const out = { state: 'current', week: latest, at: now }; store.setMeta('state', out); return out; }
    const can = allowance(quota);
    if (can < 1) { const out = { state: 'no-budget', left: pending.length, week: latest, at: now }; store.setMeta('state', out); return out; }
    const batch = pending.slice(0, Math.min(BATCH, can));
    const r = await fetchUpstream(deps.env, '/questions/results', { slugs: batch.join(','), language: 'ko' }, { fetch: deps.fetch });
    quota = r.quota; store.setMeta('quota', quota);
    const regions = await deps.asset('snap/regions.json');
    const regIndex = await deps.asset('reg/index.json');
    const byId = new Map(regions.map((x) => [x.id, x]));
    const shaped = regions.map((x) => ({ id: x.id, slug: x.slug, level: x.level, parent_id: x.parent ? (regions.find((p) => p.slug === x.parent) || {}).id : null, name_ko: x.name, aliases: x.aliases }));
    const places = placesOf(shaped, regIndex);
    // 전국에 둘 이상 있는 본이름(이웃 시군구에서 찾을 때 쓴다). 못 읽으면 이웃 시군구에서는 동네 낱말이 맞는 이름만 받는다
    const dupList = await deps.asset('reg/dups.json');
    const dups = Array.isArray(dupList) ? new Set(dupList) : null;
    // 등록 자료는 시도 묶음 한 파일로 읽는다. 조각을 하나씩 읽으면 한 번의 호출에서 부를 수 있는 횟수(무료 요금제 50번)를 넘는다.
    // 묶음이 없으면(예전 배포) 조각으로 읽는다. 한 번에 한 시도만 들고 있는다
    const shards = new Map(); let pack = null; let packSido = '';
    const loadShard = async (sido, i) => {
      if (packSido !== sido) { pack = await deps.asset(`reg/${sido}/all.json`); packSido = sido; shards.clear(); }
      if (Array.isArray(pack) && pack[i]) return pack[i];
      const k = sido + '/' + i;
      if (!shards.has(k)) shards.set(k, await deps.asset(`reg/${sido}/${i}.json`));
      return shards.get(k);
    };
    let got = 0; const seen = new Set();
    // 같은 시도끼리 이어서 처리해 등록 자료 조각을 적게 들고 있는다
    const results = (r.body.results || []).filter((x) => x && x.question && byId.get(x.question.region_id));
    results.sort((a, b) => sidoOf(byId.get(a.question.region_id)).localeCompare(sidoOf(byId.get(b.question.region_id))));
    for (const res of results) {
      const reg = byId.get(res.question.region_id);
      const sido = sidoOf(reg);
      const region = { slug: reg.slug, level: reg.level, name_ko: reg.name, aliases: reg.aliases };
      const q = await buildQuestion(res, region, reg.parent, regIndex, loadShard, places[sido] || [], dups);
      q.tally = tally(q);
      store.putQuestion(q, pairsAndMentions(q, MODEL_IDS), now);
      seen.add(q.slug); got++;
    }
    // 응답에 없던 질문(없어졌거나 아직 측정 전)은 확인한 때만 적어 두고 다음에 다시 본다
    for (const slug of batch) if (!seen.has(slug)) store.touch(slug, now);
    rebuild(store, base, await loadPairs(deps, Object.keys(base.leaves)), await deps.asset('snap/tallies.json'), now);
    store.setMeta('retryAt', 0); store.setMeta('lastError', null);
    const left = pending.length - batch.length;
    // 더 받을 것이 남았는데 한도를 남겨야 하면 「쉬는 중」으로 적는다
    const out = { state: left > 0 && allowance(quota) < 1 ? 'no-budget' : 'fetched', got, left, week: latest, at: now };
    store.setMeta('state', out);
    return out;
  } catch (e) {
    const kind = e instanceof UpstreamError ? e.kind : 'internal';
    const wait = e instanceof UpstreamError && e.retryAfter ? e.retryAfter * 1000 : kind === 'quota' ? 6 * 3600 * 1000 : 15 * 60 * 1000;
    store.setMeta('retryAt', now + wait);
    const out = { state: 'error', error: kind, at: now, week: latest };
    store.setMeta('lastError', out); store.setMeta('state', out);
    // 안쪽 오류의 까닭은 관리용 호출의 답에만 싣는다(저장하거나 화면에 내지 않는다)
    return kind === 'internal' ? { ...out, msg: String((e && e.message) || e).slice(0, 200) } : out;
  }
}
function sidoOf(reg) { return reg.level === 'sido' ? reg.slug : reg.parent; }
async function loadPairs(deps, leaves) {
  const out = {};
  for (const leaf of leaves) out[leaf] = (await deps.asset(`snap/pairs/${leaf}.json`)) || {};
  return out;
}

/** 정적 스냅샷의 집계에 갱신분을 덮어 새 인덱스를 만들고 저장소에 둔다 */
export function rebuild(store, base, staticPairs, staticTallies, now) {
  const per = { ...staticTallies };
  const pairs = {};
  for (const [leaf, v] of Object.entries(staticPairs)) pairs[leaf] = { ...v };
  const fresh = {};
  for (const [slug, f] of Object.entries(store.fresh())) {
    if (!f.tally) continue;
    fresh[slug] = f.week;
    per[slug] = { week: f.week, answers: f.answers, said: f.said, tally: f.tally };
    const [leaf] = leafOf(slug);
    (pairs[leaf] || (pairs[leaf] = {}))[slug] = store.pairsOf(slug);
  }
  const agg = aggregate(per, pairs);
  const index = { ...base, week: agg.week > base.week ? agg.week : base.week, built: new Date(now).toISOString(), leaves: agg.leaves, qs: agg.qs };
  store.setMeta('overlay', { week: index.week, fresh, index });
  return index;
}
