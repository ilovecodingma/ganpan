// AI 답에 나온 병원 이름을 심평원 등록 자료의 한 기관에 맞춘다.
// 원칙: 하나로 정해지지 않으면 맞추지 않는다. 집계에는 status 가 'one' 인 것만 쓴다.

const KIND_WORDS = ['한방병원', '치과병원', '요양병원', '정신병원', '종합병원', '치과의원', '한의원', '의료원', '의원', '병원', '클리닉'];
const SUBJ_WORDS = ['피부과', '성형외과', '정형외과', '이비인후과', '비뇨의학과', '비뇨기과', '산부인과', '소아청소년과', '소아과', '정신건강의학과',
  '신경정신과', '정신과', '안과', '가정의학과', '마취통증의학과', '재활의학과', '신경외과', '신경과', '영상의학과', '내과', '외과', '치과'];
const BRANCH_TAIL = /(본점|지점|점|역|센터)$/;

export function norm(s) {
  return String(s || '').normalize('NFC').replace(/\([^)]*\)/g, ' ').replace(/[\s·•\-_.,&'’"“”/+]/g, '').toLowerCase()
    .replace(/([가-힣])대병원/g, '$1대학교병원');
}
function endsWithAny(s, words) {
  for (const w of words) if (s.endsWith(w) && s.length > w.length) return w;
  return null;
}
function findKind(s) {
  let best = null;
  for (const w of KIND_WORDS) {
    const i = s.lastIndexOf(w);
    if (i > 0 && (!best || i + w.length > best.end || (i + w.length === best.end && w.length > best.w.length))) best = { w, i, end: i + w.length };
  }
  return best;
}
function hintWords(s) {
  const out = [];
  for (const t of String(s || '').split(/[\s()\[\],·/]+/)) {
    const n = norm(t).replace(BRANCH_TAIL, '');
    if (n.length >= 2) out.push(n);
  }
  return out;
}

/**
 * 이름을 「앞말 + 본이름 + 뒷말」로 나눈다. 본이름은 종류 명칭(의원·병원)이나 진료과목 낱말로 끝나는 덩어리.
 * @returns {{raw: string, full: string, pre: string, main: string, tail: string, kind: string|null, subj: string|null, hints: string[], clinic: boolean}}
 */
export function parseName(raw) {
  const s = String(raw || '').normalize('NFC');
  const paren = [...s.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]);
  const toks = s.replace(/(\S)\([^)]*\)(?=\S)/g, '$1').replace(/\([^)]*\)/g, ' ').split(/\s+/).filter(Boolean);
  let t = -1; let cut = null;
  for (let i = toks.length - 1; i >= 0 && t < 0; i--) {
    const n = norm(toks[i]);
    const k = findKind(n);
    if (k) { t = i; cut = k; }
  }
  if (t < 0) {
    for (let i = toks.length - 1; i >= 0 && t < 0; i--) {
      const n = norm(toks[i]);
      if (endsWithAny(n, SUBJ_WORDS)) t = i;
    }
  }
  if (t < 0) {
    const full = norm(s);
    return { raw: s, full, pre: '', main: full, tail: '', kind: null, subj: null, hints: hintWords(paren.join(' ')), clinic: false };
  }
  const tok = norm(toks[t]);
  let main = tok; let tail = '';
  if (cut && cut.end < tok.length) { main = tok.slice(0, cut.end); tail = tok.slice(cut.end); }
  const pre = norm(toks.slice(0, t).join(''));
  const after = toks.slice(t + 1);
  // 「부산대학교병원 피부과」처럼 뒤에 진료과 이름만 붙은 것은 뒷말로 치지 않는다
  const tailToks = after.filter((x) => !SUBJ_WORDS.includes(norm(x)));
  tail += norm(tailToks.join(''));
  const kind = cut ? cut.w : null;
  const body = kind ? main.slice(0, main.length - kind.length) : main;
  const subj = endsWithAny(body, SUBJ_WORDS) || (SUBJ_WORDS.includes(body) ? body : null);
  const hints = [...hintWords(toks.slice(0, t).join(' ')), ...hintWords(tailToks.join(' ')), ...hintWords(paren.join(' '))];
  if (tail) hints.push(tail.replace(BRANCH_TAIL, ''));
  return { raw: s, full: pre + main + tail, pre, main, tail, kind, subj, hints: [...new Set(hints.filter((h) => h.length >= 2))], clinic: true };
}

