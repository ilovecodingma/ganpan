// AI 답에 나온 병원 이름을 심평원 등록 자료의 한 기관에 맞춘다.
// 원칙: 하나로 정해지지 않으면 맞추지 않는다. 집계에는 status 가 'one' 인 것만 쓴다.

export const KIND_WORDS = ['한방병원', '치과병원', '요양병원', '정신병원', '종합병원', '치과의원', '한의원', '의료원', '의원', '병원', '클리닉'];
export const SUBJ_WORDS = ['피부과', '성형외과', '정형외과', '이비인후과', '비뇨의학과', '비뇨기과', '산부인과', '소아청소년과', '소아과', '정신건강의학과',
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
/**
 * 띄어 적힌 과목 낱말과 종류 낱말을 앞 낱말에 붙인다: 「플러스 안과 의원」→「플러스안과의원」, 「시원한 이비인후과」→「시원한이비인후과」.
 * 앞 낱말에 이미 종류 낱말이 있으면 붙이지 않는다(「부산대학교병원 피부과」의 피부과는 이름이 아니다).
 */
function joinToks(toks) {
  const out = [];
  for (const tk of toks) {
    const n = norm(tk);
    const prev = out.length ? norm(out[out.length - 1]) : '';
    const free = prev && !findKind(prev) && !KIND_WORDS.includes(prev);
    const loneKind = n !== '클리닉' && KIND_WORDS.includes(n);
    const loneSubj = SUBJ_WORDS.includes(n) && !SUBJ_WORDS.includes(prev) && !endsWithAny(prev, SUBJ_WORDS);
    if (free && (loneKind || loneSubj)) out[out.length - 1] += tk;
    else out.push(tk);
  }
  return out;
}

export function parseName(raw) {
  const s = String(raw || '').normalize('NFC');
  const paren = [...s.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]);
  const toks = joinToks(s.replace(/(\S)\([^)]*\)(?=\S)/g, '$1').replace(/\([^)]*\)/g, ' ').split(/\s+/).filter(Boolean));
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
/** 고유명칭 없이 「정형외과의원」처럼 과목·종류 낱말만 남는 이름 */
function generic(p) {
  const b = p.kind ? p.main.slice(0, p.main.length - p.kind.length) : p.main;
  return b.length < 1 || SUBJ_WORDS.includes(b);
}
function ownHas(own, w) {
  const x = w.replace(BRANCH_TAIL, '');
  if (x.length < 2) return false;
  for (const o of own) if (o === x || o.includes(x)) return true;
  return false;
}

export function compare(ai, reg, loc, own = loc) {
  const a = withKind(ai); const r = reg.main;
  if (ai.pre + a + ai.tail === reg.pre + r + reg.tail || ai.pre + a === reg.pre + r + reg.tail) return { lv: 'A', renamed: false, exact: true };
  // 「영통9 정형외과의원」처럼 고유명칭이 없는 이름은 글자가 모두 같을 때만 맞춘다
  if (generic(ai) || generic(reg)) return null;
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
  // AI 이름에만 지역 낱말이 앞에 붙은 경우(「신촌○○의원」 ↔ 등록 이름 「○○의원」): 그 낱말이 후보 기관 자신의 시군구·읍면동 이름에 들어 있을 때만 받아들인다.
  // 질문 지역의 별칭만으로는 받지 않는다(같은 구의 다른 동네에 있는, 이름이 비슷한 다른 기관과 섞인다).
  if (a.endsWith(r) && ownHas(own, a.slice(0, a.length - r.length))) return { lv: 'B', renamed: false };
  // AI 가 등록 이름에 없는 진료과목 낱말을 붙여 부른 경우만 받아들인다: 「○○피부과」(AI) ↔ 「○○의원」(등록)
  const sa = stem(ai); const sr = stem(reg);
  // 고유명칭이 세 글자 이상이고 글자가 모두 같으며, 등록 쪽이 「○○의원」일 때만이다(받아들일지는 matchName 이 더 따진다)
  if (sa.length >= 3 && sa === sr && ai.subj && !reg.subj && reg.kind === '의원' && (!ai.kind || ai.kind === '의원') && !reg.tail
    && (ai.pre === reg.pre || (!reg.pre && ownHas(own, ai.pre)))) return { lv: 'C', renamed: true };
  return null;
}

