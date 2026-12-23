// GenRank.com 응답(질문 하나의 /questions/results 결과)을 등록 자료와 맞대어 화면용 기록으로 바꾼다.
// 서버(Durable Object)의 주간 갱신과 scripts/snapshot.mjs 가 같은 코드를 쓴다.
import { LEAVES, MODEL_IDS, resolveRegion } from './subjects.js';
import { matchName, prepareRows, parseName, norm } from './match.js';

// 동네 낱말 없이 이웃 시군구에서 찾은 곳은 질문 지역에서 이 거리 안이거나 병원급일 때만 잇는다(멀리 있는, 이름만 같은 의원을 잇지 않게)
const NEAR_KM = 15;
const WIDE_KINDS = new Set(['병원', '종합병원', '상급종합', '보건의료원']);
function centroid(cands) {
  let x = 0; let y = 0; let n = 0;
  for (const c of cands) { const r = c.row; if (r[11] > 0 && r[12] > 0) { x += r[11]; y += r[12]; n++; } }
  return n ? [x / n, y / n] : null;
}
function kmFrom(center, row) {
  if (!(row[11] > 0 && row[12] > 0)) return Infinity;
  const dy = (row[12] - center[1]) * 111.2; const dx = (row[11] - center[0]) * 111.2 * Math.cos((center[1] * Math.PI) / 180);
  return Math.sqrt(dx * dx + dy * dy);
}

export function leafOf(slug) {
  const i = slug.indexOf('--');
  return i < 0 ? [slug, null] : [slug.slice(0, i), slug.slice(i + 2)];
}

/** 등록 행에서 이 진료과 전문의 수를 읽는다. 과목을 내걸지 않았으면 null */
export function specialists(row, leafKey) {
  const leaf = LEAVES[leafKey];
  let n = null;
  for (const k of leaf.subj) {
    const v = row[10][String(k)];
    if (v !== undefined) n = (n || 0) + v;
  }
  return n;
}

const ALT_KINDS = new Set(['한의원', '한방병원', '치과의원', '치과병원']);
/** 한의원·치과처럼 의과 전문의 자료와 견줄 수 없는 종별인가 */
export function isAltKind(row) { return ALT_KINDS.has(row[2]); }
/**
 * 등록 자료로 「이 과 전문의가 있다·없다」를 말할 수 있는가.
 * v: 1 있다 · 0 없다 · 2 판단하지 않음. why: alt 한의원·치과(의과 전문의 자료와 견줄 수 없다), nodoc 등록 의사 수가 0, sign 간판에는 그 과목이 있는데 전문의 수가 0(자료가 어긋난다)
 * @returns {{v: 0|1|2, why: ''|'alt'|'nodoc'|'sign'}}
 */
export function judge(row, leafKey) {
  if (ALT_KINDS.has(row[2])) return { v: 2, why: 'alt' };
  if ((specialists(row, leafKey) || 0) > 0) return { v: 1, why: '' };
  if (!row[7]) return { v: 2, why: 'nodoc' };
  if (signHasSubject(row[1], leafKey)) return { v: 2, why: 'sign' };
  return { v: 0, why: '' };
}

function contextLines(text, p) {
  if (!text) return '';
  const keys = [p.main, p.kind ? p.main.slice(0, p.main.length - p.kind.length) : p.main].filter((k) => k.length >= 2);
  const out = [];
  for (const line of text.split(/\n+/)) {
    const n = norm(line);
    if (keys.some((k) => n.includes(k))) out.push(line.trim());
    if (out.length >= 3) break;
  }
  return out.join(' ').slice(0, 400);
}

/**
 * 응답의 cells_4w(이번 주를 포함한 지난 4주)에서 이번 주 패널 AI의 답만 센다.
 * trials 는 그 AI가 이 질문에 답한 수, mentions 는 그 답들 가운데 그 이름을 부른 수다.
 * @param {{from_week?: string, to_week?: string, cells?: Array<{entity_id: string, model_id: string, trials: number, mentions: number}>}} c4
 * @param {string[]} panel 이번 주 패널 AI의 model_id
 * @returns {{from: string, to: string, asked: number, trials: Map<string, number>, by: Map<string, Map<string, number>>} | null}
 */