/** 종류 명칭과 진료과목 낱말을 뗀 고유명칭 */
export function stem(p) {
  let b = p.kind ? p.main.slice(0, p.main.length - p.kind.length) : p.main;
  for (let i = 0; i < 3; i++) {
    const w = endsWithAny(b, SUBJ_WORDS);
    if (!w) break;
    b = b.slice(0, b.length - w.length);
  }
  return b;
}
function withKind(p) {
  return p.kind ? p.main : p.main + '의원';
}

/**
 * AI 이름 하나와 등록 이름 하나를 견준다.
 * @returns {null|{lv: 'A'|'B'|'C', renamed: boolean}} A 같은 이름, B 지역 낱말이 앞에 붙은 이름, C 진료과목 낱말만 다른 이름
 */
export function compare(ai, reg, loc) {
  const a = withKind(ai); const r = reg.main;
  if (ai.pre + a + ai.tail === reg.pre + r + reg.tail || ai.pre + a === reg.pre + r + reg.tail) return { lv: 'A', renamed: false, exact: true };
  // 양쪽 다 지점 낱말이 있는데 서로 다르면 다른 지점이다: 「○○의원 약수역점」 ↔ 「○○의원 별내점」
  const regBranch = [reg.pre, reg.tail.replace(BRANCH_TAIL, '')].filter((w) => w.length >= 2);
  const agree = (w) => ai.hints.some((h) => h.includes(w) || w.includes(h));
  if (ai.hints.length && regBranch.length && !regBranch.some(agree)) return null;
  const aSet = [a, ai.pre + a]; const rSet = [r, reg.pre + r];
  for (const x of aSet) for (const y of rSet) if (x === y) return { lv: 'A', renamed: false, exact: false };
  const isLoc = (w) => w.length >= 2 && loc.has(w);
  // 앞에 붙은 지역 낱말: AI 가 지점 낱말을 적었으면 그 낱말과 맞아야 한다
  const okLoc = (w) => isLoc(w) && (!ai.hints.length || agree(w));
  if (r.endsWith(a) && okLoc(r.slice(0, r.length - a.length))) return { lv: 'B', renamed: false };
  if (a.endsWith(r) && isLoc(a.slice(0, a.length - r.length))) return { lv: 'B', renamed: false };
  // AI 가 등록 이름에 없는 진료과목 낱말을 붙여 부른 경우만 받아들인다: 「○○피부과」(AI) ↔ 「○○의원」(등록)
  const sa = stem(ai); const sr = stem(reg);
  if (sa.length >= 2 && sr.length >= 2 && ai.subj && !reg.subj) {
    const kindOk = ai.kind ? ai.kind === reg.kind : reg.kind === '의원';
    const same = sa === sr || (sr.endsWith(sa) && isLoc(sr.slice(0, sr.length - sa.length))) || (sa.endsWith(sr) && isLoc(sa.slice(0, sa.length - sr.length)));
    if (kindOk && same) return { lv: 'C', renamed: true };
  }
  return null;
}

/**
 * @param {string} aiName AI 답에 나온 이름
 * @param {{id: string, p: ReturnType<typeof parseName>, sgg: string, emd: string}[]} cands 그 지역의 등록 기관(미리 parseName 한 것)
 * @param {{words?: string[], context?: string}} [opt] words: 지역 이름·별칭, context: 그 이름이 나온 답의 줄
 * @returns {{status: 'one'|'many'|'none'|'skip', id?: string, lv?: string, renamed?: boolean, ids?: string[]}}
 */
