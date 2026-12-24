// 화면 조각. 전부 서버에서 문자열로 짓는다(첫 HTML 에 내용이 들어 있다).
import { html, raw, num, pct, weekLabel, monthLabel } from './html.js';
import { LEAVES, LEAF_KEYS, MODELS, MODEL_IDS, modelName, SIDO_NAME, SUBJECTS, sggLabel, bySido } from './subjects.js';
import { specialists, signHasSubject, signSubjects, isAltKind, judge, signLabel } from './snapshot.js';
import { shortAddr as hereAddr, distanceLabel as hereDist, bid as hereBid, addrKey, HERE_FAR } from './here.js';

export { hereAddr };
import { remindAt } from './ics.js';

export const SITE = '간판의 작은 글씨';
export const GR = 'https://www.genrank.com/ko-kr';
export const HIRA_DATA = 'https://www.data.go.kr/data/15051059/fileData.do';
export const LAW = 'https://www.law.go.kr/법령/의료법시행규칙';
export const FIX = 'https://github.com/ilovecodingma/ganpan/issues';
const ASSET_V = '18';

export const grQuestion = (slug) => `${GR}/q/${slug}`;
export const grCategory = (leaf) => `${GR}/c/${leaf}`;
export const grRegion = (region) => `${GR}/r/${region}`;
export const grEntity = (e) => `${GR}/e/${encodeURIComponent(e)}`;

/** 쪽 하나의 뼈대. 제목·설명·공유 그림·대표 주소는 쪽마다 다르게 받는다. */
export function page(o) {
  const url = o.origin + o.path;
  const img = o.origin + (o.image || '/og/home.png');
  const notes = (o.notes || []).filter((v, i, a) => a.indexOf(v) === i);
  return '<!doctype html>' + html`<html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${o.title}</title>
<meta name="description" content="${o.desc}">
<link rel="canonical" href="${url}">
${o.noindex ? raw('<meta name="robots" content="noindex">') : ''}
<meta property="og:type" content="website"><meta property="og:site_name" content="${SITE}"><meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${o.title}"><meta property="og:description" content="${o.desc}">
<meta property="og:url" content="${url}"><meta property="og:image" content="${img}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${img}">
<meta name="theme-color" content="#d8d2c4">
<link rel="stylesheet" href="/static/site.css?v=${ASSET_V}"><link rel="icon" href="/static/favicon.svg" type="image/svg+xml">
${o.jsonld ? raw('<script type="application/ld+json">' + JSON.stringify(o.jsonld).replace(/</g, '\\u003c') + '</script>') : ''}
</head><body>
<a class="skip" href="#main">본문으로 건너뛰기</a>
<header class="top"><a class="brand" href="/" aria-label="${SITE} 첫 화면"><span class="brand__nm">간판의</span><span class="brand__jr">작은 글씨</span></a>
<nav class="nav" aria-label="주 메뉴"><a href="/">지역·진료과</a><a href="/here">지금 여기</a><a href="/check">받은 답</a><a href="/find">이름 찾기</a><a href="/my">내 후보 <b id="savedCount" hidden></b></a></nav></header>
${notes.includes('slow-store') || notes.includes('store-error') ? html`<p class="notice" role="status">새 주 자료를 읽는 데 시간이 걸려, 저장해 둔 자료를 먼저 보여 드립니다. 잠시 뒤 새로 고치면 최신 주가 나옵니다.</p>` : ''}
${o.mix ? html`<p class="notice" role="status">새 주(${weekLabel(o.mix.week)}) 자료를 받는 중입니다. 이 쪽의 질문 ${num(o.mix.n)}개 가운데 ${num(o.mix.old)}개는 아직 그 전 주 측정분이라, 아래 숫자에는 두 주가 섞여 있습니다.</p>` : ''}
<main id="main">${o.body}</main>
<footer class="foot">
<p>AI 답과 언급 병원 <b>출처: <a href="https://www.genrank.com" rel="noopener">GenRank.com</a></b>${o.week ? html` · ${weekLabel(o.week)} 측정` : ''}. 병의원 등록 자료 출처: 건강보험심사평가원 <a href="${HIRA_DATA}" rel="noopener">「전국 병의원 및 약국 현황」</a>${o.regMonth ? html` ${monthLabel(o.regMonth)}` : ''}(공공누리 1유형).</p>
<p>AI가 병원을 부른 횟수는 진료의 질이나 인기 순위가 아닙니다. 전문의 수는 등록 시점의 값이니 예약 전에 병원에 직접 물어보세요.</p>
<p><a href="/about">자료와 방법</a> · <a href="/sitemap.xml">전체 주소 목록</a></p>
</footer>
<script src="/static/app.js?v=${ASSET_V}" defer></script>
</body></html>`;
}

/* ───────── 간판 ───────── */

/** 이 진료과에서 본 병원 한 곳의 사실 */
export function factsOf(row, leafKey) {
  const leaf = LEAVES[leafKey];
  const sp = specialists(row, leafKey);
  const declared = leaf.subj.filter((k) => row[10][String(k)] !== undefined).map((k) => SUBJECTS[k]);
  const onSign = signHasSubject(row[1], leafKey);
  const clinic = row[2] === '의원';
  const jv = judge(row, leafKey);
  return {
    sp, has: jv.v === 1, zero: jv.v === 0, why: jv.why, declared, onSign, clinic,
    small: clinic && !onSign && declared.length > 0,       // 진료과목만 내건 의원: 법이 정한 작은 글씨
    fert: leaf.fert ? row[13] || '' : null,
  };
}

export function sign(row, leafKey, tag = 'div') {
  const f = factsOf(row, leafKey);
  const inner = html`<span class="sign__nm">${row[1]}</span>${f.small ? html`<span class="sign__jr">진료과목 <b>${f.declared.join('·')}</b></span>` : ''}`;
  // 긴 이름은 글자를 줄여 한 줄에 담는다(「진료과목」 글자는 .5em 이라 함께 줄어 늘 절반이다)
  const len = String(row[1]).replace(/\s/g, '').length;
  const size = len >= 12 ? ' sign--xl' : len >= 10 ? ' sign--l' : '';
  return html`<${raw(tag)} class="sign${f.small ? ' sign--jr' : ''}${size}">${inner}</${raw(tag)}>`;
}

export function windows(sp, word) {
  const n = sp || 0;
  const lit = Math.min(n, 6);
  const cells = [];
  for (let i = 0; i < (n > 0 ? lit : 3); i++) cells.push(raw(`<i class="${n > 0 ? 'on' : ''}"></i>`));
  return html`<span class="win" role="img" aria-label="${word} 전문의 ${n}명">${cells}${n > 6 ? html`<em>+${n - 6}</em>` : ''}</span>`;
}

function spText(row, leafKey) {
  const leaf = LEAVES[leafKey];
  const f = factsOf(row, leafKey);
  // 있다·없다를 말하지 않는 경우
  if (f.why === 'alt') return `${row[2]}입니다 · 의과 전문의 자료와 견주지 않음`;
  if (f.why === 'nodoc') return '등록 자료에 의사 수가 0명으로 올라 있어 판단하지 않음';
  if (f.why === 'sign') return `간판에는 ${leaf.word}, 등록 자료의 ${leaf.word} 전문의 수는 0 · 판단하지 않음`;
  if (leaf.subj.length > 1) {
    return leaf.subj.map((k) => {
      const v = row[10][String(k)];
      return v === undefined ? `${SUBJECTS[k]} 등록 없음` : `${SUBJECTS[k]} 전문의 ${v}명`;
    }).join(' · ');
  }
  if (f.sp === null) return `${leaf.word}를 진료과목으로 올리지 않음`;
  return f.sp > 0 ? `${leaf.word} 전문의 ${f.sp}명` : `${leaf.word} 전문의 등록 없음`;
}
function fertText(fl) {
  if (fl === null) return '';
  if (!fl) return '난임시술 지정 목록에 없음';
  return '난임시술 지정: ' + [fl.includes('V') ? '체외수정' : '', fl.includes('I') ? '인공수정' : ''].filter(Boolean).join('·');
}
function openedText(ym) {
  const m = /^(\d{4})-(\d{2})/.exec(ym || '');
  return m ? `${m[1]}년 ${Number(m[2])}월 개설` : '';
}
function doctorsText(row) {
  if (!row[7]) return '';
  const parts = [];
  if (row[9]) parts.push(`전문의 ${row[9]}`);
  if (row[8]) parts.push(`일반의 ${row[8]}`);
  return `의사 ${row[7]}명` + (parts.length ? `(${parts.join(' · ')})` : '');
}
export function askLine(leafKey) {
  const leaf = LEAVES[leafKey];
  if (leaf.fert) return '안녕하세요. 예약 전에 여쭤볼게요. 난임시술 의료기관으로 지정된 곳인가요? 체외수정도 하시나요?';
  if (leaf.subj.length > 1) return '안녕하세요. 예약 전에 여쭤볼게요. 진료하시는 원장님이 피부과나 성형외과 전문의신가요?';
  return `안녕하세요. 예약 전에 여쭤볼게요. 진료하시는 원장님이 ${leaf.word} 전문의신가요?`;
}
function telHref(tel) {
  const d = String(tel || '').replace(/[^0-9]/g, '');
  return d.length >= 8 && (d.startsWith('0') || d.startsWith('1')) ? 'tel:' + d : null;
}
function mapHref(row) {
  return 'https://map.naver.com/p/search/' + encodeURIComponent(row[1] + ' ' + row[3]);
}

/** 층 하나의 아래쪽 단추들: 전화 · 물을 말 복사 · 지도 · 담기 */
export function actions(row, leafKey, slug) {
  const tel = telHref(row[5]);
  return html`<div class="act">
${tel ? html`<a class="btn btn--call" href="${tel}">전화 ${row[5]}</a>` : ''}
<button class="btn" type="button" data-copy="${askLine(leafKey)}">물을 말 복사</button>
<a class="btn" href="${mapHref(row)}" rel="noopener nofollow">지도</a>
<button class="btn" type="button" data-save="${row[0]}" data-name="${row[1]}" data-slug="${slug || ''}" aria-pressed="false">담기</button>
</div>`;
}

function whoLine(it, q) {
  const names = it.m.map((i) => modelName(q.models[i]));
  const link = it.e ? grEntity(it.e) : grQuestion(q.slug);
  // 지난 4주(이번 주 포함) 동안 같은 질문에 패널 AI가 답한 수 가운데 이 병원을 부른 수. 이번 주에 부른 수와 같으면 앞선 3주에는 나오지 않은 이름이다
  const w = q.w4 && typeof it.w === 'number'
    ? html`
<p class="w4">지난 4주 동안은 ${q.w4.asked}번 물어 <b>${it.w}번</b> 불렸${it.w <= it.m.length ? html`고, <span class="w4__new">앞선 3주에는 나오지 않은 이름</span>입니다` : '습니다'}.</p>` : '';
  return html`<p class="who">AI ${q.models.length}곳 중 <b>${names.length}곳</b>이 부름: ${names.join(' · ')}
 <a class="src" href="${link}" rel="noopener">GenRank.com에서 보기</a> <span class="wk">${weekLabel(q.week)}</span></p>${w}`;
}