export function window4(c4, panel) {
  const cells = c4 && Array.isArray(c4.cells) ? c4.cells : [];
  const on = new Set(panel);
  const trials = new Map(); const by = new Map();
  for (const c of cells) {
    if (!on.has(c.model_id)) continue;
    const t = Number(c.trials) || 0; const m = Number(c.mentions) || 0;
    if (t > (trials.get(c.model_id) || 0)) trials.set(c.model_id, t);
    if (m < 1) continue;
    let e = by.get(c.entity_id);
    if (!e) { e = new Map(); by.set(c.entity_id, e); }
    e.set(c.model_id, (e.get(c.model_id) || 0) + m);
  }
  let asked = 0;
  for (const t of trials.values()) asked += t;
  return asked ? { from: c4.from_week || '', to: c4.to_week || '', asked, trials, by } : null;
}

/** 한 기관을 부른 답 수. 여러 이름으로 불렸으면 이름별 수를 더하되 AI 한 곳이 답한 수를 넘기지 않는다 */
function mentions4(w, ids) {
  const per = new Map();
  for (const id of ids) { const e = w.by.get(id); if (e) for (const [m, k] of e) per.set(m, (per.get(m) || 0) + k); }
  let n = 0;
  for (const [m, k] of per) n += Math.min(k, w.trials.get(m) || 0);
  return n;
}

/**
 * @param {object} result /questions/results 의 results[] 한 칸
 * @param {object} region /regions 의 지역
 * @param {string|null} parentSlug
 * @param {object} regIndex
 * @param {(sido: string, i: number) => Promise<object>} loadShard 등록 자료 조각 읽기
 */
