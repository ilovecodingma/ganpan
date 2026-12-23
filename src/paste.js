// 사람이 붙여 넣은 AI 답에서 병원 이름을 뽑고, 고른 시군구의 등록 자료와 맞춘다.
// 원칙: 이름인지 분명하지 않은 말(「강남 피부과」, 「유명한 병원」)은 등록 자료와 하나로 맞을 때만 센다.
// 붙여 넣은 글은 이 계산에만 쓰고 어디에도 남기지 않는다.
import { KIND_WORDS, SUBJ_WORDS, matchName, prepareRows, parseName, stem, readAi } from './match.js';
import { specialists } from './snapshot.js';

export const PASTE_MAX = 6000;      // 읽는 글자 수
export const PASTE_BYTES = 40000;   // 받는 요청 본문 크기(한글 한 글자는 주소 부호로 9바이트)
export const NAMES_MAX = 12;        // 읽는 이름 수

const TAILS = [...KIND_WORDS, ...SUBJ_WORDS].sort((a, b) => b.length - a.length);
// 이름 뒤에 붙는 조사. 긴 것부터 떼어 본다
const PARTICLES = ['입니다', '이에요', '에서는', '이라는', '에서', '으로', '에는', '에도', '이나', '이란', '이며', '이고', '예요',
  '은', '는', '이', '가', '을', '를', '의', '도', '에', '와', '과', '로', '만', '랑'];
// 고유명칭 자리에 오면 이름이 아닌 말: 「대학병원」「동네 의원」「유명 피부과」
const GENERIC = new Set(['대학', '대학교', '종합', '상급', '상급종합', '전문', '동네', '개인', '해당', '근처', '인근', '주변', '다른', '여러', '대형', '일반',
  '지역', '가까운', '유명', '유명한', '좋은', '괜찮은', '큰', '작은', '어느', '어떤', '모든', '일부', '대부분', '몇몇', '공공', '국립', '시립', '도립', '사립',
  '민간', '협력', '지정', '제휴', '야간', '휴일', '응급', '동물', '국회', '추천', '인기', '전국', '국내', '해외', '여성', '어린이', '아동', '노인', '재활',
  '통증', '척추', '관절', '난임', '탈모', '모발이식', '성형', '피부', '미용', '그', '이', '저', '각', '본', '타', '두', '세', '한', '첫', '및', '등', '또는', '혹은']);
const BRANCH = /^[가-힣A-Za-z0-9]{1,8}(본점|지점|점)$/;
const NOT_BRANCH = new Set(['장점', '단점', '강점', '약점', '초점', '관점', '요점', '시점', '중점', '특장점', '특징점', '차이점', '공통점', '문제점', '주의점', '유의점', '좋은점', '아쉬운점']);
const TOKEN = /[가-힣A-Za-z0-9&]+/g;

function tailOf(s) {
  for (const w of TAILS) if (s.endsWith(w)) return w;
  return null;
}
/** 조사를 뗀 낱말. 병원 낱말(의원·병원·피부과…)로 끝나지 않으면 null */
function coreOf(tok) {
  if (tailOf(tok)) return tok;
  for (const p of PARTICLES) {
    if (tok.length > p.length + 1 && tok.endsWith(p)) {
      const c = tok.slice(0, tok.length - p.length);
      if (tailOf(c)) return c;
    }
  }
  return null;
}
/** 병원 낱말을 뒤에서부터 모두 뗀 고유명칭: 「가람피부과의원」→「가람」 */
export function brandOf(name) {
  let b = name;
  for (let i = 0; i < 4; i++) {
    const w = tailOf(b);
    if (!w) break;
    b = b.slice(0, b.length - w.length);
  }
  return b;
}

/**
 * 글에서 병원 이름으로 보이는 말을 뽑는다.
 * @param {string} text 붙여 넣은 글
 * @param {{places?: Set<string>, max?: number}} [opt] places: 그 시군구의 지역 낱말(「강남」「역삼」). 이 낱말만 앞에 붙은 이름은 약한 후보로 둔다
 * @returns {{names: {name: string, line: string, weak: boolean}[], more: boolean}} weak: 등록 자료와 맞아야만 이름으로 치는 후보
 */