export function floor(it, q, n) {
  const row = q.hosp[it.id];
  const f = factsOf(row, q.leaf);
  const leaf = LEAVES[q.leaf];
  const where = [sggLabel(q.sido || '', row[15] || ''), row[3]].filter(Boolean).join(' ');
  const bits = [spText(row, q.leaf), fertText(f.fert), doctorsText(row), openedText(row[6]), where].filter(Boolean);
  const aka = it.n !== row[1] ? it.n : (it.aka && it.aka[0]) || '';
  return html`<li class="floor${f.has ? ' floor--on' : f.zero ? ' floor--off' : ' floor--na'}" id="h-${row[0]}">
<span class="plate" aria-hidden="true">${n}F</span>
<a class="floor__sign" href="/h/${row[0]}?from=${q.slug}">${sign(row, q.leaf, 'span')}</a>
${f.why ? '' : windows(f.sp, leaf.word)}
<p class="facts"><b>${bits[0]}</b>${bits.slice(1).map((b) => html` · ${b}`)}</p>
${aka ? html`<p class="aka">AI가 부른 이름: ${aka}${it.rn ? html` — 등록 이름에는 「${leaf.word}」가 없습니다` : ''}</p>` : ''}
${it.out ? html`<p class="aka">등록 주소는 이 질문의 지역 밖입니다: ${where}</p>` : ''}
${whoLine(it, q)}
${actions(row, q.leaf, q.slug)}
</li>`;
}

/* ───────── 질문 쪽 ───────── */

export function regionTitle(q, region) {
  // 질문 글에서 「추천해 줘」를 뗀 앞부분: 「강남 피부과」
  return String(q.text || '').replace(/\s*(추천해\s*줘|추천)\s*$/, '').trim() || `${region ? region.name : ''} ${LEAVES[q.leaf].label}`;
}

export function questionBody(q, ctx) {
  const leaf = LEAVES[q.leaf];
  const t = q.tally;
  const ones = q.items.filter((it) => it.st === 'one');
  const f = ctx.filter;
  const shown = ones.filter((it) => {
    const fo = factsOf(q.hosp[it.id], q.leaf);
    return f === 'has' ? fo.has : f === 'zero' ? fo.zero : true;
  });
  const many = q.items.filter((it) => it.st === 'many');
  const none = q.items.filter((it) => it.st === 'none');
  const skip = q.items.filter((it) => it.st === 'skip');
  const head = regionTitle(q, ctx.region);
  const base = `/q/${q.slug}`;
  const chip = (key, label, count) => html`<a class="chip${f === key ? ' chip--on' : ''}" href="${key === 'all' ? base : `${base}?f=${key}`}"${f === key ? raw(' aria-current="true"') : ''}>${label} <b>${count}</b></a>`;
  const lead = t.one === 0
    ? html`이 주에는 등록 자료와 하나로 맞은 병원이 없습니다.`
    : leaf.fert
      ? html`AI가 부른 병원 중 등록 자료와 맞은 <b>${t.one}곳</b>. 등록 자료에 산부인과 전문의가 없는 곳은 <b>${t.zero}곳</b>입니다.`
      : html`AI가 부른 병원 중 등록 자료와 맞은 <b>${t.one}곳</b> 가운데 <b class="hl">${t.zero}곳</b>은 등록 자료에 ${leaf.word} 전문의가 없습니다.`;
  return html`
<nav class="crumb" aria-label="위치"><a href="/">첫 화면</a> › <a href="/c/${q.leaf}">${leaf.label}</a> › <a href="/r/${q.region}">${ctx.region ? ctx.region.name : q.region}</a></nav>
<h1 class="h1">${head} 추천, <span class="nb">간판 다시 읽기</span></h1>
<p class="lead">${lead}</p>
${ctx.cover && ctx.cover.all ? html`<p class="cover">${ctx.cover.where}에 ${leaf.word} 전문의가 등록된 곳은 <b>${num(ctx.cover.all)}곳</b>, 이 질문에 AI가 부른 곳은 그중 <b>${num(ctx.cover.called)}곳</b>입니다.${ctx.cover.out ? ` AI가 부른 전문의 등록 기관 ${ctx.cover.out}곳은 등록 주소가 이 지역 밖이라 세지 않았습니다.` : ''}${ctx.cover.all > ctx.cover.called ? html` <a href="#near">부르지 않은 ${num(ctx.cover.all - ctx.cover.called)}곳 보기</a>` : ''}</p>` : ''}
${t.unsure ? html`<p class="fine">한의원·치과이거나 등록 의사 수가 0명인 곳처럼 등록 자료만으로 말할 수 없는 ${t.unsure}곳은 있다·없다를 판단하지 않았습니다.</p>` : ''}
<p class="meta">AI 답: <a href="${grQuestion(q.slug)}" rel="noopener">GenRank.com 「${q.text}」</a> <span class="wk">${weekLabel(q.week)}</span> · AI ${q.models.length}곳의 답 ${q.answers}편 · 등록 자료 ${monthLabel(ctx.regMonth)}</p>
${ctx.stale ? html`<p class="notice" role="status">이 질문은 ${weekLabel(q.week)} 측정분입니다. 새 주(${weekLabel(ctx.latest)}) 자료는 받는 중입니다.</p>` : ''}
${f === 'all' && shown.length ? html`<div class="notice since" id="since" role="status" hidden></div>` : ''}
<div class="chips" role="group" aria-label="걸러 보기">${chip('all', '전체', ones.length)}${chip('has', '전문의 등록', t.has)}${chip('zero', '등록 없음', t.zero)}</div>
${shown.length ? html`<ol class="bldg" reversed${f === 'all' ? html` data-q="${q.slug}" data-week="${q.week}" data-title="${head}"` : ''}>${shown.map((it, i) => floor(it, q, shown.length - i))}</ol>
<p class="fine">간판 그림은 등록 이름과 진료과목으로 그린 것이고 실제 간판 사진이 아닙니다. 창 하나가 ${leaf.word} 전문의 한 명, 꺼진 창 셋은 0명.</p>`
    : html`<div class="empty"><p class="empty__t">${ones.length ? '이 조건에 맞는 층이 없습니다.' : '이 주에는 AI가 부른 병원을 등록 자료에서 찾지 못했습니다.'}</p>
<p>${ones.length ? html`<a href="${base}">전체 ${ones.length}곳 보기</a>` : html`<a href="/c/${q.leaf}">${leaf.label} 다른 지역 보기</a> · <a href="${grQuestion(q.slug)}" rel="noopener">GenRank.com에서 답 원문 보기</a>`}</p></div>`}
${f === 'all' ? unmatched(q, many, none, skip) : ''}
${ctx.nearby}
${f === 'all' ? again(q) : ''}
${f === 'all' && t.has && t.zero ? html`<p class="alt"><a href="/quiz/${q.slug}">이 질문의 병원을 이름만 보고 맞혀 보기</a></p>` : ''}
${howToRead(q.leaf, ctx.nm || null)}
`;
}

function unmatched(q, many, none, skip) {
  if (!many.length && !none.length && !skip.length) return '';
  const leaf = LEAVES[q.leaf];
  const link = (it) => html`<a href="${it.e ? grEntity(it.e) : grQuestion(q.slug)}" rel="noopener">${it.n}</a>`;
  return html`<section class="basement" aria-labelledby="bs-h">
<h2 class="h2" id="bs-h">맞추지 못한 이름</h2>
<p class="fine">아래 이름은 집계에서 뺐습니다. ${weekLabel(q.week)} · 이름을 누르면 GenRank.com 쪽이 열립니다.</p>
${many.length ? html`<h3 class="h3">같은 이름이 여럿이라 정하지 못함 ${many.length}</h3><ul class="plain">${many.map((it) => html`<li>${link(it)} — ${it.ids.map((id) => q.hosp[id]).filter(Boolean).map((r) => `${r[1]}(${r[15]} ${r[3]}, ${leaf.word} 전문의 ${specialists(r, q.leaf) || 0}명)`).join(' / ')}</li>`)}</ul>` : ''}
${none.length ? html`<h3 class="h3">등록 자료에서 같은 이름을 찾지 못함 ${none.length}</h3><p class="fine">2026년 9월 뒤에 문을 열었거나 AI가 등록 이름과 다르게 부른 경우입니다.</p><ul class="plain plain--inline">${none.map((it) => html`<li>${link(it)}</li>`)}</ul>` : ''}
${skip.length ? html`<h3 class="h3">병원이 아닌 이름 ${skip.length}</h3><ul class="plain plain--inline">${skip.map((it) => html`<li>${link(it)}</li>`)}</ul>` : ''}
</section>`;
}

/** 등록 자료에서 뽑은 「이 동네 전문의 의원」 목록 */
export function nearbySection(list, leafKey, o) {
  const leaf = LEAVES[leafKey];
  const rows = list.map((r) => html`<li class="near__i"><span class="near__nm">${r[1]}</span> <span class="near__sp">${leaf.word} 전문의 ${r[5]}명</span>
<span class="near__ad">${r[3]}${r.d !== undefined ? html` · <b>${r.d < 1000 ? r.d + 'm' : (r.d / 1000).toFixed(1) + 'km'}</b>` : ''}</span>
${telHref(r[4]) ? html`<a class="btn btn--sm" href="${telHref(r[4])}">전화</a>` : ''}<a class="btn btn--sm" href="https://map.naver.com/p/search/${encodeURIComponent(r[1])}" rel="noopener nofollow">지도</a></li>`);
  return html`<section class="near" id="near" aria-labelledby="near-h" data-leaf="${leafKey}" data-sido="${o.sido}" data-word="${leaf.word}"${o.called && o.called.length ? html` data-called="${o.called.join(',')}"` : ''}>
<h2 class="h2" id="near-h">${o.title}</h2>
<p class="fine">${o.note ? o.note + ' ' : ''}등록 자료 ${monthLabel(o.regMonth)}.</p>
<p><button class="btn btn--geo" type="button" data-geo>내 위치에서 가까운 순으로 보기</button> <span class="geo__st" role="status" aria-live="polite"></span></p>
<ol class="near__l">${rows.length ? rows : html`<li class="near__none">${o.none || html`이 지역 등록 자료에는 ${leaf.word} 전문의가 있는 곳이 없습니다. <a href="/find">다른 시군구에서 찾기</a>`}</li>`}</ol>
${o.more ? html`<p class="fine"><a href="${o.more}">이 지역의 ${leaf.word} 전문의 등록 기관 더 보기</a></p>` : ''}
</section>`;
}

/** 「이름만 보고 알 수 있나」에 쓸 수(nm)가 있고, 과목 하나로 말할 수 있는 진료과인가 */
export function nameCounts(leafKey, a) {
  const leaf = leafKey && LEAVES[leafKey];
  const nm = a && a.uniq && a.uniq.nm;
  return leaf && nm && !leaf.fert && leaf.subj.length === 1 && nm.s[0] + nm.c[0] > 0 ? nm : null;
}

/** 「549곳은 모두」 「968곳 중 965곳은」 */
function allOf(n, k) {
  return k === n ? html`<b>${num(n)}곳</b>은 모두` : html`<b>${num(n)}곳</b> 중 ${num(k)}곳은`;
}

export function howToRead(leafKey, nm = null) {
  const w = leafKey ? LEAVES[leafKey].word.split('·')[0] : '피부과';
  return html`<section class="how" aria-labelledby="how-h">
<h2 class="h2" id="how-h">간판 읽는 법</h2>
<div class="how__pair">
<figure class="how__f"><div class="sign"><span class="sign__nm">○○${w}의원</span></div><figcaption>이름 가운데 <b>${w}</b>가 들어간 간판. 개설한 의사가 ${w} 전문의일 때만 이렇게 쓸 수 있습니다.</figcaption></figure>
<figure class="how__f"><div class="sign sign--jr"><span class="sign__nm">○○의원</span><span class="sign__jr">진료과목 <b>${w}</b></span></div><figcaption>「진료과목」이라는 글자와 함께, 이름 글자의 절반 이하 크기로 적은 간판. ${w}를 진료하지만 개설자가 ${w} 전문의는 아닙니다.</figcaption></figure>
</div>
<p class="fine">근거: <a href="${LAW}" rel="noopener">의료법 시행규칙</a> 제40조 제4호, 제41조 제4항, 제42조(2026년 12월 10일 시행본). AI 답은 두 간판을 똑같이 「${w}」로 부릅니다. 전문의가 아니어도 그 과목을 진료할 수 있고, 고용된 전문의가 있는 「○○의원」도 있어 창문(전문의 수)을 함께 그렸습니다.</p>
${nm ? html`<p class="how__n">이번 주에 AI가 부른 곳을 등록 이름으로 갈라 보면, 이름에 ${signLabel(leafKey).text}${signLabel(leafKey).josa} 든 ${allOf(nm.s[0], nm.s[1])} ${w} 전문의가 등록돼 있고, 이름에 과목이 없는 의원 <b>${num(nm.c[0])}곳</b> 가운데 전문의가 등록된 곳은 <b class="hl">${num(nm.c[1])}곳</b>입니다. <a href="/c/${leafKey}#name-h">이름과 등록 견주기</a></p>` : ''}
</section>`;
}