export async function buildQuestion(result, region, parentSlug, regIndex, loadShard, places = [], dups = null) {
  const slug = result.question.slug;
  const [leafKey] = leafOf(slug);
  const parts = resolveRegion(region, parentSlug, regIndex);
  const cands = [];
  for (const part of parts) cands.push(...prepareRows(await loadShard(part.sido, part.i)));
  const byId = new Map(cands.map((c) => [c.id, c]));
  const sidoLevel = region.level === 'sido';
  // 시군구 질문에서 못 찾은 이름은 같은 시도의 다른 시군구에서 한 번 더 찾는다(이웃 구에 있는 병원을 부르는 답이 있다)
  let wider = null;
  const widen = async () => {
    if (wider) return wider;
    wider = [];
    const sido = parts.length ? parts[0].sido : parentSlug;
    const own = new Set(parts.map((x) => x.i));
    const n = ((regIndex.sidos || {})[sido] || []).length;
    for (let i = 0; i < n; i++) if (!own.has(i)) wider.push(...prepareRows(await loadShard(sido, i)));
    for (const c of wider) byId.set(c.id, c);
    return wider;
  };
  let center;
  const reachable = (c) => {
    if (!c) return false;
    if (WIDE_KINDS.has(c.row[2])) return true;
    if (center === undefined) center = centroid(cands);
    return !!center && kmFrom(center, c.row) <= NEAR_KM;
  };
  const words = [region.name_ko, ...(region.aliases || []), region.slug];
  const models = (result.models || []).map((m) => m.model_id);
  const order = MODEL_IDS.filter((m) => models.includes(m)).concat(models.filter((m) => !MODEL_IDS.includes(m)));
  const items = new Map();
  const nowBy = new Map();                         // 이번 주 답에서 이름(entity id)마다 그 이름을 부른 답 수
  let answers = 0; let said = 0; let measured = '';
  for (const a of result.responses || []) {
    if (a.status !== 'ok') continue;
    answers++;
    for (const id of new Set((a.entities || []).map((e) => e.id).filter(Boolean))) nowBy.set(id, (nowBy.get(id) || 0) + 1);
    const text = a.response_text || '';
    if (text.includes('전문의')) said++;
    if (a.measured_at && a.measured_at > measured) measured = a.measured_at;
    const mi = order.indexOf(a.model_id);
    for (const e of a.entities || []) {
      let it = items.get(e.name);
      if (!it) {
        const ctx = contextLines(text, parseName(e.name));
        let m = matchName(e.name, cands, { words, context: ctx, strict: sidoLevel, places, dups });
        // 「○○피부과」(AI) ↔ 「○○의원」(등록)은 그 의원이 이 과목을 진료과목으로 올려 두었을 때만 같은 곳으로 본다
        if (m.status === 'one' && m.lv === 'C' && specialists(byId.get(m.id).row, leafKey) === null) m = { status: 'none' };
        let out = 0;
        if (m.status === 'none' && !sidoLevel) {
          const m2 = matchName(e.name, await widen(), { words, context: ctx, strict: true, needPlace: true, places, dups });
          if (m2.status === 'one' && (m2.own || reachable(byId.get(m2.id)))) { m = m2; out = 1; }
        }
        it = { n: e.name, e: e.slug || null, m: [], r: 99, st: m.status, x: [] };
        if (m.status === 'one') { it.id = m.id; it.lv = m.lv; if (m.renamed) it.rn = 1; if (out) it.out = 1; }
        if (m.status === 'many') it.ids = m.ids;
        items.set(e.name, it);
      }
      if (!it.m.includes(mi)) it.m.push(mi);
      if (e.id && !it.x.includes(e.id)) it.x.push(e.id);
      if (typeof e.rank === 'number' && e.rank < it.r) it.r = e.rank;
    }
  }
  // 같은 기관으로 맞은 이름은 하나로 합친다(AI마다 조금씩 다르게 부른 경우)
  const merged = new Map(); const list = [];
  for (const it of items.values()) {
    if (it.st === 'one' && merged.has(it.id)) {
      const o = merged.get(it.id);
      for (const x of it.m) if (!o.m.includes(x)) o.m.push(x);
      for (const x of it.x) if (!o.x.includes(x)) o.x.push(x);
      o.r = Math.min(o.r, it.r);
      (o.aka || (o.aka = [])).push(it.n);
      if (it.rn) o.rn = 1;
      continue;
    }
    if (it.st === 'one') merged.set(it.id, it);
    list.push(it);
  }
  for (const it of list) it.m.sort((x, y) => x - y);
  list.sort((x, y) => y.m.length - x.m.length || x.r - y.r || x.n.localeCompare(y.n, 'ko'));
  // AI 답 안의 나열 순서는 정렬에만 쓰고 저장하지 않는다(순위처럼 읽히지 않게, 지수를 필요한 만큼만 싣게)
  for (const it of list) delete it.r;
  // 지난 4주(이번 주 포함): 이 질문에 패널 AI가 답한 수와, 그 답들이 이 병원을 부른 수. 4주 동안 불린 이름 수도 함께 적는다
  const w = window4(result.cells_4w, models);
  let w4 = null;
  if (w) {
    for (const it of list) it.w = Math.max(mentions4(w, it.x), it.m.length);
    let half = 0; let fresh = 0;
    for (const e of w.by.values()) { let k = 0; for (const v of e.values()) k += v; if (k * 2 >= w.asked) half++; }
    for (const [id, k] of nowBy) { let all = 0; for (const v of (w.by.get(id) || new Map()).values()) all += v; if (all <= k) fresh++; }
    // names: 4주 동안 한 번이라도 불린 이름, now: 이번 주에 불린 이름, fresh: 그중 지난 3주에는 없던 이름, half: 답의 절반 이상에 나온 이름
    w4 = { from: w.from, to: w.to, asked: w.asked, names: w.by.size, now: nowBy.size, fresh, half };
  }
  for (const it of list) delete it.x;
  const hosp = {};
  for (const it of list) {
    const ids = it.st === 'one' ? [it.id] : it.st === 'many' ? it.ids : [];
    for (const id of ids) { const c = byId.get(id); if (c) hosp[id] = [...c.row, c.sgg]; }
  }
  return {
    slug, leaf: leafKey, region: region.slug, sido: region.level === 'sido' ? region.slug : parentSlug, text: result.question.text, week: result.week_start, measured,
    models: order, answers, said, items: list, hosp, ...(w4 ? { w4 } : {}),
  };
}