export function matchName(aiName, cands, opt = {}) {
  let ai = parseName(aiName);
  let brandOnly = false;
  if (!ai.clinic) {
    // 「톡스앤필 강남점」처럼 종류 명칭 없이 상표만 적힌 이름: 첫 낱말을 「○○의원」으로 보고 맞춰 본다
    const toks = String(aiName).replace(/\([^)]*\)/g, ' ').split(/\s+/).filter(Boolean);
    const first = norm(toks[0] || '');
    if (first.length < 3 || !/[가-힣]{2}/.test(first)) return { status: 'skip' };
    ai = parseName(toks[0] + '의원 ' + toks.slice(1).join(' '));
    brandOnly = true;
  }
  if (stem(ai).length < 1) return { status: 'skip' };
  const loc = new Set([...(opt.words || []).map((w) => norm(w)), ...ai.hints]);
  for (const w of [...loc]) { const s = w.replace(/(특별시|광역시|특별자치시|특별자치도|시|군|구|동|읍|면)$/, ''); if (s.length >= 2) loc.add(s); }
  const ctx = norm(opt.context || '');
  const hits = { A: [], B: [], C: [] };
  const sa = stem(ai);
  for (const c of cands) {
    // 고유명칭이 서로 들어 있지 않으면 견줄 필요가 없다
    if (!(c.p.main.includes(sa) || (c.s.length >= 2 && ai.main.includes(c.s)))) continue;
    if (elsewhere(ai.hints, c.sgg, opt.places)) continue;
    const locC = new Set(loc);
    for (const w of placeWords(c)) locC.add(w);
    const m = compare(ai, c.p, locC);
    if (m) hits[m.lv].push({ c, m });
  }
  const evidence = (x) => {
    const words = new Set(placeWords(x.c));
    for (const w of [x.c.p.pre, x.c.p.tail.replace(BRANCH_TAIL, '')]) if (w && w.length >= 2) words.add(w);
    let s = 0; let named = 0;
    for (const w of words) {
      if (ai.hints.some((hh) => hh.includes(w) || w.includes(hh))) { s += 2; named = 1; }
      else if (ctx && ctx.includes(w)) s += 1;
    }
    // 「서면」→부산진구처럼 GenRank.com 지역 별칭으로 아는 동네 이름
    for (const pl of opt.places || []) {
      if (pl.sggs.includes(x.c.sgg) && pl.words.some((w) => ai.hints.some((hh) => hh.includes(w)))) { s += 2; named = 1; }
    }
    x.named = named;
    return s;
  };
  for (const lv of ['A', 'B', 'C']) {
    let h = hits[lv];
    if (!h.length) continue;
    const exact = h.filter((x) => x.m.exact);
    if (exact.length === 1) h = exact;
    if (h.length === 1) {
      // 범위가 넓거나(시도 전체·이웃 구) 이름이 느슨하게 맞은 경우에는 동네 근거가 있어야 받아들인다
      const loose = lv === 'C' || brandOnly;
      const ev = evidence(h[0]);
      if (opt.strict && loose && ev < 1) return brandOnly ? { status: 'skip' } : { status: 'none' };
      // 이웃 시군구에서 찾을 때: 이름에 지점 낱말이 있으면 그 낱말이 주소와 맞아야 하고, 없으면 정확히 같은 이름 하나뿐이어야 한다
      if (opt.needPlace && (ai.hints.length ? !h[0].named : lv !== 'A')) return brandOnly ? { status: 'skip' } : { status: 'none' };
      return { status: 'one', id: h[0].c.id, lv, renamed: h[0].m.renamed };
    }
    const scored = h.map((x) => ({ x, s: evidence(x) + (!ai.pre && !ai.tail && !x.c.p.pre && !x.c.p.tail ? 0.5 : 0) })).sort((p, q) => q.s - p.s);
    if (scored[0].s >= 1 && scored[0].s > scored[1].s && (!opt.needPlace || scored[0].x.named)) return { status: 'one', id: scored[0].x.c.id, lv, renamed: scored[0].x.m.renamed, picked: true };
    return { status: 'many', lv, ids: h.slice(0, 6).map((x) => x.c.id) };
  }
  return brandOnly ? { status: 'skip' } : { status: 'none' };
}
/** 이름에 붙은 지점 낱말이 GenRank.com 지역 별칭으로 볼 때 다른 시군구를 가리키는가: 「○○의원 구로점」은 금천구 후보와 맞추지 않는다 */
function elsewhere(hints, sgg, places) {
  let other = false;
  for (const pl of places || []) {
    if (!pl.words.some((w) => hints.some((h) => h.includes(w)))) continue;
    if (pl.sggs.includes(sgg)) return false;
    other = true;
  }
  return other;
}
function placeWords(c) {
  const out = [];
  for (const w of [c.sgg, c.emd]) {
    const n = norm(w);
    for (const s of [n, n.replace(/(시|군|구|동|읍|면|가)$/, '').replace(/\d+$/, ''), n.replace(/^(부산|대구|인천|광주|대전|울산)/, '').replace(/(구|군)$/, '')]) if (s.length >= 2) out.push(s);
  }
  return out;
}

/** 등록 자료 조각의 행을 맞추기 좋게 바꾼다 */
const prepared = new WeakMap();
export function prepareRows(shard) {
  let out = prepared.get(shard);
  if (!out) {
    out = shard.rows.map((r) => { const p = parseName(r[1]); return { id: r[0], p, s: stem(p), sgg: shard.sgg, emd: r[3], row: r }; });
    prepared.set(shard, out);
  }
  return out;
}