/* ───────── 맞혀 보기 ───────── */

/** 글자열 → 32비트 수(FNV-1a). 맞혀 보기에 낼 병원을 질문과 측정 주마다 같은 순서로 고르는 데 쓴다 */
export function hash32(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h;
}

/** 맞혀 보기에 낼 수 있는 병원: 등록 자료와 하나로 맞았고, 그 과 전문의가 있다·없다를 등록 자료만으로 말할 수 있는 곳.
 *  질문과 측정 주로 정해지는 순서로 늘어놓는다 */
export function quizPool(q) {
  const key = (it) => hash32(`${q.week}|${q.slug}|${it.id}`);
  const order = (x, y) => x.k - y.k || (x.it.id < y.it.id ? -1 : 1);
  const pool = q.items.filter((it) => it.st === 'one').map((it) => ({ it, v: judge(q.hosp[it.id], q.leaf).v, k: key(it) })).filter((x) => x.v === 0 || x.v === 1).sort(order);
  return { has: pool.filter((x) => x.v === 1), zero: pool.filter((x) => x.v === 0), order };
}

/** 맞혀 보기에 낼 병원: 전문의가 등록된 곳과 없는 곳을 되도록 반씩, 한쪽이 모자라면 다른 쪽으로 채운다 */
export function quizPicks(q, n = 6) {
  const { has, zero, order } = quizPool(q);
  const a = has.slice(0, Math.max(Math.floor(n / 2), n - zero.length));
  const b = zero.slice(0, n - a.length);
  return [...a, ...b].sort(order).map((x) => x.it);
}

/** 다음 문제: 문제를 낼 수 있는 질문(전문의 등록이 있는 곳과 없는 곳이 함께 있는 질문)을 지역, 진료과 순으로 늘어놓고 그다음 것을 고른다.
 *  같은 지역의 남은 진료과가 먼저 나오고, 다 돌면 다음 지역으로 넘어간다(끝에서는 처음으로) */
export function quizNext(index, slug) {
  const split = (s) => { const c = s.indexOf('--'); return { slug: s, leaf: s.slice(0, c), region: s.slice(c + 2) }; };
  const list = Object.keys(index.qs).filter((s) => { const v = index.qs[s]; return s === slug || (v[3] > 0 && v[7] > 0); }).map(split)
    .sort((a, b) => (a.region < b.region ? -1 : a.region > b.region ? 1 : LEAF_KEYS.indexOf(a.leaf) - LEAF_KEYS.indexOf(b.leaf)));
  const i = list.findIndex((x) => x.slug === slug);
  if (i < 0) return list[0] || null;
  return list.length > 1 ? list[(i + 1) % list.length] : null;
}

export function quizBody(q, ctx) {
  const leaf = LEAVES[q.leaf];
  const w = leaf.word;
  const head = regionTitle(q, ctx.region);
  const pool = quizPool(q);
  // 있는 곳과 없는 곳이 함께 있어야 맞혀 볼 것이 있다
  const picks = pool.has.length && pool.zero.length ? quizPicks(q) : [];
  const judged = pool.has.length + pool.zero.length;
  const next = ctx.next || null;      // { slug, label }
  const share = `AI가 추천한 「${head}」 ${picks.length}곳을 이름만 보고 ${w} 전문의가 등록된 곳인지 맞혀 봤습니다: ${picks.length}곳 중 {n}곳 맞힘. ${ctx.origin}/quiz/${q.slug}`;
  return html`
<nav class="crumb" aria-label="위치"><a href="/">첫 화면</a> › <a href="/c/${q.leaf}">${leaf.label}</a> › <a href="/q/${q.slug}">${head}</a> › 맞혀 보기</nav>
<h1 class="h1">${head}, <span class="nb">이름만 보고 맞혀 보기</span></h1>
${picks.length ? html`<p class="lead">AI에게 「${q.text}」라고 물었더니 이런 이름을 불렀습니다. 등록 자료에 <b>${w} 전문의가 있는 곳</b>일까요? 이름만 보고 골라 보세요.</p>
<p class="meta">AI 답: <a href="${grQuestion(q.slug)}" rel="noopener">GenRank.com 「${q.text}」</a> <span class="wk">${weekLabel(q.week)}</span> · 등록 자료 ${monthLabel(ctx.regMonth)}</p>
<ol class="quiz" id="quiz" data-share="${share}">${picks.map((it, i) => {
    const row = q.hosp[it.id]; const f = factsOf(row, q.leaf);
    return html`<li class="quiz__q" data-a="${f.has ? '1' : '0'}">
<p class="quiz__nm"><span class="quiz__no">${i + 1}</span> ${it.n}</p>
<div class="quiz__btns" role="group" aria-label="${it.n}: ${w} 전문의가 등록된 곳일까요"><button class="btn" type="button" data-g="1">전문의 있음</button><button class="btn" type="button" data-g="0">전문의 없음</button></div>
<details class="quiz__ans"><summary>답 보기</summary>
<p class="quiz__r" hidden></p>
<a class="floor__sign" href="/h/${row[0]}?from=${q.slug}">${sign(row, q.leaf, 'span')}</a>
${windows(f.sp, w)}
<p class="facts"><b>${spText(row, q.leaf)}</b>${it.n !== row[1] ? html` · 등록 이름 「${row[1]}」` : ''} · <a href="/q/${q.slug}#h-${row[0]}">이 병원의 층 보기</a></p>
<p class="who">AI ${(q.models || MODEL_IDS).length}곳 중 <b>${it.m.length}곳</b>이 부름 <a class="src" href="${it.e ? grEntity(it.e) : grQuestion(q.slug)}" rel="noopener">GenRank.com에서 보기</a> <span class="wk">${weekLabel(q.week)}</span></p>
</details></li>`;
  })}</ol>
<div class="notice quiz__score" id="quizScore" role="status" aria-live="polite" hidden>
<p class="quiz__n"></p>
<p>전문의가 연 의원만 이름에 과목을 넣어 <span class="nb">「○○${w.split('·')[0]}의원」</span>이라고 쓸 수 있습니다. 과목이 없는 <span class="nb">「○○의원」</span>은 간판의 작은 글씨 <span class="nb">「진료과목」</span>을 보세요.</p>
<p class="quiz__go"><button class="btn" type="button" data-copy="" id="quizShare">결과 복사</button><a class="btn btn--call" href="/q/${q.slug}">${head} 간판 모두 보기</a>${next ? html`<a class="btn" href="/quiz/${next.slug}">다음 문제: ${next.label}</a>` : ''}</p>
</div>
<p class="fine">맞히기에 낸 곳은 AI가 부른 병원 가운데 등록 자료와 하나로 맞은 곳이고, 전문의가 등록된 곳과 없는 곳을 되도록 반씩 골랐습니다(한쪽이 모자라면 다른 쪽으로 채웁니다. 같은 주에는 같은 문제). 전문의가 아니어도 그 과목을 진료할 수 있고, 병원의 좋고 나쁨을 말하는 것이 아닙니다.</p>
<p class="alt"><a href="/q/${q.slug}">맞히지 않고 ${head} 간판 모두 보기</a>${next ? html` · <a href="/quiz/${next.slug}">다른 문제: ${next.label}</a>` : ''}</p>`
    : html`<div class="empty"><p class="empty__t">${judged >= 2 ? `AI가 이 질문에 부른 병원 가운데 등록 자료로 가릴 수 있는 ${judged}곳은 모두 ${w} 전문의${pool.has.length ? '가 등록된 곳' : ' 등록이 없는 곳'}입니다. 가를 것이 없어 문제를 내지 않습니다.` : '이 질문은 맞혀 볼 만큼 병원이 없습니다.'}</p><p><a href="/q/${q.slug}">${head} 간판 보기</a> · ${next ? html`<a href="/quiz/${next.slug}">${next.label} 맞혀 보기</a>` : html`<a href="/quiz">다른 질문으로 맞혀 보기</a>`}</p><p class="fine">AI 답: <a href="${grQuestion(q.slug)}" rel="noopener">GenRank.com 「${q.text}」</a> ${weekLabel(q.week)} · 등록 자료 ${monthLabel(ctx.regMonth)}</p></div>`}
${howToRead(q.leaf, ctx.nm || null)}`;
}

/* ───────── 병원 쪽 ───────── */

export function clinicBody(c, ctx) {
  const row = c.row;
  const leafKey = ctx.leaf;
  const leaf = LEAVES[leafKey];
  const f = factsOf(row, leafKey);
  const subj = Object.entries(row[10]).map(([k, v]) => `${SUBJECTS[Number(k)]} ${v}명`);
  const byQ = c.m.slice().sort((a, b) => b[2].length - a[2].length);
  return html`
<nav class="crumb" aria-label="위치"><a href="/">첫 화면</a> › <a href="/c/${leafKey}">${leaf.label}</a>${ctx.from ? html` › <a href="/q/${ctx.from}">${ctx.fromLabel}</a>` : ''}</nav>
<h1 class="h1 h1--sign">${sign(row, leafKey, 'span')}</h1>
<p class="lead">${f.why ? '' : windows(f.sp, leaf.word)} <b class="${f.zero ? 'hl' : ''}">${spText(row, leafKey)}</b>${f.fert !== null ? html` · ${fertText(f.fert)}` : ''}</p>
${actions(row, leafKey, ctx.from)}
<section aria-labelledby="reg-h"><h2 class="h2" id="reg-h">등록 자료</h2>
<dl class="dl">
<dt>등록 이름</dt><dd>${row[1]} (${row[2]})</dd>
<dt>주소</dt><dd>${row[4]}${row[11] && row[12] && addrKey(row[4]) ? html` <a class="nb" href="/b/${hereBid(addrKey(row[4]))}">같은 건물의 병·의원 보기</a>` : ''}</dd>
${row[5] ? html`<dt>전화</dt><dd>${row[5]}</dd>` : ''}
${openedText(row[6]) ? html`<dt>개설</dt><dd>${openedText(row[6]).replace(' 개설', '')}</dd>` : ''}
<dt>의사</dt><dd>${doctorsText(row) || '등록 값 없음'}</dd>
<dt>과목별 전문의</dt><dd>${subj.length ? subj.join(' · ') : '이 작품이 다루는 아홉 과목은 진료과목으로 올리지 않음'}</dd>
${row[14] && row[14].length ? html`<dt>전문병원 지정</dt><dd>${row[14].join(' · ')}</dd>` : ''}
</dl>
<p class="fine">출처: 건강보험심사평가원 <a href="${HIRA_DATA}" rel="noopener">「전국 병의원 및 약국 현황」</a> ${monthLabel(ctx.regMonth)}. 그 뒤 의사가 바뀌었을 수 있으니 위 단추의 문장으로 직접 물어보세요. 다른 곳과 잘못 이어졌거나 등록 자료와 다르면 <a href="${FIX}" rel="noopener">알려 주세요</a>.</p></section>
<section aria-labelledby="ai-h"><h2 class="h2" id="ai-h">AI가 이 병원을 부른 질문</h2>
${byQ.length ? html`<ul class="qlist">${byQ.map((m) => {
    const lf = LEAVES[m[0].split('--')[0]];
    return html`<li><a href="/q/${m[0]}#h-${row[0]}">${ctx.qText[m[0]] || m[0]}</a> — AI ${m[2].length}곳(${m[2].map((i) => MODELS[MODEL_IDS[i]] || '').join(' · ')})${m[4] ? html`, 지난 4주 ${m[4]}번 중 <b>${m[3]}번</b>` : ''}${m[1] !== row[1] ? html`, 부른 이름 「${m[1]}」` : ''}
 <a class="src" href="${grQuestion(m[0])}" rel="noopener">GenRank.com에서 보기</a> <span class="wk">${weekLabel(ctx.qWeek[m[0]] || ctx.week)}</span>${lf ? '' : ''}</li>`;
  })}</ul>` : html`<div class="empty"><p class="empty__t">이번 주에는 AI가 이 병원을 부르지 않았습니다.</p><p><a href="/c/${leafKey}">${leaf.label} 지역 목록 보기</a></p></div>`}
</section>
${ctx.nearby}
${howToRead(leafKey)}`;
}