/** 질문 기록 하나의 집계 */
export function tally(q) {
  const t = { names: 0, one: 0, has: 0, zero: 0, unsure: 0, many: 0, none: 0, skip: 0, renamed: 0, hidden: 0, byModel: {} };
  for (const it of q.items) {
    if (it.st === 'skip') { t.skip++; continue; }
    t.names++;
    if (it.st === 'many') t.many++;
    else if (it.st === 'none') t.none++;
    else {
      t.one++;
      const row = q.hosp[it.id];
      const jv = judge(row, q.leaf).v;
      const has = jv === 1;
      if (jv === 1) t.has++; else if (jv === 0) t.zero++; else t.unsure++;
      if (it.rn && jv === 0) t.renamed++;
      if (has && !signHasSubject(row[1], q.leaf)) t.hidden++;
      for (const mi of it.m) {
        const id = q.models[mi];
        const b = t.byModel[id] || (t.byModel[id] = { one: 0, zero: 0 });
        b.one++; if (jv === 0) b.zero++;
      }
    }
  }
  return t;
}

const SIGN_WORDS = [['피부과'], ['성형외과'], ['정형외과'], ['안과'], ['이비인후과'], ['비뇨의학과', '비뇨기과'], ['산부인과', '여성'], ['소아청소년과', '소아과', '소아'], ['정신건강의학과', '신경정신과', '정신과']];
/** 등록 이름에서 과목으로 치는 낱말을 글로: 「피부과」가 / 「산부인과」·「여성」이 (뒤에 붙일 조사까지) */
export function signLabel(leafKey) {
  const words = LEAVES[leafKey].subj.flatMap((k) => SIGN_WORDS[k]);
  const last = words[words.length - 1];
  const code = last.charCodeAt(last.length - 1) - 0xac00;
  return { text: words.map((w) => `「${w}」`).join('·'), josa: code >= 0 && code % 28 ? '이' : '가' };
}

/** 등록 이름(간판)에 이 진료과 낱말이 들어 있는가 */
export function signHasSubject(name, leafKey) {
  const n = norm(name);
  return LEAVES[leafKey].subj.some((k) => SIGN_WORDS[k].some((w) => n.includes(w)));
}

/** 등록 이름(간판)에 낱말이 든 과목 번호들. 진료과를 정하지 않고 간판을 그릴 때 쓴다 */
export function signSubjects(name) {
  const n = norm(name);
  return SIGN_WORDS.map((words, k) => (words.some((w) => n.includes(w)) ? k : -1)).filter((k) => k >= 0);
}

/** 지역 별칭 → 시군구. 시도 단위 질문에서 「서면점」「상무점」 같은 지점 낱말을 가르는 데 쓴다 */
export function placesOf(regions, regIndex) {
  const byId = new Map(regions.map((r) => [r.id, r]));
  const out = {};
  for (const r of regions) {
    if (r.level === 'sido' || !r.parent_id || !byId.get(r.parent_id)) continue;
    const sido = byId.get(r.parent_id).slug;
    const sggs = resolveRegion(r, sido, regIndex).map((x) => x.sgg);
    if (!sggs.length) continue;
    const words = [r.name_ko, ...(r.aliases || [])].map((w) => norm(w).replace(/(시|군|구|동|읍|면)$/, '')).filter((w) => w.length >= 2);
    (out[sido] || (out[sido] = [])).push({ words: [...new Set(words)], sggs });
  }
  return out;
}

/** 짝의 값에 함께 싣는 두 가지: 등록 이름에 그 과목이 들어 있는가(4), 종별이 의원인가(8). 아래 두 자리(0·1·2)는 전문의 있음·없음·판단 안 함 */
export const PAIR_SIGN = 4;
export const PAIR_CLINIC = 8;
export function pairValue(row, leafKey) {
  return judge(row, leafKey).v + (signHasSubject(row[1], leafKey) ? PAIR_SIGN : 0) + (row[2] === '의원' ? PAIR_CLINIC : 0);
}