export function extractNames(text, opt = {}) {
  const places = opt.places || new Set();
  const max = opt.max || NAMES_MAX;
  const out = []; const seen = new Set(); let more = false;
  const push = (name, line, weak) => {
    const key = name.replace(/\s+/g, '');
    if (seen.has(key)) return;
    if ((key.match(/[가-힣]/g) || []).length < 2 || key.length > 24) return;
    seen.add(key);
    if (out.length >= max) { more = true; return; }
    out.push({ name, line: line.trim().slice(0, 300), weak });
  };
  for (const line of String(text || '').normalize('NFC').slice(0, PASTE_MAX).split(/\r?\n/)) {
    const toks = [...line.matchAll(TOKEN)].map((m) => ({ t: m[0], a: m.index, b: m.index + m[0].length }));
    const gap = (i) => (i > 0 ? line.slice(toks[i - 1].b, toks[i].a) : '^');     // i 번째 낱말 앞의 글자들
    const spaced = (i) => /^[ \t]+$/.test(gap(i));                                 // 앞 낱말과 띄어쓰기만으로 이어짐
    const used = new Set();
    const tight = (i) => /^[ \t]*[(\[]?[ \t]*$/.test(gap(i));                      // 띄어쓰기나 여는 괄호만 사이에 있음
    for (let i = 0; i < toks.length; i++) {
      if (used.has(i)) continue;
      const core = coreOf(toks[i].t);
      if (!core) continue;
      const whole = toks[i].t === core;                                           // 조사가 붙지 않았다(이름이 뒤 낱말로 이어질 수 있다)
      const isKind = KIND_WORDS.includes(core); const isSubj = SUBJ_WORDS.includes(core);
      let name; let weak = false; let next = i + 1;
      if (isKind || isSubj) {
        // 「플러스 안과 의원」「아름다운 피부과」처럼 띄어 적은 이름일 수 있다. 앞 낱말을 고유명칭으로 본다
        if (isSubj && whole && next < toks.length && spaced(next) && KIND_WORDS.includes(toks[next].t)) continue;   // 뒤의 「의원」에서 한꺼번에 본다
        let j = i - 1; let mid = '';
        if (isKind && j >= 0 && spaced(i) && SUBJ_WORDS.includes(toks[j].t)) { mid = toks[j].t; j--; }
        if (j < 0 || !spaced(j + 1)) continue;
        const prev = toks[j].t;
        // 「부산대학교병원 피부과」의 피부과는 이름이 아니다
        if (coreOf(prev) || prev.length < 2 || GENERIC.has(prev) || places.has(prev) || /^[0-9]+$/.test(prev)) continue;
        name = prev + mid + core; weak = true;
      } else {
        const brand = brandOf(core);
        if (brand.length < 2 || GENERIC.has(brand)) continue;      // 고유명칭이 한 글자인 말(「불안과」)은 읽지 않는다
        if (places.has(brand)) weak = true;
        name = core;
        // 뒤에 띄어 적은 종류 낱말을 붙인다: 「가람피부과 의원」
        if (whole && next < toks.length && spaced(next) && KIND_WORDS.includes(toks[next].t) && !KIND_WORDS.some((w) => core.endsWith(w))) { name += toks[next].t; used.add(next); next++; }
        // 지점 낱말: 「가람의원 강남점」「가람의원(역삼점)」
        if (whole && next < toks.length && tight(next) && BRANCH.test(toks[next].t) && !NOT_BRANCH.has(toks[next].t)) { name += ' ' + toks[next].t; used.add(next); }
      }
      push(name, line, weak);
    }
  }
  return { names: out, more };
}

/**
 * 등록 자료 조각 하나의 맞추기용 열쇠. scripts/keys.mjs 가 public/data/reg/{시도}/{번호}.k.json 으로 써 둔다.
 * 요청을 받을 때 수천 줄짜리 조각을 통째로 풀어 이름을 하나씩 읽는 대신, 이 열쇠로 견줄 만한 줄만 고른다.
 * k 의 한 칸: [id, 전체 이름, 본이름(전체와 같으면 0), 고유명칭]
 */
export function shardKeys(shard) {
  const emd = [...new Set(shard.rows.map((r) => r[3]).filter(Boolean))];
  const k = prepareRows(shard).map((c) => [c.id, c.p.full, c.p.main === c.p.full ? 0 : c.p.main, c.s]);
  return { sgg: shard.sgg, emd, k };
}

/** 그 시군구의 지역 낱말: 시군구·읍면동 이름과 끝 글자를 뗀 것 */
const placeMemo = new WeakMap();
export function placesOfKeys(keys, extra = []) {
  let base = placeMemo.get(keys);
  if (!base) {
    base = new Set();
    const add = (w) => {
      const s = String(w || '').replace(/\s/g, '');
      if (s.length < 2) return;
      base.add(s);
      const cut = s.replace(/(특별자치시|특별자치도|특별시|광역시|시|군|구|동|읍|면|가)$/, '').replace(/\d+$/, '');
      if (cut.length >= 2) base.add(cut);
      const inner = s.replace(/^(부산|대구|인천|광주|대전|울산|수원|성남|용인|고양|안양|안산|부천|청주|천안|전주|포항|창원)/, '');
      if (inner.length >= 2 && inner !== s) { base.add(inner); const c2 = inner.replace(/(시|군|구)$/, ''); if (c2.length >= 2) base.add(c2); }
    };
    add(keys.sgg);
    for (const e of keys.emd) add(e);
    placeMemo.set(keys, base);
  }
  if (!extra.length) return base;
  const out = new Set(base);
  for (const w of extra) { const s = String(w || '').replace(/\s/g, ''); if (s.length >= 2) out.add(s); }
  return out;
}

/**
 * 뽑은 이름들과 견줄 만한 등록 줄의 id(파일에 적힌 순서 그대로).
 * 고르는 조건은 matchName 이 후보를 거르는 조건(worthComparing)을 이름 여럿에 대해 한꺼번에 본 것이다:
 * 어느 이름의 고유명칭이 등록 이름에 들어 있거나, 등록 이름의 고유명칭이 어느 이름에 들어 있다.
 */
export function pickCandidates(found, keys) {
  const sas = []; const mains = [];
  for (const f of found) { const g = readAi(f.name); if (g) { sas.push(stem(g.ai)); mains.push(g.ai.main); } }
  const ids = [];
  if (!sas.length) return ids;
  const anySa = new RegExp(sas.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'));
  const allMain = mains.join('\n');
  for (const [id, full, , s] of keys.k) {
    if (anySa.test(full) || (s.length >= 2 && allMain.includes(s))) ids.push(id);     // 본이름은 전체 이름의 일부라 전체 이름만 보면 된다
  }
  return ids;
}

/** 조각 파일의 글에서 그 id 들의 줄만 꺼낸다(조각을 통째로 풀지 않는다). ids 는 파일에 적힌 순서여야 한 번만 훑는다 */
export function sliceRows(text, ids) {
  const out = []; let from = 0;
  for (const id of ids) {
    const needle = '["' + id + '"';
    let a = text.indexOf(needle, from);
    if (a < 0) a = text.indexOf(needle);
    if (a < 0) continue;
    let depth = 0; let inStr = false; let end = -1;
    for (let i = a; i < text.length; i++) {
      const ch = text.charCodeAt(i);
      if (inStr) { if (ch === 92) i++; else if (ch === 34) inStr = false; continue; }
      if (ch === 34) inStr = true;
      else if (ch === 91 || ch === 123) depth++;
      else if (ch === 93 || ch === 125) { depth--; if (depth === 0) { end = i + 1; break; } }
    }
    if (end < 0) continue;
    try { out.push(JSON.parse(text.slice(a, end))); from = end; } catch { /* 깨진 줄은 건너뛴다 */ }
  }
  return out;
}

/**
 * 뽑은 이름을 그 시군구의 등록 줄(후보만)과 맞춘다. 맞추는 규칙은 주간 측정분과 같다(matchName).
 * @param {{name: string, line: string, weak: boolean}[]} found
 * @param {any[][]} rows 후보 줄(등록 자료 행)
 * @param {string} sgg 시군구 이름
 * @returns {{items: object[], hosp: Record<string, any[]>, dropped: number}}
 */
export function checkNames(found, rows, sgg, leafKey, opt = {}) {
  const cands = rows.map((r) => { const p = parseName(r[1]); return { id: r[0], p, s: stem(p), sgg, emd: r[3], row: r }; });
  const byId = new Map(cands.map((c) => [c.id, c]));
  const words = [sgg, ...(opt.words || [])];
  const items = []; const hosp = {}; const one = new Map(); let dropped = 0;
  for (const f of found) {
    let m = matchName(f.name, cands, { words, context: f.line, places: opt.places || [], dups: opt.dups || null });
    // 「○○피부과」(글) ↔ 「○○의원」(등록)은 그 의원이 이 과목을 진료과목으로 올려 두었을 때만 같은 곳으로 본다
    if (m.status === 'one' && m.lv === 'C' && specialists(byId.get(m.id).row, leafKey) === null) m = { status: 'none' };
    if (m.status === 'skip' || (f.weak && m.status !== 'one')) { dropped++; continue; }
    if (m.status === 'one') {
      const had = one.get(m.id);
      if (had) { if (f.name !== had.n && !had.aka.includes(f.name)) had.aka.push(f.name); continue; }
      const it = { n: f.name, st: 'one', id: m.id, lv: m.lv, aka: [] };
      if (m.renamed) it.rn = 1;
      // 글에 지점 낱말(「압구정점」)이 있는데 그 병원의 주소와 이어지지 않으면 알려 준다
      const hint = parseName(f.name).tail;
      if (hint && !m.own) it.br = f.name.split(/\s+/).slice(1).join(' ') || hint;
      one.set(m.id, it); items.push(it);
      hosp[m.id] = [...byId.get(m.id).row, sgg];
    } else if (m.status === 'many') {
      items.push({ n: f.name, st: 'many', ids: m.ids });
      for (const id of m.ids) { const c = byId.get(id); if (c) hosp[id] = [...c.row, sgg]; }
    } else {
      items.push({ n: f.name, st: 'none', q: stem(parseName(f.name)).slice(0, 12) });
    }
  }
  return { items, hosp, dropped };
}