/* ───────── 지금 서 있는 건물 ───────── */

// 과목 번호 → 그 과 하나만 다루는 진료과(「물을 말」에 쓴다)
const LEAF_OF_SUBJ = SUBJECTS.map((_, k) => LEAF_KEYS.find((key) => LEAVES[key].subj.length === 1 && LEAVES[key].subj[0] === k && !LEAVES[key].fert) || null);

/** 진료과를 정하지 않고 그린 간판: 등록 이름, 그리고 의원이 이름에 넣지 못한 진료과목은 이름의 절반 크기 글자로 */
export function signAll(row, tag = 'span') {
  const on = signSubjects(row[1]);
  const jr = row[2] === '의원' ? Object.keys(row[10]).map(Number).sort((a, b) => a - b).filter((k) => !on.includes(k)).map((k) => SUBJECTS[k]) : [];
  const len = String(row[1]).replace(/\s/g, '').length;
  const size = len >= 12 ? ' sign--xl' : len >= 10 ? ' sign--l' : '';
  return html`<${raw(tag)} class="sign${jr.length ? ' sign--jr' : ''}${size}"><span class="sign__nm">${row[1]}</span>${jr.length ? html`<span class="sign__jr">진료과목 <b>${jr.join('·')}</b></span>` : ''}</${raw(tag)}>`;
}

/** 건물 안의 한 층: 등록된 병·의원 한 곳. 창은 과목을 가리지 않고 등록된 전문의 한 명에 하나 */
function hereFloor(f, o) {
  const row = f.row;
  const on = signSubjects(row[1]);
  const declared = Object.keys(row[10]).map(Number).sort((a, b) => a - b);
  const bySubj = declared.map((k) => {
    const v = row[10][String(k)];
    return v > 0 ? `${SUBJECTS[k]} 전문의 ${v}명` : on.includes(k) ? `간판에는 ${SUBJECTS[k]}, 등록 전문의 수는 0` : `${SUBJECTS[k]} 전문의 등록 없음`;
  });
  const alt = isAltKind(row);
  const nodoc = !row[7];
  const mine = declared.reduce((s, k) => s + (row[10][String(k)] || 0), 0);   // 간판에 올린 과목(아홉 과목 안)의 전문의 수
  const head = alt ? `${row[2]}입니다 · 의과 전문의 자료와 견주지 않음`
    : nodoc ? '등록 자료에 의사 수가 0명으로 올라 있어 판단하지 않음'
      : bySubj.length ? bySubj.join(' · ') : row[9] > 0 ? `전문의 ${row[9]}명` : '전문의 등록 없음';
  // 창에는 불이 켜졌는데 간판의 과목에는 전문의가 없는 곳: 등록된 전문의가 다른 과 전문의라는 것을 적는다
  const other = !alt && !nodoc && declared.length && mine === 0 && row[9] > 0 ? `등록된 전문의 ${row[9]}명은 다른 과 전문의` : '';
  // 이름에는 과목이 있는데 그 과 전문의 수가 0 으로 올라 있으면 자료가 어긋난 것이라 있다·없다를 말하지 않는다(질문 쪽과 같은 규칙)
  const odd = !alt && !nodoc && mine === 0 && declared.some((k) => on.includes(k));
  const off = !alt && !nodoc && !odd && (declared.length ? mine === 0 : !row[9]);
  const bits = [other, doctorsText(row), openedText(row[6])].filter(Boolean);
  const mt = o.mentions[row[0]];
  const called = o.called.has(row[0]);
  const leafKey = declared.length ? LEAF_OF_SUBJ[declared[0]] : null;
  const tel = telHref(row[5]);
  return html`<li class="floor${alt || nodoc || odd ? ' floor--na' : off ? ' floor--off' : ' floor--on'}" id="h-${row[0]}">
<span class="plate" aria-hidden="true">${f.label || '–'}</span>
${called ? html`<a class="floor__sign" href="/h/${row[0]}">${signAll(row)}</a>` : html`<span class="floor__sign">${signAll(row)}</span>`}
${alt || nodoc || odd ? '' : windows(row[9], '등록')}
<p class="facts"><b>${head}</b>${bits.map((b) => html` · ${b}`)}${f.label ? '' : ' · 등록 주소에 층이 없음'}</p>
${mt ? html`<p class="who"><b class="ai">AI가 부른 곳</b>${mt.fresh ? html` <b class="new">지난 3주엔 없던 곳</b>` : ''} 「${mt.text}」에 AI ${mt.of}곳 중 <b>${mt.k}곳</b>${mt.asked ? html` · 지난 4주 답 ${mt.asked}번 중 <b>${mt.w4}번</b>` : ''}${mt.n > 1 ? html`, 부른 질문은 모두 ${mt.n}개` : ''}
 <a class="src" href="${grQuestion(mt.slug)}" rel="noopener">GenRank.com에서 보기</a> <span class="wk">${weekLabel(mt.week)}</span></p>`
    : called ? html`<p class="who"><b class="ai">AI가 부른 곳</b> <a href="/h/${row[0]}">부른 질문 보기</a> <span class="wk">${weekLabel(o.week)}</span></p>`
      : html`<p class="who who--no">이번 주 AI가 부르지 않은 곳</p>`}
<div class="act">
${tel ? html`<a class="btn btn--call" href="${tel}">전화 ${row[5]}</a>` : ''}
${leafKey ? html`<button class="btn" type="button" data-copy="${askLine(leafKey)}">물을 말 복사</button>` : ''}
<a class="btn" href="${mapHref(row)}" rel="noopener nofollow">지도</a>
${mt ? html`<button class="btn" type="button" data-save="${row[0]}" data-name="${row[1]}" data-slug="${mt.slug}" aria-pressed="false">담기</button>` : ''}
</div>
</li>`;
}

/** 건물 한 채에서 센 것: 그린 층 수, AI가 부른 곳, 간판에 작은 글씨가 붙는 의원 */
export function hereTally(b, called, mentions = {}) {
  let ai = 0; let jr = 0; let fresh = 0;   // fresh: AI가 부른 곳 가운데 지난 3주 답에는 없던 곳
  for (const f of b.floors) {
    if (called.has(f.row[0])) { ai++; if (mentions[f.row[0]] && mentions[f.row[0]].fresh) fresh++; }
    if (f.row[2] === '의원') {
      const on = signSubjects(f.row[1]);
      if (Object.keys(f.row[10]).some((k) => !on.includes(Number(k)))) jr++;
    }
  }
  return { shown: b.floors.length, ai, jr, fresh };
}

function hereBldg(b, o, mark = null) {
  // mark: 건물 쪽(/b)의 건물에만 붙인다. 화면 스크립트가 이 기기에 「이 주에 부른 층」을 적어 두고 다음 주에 달라진 층을 알린다
  return html`<ol class="bldg bldg--here"${mark ? html` data-b="${mark.id}" data-week="${o.week}" data-title="${mark.title}"` : ''}>${b.floors.map((f) => hereFloor(f, o))}</ol>
${b.total > b.floors.length ? html`<p class="fine">이 건물에 등록된 병·의원은 ${b.total}곳입니다. 높은 층부터 ${b.floors.length}곳만 그렸습니다.</p>` : ''}`;
}

/**
 * 「지금 서 있는 건물」 쪽. 위치를 받으면 가장 가까운 병원 건물을, 받지 않았으면 예시 자리의 건물을 세운다.
 * o.state: mine 내 위치 · ex 예시 · nopos 위치를 받지 못함 · out 우리나라 밖
 */