/**
 * 진료과 하나의 {질문: [[병원 id, 짝의 값]]} 에서 중복 없는 병원 수를 센다.
 * nm 은 「이름만 보고 알 수 있나」: s = 등록 이름에 과목이 든 곳 [수, 전문의 있음], c = 과목이 없는 의원 [수, 있음, 없음], o = 그 밖(병원·종합병원 등) [수, 있음, 없음].
 * 이름 표시가 없는 옛 짝(값 0·1·2)만 있으면 nm 은 넣지 않는다.
 */
export function uniqueCounts(pairsOfLeaf) {
  const seen = new Map();
  for (const list of Object.values(pairsOfLeaf)) for (const [id, has] of list) seen.set(id, has);
  let zero = 0;
  let unsure = 0;
  let flagged = 0;
  const nm = { s: [0, 0], c: [0, 0, 0], o: [0, 0, 0] };
  for (const val of seen.values()) {
    const has = val & 3;
    if (has === 0) zero++; else if (has === 2) unsure++;
    if (val > 3) flagged++;
    const b = val & PAIR_SIGN ? nm.s : val & PAIR_CLINIC ? nm.c : nm.o;
    b[0]++; if (has === 1) b[1]++; else if (has === 0 && b.length > 2) b[2]++;
  }
  return { one: seen.size, zero, unsure, ...(flagged ? { nm } : {}) };
}

const SUM_KEYS = ['names', 'one', 'has', 'zero', 'unsure', 'many', 'none', 'skip', 'renamed', 'hidden'];
/**
 * 질문별 집계를 진료과별로 모은다. 스냅샷 만들기와 주간 갱신이 같은 함수를 쓴다.
 * @param {Record<string, {week: string, answers: number, said: number, tally: object}>} per 질문 slug → 집계
 * @param {Record<string, Record<string, [string, number][]>>} pairs 진료과 → 질문 → [[병원 id, 짝의 값(pairValue)]]
 */
export function aggregate(per, pairs) {
  const leaves = {}; const qs = {}; let week = '';
  for (const slug of Object.keys(per).sort()) {
    const p = per[slug]; const t = p.tally; const [leaf] = leafOf(slug);
    if (p.week > week) week = p.week;
    // 끝의 has(전문의 등록이 있는 곳 수)는 맞혀 보기를 낼 수 있는 질문을 고르는 데 쓴다(없는 곳 zero 와 함께 있어야 문제가 된다)
    qs[slug] = [p.week, t.names, t.one, t.zero, t.many, t.none, p.answers, t.has || 0];
    const a = leaves[leaf] || (leaves[leaf] = { q: 0, answers: 0, said: 0, names: 0, one: 0, has: 0, zero: 0, unsure: 0, many: 0, none: 0, skip: 0, renamed: 0, hidden: 0, byModel: {} });
    a.q++; a.answers += p.answers; a.said += p.said;
    for (const k of SUM_KEYS) a[k] += t[k] || 0;
    for (const [m, b] of Object.entries(t.byModel || {})) { const x = a.byModel[m] || (a.byModel[m] = { one: 0, zero: 0 }); x.one += b.one; x.zero += b.zero; }
  }
  for (const leaf of Object.keys(leaves)) leaves[leaf].uniq = uniqueCounts(pairs[leaf] || {});
  return { week, leaves, qs };
}

/** 질문 기록에서 (병원 id, 전문의 있음) 짝과 병원별 언급을 뽑는다 */
export function pairsAndMentions(q, modelIds) {
  const pairs = []; const mentions = [];
  for (const it of q.items) {
    if (it.st !== 'one') continue;
    const row = q.hosp[it.id];
    pairs.push([it.id, pairValue(row, q.leaf)]);
    // m: [질문, 부른 이름, 이번 주에 부른 AI, 지난 4주에 불린 수, 4주 동안 물은 수] — 뒤의 둘은 4주 칸이 있는 응답에만 붙는다
    mentions.push({ id: it.id, row, m: [q.slug, it.n, it.m.map((i) => modelIds.indexOf(q.models[i])), ...(q.w4 && typeof it.w === 'number' ? [it.w, q.w4.asked] : [])] });
  }
  return { pairs, mentions };
}