/**
 * @param {string} aiName AI 답에 나온 이름
 * @param {{id: string, p: ReturnType<typeof parseName>, sgg: string, emd: string}[]} cands 그 지역의 등록 기관(미리 parseName 한 것)
 * @param {{words?: string[], context?: string, dups?: Set<string>}} [opt] words: 지역 이름·별칭, context: 그 이름이 나온 답의 줄, dups: 전국에 둘 이상 있는 본이름(이웃 시군구에서 찾을 때)
 * @returns {{status: 'one'|'many'|'none'|'skip', id?: string, lv?: string, renamed?: boolean, ids?: string[]}}
 */
/** AI 가 부른 이름을 맞추기 좋게 읽는다. 병원 이름으로 볼 수 없으면 null */
export function readAi(aiName) {
  let ai = parseName(aiName);
  let brandOnly = false;
  if (!ai.clinic) {
    // 「톡스앤필 강남점」처럼 종류 명칭 없이 상표만 적힌 이름: 첫 낱말을 「○○의원」으로 보고 맞춰 본다
    const toks = String(aiName).replace(/\([^)]*\)/g, ' ').split(/\s+/).filter(Boolean);
    const first = norm(toks[0] || '');
    if (first.length < 3 || !/[가-힣]{2}/.test(first)) return null;
    ai = parseName(toks[0] + '의원 ' + toks.slice(1).join(' '));
    brandOnly = true;
  }
  if (stem(ai).length < 1) return null;
  return { ai, brandOnly };
}
/** 이 이름과 견줄 만한 등록 이름인가(고유명칭이 서로 들어 있는가). main·full·s 는 등록 이름의 본이름·전체·고유명칭 */
export function worthComparing(ai, sa, main, full, s) {
  return main.includes(sa) || full.includes(sa) || (s.length >= 2 && ai.main.includes(s));
}
export function matchName(aiName, cands, opt = {}) {
  const got = readAi(aiName);
  if (!got) return { status: 'skip' };
  const { ai, brandOnly } = got;
  const loc = new Set([...(opt.words || []).map((w) => norm(w)), ...ai.hints]);
  for (const w of [...loc]) { const s = w.replace(/(특별시|광역시|특별자치시|특별자치도|시|군|구|동|읍|면)$/, ''); if (s.length >= 2) loc.add(s); }
  const ctx = norm(opt.context || '');
  const hits = { A: [], B: [], C: [] };
  const sa = stem(ai);
  for (const c of cands) {
    // 고유명칭이 서로 들어 있지 않으면 견줄 필요가 없다
    if (!worthComparing(ai, sa, c.p.main, c.p.full, c.s)) continue;
    if (elsewhere(ai.hints, c.sgg, opt.places)) continue;
    const locC = new Set(loc);
    for (const w of placeWords(c)) locC.add(w);
    const m = compare(ai, c.p, locC, new Set(placeWords(c)));
    if (m) hits[m.lv].push({ c, m });
  }
  const evidence = (x) => {
    const words = new Set(placeWords(x.c));
    for (const w of [x.c.p.pre, x.c.p.tail.replace(BRANCH_TAIL, '')]) if (w && w.length >= 2) words.add(w);
    let s = 0; let named = 0; let own = 0;
    for (const w of words) {
      if (ai.hints.some((hh) => hh.includes(w) || w.includes(hh))) { s += 2; named = 1; own = 1; }
      else if (ctx && ctx.includes(w)) s += 1;
    }
    // 「서면」→부산진구처럼 GenRank.com 지역 별칭으로 아는 동네 이름
    for (const pl of opt.places || []) {
      if (!pl.sggs.includes(x.c.sgg)) continue;
      if (pl.words.some((w) => ai.hints.some((hh) => hh.includes(w)))) { s += 2; named = 1; }
      // 별칭과 글자가 모두 같은 낱말(「서울대입구」)은 그 동네를 가리킨다고 본다. 일부만 같은 낱말(「소사벌」과 「소사」)은 아니다
      if (pl.words.some((w) => ai.hints.some((hh) => hh === w || placeCore(hh) === placeCore(w)))) own = 1;
    }
    x.named = named; x.own = own;      // own: 그 기관 자신의 주소·이름에 있는 낱말로 맞은 경우(지역 별칭으로만 맞은 것과 가른다)
    return s;
  };
  for (const lv of ['A', 'B', 'C']) {
    let h = hits[lv];
    if (!h.length) continue;
    if (lv === 'C') {
      // 「○○피부과」(AI) ↔ 「○○의원」(등록): 근거가 이름뿐이라 좁게만 받아들인다.
      // 질문 지역 안에서, 그런 후보가 하나뿐이고, 그 등록 이름이 전국에 하나뿐일 때만이다
      const solo = h.length === 1 && !!(opt.dups && !opt.dups.has(h[0].c.p.main));
      if (opt.needPlace || opt.strict || !solo) return { status: 'none' };
      return { status: 'one', id: h[0].c.id, lv, renamed: true, own: false };
    }
    const exact = h.filter((x) => x.m.exact);
    if (exact.length === 1) h = exact;
    if (h.length === 1) {
      // 범위가 넓거나(시도 전체·이웃 구) 이름이 느슨하게 맞은 경우에는 동네 근거가 있어야 받아들인다
      const loose = lv === 'C' || brandOnly;
      const ev = evidence(h[0]);
      if (opt.strict && loose && ev < 1) return brandOnly ? { status: 'skip' } : { status: 'none' };
      // 이웃 시군구에서 찾을 때: 이름에 지점 낱말이 있으면 그 낱말이 주소와 맞아야 하고, 없으면 정확히 같은 이름 하나뿐이어야 한다
      if (opt.needPlace && (ai.hints.length ? !h[0].named : lv !== 'A')) return brandOnly ? { status: 'skip' } : { status: 'none' };
      // 이웃 시군구에서 찾은 이름: 이름에 붙은 동네 낱말이 그 기관 자신의 주소와 맞거나, 전국 등록 자료에 그 본이름이 하나뿐이어야 한다
      // (흔한 이름을 먼 곳의 같은 이름과 맞추지 않게. 「소사벌」을 「소사」로 읽는 것 같은 별칭만의 일치는 근거로 치지 않는다)
      const solo = !!(opt.dups && !opt.dups.has(h[0].c.p.main));
      if (opt.needPlace && !h[0].own && !solo) return brandOnly ? { status: 'skip' } : { status: 'none' };
      return { status: 'one', id: h[0].c.id, lv, renamed: h[0].m.renamed, own: !!h[0].own };
    }
    const scored = h.map((x) => ({ x, s: evidence(x) + (!ai.pre && !ai.tail && !x.c.p.pre && !x.c.p.tail ? 0.5 : 0) })).sort((p, q) => q.s - p.s);
    if (scored[0].s >= 1 && scored[0].s > scored[1].s && (!opt.needPlace || scored[0].x.own)) return { status: 'one', id: scored[0].x.c.id, lv, renamed: scored[0].x.m.renamed, picked: true, own: !!scored[0].x.own };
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
/** 동네 낱말에서 「역·점」과 행정구역 끝 글자를 뗀 몸통: 「서울대입구역」과 별칭 「서울대입구」를 같은 낱말로 본다 */
function placeCore(w) {
  const t = w.replace(/(역|점)+$/, '');
  const u = t.replace(/(시|군|구|동|읍|면)$/, '');
  return u.length >= 2 ? u : t;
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