export function hereBody(o) {
  const b0 = o.list[0];
  const t = b0 ? hereTally(b0, o.called, o.mentions) : null;
  const mine = o.state === 'mine';
  const where = b0 ? html`<b>${hereAddr(b0.key)}</b>${b0.name ? ` ${b0.name}` : ''}` : '';
  const said = { nopos: '위치를 받지 못해 예시를 보여 드립니다.', out: '우리나라 밖의 위치라 예시를 보여 드립니다.' }[o.state] || '';
  const bldg = o.state === 'bldg';   // 건물 쪽(/b/{번호}): 위치 없이 건물 하나를 바로 연다
  const link = b0 ? `/b/${hereBid(b0.key)}` : '';
  // 남에게 보낼 한 줄: 건물 이름, 센 수, 이 건물 쪽 주소
  const tell = b0 ? `${hereAddr(b0.key)}${b0.name ? ` ${b0.name}` : ''}: 등록된 병·의원 ${b0.total}곳 가운데 이번 주에 AI가 부른 곳은 ${t.ai}곳. 층마다 간판 보기 ${o.origin || ''}${link}` : '';
  return html`
${bldg ? html`<nav class="crumb" aria-label="위치"><a href="/">첫 화면</a> › <a href="/here">지금 서 있는 건물</a> › ${hereAddr(b0.key)}</nav>
<h1 class="h1">${hereAddr(b0.key)}${b0.name ? ` ${b0.name}` : ''}, <span class="nb">층마다 간판</span></h1>`
    : html`<nav class="crumb" aria-label="위치"><a href="/">첫 화면</a> › 지금 서 있는 건물</nav>
<h1 class="h1">지금 서 있는 건물의 <span class="nb">간판 다시 읽기</span></h1>
<form class="here" action="/here" method="post" data-here>
<input type="hidden" name="lat" value=""><input type="hidden" name="lng" value="">
<button class="btn btn--go" type="submit">${mine ? '지금 자리에서 다시 찾기' : '내 위치로 보기'}</button>
<span class="geo__st" role="status" aria-live="polite">${said}</span>
</form>
<p class="fine">위치는 가장 가까운 병원 건물을 찾는 데만 쓰고 저장하지 않습니다. 주소창에도 남지 않습니다.</p>`}
${b0 ? html`<p class="lead">${bldg ? '등록 주소가 같은 병·의원을 층 순서대로 세웠습니다.'
    : mine
      ? (b0.d < 15 ? html`지금 서 있는 곳은 ${where} 앞입니다.` : html`가장 가까운 병원 건물은 ${where}, 여기서 <b>${hereDist(b0.d)}</b>입니다.`)
      : html`예시로 고른 자리(${o.exLabel})에서 가장 가까운 병원 건물은 ${where}입니다.`}
 ${b0.total === 1
    ? html`이 건물에 등록된 병·의원은 한 곳이고, 이번 주에 AI가 ${t.ai ? '부른' : '부르지 않은'} 곳입니다.${t.fresh ? ' 지난 3주 답에는 없던 곳입니다.' : ''}`
    : html`이 건물에 등록된 병·의원 <b>${b0.total}곳</b> 가운데 이번 주에 AI가 부른 곳은 ${t.ai ? html`<b>${t.ai}곳</b>,` : html`<b>없고</b>,`} 간판에 작은 글씨 「진료과목」이 붙는 의원은 ${t.jr ? html`<b class="hl">${t.jr}곳</b>입니다.` : '없습니다.'}${t.fresh ? html` AI가 부른 곳 가운데 <b>${t.fresh}곳</b>은 지난 3주 답에는 없던 곳입니다.` : ''}`}</p>
<p class="meta">AI 답 출처: <a href="${GR}" rel="noopener">GenRank.com</a> <span class="wk">${weekLabel(o.week)}</span> 질문 ${num(o.qCount)}개 · 등록 자료 ${monthLabel(o.regMonth)}</p>
<div class="act act--b"><button class="btn" type="button" data-copy="${tell}">이 건물 알리기(글 복사)</button>
${bldg ? html`<a class="btn" href="/here">내가 서 있는 건물 보기</a>` : html`<a class="btn" href="${link}">이 건물만 따로 열기</a>`}</div>
${bldg ? html`<div class="notice since" id="since" role="status" hidden></div>` : ''}
${hereBldg(b0, o, bldg ? { id: hereBid(b0.key), title: `${hereAddr(b0.key)}${b0.name ? ` ${b0.name}` : ''}` } : null)}
<p class="fine">층은 등록 주소에 적힌 층·호수대로 놓았습니다. 간판 그림은 등록 이름과 진료과목으로 그린 것이고 실제 간판 사진이 아닙니다. 창 하나가 과목을 가리지 않고 등록된 전문의 한 명, 꺼진 창 셋은 0명. 한의원과 치과는 의과 전문의 자료와 견주지 않아 창을 그리지 않았습니다.</p>
${o.list.length > 1 ? html`<section class="side" aria-labelledby="side-h"><h2 class="h2" id="side-h">옆 건물</h2>
<p class="fine">${bldg ? '이 건물에서 250m 안에 있는 병원 건물입니다.' : '휴대폰이 알려 주는 위치는 수십 미터 어긋날 수 있습니다. 서 있는 건물이 위에 없으면 여기서 찾으세요.'}</p>
${o.list.slice(1).map((b) => {
    const s = hereTally(b, o.called);
    return html`<details class="side__b"><summary><b>${hereAddr(b.key)}</b>${b.name ? ` ${b.name}` : ''} <span class="side__m">${hereDist(b.d)} · 병·의원 ${b.total}곳 · AI가 부른 곳 ${s.ai}곳</span></summary>
${hereBldg(b, o)}
<p class="fine"><a href="/b/${hereBid(b.key)}">${hereAddr(b.key)}${b.name ? ` ${b.name}` : ''}만 따로 열기</a></p></details>`;
  })}</section>` : ''}`
    : html`<div class="empty"><p class="empty__t">${mine ? `여기서 ${HERE_FAR}m 안에 등록된 병·의원이 없습니다.` : '예시 자리의 자료를 읽지 못했습니다.'}</p>
<p><a href="/">지역과 진료과로 보기</a> · <a href="/find">병원 이름으로 찾기</a></p></div>`}
${o.sum && o.sum.withAi ? html`<section aria-labelledby="sum-h"><h2 class="h2" id="sum-h">전국의 건물로 세어 보면</h2>
<p class="lead">AI가 부른 병원 ${num(o.sum.aiIn)}곳은 건물 <b>${num(o.sum.withAi)}채</b>에 들어 있습니다. 그 건물들에 등록된 병·의원은 ${num(o.sum.inAi)}곳이고, 같은 건물의 나머지 <b class="hl">${num(o.sum.notAi)}곳(${Math.round((100 * o.sum.notAi) / o.sum.inAi)}%)</b>은 질문 ${o.qCount}개의 AI 답에 한 번도 나오지 않았습니다.</p>
<p class="fine">질문은 진료과 ${Object.keys(LEAVES).length}개만 다룹니다. 내과·치과·한의원처럼 묻지 않은 과목의 병·의원도 나머지에 들어 있고, 답에 나오지 않았다고 못한 곳이라는 뜻은 아닙니다.</p>
<p class="meta">AI 답 출처: <a href="https://www.genrank.com/ko-kr" rel="noopener">GenRank.com</a> <span class="wk">${weekLabel(o.sum.week)}</span> · 등록 자료 ${monthLabel(o.sum.regMonth)} · 쉼표 앞 도로명 주소가 같으면 한 건물로 셈</p></section>` : ''}
${howToRead(null)}`;
}

/* ───────── 목록 쪽 ───────── */

/** 목록 줄 옆의 출처 링크: 그 줄의 숫자가 나온 GenRank.com 쪽(질문·진료과)으로 간다 */
export function srcLink(href, what) {
  return html`<a class="rows__src" href="${href}" rel="noopener" aria-label="GenRank.com에서 ${what} 원문 보기">GenRank.com</a>`;
}

/** 「12월 28일(월)」: 한국 시간으로 본 날짜와 요일 */
export function dayLabel(d) {
  const k = new Date(d.getTime() + 9 * 3600000);
  return `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일(${'일월화수목금토'[k.getUTCDay()]})`;
}

/** 측정 시각(ISO)을 「12월 20일(일) 새벽」처럼. 읽을 수 없으면 빈 글 */
export function whenLabel(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const h = new Date(d.getTime() + 9 * 3600000).getUTCHours();
  return `${dayLabel(d)} ${h < 6 ? '새벽' : h < 12 ? '오전' : h < 18 ? '오후' : '저녁'}`;
}