/**
 * 질문 결과 한 묶음으로 스냅샷 파일 한 벌을 만든다(디스크에 쓰지 않는다).
 * 돌려주는 files 의 키는 public/data/snap 아래 경로: q/{slug}.json, h/{앞 두 글자}.json, pairs/{leaf}.json, tallies.json, index.json, regions.json, ids.json, called.json
 * @param {{results: Map<string, any>, regions: any[], regIndex: any, loadShard: Function, now?: Date}} o
 */
/** 병원 id → 그 병원을 부른 질문들. 질문 slug 는 표(slugs)에 한 번만 적고 번호로 가리킨다: {slugs: [...], m: {id: [번호, …]}} */
export function calledTable(clinics) {
  const slugs = []; const no = new Map(); const m = {};
  for (const id of [...clinics.keys()].sort()) {
    m[id] = [...new Set(clinics.get(id).m.map((x) => x[0]))].map((s) => {
      if (!no.has(s)) { no.set(s, slugs.length); slugs.push(s); }
      return no.get(s);
    });
  }
  return { slugs, m };
}

export async function assemble({ results, regions, regIndex, loadShard, dups = null, now = new Date() }) {
  const byId = new Map(regions.map((r) => [r.id, r]));
  const places = placesOf(regions, regIndex);
  const files = {}; const per = {}; const pairs = {}; const clinics = new Map();
  const slugs = [...results.keys()].filter((s) => s.includes('--') && LEAVES[s.split('--')[0]]).sort();
  let questions = 0;
  for (const slug of slugs) {
    const res = results.get(slug);
    const region = byId.get(res.question.region_id);
    if (!region) continue;
    const parent = region.parent_id ? byId.get(region.parent_id).slug : null;
    const sido = parent || region.slug;
    const q = await buildQuestion(res, region, parent, regIndex, loadShard, places[sido] || [], dups);
    q.tally = tally(q);
    files[`q/${slug}.json`] = q; questions++;
    per[slug] = { week: q.week, answers: q.answers, said: q.said, tally: q.tally };
    const pm = pairsAndMentions(q, MODEL_IDS);
    (pairs[q.leaf] || (pairs[q.leaf] = {}))[slug] = pm.pairs;
    for (const x of pm.mentions) {
      let c = clinics.get(x.id);
      if (!c) { c = { row: x.row, sido, m: [] }; clinics.set(x.id, c); }
      c.m.push(x.m);
    }
  }
  const agg = aggregate(per, pairs);
  const index = { week: agg.week, built: now.toISOString(), regMonth: regIndex.month, models: MODEL_IDS, leaves: agg.leaves, qs: agg.qs, clinics: clinics.size };
  const shards = {};
  for (const [id, c] of clinics) (shards[id.slice(0, 2)] || (shards[id.slice(0, 2)] = {}))[id] = c;
  for (const [k, v] of Object.entries(shards)) files[`h/${k}.json`] = v;
  for (const [leaf, v] of Object.entries(pairs)) files[`pairs/${leaf}.json`] = v;
  files['tallies.json'] = per;
  files['index.json'] = index;
  const slimAll = regions.map((r) => ({
    id: r.id, slug: r.slug, level: r.level, parent: r.parent_id ? byId.get(r.parent_id).slug : null, name: r.name_ko, aliases: r.aliases || [],
    leaves: (r.leaves || []).filter((l) => LEAVES[l.key] && index.qs[l.key + '--' + r.slug]).map((l) => l.key),
  }));
  // 질문이 있는 지역과, 자기 질문은 없어도 아래 시군구에 질문이 있는 시도를 남긴다
  const withKids = new Set(slimAll.filter((r) => r.leaves.length && r.parent).map((r) => r.parent));
  files['regions.json'] = slimAll.filter((r) => r.leaves.length || withKids.has(r.slug));
  files['ids.json'] = [...clinics.keys()].sort();
  files['called.json'] = calledTable(clinics);
  return { files, index, questions };
}