/** 측정 주(YYYY-MM-DD)의 다음 주 */
export function nextWeek(week) {
  const d = new Date(`${week}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  d.setUTCDate(d.getUTCDate() + 7);
  return d.toISOString().slice(0, 10);
}

/** 4주 창을 한 문장으로: 「지난 4주 동안 AI 6곳이 24번 답하면서 부른 이름은 85개, 이번 주에 부른 이름은 37개…」 */
export function w4Line(w, models) {
  return html`지난 4주 동안 AI ${models}곳이 이 질문에 <b>${w.asked}번</b> 답하면서 부른 병원 이름은 <b>${num(w.names)}개</b>입니다. 이번 주 답에 나온 이름은 <b>${num(w.now)}개</b>이고${w.fresh ? html`, 그 가운데 <b>${num(w.fresh)}개</b>는 앞선 3주에는 나오지 않은 이름입니다` : ', 모두 앞선 3주에도 나온 이름입니다'}. ${w.half ? html`답의 절반 이상에 나온 이름은 <b>${num(w.half)}개</b>입니다.` : '답의 절반 이상에 나온 이름은 하나도 없습니다.'}`;
}

/** 다시 볼 까닭: 답은 매주 다시 측정되고(4주 동안 얼마나 바뀌었는지 센 수를 적는다), 담아 둔 병원은 달라진 점을 표시한다 */
export function again(q) {
  const nx = nextWeek(q.week);
  const w = q.w4;
  const at = remindAt(q.week);
  return html`<section class="again" aria-labelledby="again-h"><h2 class="h2" id="again-h">${w ? '이 답은 매주 바뀝니다' : '다음 주에 다시 볼 것'}</h2>
${w ? html`<p class="again__f">${w4Line(w, q.models.length)}</p>
<p class="meta">4주 측정: <a href="${grQuestion(q.slug)}" rel="noopener">GenRank.com 「${q.text}」</a> <span class="wk">${weekLabel(w.from)}</span>부터 <span class="wk">${weekLabel(w.to)}</span>까지</p>` : ''}
<p>AI의 답은 매주 다시 측정됩니다. ${nx ? html`이 쪽은 <b class="nb">${weekLabel(nx)}</b> 측정이 끝나면 새 답으로 바뀌고, 이번에 부른 병원이 빠지거나 새 병원이 들어옵니다.` : ''}</p>
<p>다음에 이 쪽을 다시 열면 지난번에 본 뒤 새로 불린 곳과 빠진 곳을 맨 위에 적습니다(이 기기에만 적어 둡니다). 마음에 둔 병원은 「담기」로 모아 두세요. <a href="/my">내 후보</a>에서 AI가 부르는 질문이 달라진 병원을 표시합니다.</p>
${at ? html`<p class="again__cal"><a class="btn" href="/q/${q.slug}.ics" rel="nofollow">달력에 넣기: ${dayLabel(at)}</a></p>
<p class="fine">${q.measured ? html`이번 답은 ${whenLabel(q.measured)}에 측정됐습니다. ` : ''}다음 측정이 이 쪽에 반영된 뒤인 ${dayLabel(at)} 낮 12시에 다시 보라는 일정 파일(.ics)을 받습니다. 기기 달력에만 들어가고 이 사이트에는 남지 않습니다.</p>` : ''}</section>`;
}

export function barLine(zero, one) {
  const p = pct(zero, one);
  return html`<span class="bar" role="img" aria-label="전문의 등록이 없는 곳 ${p}%"><i style="width:${p}%"></i></span>`;
}

/** 첫 화면의 본보기 건물에 세울 층: 가장 여러 AI가 부른 두 곳과, 그 과 전문의 등록이 없는 곳 가운데 가장 여러 AI가 부른 한 곳 */
export function demoPicks(q) {
  const ones = q.items.filter((it) => it.st === 'one');
  const fact = (it) => factsOf(q.hosp[it.id], q.leaf);
  const lit = ones.find((it) => fact(it).has);
  const dark = ones.find((it) => fact(it).zero);
  const picks = [lit, dark].filter(Boolean);
  for (const it of ones) { if (picks.length >= 2) break; if (!picks.includes(it)) picks.push(it); }
  return picks.sort((x, y) => ones.indexOf(x) - ones.indexOf(y)).map((it) => ({ it, n: ones.length - ones.indexOf(it), zero: it === dark }));
}

/** 첫 화면에 바로 서 있는 건물 한 채: 고르기 칸의 처음 값(강남구·피부과)에 AI가 부른 병원 가운데 세 층 */
function demoSection(q) {
  const leaf = LEAVES[q.leaf];
  const picks = demoPicks(q);
  const total = q.items.filter((it) => it.st === 'one').length;
  if (!picks.length) return '';
  return html`<section class="demo" aria-labelledby="demo-h">
<h2 class="h2" id="demo-h">「${q.text}」에 AI가 부른 건물</h2>
${q.tally && q.tally.one ? html`<p class="demo__sum">등록 자료와 맞은 <b>${q.tally.one}곳</b> 중 <b class="hl">${q.tally.zero}곳</b>은 ${leaf.word} 전문의 등록이 없습니다.</p>` : ''}
<ol class="bldg bldg--demo">${picks.map(({ it, n }) => {
    const row = q.hosp[it.id];
    const f = factsOf(row, q.leaf);
    return html`<li class="floor${f.has ? ' floor--on' : f.zero ? ' floor--off' : ' floor--na'}">
<span class="plate" aria-hidden="true">${n}F</span>
<a class="floor__sign" href="/q/${q.slug}#h-${row[0]}">${sign(row, q.leaf, 'span')}</a>
${f.why ? '' : windows(f.sp, leaf.word)}
<p class="facts"><b>${spText(row, q.leaf)}</b></p>
<p class="who">AI ${q.models.length}곳 중 <b>${it.m.length}곳</b>이 부름 <a class="src" href="${it.e ? grEntity(it.e) : grQuestion(q.slug)}" rel="noopener">GenRank.com에서 보기</a> <span class="wk">${weekLabel(q.week)}</span></p>
</li>`;
  })}</ol>
<p class="fine">불 켜진 창 하나가 등록된 ${leaf.word} 전문의 한 명, 꺼진 창 셋은 0명. 층 번호는 여러 AI가 부른 순서입니다. AI의 답은 매주 다시 측정됩니다.</p>
<p class="meta">AI 답: <a href="${grQuestion(q.slug)}" rel="noopener">GenRank.com 「${q.text}」</a> <span class="wk">${weekLabel(q.week)}</span></p>
<p class="demo__go"><a class="btn" href="/q/${q.slug}">${total}층 모두 보기</a></p>
<p class="fine">「지금 서 있는 건물」은 병원 건물 앞에서 누르세요. 위치는 저장하지 않습니다. <a href="/here">예시 보기</a></p>
</section>`;
}

export function homeBody(index, regions, ctx) {
  const d = index.leaves['services-health-dermatology'];
  const dn = nameCounts('services-health-dermatology', d);
  const byModel = d ? MODEL_IDS.filter((m) => d.byModel[m]).map((m) => [modelName(m), pct(d.byModel[m].zero, d.byModel[m].one)]).sort((a, b) => b[1] - a[1]) : [];
  const sidos = regions.filter((r) => r.level === 'sido').sort((a, b) => bySido(a.slug, b.slug));
  return html`
<h1 class="h1">AI가 추천한 병원,<br><span class="nb">전문의 수만큼 불이 켜집니다</span></h1>
<div class="pickbox">
<form class="pick pick--home" action="/go" method="get">
<label><span class="vh">지역</span> <select name="region" required>${sidos.map((s) => html`<optgroup label="${s.name}">${s.leaves.length ? html`<option value="${s.slug}">${SIDO_NAME[s.slug] || s.name} 전체</option>` : ''}${regions.filter((r) => r.parent === s.slug).map((r) => html`<option value="${r.slug}"${r.slug === 'seoul-gangnam' ? raw(' selected') : ''}>${r.name}</option>`)}</optgroup>`)}</select></label>
<label><span class="vh">진료과</span> <select name="leaf" required>${Object.entries(LEAVES).map(([k, v]) => html`<option value="${k}">${v.label}</option>`)}</select></label>
<button class="btn btn--go" type="submit" aria-label="고른 지역과 진료과의 간판 보기">보기</button>
</form>
<form class="here" action="/here" method="post" data-here>
<input type="hidden" name="lat" value=""><input type="hidden" name="lng" value="">
<button class="btn btn--here" type="submit">지금 서 있는 건물의 간판 보기</button>
<span class="geo__st" role="status" aria-live="polite"></span>
</form>
</div>
${ctx.demo ? demoSection(ctx.demo) : ''}
<p class="alt">AI에게 이미 답을 받았다면 <a href="/check">받은 답을 붙여 넣어 간판으로 읽기</a></p>
<p class="alt">AI가 부른 병원 여섯 곳, 전문의가 등록된 곳은? <a href="/quiz">이름만 보고 맞혀 보기</a></p>
<section class="recent" id="recent" data-week="${index.week}" aria-labelledby="recent-h" hidden>
<h2 class="h2" id="recent-h">지난번에 본 질문과 건물</h2>
<ul class="rows" id="recent-l"></ul>
<p class="fine">본 질문과 건물 쪽은 이 기기에만 적어 둡니다. 새 주 측정이 나오면 거기서 새로 불린 곳과 빠진 곳을 알려 줍니다.</p>
</section>
${d ? html`<section class="fact" aria-labelledby="fact-h">
<h2 class="h2" id="fact-h">이번 주에 센 것</h2>
<p class="fact__big">「○○ 피부과 추천해 줘」에 AI가 부른 병원 <b>${num(d.uniq.one)}곳</b> 중 <b class="hl">${num(d.uniq.zero)}곳</b>은 등록 자료에 피부과 전문의가 없습니다.</p>
<p class="meta">지역 ${d.q}곳의 답 ${num(d.answers)}편, 등록 자료와 하나로 맞은 병원만 셈 · <a href="${grCategory('services-health-dermatology')}" rel="noopener">GenRank.com 피부과</a> <span class="wk">${weekLabel(index.week)}</span> · 등록 자료 ${monthLabel(index.regMonth)}</p>
<ul class="models">${byModel.map(([n, p]) => html`<li><span class="models__n">${n}</span>${barLine(p, 100)}<b>${p}%</b></li>`)}</ul>
<p class="fine">AI별로, 부른 병원 가운데 등록 자료에 피부과 전문의가 없는 곳의 비율. 병원의 좋고 나쁨이 아니라 답에 오른 곳의 등록 사실입니다.</p>
${dn ? html`<p class="fact__ex">이름만 봐도 갈립니다. 등록 이름에 「피부과」가 든 ${allOf(dn.s[0], dn.s[1])} 피부과 전문의가 등록돼 있고, 「○○의원」처럼 이름에 과목이 없는 의원 <b>${num(dn.c[0])}곳</b> 가운데 전문의가 등록된 곳은 <b class="hl">${num(dn.c[1])}곳</b>입니다. <a href="/c/services-health-dermatology#name-h">이름과 등록 견주기</a></p>` : ''}
${ctx.ex ? html`<p class="fact__ex">AI가 부르지 않은 쪽도 셉니다. ${ctx.ex.where}에 ${ctx.ex.word} 전문의가 등록된 곳은 <b>${num(ctx.ex.all)}곳</b>인데, 「${ctx.ex.text}」에 AI가 부른 곳은 그중 <b class="hl">${num(ctx.ex.called)}곳</b>입니다. <a href="/q/${ctx.ex.slug}#near">부르지 않은 곳 보기</a></p>
${ctx.ex.w4 ? html`<p class="fact__ex">AI의 답은 매주 바뀝니다. 같은 질문에 지난 4주 동안 ${ctx.ex.w4.asked}번 답하면서 부른 병원 이름은 <b>${num(ctx.ex.w4.names)}개</b>, 이번 주에 부른 이름은 <b class="hl">${num(ctx.ex.w4.now)}개</b>이고 ${ctx.ex.w4.half ? html`답의 절반 이상에 나온 이름은 ${num(ctx.ex.w4.half)}개입니다` : '답의 절반 이상에 나온 이름은 없습니다'}. <a href="/q/${ctx.ex.slug}#again-h">매주 바뀌는 답 보기</a></p>` : ''}
<p class="meta">AI 답: <a href="${grQuestion(ctx.ex.slug)}" rel="noopener">GenRank.com 「${ctx.ex.text}」</a> <span class="wk">${weekLabel(ctx.ex.week)}</span></p>` : ''}
</section>` : ''}
<section aria-labelledby="leaf-h"><h2 class="h2" id="leaf-h">진료과 열한 가지 <span class="wk">${weekLabel(index.week)}</span></h2>
<ul class="rows">${Object.entries(LEAVES).filter(([k]) => index.leaves[k]).map(([k, v]) => {
    const a = index.leaves[k];
    return html`<li><a class="rows__a" href="/c/${k}"><span class="rows__n">${v.label}</span><span class="rows__v">${num(a.uniq.one)}곳 중 <b>${num(a.uniq.zero)}곳</b> ${v.word} 전문의 등록 없음</span>${barLine(a.uniq.zero, a.uniq.one)}</a>${srcLink(grCategory(k), `${v.label} 추천`)}</li>`;
  })}</ul>
<p class="meta">출처: GenRank.com <span class="wk">${weekLabel(index.week)}</span> · <a href="${GR}" rel="noopener">GenRank.com에서 보기</a></p></section>
${howToRead(null)}
<section aria-labelledby="reg-h"><h2 class="h2" id="reg-h">지역으로 들어가기</h2>
<p class="regs">${sidos.map((s) => html`<a href="/r/${s.slug}">${SIDO_NAME[s.slug] || s.name}</a>`)}</p>
<p class="regs regs--sub">${regions.filter((r) => r.level !== 'sido').map((r) => html`<a href="/r/${r.slug}">${r.name}</a>`)}</p></section>
${ctx.status ? html`<p class="fine">자료 상태: ${ctx.status}</p>` : ''}`;
}

export function categoryBody(leafKey, index, regions) {
  const leaf = LEAVES[leafKey];
  const a = index.leaves[leafKey];
  const byModel = MODEL_IDS.filter((m) => a.byModel[m]).map((m) => [modelName(m), a.byModel[m].zero, a.byModel[m].one]);
  const row = (r) => {
    const s = index.qs[`${leafKey}--${r.slug}`];
    if (!s) return '';
    return html`<li${r.level === 'sido' ? raw(' class="rows__sido"') : ''}><a class="rows__a" href="/q/${leafKey}--${r.slug}"><span class="rows__n">${r.name}</span><span class="rows__v">${s[2]}곳 중 <b>${s[3]}곳</b> 전문의 등록 없음</span>${barLine(s[3], s[2])}</a>${srcLink(grQuestion(`${leafKey}--${r.slug}`), `「${r.name} ${leaf.label} 추천」`)}</li>`;
  };
  const sidos = regions.filter((r) => r.level === 'sido').sort((a, b) => bySido(a.slug, b.slug));
  const nm = nameCounts(leafKey, a);
  const sl = nm ? signLabel(leafKey) : null;
  return html`
<nav class="crumb" aria-label="위치"><a href="/">첫 화면</a> › ${leaf.label}</nav>
<h1 class="h1">${leaf.label} 추천, <span class="nb">AI가 부른 병원의 간판</span></h1>
<p class="lead">AI가 부른 병원 <b>${num(a.uniq.one)}곳</b> 중 <b class="hl">${num(a.uniq.zero)}곳(${pct(a.uniq.zero, a.uniq.one)}%)</b>은 등록 자료에 ${leaf.word} 전문의가 없습니다.</p>
<p class="meta">지역 ${a.q}곳의 답 ${num(a.answers)}편 · <a href="${grCategory(leafKey)}" rel="noopener">GenRank.com ${leaf.label}</a> <span class="wk">${weekLabel(index.week)}</span> · 등록 자료 ${monthLabel(index.regMonth)} · 같은 이름이 여럿이라 못 정한 ${num(a.many)}건, 못 찾은 ${num(a.none)}건은 뺌</p>
<section aria-labelledby="m-h"><h2 class="h2" id="m-h">AI마다 부른 병원</h2>
<ul class="models">${byModel.map(([n, z, o]) => html`<li><span class="models__n">${n}</span>${barLine(z, o)}<b>${pct(z, o)}%</b> <span class="models__c">${num(o)}번 중 ${num(z)}번</span></li>`)}</ul>
<p class="fine">등록 자료에 ${leaf.word} 전문의가 없는 곳을 부른 비율. 답 ${num(a.answers)}편 가운데 「전문의」라는 말이 들어간 답은 ${num(a.said)}편입니다. <span class="wk">${weekLabel(index.week)}</span></p></section>
${nm ? html`<section class="name" aria-labelledby="name-h"><h2 class="h2" id="name-h">이름만 보고 알 수 있나</h2>
<p class="name__f">AI가 부른 ${num(a.uniq.one)}곳을 등록 이름으로 갈랐습니다. 이름에 ${sl.text}${sl.josa} 든 ${allOf(nm.s[0], nm.s[1])} ${leaf.word} 전문의가 등록돼 있고, 「○○의원」처럼 이름에 과목이 없는 의원 <b>${num(nm.c[0])}곳</b> 가운데 전문의가 등록된 곳은 <b class="hl">${num(nm.c[1])}곳(${pct(nm.c[1], nm.c[0])}%)</b>입니다.</p>
<ul class="rows rows--plain">
<li><span class="rows__n">등록 이름에 ${sl.text}${sl.josa} 든 곳</span><span class="rows__v">${num(nm.s[0])}곳 중 <b>${num(nm.s[1])}곳</b> 전문의 등록</span></li>
<li><span class="rows__n">이름에 과목이 없는 의원</span><span class="rows__v">${num(nm.c[0])}곳 중 <b>${num(nm.c[1])}곳</b> 전문의 등록</span></li>
${nm.o[0] ? html`<li><span class="rows__n">그 밖(병원·종합병원 등)</span><span class="rows__v">${num(nm.o[0])}곳 중 <b>${num(nm.o[1])}곳</b> 전문의 등록</span></li>` : ''}
</ul>
<p class="fine">AI가 부른 이름이 아니라 등록 자료의 이름(간판에 쓰는 이름)으로 갈랐습니다. 병원·종합병원은 이름에 과목이 없는 곳이 많아 이름만으로는 알 수 없고, 의원도 전문의를 고용한 곳이 있어 층마다 창(전문의 수)을 함께 그립니다. AI 답: <a href="${grCategory(leafKey)}" rel="noopener">GenRank.com ${leaf.label}</a> <span class="wk">${weekLabel(index.week)}</span> · 등록 자료 ${monthLabel(index.regMonth)}</p></section>` : ''}
<section aria-labelledby="r-h"><h2 class="h2" id="r-h">지역 ${a.q}곳 <span class="wk">${weekLabel(index.week)}</span></h2>
<ul class="rows">${sidos.map((s) => [index.qs[`${leafKey}--${s.slug}`] ? row(s) : html`<li class="rows__sido rows__hd">${SIDO_NAME[s.slug] || s.name}</li>`, regions.filter((r) => r.parent === s.slug).map(row)])}</ul></section>
${howToRead(leafKey, nm)}`;
}

export function regionBody(region, index, regions) {
  const kids = regions.filter((r) => r.parent === region.slug);
  const parent = region.parent ? regions.find((r) => r.slug === region.parent) : null;
  return html`
<nav class="crumb" aria-label="위치"><a href="/">첫 화면</a>${parent ? html` › <a href="/r/${parent.slug}">${parent.name}</a>` : ''} › ${region.name}</nav>
<h1 class="h1">${region.name} 병원 추천, <span class="nb">진료과별 간판</span></h1>
<p class="meta"><a href="${grRegion(region.slug)}" rel="noopener">GenRank.com ${region.name}</a> <span class="wk">${weekLabel(index.week)}</span> · 등록 자료 ${monthLabel(index.regMonth)}</p>
${region.leaves.length ? '' : html`<p class="lead">${region.name} 전체를 묻는 질문은 없고, 아래 지역별 질문이 있습니다.</p>`}
<ul class="rows">${region.leaves.map((k) => {
    const s = index.qs[`${k}--${region.slug}`];
    if (!s) return '';
    return html`<li><a class="rows__a" href="/q/${k}--${region.slug}"><span class="rows__n">${LEAVES[k].label}</span><span class="rows__v">${s[2]}곳 중 <b>${s[3]}곳</b> ${LEAVES[k].word} 전문의 등록 없음</span>${barLine(s[3], s[2])}</a>${srcLink(grQuestion(`${k}--${region.slug}`), `「${region.name} ${LEAVES[k].label} 추천」`)}</li>`;
  })}</ul>
${kids.length ? html`<section aria-labelledby="k-h"><h2 class="h2" id="k-h">${region.name} 안의 지역</h2><p class="regs">${kids.map((r) => html`<a href="/r/${r.slug}">${r.name}</a>`)}</p></section>` : ''}
${howToRead(null)}`;
}

export function findBody(o) {
  return html`
<h1 class="h1">병원 이름으로 찾기</h1>
<p class="lead">AI가 부르지 않은 병원도 등록 자료에서 찾아 간판을 그립니다.</p>
<form class="pick pick--find" action="/find" method="get">
<label>시군구 <select name="sgg" required>${Object.entries(o.regIndex.sidos).sort((a, b) => bySido(a[0], b[0])).map(([sido, list]) => html`<optgroup label="${SIDO_NAME[sido]}">${list.map((s, i) => html`<option value="${sido}.${i}"${o.sgg === `${sido}.${i}` ? raw(' selected') : ''}>${SIDO_NAME[sido]} ${sggLabel(sido, s)}</option>`)}</optgroup>`)}</select></label>
<label>진료과 <select name="leaf">${Object.entries(LEAVES).map(([k, v]) => html`<option value="${k}"${o.leaf === k ? raw(' selected') : ''}>${v.label}</option>`)}</select></label>
<label>병원 이름 <input name="q" value="${o.q}" maxlength="30" placeholder="비워 두면 전문의 있는 곳 전부" autocomplete="off"></label>
<button class="btn btn--go" type="submit">찾기</button>
</form>
${o.searched ? (o.rows.length ? html`<p class="meta">${o.where} · ${o.rows.length}곳${o.more ? ' (30곳까지만 보임, 이름을 더 적어 좁혀 보세요)' : ''} · 등록 자료 ${monthLabel(o.regIndex.month)}</p>
<ol class="bldg bldg--find">${o.rows.map((row, i) => {
    const f = factsOf(row, o.leaf);
    return html`<li class="floor${f.has ? ' floor--on' : ' floor--off'}"><span class="plate" aria-hidden="true">${o.rows.length - i}F</span>
<span class="floor__sign">${sign(row, o.leaf, 'span')}</span>${windows(f.sp, LEAVES[o.leaf].word)}
<p class="facts"><b>${spText(row, o.leaf)}</b> · ${[doctorsText(row), openedText(row[6]), row[3]].filter(Boolean).join(' · ')}</p>
${actions(row, o.leaf, '')}</li>`;
  })}</ol>` : html`<div class="empty"><p class="empty__t">${o.q ? html`「${o.q}」가 들어간 이름이 ${o.where} 등록 자료에 없습니다.` : `${o.where} 등록 자료에 ${LEAVES[o.leaf].word} 전문의가 있는 곳이 없습니다.`}</p>
<p>이름의 앞 두세 글자만 적거나 이웃 시군구를 골라 보세요. 2026년 9월 뒤에 문을 연 곳은 자료에 없습니다.</p></div>`) : ''}
${howToRead(o.leaf)}`;
}

/* ───────── 받은 답 확인 ───────── */

function checkFloor(it, o, n) {
  const row = o.hosp[it.id];
  const f = factsOf(row, o.leaf);
  const leaf = LEAVES[o.leaf];
  const bits = [spText(row, o.leaf), fertText(f.fert), doctorsText(row), openedText(row[6]), row[3]].filter(Boolean);
  const aka = [it.n, ...(it.aka || [])].filter((x) => x !== row[1]);
  const mt = o.mentions[it.id];
  return html`<li class="floor${f.has ? ' floor--on' : f.zero ? ' floor--off' : ' floor--na'}" id="h-${row[0]}">
<span class="plate" aria-hidden="true">${n}F</span>
${mt ? html`<a class="floor__sign" href="/h/${row[0]}">${sign(row, o.leaf, 'span')}</a>` : html`<span class="floor__sign">${sign(row, o.leaf, 'span')}</span>`}
${f.why ? '' : windows(f.sp, leaf.word)}
<p class="facts"><b>${bits[0]}</b>${bits.slice(1).map((b) => html` · ${b}`)}</p>
${aka.length ? html`<p class="aka">붙여 넣은 글의 이름: ${aka.join(', ')}${it.rn ? html` — 등록 이름에는 「${leaf.word}」가 없습니다` : ''}</p>` : ''}
${it.br ? html`<p class="aka">글에는 「${it.br}」이라 적혀 있지만 등록 주소는 ${row[3]}입니다. 같은 이름의 다른 지점일 수 있으니 전화로 확인하세요.</p>` : ''}
${mt ? html`<p class="who">이번 주 측정에서도 AI가 부른 병원: 질문 <b>${mt.n}개</b>, 「${mt.text}」에서는 AI ${mt.of}곳 중 ${mt.k}곳
 <a class="src" href="${grQuestion(mt.slug)}" rel="noopener">GenRank.com에서 보기</a> <span class="wk">${weekLabel(mt.week)}</span></p>`
    : html`<p class="who">이번 주 GenRank.com 측정에서는 이 병원을 부른 답이 없습니다. 내가 받은 답에만 나온 곳입니다. <span class="wk">${weekLabel(o.week)}</span></p>`}
${actions(row, o.leaf, mt ? mt.slug : '')}
</li>`;
}

function checkResult(o) {
  const leaf = LEAVES[o.leaf];
  const ones = o.items.filter((it) => it.st === 'one');
  const many = o.items.filter((it) => it.st === 'many');
  const none = o.items.filter((it) => it.st === 'none');
  if (!o.items.length) {
    return html`<div class="empty" id="res"><p class="empty__t">글에서 병원 이름을 찾지 못했습니다.</p>
<p>「○○${leaf.word.split('·')[0]}」「○○의원」처럼 병원 이름이 적힌 줄을 붙여 넣었는지, 병원이 있는 시군구(${o.where})를 맞게 골랐는지 봐 주세요.</p></div>`;
  }
  const facts = ones.map((it) => factsOf(o.hosp[it.id], o.leaf));
  const zero = facts.filter((f) => f.zero).length;
  const unsure = facts.filter((f) => f.why).length;
  const said = ones.filter((it) => o.mentions[it.id]).length;
  const lead = !ones.length
    ? html`글에서 병원 이름 <b>${o.items.length}개</b>를 읽었지만 ${o.where} 등록 자료와 하나로 맞은 곳이 없습니다.`
    : leaf.fert
      ? html`글에서 읽은 병원 이름 ${o.items.length}개 중 ${o.where} 등록 자료와 맞은 <b>${ones.length}곳</b>. 등록 자료에 산부인과 전문의가 없는 곳은 <b>${zero}곳</b>입니다.`
      : html`글에서 읽은 병원 이름 ${o.items.length}개 중 ${o.where} 등록 자료와 맞은 <b>${ones.length}곳</b> 가운데 <b class="hl">${zero}곳</b>은 등록 자료에 ${leaf.word} 전문의가 없습니다.`;
  return html`<section id="res" aria-labelledby="res-h">
<h2 class="h2" id="res-h">받은 답의 간판</h2>
<p class="lead">${lead}</p>
${unsure ? html`<p class="fine">한의원·치과이거나 등록 의사 수가 0명인 곳처럼 등록 자료만으로 말할 수 없는 ${unsure}곳은 있다·없다를 판단하지 않았습니다.</p>` : ''}
${ones.length ? html`<p class="meta">맞은 ${ones.length}곳 중 <b>${said}곳</b>은 이번 주 측정(질문 ${num(o.qCount)}개)에서도 AI가 부른 병원 · 출처: <a href="${GR}" rel="noopener">GenRank.com</a> <span class="wk">${weekLabel(o.week)}</span> · 등록 자료 ${monthLabel(o.regMonth)}</p>
<ol class="bldg" reversed>${ones.map((it, i) => checkFloor(it, o, ones.length - i))}</ol>
<p class="fine">간판 그림은 등록 이름과 진료과목으로 그린 것이고 실제 간판 사진이 아닙니다. 창 하나가 ${leaf.word} 전문의 한 명, 꺼진 창 셋은 0명.</p>` : ''}
${many.length || none.length ? html`<section class="basement" aria-labelledby="bs-h">
<h2 class="h2" id="bs-h">맞추지 못한 이름</h2>
${many.length ? html`<h3 class="h3">같은 이름이 여럿이라 정하지 못함 ${many.length}</h3><ul class="plain">${many.map((it) => html`<li>${it.n} — ${it.ids.map((id) => o.hosp[id]).filter(Boolean).map((r) => `${r[1]}(${r[3]}, ${leaf.word} 전문의 ${specialists(r, o.leaf) || 0}명)`).join(' / ')}</li>`)}</ul>` : ''}
${none.length ? html`<h3 class="h3">${o.where} 등록 자료에서 찾지 못함 ${none.length}</h3><p class="fine">다른 시군구에 있거나, ${monthLabel(o.regMonth)} 뒤에 문을 열었거나, AI가 등록 이름과 다르게 부른 경우입니다. 이름을 누르면 이 시군구에서 비슷한 이름을 찾습니다.</p>
<ul class="plain plain--inline">${none.map((it) => html`<li>${it.q.length >= 2 ? html`<a href="/find?sgg=${o.sgg}&amp;leaf=${o.leaf}&amp;q=${encodeURIComponent(it.q)}">${it.n}</a>` : it.n}</li>`)}</ul>` : ''}
</section>` : ''}
${o.more ? html`<p class="fine">이름이 ${o.max}곳을 넘어 앞에서부터 ${o.max}곳만 읽었습니다.</p>` : ''}
<section class="again" aria-labelledby="again-h"><h2 class="h2" id="again-h">답을 받을 때마다</h2>
<p>AI의 답은 물을 때마다, 사람마다 달라집니다. 새 답을 받으면 여기에 다시 붙여 넣어 간판으로 읽어 보세요. 눈여겨본 병원은 「담기」로 <a href="/my">내 후보</a>에 모아 둘 수 있습니다.</p></section>
</section>`;
}

export function checkBody(o) {
  const gangnam = (o.regIndex.sidos.seoul || []).indexOf('강남구');
  const cur = o.sgg || (gangnam >= 0 ? `seoul.${gangnam}` : '');
  return html`
<nav class="crumb" aria-label="위치"><a href="/">첫 화면</a> › 받은 답 확인</nav>
<h1 class="h1">AI에게 받은 답,<br><span class="nb">붙여 넣어</span> <span class="nb">간판으로 읽기</span></h1>
<p class="lead">ChatGPT나 네이버 AI에게 받은 병원 추천 글을 그대로 붙여 넣으면, 글에 나온 병원마다 그 과 전문의가 몇 명 등록돼 있는지 보여 줍니다.</p>
<form class="pick pick--check" action="/check#res" method="post">
<label>병원이 있는 시군구 <select name="sgg" required>${Object.entries(o.regIndex.sidos).sort((a, b) => bySido(a[0], b[0])).map(([sido, list]) => html`<optgroup label="${SIDO_NAME[sido]}">${list.map((sg, i) => html`<option value="${sido}.${i}"${cur === `${sido}.${i}` ? raw(' selected') : ''}>${SIDO_NAME[sido]} ${sggLabel(sido, sg)}</option>`)}</optgroup>`)}</select></label>
<label>진료과 <select name="leaf">${Object.entries(LEAVES).map(([k, v]) => html`<option value="${k}"${o.leaf === k ? raw(' selected') : ''}>${v.label}</option>`)}</select></label>
<label class="pick__wide">AI에게 받은 답 <textarea name="text" rows="7" maxlength="${o.maxChars}" required placeholder="받은 추천 글을 그대로 붙여 넣으세요. 병원 이름이 적힌 줄만 넣어도 됩니다.">${o.text}</textarea></label>
<button class="btn btn--go pick__wide" type="submit">간판으로 읽기</button>
</form>
<p class="fine">붙여 넣은 글은 병원 이름을 찾는 데만 쓰고 저장하지 않습니다. 이름 ${o.max}곳, 글 ${num(o.maxChars)}자까지 읽습니다. <a href="/check?ex=1#res">예시로 보기</a></p>
${o.example ? html`<p class="notice" role="status">예시입니다. 이번 주 측정에서 「${o.example.text}」에 AI가 많이 부른 이름 다섯 개를 줄마다 적어 넣었습니다. <a href="${grQuestion(o.example.slug)}" rel="noopener">GenRank.com에서 답 원문 보기</a> <span class="wk">${weekLabel(o.example.week)}</span></p>` : ''}
${o.error === 'big' ? html`<div class="empty" id="res" role="alert"><p class="empty__t">글이 너무 깁니다.</p><p>${num(o.maxChars)}자 안쪽으로 줄여 다시 붙여 넣어 주세요.</p></div>` : ''}
${o.error === 'where' ? html`<div class="empty" id="res" role="alert"><p class="empty__t">시군구를 다시 골라 주세요.</p><p>고른 시군구를 등록 자료에서 찾지 못했습니다.</p></div>` : ''}
${o.searched ? checkResult(o) : ''}
${howToRead(o.leaf)}`;
}

export function myBody() {
  return html`
<h1 class="h1">내 후보</h1>
<p class="lead">담아 둔 병원을 이 기기에만 저장합니다. 다음 주 측정에서 AI가 부르는 곳이 바뀌면 여기에 표시됩니다.</p>
<div id="my" data-my><p class="empty__t">담아 둔 병원을 읽는 중…</p></div>
<noscript><p class="notice">이 쪽은 기기에 저장한 목록을 읽어야 해서 스크립트가 켜져 있어야 합니다.</p></noscript>
<template id="my-empty"><div class="empty"><p class="empty__t">아직 담은 병원이 없습니다.</p><p><a href="/">지역과 진료과를 골라</a> 간판 아래 「담기」를 누르면 여기에 모입니다.</p></div></template>`;
}

export function aboutBody(index, status) {
  return html`
<h1 class="h1">자료와 방법</h1>
<section><h2 class="h2">무엇을 맞대 보나</h2>
<dl class="dl">
<dt>AI 답</dt><dd><a href="https://www.genrank.com" rel="noopener">GenRank.com</a> 이 매주 AI 서비스 6곳(${MODEL_IDS.map((m) => MODELS[m]).join(' · ')})에 「○○ 피부과 추천해 줘」 같은 지역 질문을 던져 모은 답. 이 사이트는 진료과 ${Object.keys(index.leaves).length}개, 질문 ${Object.keys(index.qs).length}개에서 불린 병원 이름과 부른 AI만 저장해 씁니다. <span class="wk">${weekLabel(index.week)}</span></dd>
<dt>등록 자료</dt><dd>건강보험심사평가원 <a href="${HIRA_DATA}" rel="noopener">「전국 병의원 및 약국 현황」</a> ${monthLabel(index.regMonth)}(공공데이터포털, 공공누리 1유형). 병의원 76,700곳의 종별·주소·개설일·의사 수·진료과목별 전문의 수·좌표.</dd>
<dt>간판 규칙</dt><dd><a href="${LAW}" rel="noopener">의료법 시행규칙</a> 제40조 제4호(개설자가 전문의면 고유명칭과 「의원」 사이에 전문과목을 넣을 수 있다), 제41조 제4항(진료과목 표시판에는 「진료과목」이라는 글자를 적는다), 제42조(명칭 표시판에 함께 적는 진료과목 글자는 명칭 글자의 2분의 1 이내).</dd>
</dl></section>
<section><h2 class="h2">이름을 맞추는 법</h2>
<ol class="steps">
<li>질문의 지역(시군구, 시도 질문이면 시도 전체) 안에서 등록 이름이 같은 곳을 찾습니다. 「○○피부과」처럼 「의원」을 뺀 이름, 「○○ 피부과 의원」처럼 띄어 적은 이름은 붙여서 견줍니다. 「○○ 정형외과의원」처럼 고유명칭 없이 과목 낱말만 남는 이름은 글자가 모두 같을 때만 맞춥니다.</li>
<li>「밴스의원 미금점」↔「미금밴스의원」처럼 지점 낱말이 앞뒤로 붙은 이름은 그 낱말이 주소·지역 이름과 맞을 때만 받아들입니다.</li>
<li>AI가 「○○피부과」라 불렀는데 그 이름으로 등록된 곳은 없고 「○○의원」만 있는 경우는 좁게만 받아들입니다. 고유명칭이 세 글자 이상이고 글자가 모두 같으며, 질문 지역 안에 그런 곳이 하나뿐이고, 그 등록 이름이 전국에 하나뿐이고, 그 의원이 이 과목을 진료과목으로 올려 두었을 때입니다. 그 층에는 「등록 이름에는 피부과가 없습니다」라고 적습니다.</li>
<li>질문 지역에서 못 찾은 이름은 같은 시도의 다른 시군구에서 한 번 더 찾습니다. 이름에 붙은 동네 낱말이 그곳 주소와 맞거나, 전국 등록 자료에 그 이름이 하나뿐이면서 질문 지역에서 15km 안(병원급은 거리 제한 없음)일 때만 받아들이고, 「등록 주소는 이 질문의 지역 밖」이라고 적습니다.</li>
<li>같은 이름이 여럿이고 가를 근거가 없으면 맞추지 않습니다. 못 찾은 이름도 그대로 보여 주고 모든 집계에서 뺍니다.</li>
</ol>
<p class="fine">이번 주 피부과: 맞음 ${num(index.leaves['services-health-dermatology'] ? index.leaves['services-health-dermatology'].one : 0)}건, 여럿 ${num(index.leaves['services-health-dermatology'] ? index.leaves['services-health-dermatology'].many : 0)}건, 못 찾음 ${num(index.leaves['services-health-dermatology'] ? index.leaves['services-health-dermatology'].none : 0)}건. <a href="${grCategory('services-health-dermatology')}" rel="noopener">GenRank.com 피부과</a> <span class="wk">${weekLabel(index.week)}</span></p></section>
<section><h2 class="h2">읽을 때 알아 둘 것</h2>
<ul class="plain">
<li>전문의 수는 ${monthLabel(index.regMonth)} 등록 값입니다. 그 뒤 의사가 바뀌었을 수 있습니다.</li>
<li>전문의가 아니어도 그 과목을 진료할 수 있습니다. 이 사이트는 「전문의에게 받고 싶은 사람」이 예약 전에 확인하도록 돕는 곳입니다.</li>
<li>한의원·치과, 등록 의사 수가 0명인 곳, 간판에는 그 과목이 있는데 등록 전문의 수가 0인 곳은 있다·없다를 판단하지 않고 집계의 「없는 곳」에 넣지 않습니다.</li>
<li>AI가 부른 횟수는 진료의 질·인기·판매 순위가 아닙니다.</li>
<li>AI가 부른 이름을 다른 병원과 잘못 이었거나 등록 자료와 다른 곳이 있으면 <a href="${FIX}" rel="noopener">여기에 알려 주세요</a>. 확인해 고칩니다.</li>
<li>위치는 거리 계산에만 쓰고 저장하지 않습니다. 내 후보와 본 질문(지난번 본 뒤 달라진 곳을 알리는 데 씀)은 이 기기에만 저장됩니다.</li>
<li><a href="/check">받은 답 확인</a>에 붙여 넣은 글은 병원 이름을 찾는 데만 쓰고 저장하지 않습니다. 이름은 고른 시군구 안에서만 찾고, 「강남 피부과」처럼 이름인지 분명하지 않은 말은 등록 자료와 하나로 맞을 때만 셉니다.</li>
</ul></section>
<section><h2 class="h2">갱신</h2>
<p>GenRank.com 의 한 주 측정이 끝나면(<code>/runs</code> 가 completed) 서버가 저장해 둔 질문을 다시 읽습니다. 하루·한 달 한도 안에서 오래된 질문부터 나눠 받습니다.</p>
<p class="fine">${status}</p></section>`;
}

export function errorBody(kind, o = {}) {
  if (kind === 404) {
    return html`<div class="empty empty--page"><h1 class="h1">이 주소에는 간판이 없습니다</h1>
<p>${o.what || '주소가 바뀌었거나 이번 주 측정에 없는 지역·진료과입니다.'}</p>
<p><a class="btn" href="/">지역과 진료과 고르기</a> <a class="btn" href="/find">병원 이름으로 찾기</a></p></div>`;
  }
  return html`<div class="empty empty--page"><h1 class="h1">자료를 읽지 못했습니다</h1>
<p>서버에서 이 쪽을 만드는 중에 오류가 났습니다. 잠시 뒤 다시 열어 주세요. 같은 일이 되풀이되면 아래 번호를 알려 주세요.</p>
<p class="fine">오류 번호 ${o.id || ''}</p>
<p><a class="btn" href="/">첫 화면으로</a></p></div>`;
}
