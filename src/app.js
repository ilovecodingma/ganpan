// 주소마다 쪽을 만들어 보내는 곳. 모든 쪽을 서버에서 HTML 로 그린다.
// 사용자 요청은 GenRank.com API 를 부르지 않는다(저장해 둔 것만 읽는다).
import { Data, meters } from './data.js';
import { weekLabel, monthLabel, num } from './html.js';
import { LEAVES, SIDO_NAME, sggLabel, SUBJECTS, MODEL_IDS } from './subjects.js';
import { norm } from './match.js';
import { specialists, judge } from './snapshot.js';
import { PASTE_MAX, PASTE_BYTES, NAMES_MAX, extractNames, placesOfKeys, pickCandidates, sliceRows, shardKeys, checkNames } from './paste.js';
import * as R from './render.js';
import { icsEvent, remindAt } from './ics.js';
import { cellsNear, buildingsNear, buildingOf, bid, inKorea, HERE_FAR, HERE_SIDE } from './here.js';

const HTML_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'public, max-age=300',
  'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
};

export async function handleFetch(request, env, ctx) {
  const url = new URL(request.url);
  const origin = (env.SITE_ORIGIN || url.origin).replace(/\/$/, '');
  try {
    return await route(request, url, env, origin, ctx);
  } catch (e) {
    // 오류 화면에는 번호만 보이고, 원인은 서버 로그에만 남긴다(키·응답 본문은 로그에 싣지 않는다)
    const id = crypto.randomUUID().slice(0, 8);
    console.error('page-error', id, url.pathname, e && e.name, scrub(e && e.message, env));
    return page(origin, url.pathname, { title: `자료를 읽지 못했습니다 | ${R.SITE}`, desc: '잠시 뒤 다시 열어 주세요.', body: R.errorBody(500, { id }), noindex: true }, 500);
  }
}

/** 로그에 남길 글에서 비밀값을 지우고 길이를 줄인다 */
export function scrub(message, env) {
  let out = String(message || '');
  for (const secret of [env.GENRANK_API_KEY, env.ADMIN_TOKEN]) if (secret) out = out.split(secret).join('[비밀값]');
  return out.slice(0, 200);
}

function page(origin, path, o, status = 200, extra = {}) {
  return new Response(R.page({ origin, path, ...o }), { status, headers: { ...HTML_HEADERS, ...(status === 200 ? {} : { 'cache-control': 'no-store' }), ...extra } });
}
function json(body, status = 200, cache = 'no-store') {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache, 'x-content-type-options': 'nosniff' } });
}
function notFound(origin, path, what) {
  return page(origin, path, { title: `이 주소에는 간판이 없습니다 | ${R.SITE}`, desc: '주소가 바뀌었거나 이번 주 측정에 없는 지역·진료과입니다.', body: R.errorBody(404, { what }), noindex: true }, 404);
}

async function route(request, url, env, origin, ctx) {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (request.method === 'POST' && path === '/admin/refresh') return adminRefresh(request, env);
  if (request.method === 'POST' && path === '/check') return check(request, new Data(env), url, origin);
  if (request.method === 'POST' && path === '/here') return here(request, new Data(env), origin);
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('GET 만 받습니다', { status: 405, headers: { allow: 'GET, HEAD' } });
  if (path.startsWith('/static/') || path.startsWith('/og/')) return env.ASSETS.fetch(request);
  if (path === '/favicon.ico') return Response.redirect(origin + '/static/favicon.svg', 301);
  if (path.startsWith('/data/')) return new Response('없음', { status: 404 });
  if (path === '/robots.txt') return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });

  const data = new Data(env);
  if (path === '/sitemap.xml') return sitemapIndex(data, origin);
  const sm = /^\/sitemap-(main|b|h-[0-9a-f])\.xml$/.exec(path);
  if (sm) return sitemapPart(data, origin, sm[1]);
  if (path === '/') return home(data, origin);
  if (path === '/go') return go(data, url, origin);
  if (path === '/find') return find(data, url, origin);
  if (path === '/check') return check(request, data, url, origin);
  if (path === '/here') return here(request, data, origin);
  if (path === '/my') return page(origin, '/my', { title: `내 후보 — 담아 둔 병원의 간판 | ${R.SITE}`, desc: '담아 둔 병원의 등록 전문의 수와, 이번 주 AI가 부른 곳이 바뀌었는지 봅니다.', body: R.myBody(), image: '/og/home.png' });
  if (path === '/about') return about(data, origin);
  if (path === '/api/near') return apiNear(data, url);
  if (path === '/api/h') return apiClinics(data, url);
  if (path === '/api/status') return json(await status(data), 200, 'public, max-age=60');
  let m;
  if ((m = /^\/c\/([a-z0-9-]+)$/.exec(path))) return category(data, m[1], origin);
  if ((m = /^\/r\/([a-z0-9-]+)$/.exec(path))) return region(data, m[1], origin);
  if (path === '/quiz') return Response.redirect(`${origin}/quiz/${QUIZ_DEFAULT}`, 302);
  if ((m = /^\/quiz\/([a-z0-9-]+--[a-z0-9-]+)$/.exec(path))) return quiz(data, m[1], origin);
  if ((m = /^\/q\/([a-z0-9-]+--[a-z0-9-]+)\.ics$/.exec(path))) return questionIcs(data, m[1], origin);
  if ((m = /^\/q\/([a-z0-9-]+--[a-z0-9-]+)$/.exec(path))) return question(data, m[1], url, origin);
  if ((m = /^\/h\/([0-9a-f]{12})$/.exec(path))) return clinic(data, m[1], url, origin);
  if ((m = /^\/b\/([0-9a-f]{12})$/.exec(path))) return building(data, m[1], origin);
  return notFound(origin, path);
}

/* ───────── 쪽 ───────── */

async function home(data, origin) {
  const [index, regions] = await Promise.all([data.index(), data.regions()]);
  const d = index.leaves['services-health-dermatology'];
  // 본보기 질문 하나(강남 피부과)에서 「전문의가 등록된 곳 가운데 AI가 부른 곳」을 세어 첫 화면에 적는다. 못 읽으면 그 줄만 뺀다
  let ex = null; let demo = null;
  try {
    const eq = await data.question(EXAMPLE);
    if (eq) {
      demo = eq;
      const er = await data.region(eq.region);
      const cv = await coverage(data, eq, er);
      if (er && cv.list.length) ex = { slug: EXAMPLE, text: eq.text, week: eq.week, where: er.name, word: LEAVES[eq.leaf].word, all: cv.list.length, called: cv.called.length, w4: eq.w4 || null };
    }
  } catch { ex = null; }
  return page(origin, '/', {
    title: `${R.SITE} — AI가 추천한 병원, 그 과 전문의가 있나`,
    desc: d ? `${weekLabel(index.week)} AI 6곳이 「피부과 추천」으로 부른 병원 ${num(d.uniq.one)}곳 중 ${num(d.uniq.zero)}곳은 등록 자료에 피부과 전문의가 없습니다. 지역과 진료과를 고르면 병원마다 등록 전문의 수를 간판으로 보여 줍니다.` : 'AI가 추천한 병원에 그 과 전문의가 있는지 심평원 등록 자료로 봅니다.',
    image: '/og/home.png', week: index.week, regMonth: index.regMonth, notes: data.notes, mix: mixOf(index),
    body: R.homeBody(index, regions, { ex, demo }),
    jsonld: { '@context': 'https://schema.org', '@type': 'WebSite', name: R.SITE, url: origin + '/', inLanguage: 'ko' },
  });
}

/** 묶음 쪽에 섞여 있는 측정 주. 새 주를 받는 동안에는 받은 질문과 아직 못 받은 질문이 섞인다 */
export function mixOf(index, pred = () => true) {
  let n = 0; let old = 0;
  for (const [slug, v] of Object.entries(index.qs)) { if (!pred(slug)) continue; n++; if (v[0] < index.week) old++; }
  return old ? { n, old, week: index.week } : null;
}

async function go(data, url, origin) {
  const region = String(url.searchParams.get('region') || '');
  const leaf = String(url.searchParams.get('leaf') || '');
  const index = await data.index();
  if (index.qs[`${leaf}--${region}`]) return Response.redirect(`${origin}/q/${leaf}--${region}`, 302);
  if (await data.region(region)) return Response.redirect(`${origin}/r/${region}`, 302);   // 그 지역에 없는 진료과: 지역 쪽에서 있는 과를 보여 준다
  return notFound(origin, '/go', '고른 지역을 찾지 못했습니다.');
}

async function category(data, leafKey, origin) {
  const index = await data.index();
  if (!LEAVES[leafKey] || !index.leaves[leafKey]) return notFound(origin, `/c/${leafKey}`, '이 진료과는 다루지 않습니다.');
  const leaf = LEAVES[leafKey]; const a = index.leaves[leafKey];
  return page(origin, `/c/${leafKey}`, {
    title: `${leaf.label} 추천 — AI가 부른 병원 ${num(a.uniq.one)}곳 중 ${num(a.uniq.zero)}곳은 ${leaf.word} 전문의 등록 없음 | ${R.SITE}`,
    desc: `${weekLabel(index.week)} AI 6곳이 지역 ${a.q}곳의 「${leaf.label} 추천」에 답한 병원을 심평원 등록 자료와 맞대 봤습니다. 지역별로 간판과 전문의 수를 봅니다.`,
    image: `/og/c/${leafKey}.png`, week: index.week, regMonth: index.regMonth, notes: data.notes, mix: mixOf(index, (q) => q.startsWith(leafKey + '--')),
    body: R.categoryBody(leafKey, index, await data.regions()),
    jsonld: crumbs(origin, [['첫 화면', '/'], [leaf.label, `/c/${leafKey}`]]),
  });
}

async function region(data, slug, origin) {
  const [index, regions] = await Promise.all([data.index(), data.regions()]);
  const reg = regions.find((r) => r.slug === slug);
  if (!reg) return notFound(origin, `/r/${slug}`, '이 지역은 이번 주 측정에 없습니다.');
  return page(origin, `/r/${slug}`, {
    title: reg.leaves.length ? `${reg.name} 병원 추천 — 진료과 ${reg.leaves.length}개, AI가 부른 곳의 전문의 수 | ${R.SITE}` : `${reg.name} 병원 추천 — 지역별로 보는 AI 추천 병원의 전문의 수 | ${R.SITE}`,
    desc: reg.leaves.length ? `${weekLabel(index.week)} AI가 ${reg.name}에서 추천한 병원을 ${reg.leaves.map((k) => LEAVES[k].label).slice(0, 5).join('·')} 등 진료과별로 나눠 등록 전문의 수와 함께 봅니다.` : `${weekLabel(index.week)} AI가 ${reg.name}의 구·시별로 추천한 병원을 등록 전문의 수와 함께 봅니다.`,
    image: `/og/r/${slug}.png`, week: index.week, regMonth: index.regMonth, notes: data.notes, mix: mixOf(index, (q) => q.endsWith('--' + slug)),
    body: R.regionBody(reg, index, regions),
    jsonld: crumbs(origin, [['첫 화면', '/'], [reg.name, `/r/${slug}`]]),
  });
}

/**
 * 그 지역에 그 과 전문의가 등록된 곳(등록 자료)을 이 질문의 답에서 AI가 부른 곳과 부르지 않은 곳으로 가른다.
 * 시군구 질문이면 그 시군구, 시도 질문이면 시도 전체. AI 답이 덮지 못한 쪽을 보여 주려는 것이다
 */
async function coverage(data, q, reg) {
  let list = await data.near(q.leaf, q.sido);
  let parts = null;
  if (reg && reg.level !== 'sido') {
    parts = await data.sggsOf(reg);
    const sggs = new Set(parts.map((x) => x.sgg));
    list = list.filter((r) => sggs.has(r[2]));
  }
  list.sort((a, b) => b[5] - a[5] || a[1].localeCompare(b[1], 'ko'));
  const calledIds = new Set(q.items.filter((it) => it.st === 'one').map((it) => it.id));
  return { list, parts, called: list.filter((r) => calledIds.has(r[0])), rest: list.filter((r) => !calledIds.has(r[0])) };
}

async function question(data, slug, url, origin) {
  const q = await data.question(slug);
  if (!q || !LEAVES[q.leaf]) return notFound(origin, `/q/${slug}`);
  const [index, reg] = await Promise.all([data.index(), data.region(q.region)]);
  const leaf = LEAVES[q.leaf];
  const f = ['has', 'zero'].includes(url.searchParams.get('f')) ? url.searchParams.get('f') : 'all';
  const { list, parts, called, rest } = await coverage(data, q, reg);
  const where = reg ? reg.name : '';
  // 탈모·난임은 전문의 과목(피부과·성형외과, 산부인과)이 그 진료를 하는 곳 전체를 뜻하지 않으므로 「몇 곳 중 몇 곳」을 말하지 않는다
  const proxy = !!leaf.fert || leaf.subj.length > 1;
  // AI가 부른 전문의 등록 기관 가운데 등록 주소가 이 지역 밖인 곳(신촌처럼 두 구에 걸친 동네). 이 지역의 수에는 넣지 않고 그렇다고 적는다
  const outHas = q.items.filter((it) => it.st === 'one' && it.out && judge(q.hosp[it.id], q.leaf).v === 1).length;
  const cover = proxy || !list.length ? null : { all: list.length, called: called.length, where, out: outHas };
  const one = parts && parts.length === 1 ? parts[0] : null;
  const shownN = Math.min(6, rest.length);
  const nearby = R.nearbySection(rest.slice(0, 6), q.leaf, {
    sido: q.sido, regMonth: index.regMonth, called: called.map((r) => r[0]),
    title: cover ? `${where}에 ${leaf.word} 전문의가 등록된 ${num(list.length)}곳 중 AI가 부른 곳은 ${num(called.length)}곳` : `${where}에서 ${leaf.word} 전문의가 있는 곳`,
    note: !list.length ? '' : !rest.length
      ? `이 지역에 ${leaf.word} 전문의가 등록된 ${num(list.length)}곳을 이 질문에서 AI가 모두 불렀습니다. 위의 층에서 「전문의 등록」으로 걸러 볼 수 있습니다.`
      : proxy
        ? `등록 자료에 ${leaf.word} 전문의가 있는 ${num(list.length)}곳 가운데 이 질문에 AI가 부르지 않은 곳을 전문의가 많은 순으로 ${shownN}곳 적었습니다. ${leaf.fert ? '난임 시술을 하는 곳인지는' : '탈모·모발이식 진료를 하는 곳인지는'} 전화로 확인하세요.`
        : `이 질문의 답에서 AI ${q.models.length}곳이 부르지 않은 ${num(rest.length)}곳 가운데 등록 전문의가 많은 순 ${shownN}곳입니다. 추천이 아니라 등록 사실입니다.${outHas ? ` AI가 부른 전문의 등록 기관 가운데 등록 주소가 이 지역 밖인 ${outHas}곳은 이 수에 넣지 않았습니다.` : ''}`,
    none: list.length ? `AI가 부르지 않은 ${leaf.word} 전문의 등록 기관이 이 지역에는 없습니다.` : '',
    more: one && rest.length > 6 ? `/find?sgg=${one.sido}.${one.i}&leaf=${q.leaf}` : '',
  });
  const t = q.tally; const head = R.regionTitle(q, reg);
  return page(origin, `/q/${slug}`, {
    title: `${head} 추천 — AI가 부른 ${t.one}곳 중 ${t.zero}곳은 ${leaf.word} 전문의 등록 없음 | ${R.SITE}`,
    desc: `${weekLabel(q.week)} AI ${q.models.length}곳이 「${q.text}」에 답한 병원을 심평원 등록 자료와 맞대 봤습니다. 하나로 맞은 ${t.one}곳 중 ${t.has}곳에 ${leaf.word} 전문의가 있습니다.${cover ? ` ${where}에 ${leaf.word} 전문의가 등록된 ${num(list.length)}곳 중 AI가 부른 곳은 ${num(called.length)}곳.` : ''} 전화로 물을 말도 함께.`,
    image: `/og/q/${slug}.png`, week: q.week, regMonth: index.regMonth, notes: data.notes, noindex: f !== 'all',
    body: R.questionBody(q, { region: reg, filter: f, regMonth: index.regMonth, nearby, cover, stale: q.week < index.week, latest: index.week, nm: R.nameCounts(q.leaf, index.leaves[q.leaf]) }),
    jsonld: crumbs(origin, [['첫 화면', '/'], [leaf.label, `/c/${q.leaf}`], [`${head} 추천`, `/q/${slug}`]]),
  });
}

const QUIZ_DEFAULT = 'services-health-dermatology--seoul-gangnam';

/** 맞혀 보기: AI가 부른 이름만 보고 그 과 전문의가 등록된 곳인지 골라 본 뒤 간판을 펼친다 */
async function quiz(data, slug, origin) {
  const q = await data.question(slug);
  if (!q || !LEAVES[q.leaf]) return notFound(origin, `/quiz/${slug}`);
  const [index, reg] = await Promise.all([data.index(), data.region(q.region)]);
  const leaf = LEAVES[q.leaf]; const head = R.regionTitle(q, reg);
  const nx = R.quizNext(index, slug);
  const nxReg = !nx ? null : nx.region === q.region ? reg : await data.region(nx.region);
  const next = nx && nxReg ? { slug: nx.slug, label: `${nxReg.name} ${LEAVES[nx.leaf].label}` } : null;
  return page(origin, `/quiz/${slug}`, {
    title: `${head}, 이름만 보고 맞혀 보기 — ${leaf.word} 전문의가 등록된 곳은? | ${R.SITE}`,
    desc: `AI가 「${q.text}」에 부른 병원 이름만 보고 ${leaf.word} 전문의가 등록된 곳인지 골라 본 뒤, 심평원 등록 자료로 그린 간판을 펼쳐 봅니다.`,
    image: `/og/q/${slug}.png`, week: q.week, regMonth: index.regMonth, notes: data.notes, noindex: true,
    body: R.quizBody(q, { region: reg, regMonth: index.regMonth, origin, next, nm: R.nameCounts(q.leaf, index.leaves[q.leaf]) }),
  });
}

/** 「다음 측정 뒤에 이 질문을 다시 보기」 달력 일정 한 건(.ics). 받는 사람의 기기 달력에만 들어간다 */
async function questionIcs(data, slug, origin) {
  const q = await data.question(slug);
  const at = q && LEAVES[q.leaf] ? remindAt(q.week) : null;
  if (!at) return notFound(origin, `/q/${slug}.ics`);
  const reg = await data.region(q.region);
  const head = R.regionTitle(q, reg);
  const body = icsEvent({
    uid: `${slug}.${q.week}@ganpan`, start: at, minutes: 15,
    summary: `${head} — AI가 부른 병원 다시 보기`,
    description: `AI에게 「${q.text}」라고 물은 답의 새 측정이 나왔습니다. 지난번에 본 뒤 새로 불린 곳과 빠진 곳이 맨 위에 적힙니다.\n${origin}/q/${slug}\n(${R.SITE}, AI 답 출처: GenRank.com)`,
    url: `${origin}/q/${slug}`,
  });
  return new Response(body, { headers: {
    'content-type': 'text/calendar; charset=utf-8', 'content-disposition': `attachment; filename="ganpan-${slug}.ics"`,
    'cache-control': 'public, max-age=300', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff',
  } });
}

async function clinic(data, id, url, origin) {
  const c = await data.clinic(id);
  if (!c) return notFound(origin, `/h/${id}`, '이 병원은 이번 주 AI 답에 없거나 등록 자료에서 맞추지 못했습니다.');
  const [index, regions] = await Promise.all([data.index(), data.regions()]);
  const row = c.row;
  const from = String(url.searchParams.get('from') || '');
  const fromOk = c.m.some((m) => m[0] === from);
  const top = c.m.slice().sort((a, b) => b[2].length - a[2].length)[0];
  const declared = Object.keys(row[10]).map(Number);
  const leafKey = fromOk ? from.split('--')[0] : top ? top[0].split('--')[0]
    : Object.keys(LEAVES).find((k) => LEAVES[k].subj.some((s) => declared.includes(s))) || 'services-health-dermatology';
  const leaf = LEAVES[leafKey];
  const qText = {}; const qWeek = {};
  for (const m of c.m) {
    const [lk, rs] = m[0].split('--');
    const reg = regions.find((r) => r.slug === rs);
    qText[m[0]] = `${reg ? reg.name : rs} ${LEAVES[lk] ? LEAVES[lk].label : lk} 추천`;
    qWeek[m[0]] = (index.qs[m[0]] || [index.week])[0];
  }
  const sp = specialists(row, leafKey) || 0;
  // 전문의가 없는 곳이면 이 병원에서 가까운 전문의 의원을 등록 좌표로 찾아 둔다
  let nearby = '';
  if (c.sido && row[11] && row[12]) {
    const list = (await data.near(leafKey, c.sido)).filter((r) => r[0] !== row[0]).map((r) => { const x = [...r]; x.d = meters(row[12], row[11], r[7], r[6]); return x; })
      .sort((a, b) => a.d - b.d).slice(0, 5);
    nearby = R.nearbySection(list, leafKey, { sido: c.sido, regMonth: index.regMonth, title: `이 병원에서 가까운 ${leaf.word} 전문의가 있는 곳`, note: '등록 좌표로 잰 직선 거리 순 다섯 곳.' });
  }
  const where = [SIDO_NAME[c.sido] || '', sggLabel(c.sido || '', row[15] || ''), row[3]].filter(Boolean).join(' ');
  return page(origin, `/h/${id}`, {
    title: judge(row, leafKey).v === 2 ? `${row[1]}(${where}) — 등록 자료와 AI가 부른 질문 ${c.m.length}개 | ${R.SITE}` : `${row[1]}(${where}) — ${leaf.word} 전문의 ${sp}명, AI가 부른 질문 ${c.m.length}개 | ${R.SITE}`,
    desc: `${row[1]}의 심평원 등록 자료(${monthLabel(index.regMonth)}): ${judge(row, leafKey).v === 2 ? '' : `${leaf.word} 전문의 ${sp}명, `}의사 ${row[7]}명, ${row[6] ? row[6].slice(0, 4) + '년 개설' : '개설일 미상'}. ${weekLabel(index.week)} AI가 이 병원을 부른 질문 ${c.m.length}개.`,
    image: top ? `/og/q/${top[0]}.png` : `/og/c/${leafKey}.png`, week: index.week, regMonth: index.regMonth, notes: data.notes,
    body: R.clinicBody(c, { leaf: leafKey, from: fromOk ? from : '', fromLabel: fromOk ? qText[from] : '', regMonth: index.regMonth, week: index.week, qText, qWeek, nearby }),
    jsonld: crumbs(origin, [['첫 화면', '/'], [leaf.label, `/c/${leafKey}`], [row[1], `/h/${id}`]]),
  });
}

async function find(data, url, origin) {
  const regIndex = await data.regIndex();
  const sgg = String(url.searchParams.get('sgg') || '');
  const leafKey = LEAVES[url.searchParams.get('leaf')] ? url.searchParams.get('leaf') : 'services-health-dermatology';
  const qRaw = String(url.searchParams.get('q') || '').slice(0, 30).trim();
  const o = { regIndex, sgg, leaf: leafKey, q: qRaw, searched: false, rows: [], more: false, where: '' };
  const m = /^([a-z]+)\.(\d+)$/.exec(sgg);
  if (m && regIndex.sidos[m[1]] && regIndex.sidos[m[1]][Number(m[2])] !== undefined) {
    const shard = await data.regShard(m[1], Number(m[2]));
    o.searched = true;
    o.where = `${SIDO_NAME[m[1]]} ${sggLabel(m[1], shard.sgg)}`;
    const key = norm(qRaw);
    let rows = shard.rows.filter((r) => (key ? norm(r[1]).includes(key) : (specialists(r, leafKey) || 0) > 0));
    rows.sort((a, b) => (specialists(b, leafKey) || 0) - (specialists(a, leafKey) || 0) || a[1].localeCompare(b[1], 'ko'));
    o.more = rows.length > 30;
    o.rows = rows.slice(0, 30).map((r) => [...r, shard.sgg]);
  }
  return page(origin, '/find', {
    title: o.searched ? `${o.where} ${qRaw ? `「${qRaw}」` : LEAVES[leafKey].label} — 등록 자료로 본 전문의 수 | ${R.SITE}` : `병원 이름으로 찾기 — 등록 전문의 수 | ${R.SITE}`,
    desc: 'AI가 부르지 않은 병원도 시군구와 이름으로 찾아, 그 과 전문의가 몇 명 등록돼 있는지 간판으로 봅니다.',
    image: '/og/home.png', regMonth: regIndex.month, noindex: o.searched, body: R.findBody(o),
  });
}

/** 받은 답 확인: 붙여 넣은 글에서 병원 이름을 읽어 고른 시군구의 등록 자료와 맞대 본다. 글은 저장하지도 로그에 남기지도 않는다 */
const dupSets = new WeakMap();
const EXAMPLE = 'services-health-dermatology--seoul-gangnam';
async function check(request, data, url, origin) {
  const [regIndex, index] = await Promise.all([data.regIndex(), data.index()]);
  const o = { regIndex, sgg: '', leaf: 'services-health-dermatology', text: '', searched: false, example: null, error: '', where: '', items: [], hosp: {}, mentions: {}, more: false,
    week: index.week, regMonth: regIndex.month, qCount: Object.keys(index.qs).length, max: NAMES_MAX, maxChars: PASTE_MAX };
  const post = request.method === 'POST';
  const send = (status = 200) => page(origin, '/check', {
    title: `받은 AI 답 확인 — 붙여 넣으면 병원마다 등록 전문의 수 | ${R.SITE}`,
    desc: 'ChatGPT·Gemini·네이버 AI에게 받은 병원 추천 글을 붙여 넣으면, 글에 나온 병원마다 그 과 전문의가 몇 명 등록돼 있는지 간판과 창으로 보여 줍니다. 이번 주 GenRank.com 측정에서도 AI가 부른 병원인지 함께 봅니다.',
    image: '/og/home.png', week: index.week, regMonth: regIndex.month, notes: data.notes, noindex: o.searched || !!o.error, body: R.checkBody(o),
    jsonld: crumbs(origin, [['첫 화면', '/'], ['받은 답 확인', '/check']]),
  }, status, post ? { 'cache-control': 'no-store' } : {});
  if (post) {
    if (Number(request.headers.get('content-length') || 0) > PASTE_BYTES) { o.error = 'big'; return send(413); }
    const body = await request.text();
    if (body.length > PASTE_BYTES) { o.error = 'big'; return send(413); }
    const f = new URLSearchParams(body);
    o.sgg = String(f.get('sgg') || '').slice(0, 20);
    if (LEAVES[f.get('leaf')]) o.leaf = f.get('leaf');
    o.text = String(f.get('text') || '').replace(/\r\n?/g, '\n').slice(0, PASTE_MAX).trim();
  } else if (url.searchParams.get('ex') === '1') {
    // 예시: 이번 주 측정에서 AI가 많이 부른 이름 다섯 개를 줄마다 적은 글
    const [q, reg] = await Promise.all([data.question(EXAMPLE), data.region(EXAMPLE.split('--')[1])]);
    const parts = reg ? await data.sggsOf(reg) : [];
    if (q && parts.length === 1) {
      o.sgg = `${parts[0].sido}.${parts[0].i}`;
      o.text = q.items.filter((it) => it.st !== 'skip').slice(0, 5).map((it, i) => `${i + 1}. ${it.n}`).join('\n');
      o.example = { slug: EXAMPLE, text: q.text, week: q.week };
    }
  }
  if (!o.text) return send();
  const m = /^([a-z]+)\.(\d+)$/.exec(o.sgg);
  if (!m || !regIndex.sidos[m[1]] || regIndex.sidos[m[1]][Number(m[2])] === undefined) { o.error = 'where'; return send(post ? 400 : 200); }
  const sido = m[1]; const n = Number(m[2]);
  // 열쇠로 견줄 만한 줄만 고르고, 그 줄만 조각 글에서 꺼낸다. 열쇠가 없는 배포에서는 조각을 통째로 읽는다
  let keys = await data.regKeys(sido, n);
  let whole = null;
  if (!keys) { whole = await data.regShard(sido, n); if (!whole) { o.error = 'where'; return send(post ? 400 : 200); } keys = shardKeys(whole); }
  const sidoName = SIDO_NAME[sido] || '';
  const label = sggLabel(sido, keys.sgg);
  const places = placesOfKeys(keys, [sidoName, sidoName.replace(/(특별자치시|특별자치도|특별시|광역시|도)$/, '')]);
  const found = extractNames(o.text, { places });
  const ids = pickCandidates(found.names, keys).slice(0, 400);
  let rows = [];
  if (ids.length) {
    if (whole) { const want = new Set(ids); rows = whole.rows.filter((r) => want.has(r[0])); }
    else { const text = await data.regText(sido, n); rows = text ? sliceRows(text, ids) : []; }
  }
  // 전국에 둘 이상 있는 본이름: 「○○피부과」(글) ↔ 「○○의원」(등록)을 같은 곳으로 볼지 정할 때 쓴다
  const dupList = await data.small('reg/dups.json');
  let dups = null;
  if (Array.isArray(dupList)) { dups = dupSets.get(dupList); if (!dups) { dups = new Set(dupList); dupSets.set(dupList, dups); } }
  const r = checkNames(found.names, rows, keys.sgg, o.leaf, { dups, words: [label] });
  o.searched = true; o.where = `${sidoName} ${label}`.trim(); o.items = r.items; o.hosp = r.hosp; o.more = found.more;
  // 맞은 병원이 이번 주 GenRank.com 측정에서도 불렸는지
  o.mentions = await mentionsOf(data, index, r.items.filter((it) => it.st === 'one').map((it) => it.id));
  return send();
}

/** 병원 id 마다 이번 주 측정에서 불린 질문을 찾는다: {id: {n 질문 수, slug·text 가장 여러 AI가 부른 질문, k 그 질문에서 부른 AI 수, of, week}} */
async function mentionsOf(data, index, ids) {
  const out = {};
  if (!ids.length) return out;
  const [regions, ...cs] = await Promise.all([data.regions(), ...ids.map((id) => data.clinic(id))]);
  ids.forEach((id, i) => {
    const c = cs[i];
    if (!c || !c.m || !c.m.length) return;
    const top = c.m.slice().sort((a, b) => b[2].length - a[2].length)[0];
    const [lk, rs] = top[0].split('--');
    const reg = regions.find((x) => x.slug === rs);
    // w4·asked: 지난 4주(이번 주 포함) 그 질문의 답 수와 그 가운데 이 병원을 부른 수. fresh: 부른 질문마다 지난 3주 답에는 없던 곳
    const has4 = typeof top[3] === 'number' && top[4] > 0;
    out[id] = { n: c.m.length, slug: top[0], k: top[2].length, of: MODEL_IDS.length, week: (index.qs[top[0]] || [index.week])[0], text: `${reg ? reg.name : rs} ${LEAVES[lk] ? LEAVES[lk].label : lk} 추천`,
      w4: has4 ? top[3] : 0, asked: has4 ? top[4] : 0, fresh: c.m.every((m) => typeof m[3] === 'number' && m[4] > 0 && m[3] <= m[2].length) };
  });
  return out;
}

/* ───────── 지금 서 있는 건물 ───────── */

// 위치를 받지 않았을 때 보여 주는 예시 자리(선릉역 사거리). 등록 자료에 있는 공개 주소의 좌표다
const HERE_EX = { lat: 37.50498, lng: 127.04916, label: '서울 선릉역 사거리' };
const HERE_LOOKUPS = 12;   // 한 번에 자세히 읽는 「AI가 부른 병원」 수(무료 요금제의 호출 수 한도 안쪽)

/**
 * 좌표 하나에서 가장 가까운 병원 건물을 세운다. 위치는 POST 본문으로만 받고(주소창·로그에 남지 않게) 저장하지 않는다.
 * GET 이거나 위치가 없으면 예시 자리를 보여 준다.
 */
async function here(request, data, origin) {
  const post = request.method === 'POST';
  let state = 'ex'; let lat = HERE_EX.lat; let lng = HERE_EX.lng;
  if (post) {
    const f = new URLSearchParams((await request.text()).slice(0, 200));
    const a = Number(f.get('lat')); const g = Number(f.get('lng'));
    if (!f.get('lat') || !f.get('lng') || !Number.isFinite(a) || !Number.isFinite(g)) state = 'nopos';
    else if (!inKorea(a, g)) state = 'out';
    else { state = 'mine'; lat = a; lng = g; }
  }
  const [index, regIndex, sum] = await Promise.all([data.index(), data.regIndex(), data.gridSummary()]);
  const cells = await Promise.all(cellsNear(lat, lng, HERE_FAR).map(([a, g]) => data.gridCell(a, g)));
  const list = buildingsNear(cells.flat(), lat, lng);
  const { called, mentions } = await calledFloors(data, index, list);
  const o = { state, list, called, mentions, sum, origin, week: index.week, regMonth: regIndex.month, qCount: Object.keys(index.qs).length, exLabel: HERE_EX.label };
  return page(origin, '/here', {
    title: `지금 서 있는 건물의 병원 간판 | ${R.SITE}`,
    desc: '병원 건물 앞에서 위치만 허용하면 그 건물에 등록된 병·의원을 층마다 세워, 간판의 작은 글씨와 등록 전문의 수, 이번 주 AI가 부른 곳인지를 보여 줍니다.',
    image: '/og/home.png', week: index.week, regMonth: regIndex.month, notes: data.notes, noindex: post, body: R.hereBody(o),
    jsonld: crumbs(origin, [['첫 화면', '/'], ['지금 서 있는 건물', '/here']]),
  }, 200, post ? { 'cache-control': 'no-store' } : {});
}

/** 건물들의 층 가운데 지금 자료(스냅샷 + 주간 갱신분)에서 AI가 부른 곳. 앞 건물의 높은 층부터 HERE_LOOKUPS 곳은 부른 질문까지 읽는다 */
async function calledFloors(data, index, list) {
  const called = await data.calledIn(list.flatMap((b) => b.floors.map((f) => f.row[0])));
  const want = [];
  for (const b of list) for (const f of b.floors) if (called.has(f.row[0]) && want.length < HERE_LOOKUPS) want.push(f.row[0]);
  const mentions = await mentionsOf(data, index, want);
  for (const id of want) if (!mentions[id]) called.delete(id);   // 자세히 읽은 결과가 기준: 불린 질문이 없으면 부른 곳이 아니다
  return { called, mentions };
}

/**
 * 건물 한 채의 쪽(/b/{번호}). 번호는 등록 주소의 도로명 부분으로 만든 것이라(src/here.js bid) 위치를 묻지 않고 열리고, 남에게 보낼 수 있다.
 * AI가 부른 곳이 없는 건물은 열리기는 하지만 검색에는 내놓지 않는다(noindex, sitemap 에도 없음).
 */
async function building(data, id, origin) {
  const miss = () => notFound(origin, `/b/${id}`, '이 번호의 건물을 등록 자료에서 찾지 못했습니다.');
  const cells = await data.bldgCells(id);
  if (!cells) return miss();
  const [index, regIndex, sum] = await Promise.all([data.index(), data.regIndex(), data.gridSummary()]);
  const main = buildingOf((await Promise.all(cells.slice(0, 4).map(([a, g]) => data.gridCell(a, g)))).flat(), id);
  if (!main) return miss();
  const around = await Promise.all(cellsNear(main.lat, main.lng, HERE_FAR).map(([a, g]) => data.gridCell(a, g)));
  const sides = buildingsNear(around.flat(), main.lat, main.lng, { side: HERE_SIDE + 1 }).filter((b) => b.key !== main.key).slice(0, HERE_SIDE);
  const list = [main, ...sides];
  const { called, mentions } = await calledFloors(data, index, list);
  const t = R.hereTally(main, called);
  const name = `${R.hereAddr(main.key)}${main.name ? ' ' + main.name : ''}`;
  const o = { state: 'bldg', list, called, mentions, sum, origin, week: index.week, regMonth: regIndex.month, qCount: Object.keys(index.qs).length, exLabel: '' };
  return page(origin, `/b/${id}`, {
    title: `${name} 병·의원 ${main.total}곳의 간판 — 이번 주 AI가 부른 곳 ${t.ai}곳 | ${R.SITE}`,
    desc: `${name}에 등록된 병·의원 ${main.total}곳을 층 순서대로 세웠습니다. 간판의 작은 글씨 「진료과목」과 등록 전문의 수, ${weekLabel(index.week)}에 AI가 부른 층을 건강보험심사평가원 등록 자료와 GenRank.com 자료로 보여 줍니다.`,
    image: '/og/home.png', week: index.week, regMonth: regIndex.month, notes: data.notes, noindex: !t.ai, body: R.hereBody(o),
    jsonld: crumbs(origin, [['첫 화면', '/'], ['지금 서 있는 건물', '/here'], [name, `/b/${id}`]]),
  });
}

async function about(data, origin) {
  const index = await data.index();
  const st = await status(data);
  const line = `스냅샷 ${weekLabel(index.week)} · 만든 때 ${String(index.built).slice(0, 16).replace('T', ' ')} UTC · 갱신 상태: ${st.refresh}`;
  return page(origin, '/about', {
    title: `자료와 방법 — AI 답과 심평원 등록 자료를 맞대는 법 | ${R.SITE}`,
    desc: 'GenRank.com 이 모은 AI 답의 병원 이름을 건강보험심사평가원 등록 자료와 맞추는 규칙, 간판 표기 조문, 갱신 주기를 적었습니다.',
    image: '/og/home.png', week: index.week, regMonth: index.regMonth, notes: data.notes, body: R.aboutBody(index, line),
  });
}

/* ───────── API ───────── */

async function apiNear(data, url) {
  const leafKey = url.searchParams.get('leaf'); const sido = url.searchParams.get('sido');
  const lat = Number(url.searchParams.get('lat')); const lng = Number(url.searchParams.get('lng'));
  if (!LEAVES[leafKey] || !SIDO_NAME[sido]) return json({ error: '진료과나 지역 값이 맞지 않습니다.' }, 400);
  if (!(lat > 32 && lat < 39.5 && lng > 124 && lng < 132.5)) return json({ error: '위치가 우리나라 범위 밖입니다.' }, 400);
  const list = (await data.near(leafKey, sido)).map((r) => ({ id: r[0], name: r[1], addr: r[3], tel: r[4], sp: r[5], d: meters(lat, lng, r[7], r[6]) }))
    .sort((a, b) => a.d - b.d).slice(0, 8);
  return json({ word: LEAVES[leafKey].word, items: list });
}

async function apiClinics(data, url) {
  const ids = String(url.searchParams.get('ids') || '').split(',').filter((s) => /^[0-9a-f]{12}$/.test(s)).slice(0, 30);
  const index = await data.index();
  const items = [];
  for (const id of ids) {
    const c = await data.clinic(id);
    if (!c) { items.push({ id, gone: true }); continue; }
    const subj = Object.entries(c.row[10]).map(([k, v]) => `${SUBJECTS[Number(k)]} 전문의 ${v}명`);
    items.push({
      id, name: c.row[1], addr: c.row[4], tel: c.row[5], subj,
      mentions: c.m.map((m) => ({ slug: m[0], ai: m[2].length, week: (index.qs[m[0]] || [index.week])[0] })),
    });
  }
  return json({ week: index.week, items });
}

async function status(data) {
  const index = await data.index();
  const out = { week: index.week, built: index.built, regMonth: index.regMonth, questions: Object.keys(index.qs).length, clinics: index.clinics, refresh: '정적 스냅샷만 사용 중' };
  const st = data.store();
  if (st) {
    try {
      const s = await st.status();
      const state = s.state || {};
      const words = { current: '최신 주까지 받음', fetched: state.left ? `받는 중(남은 질문 ${state.left}개)` : '최신 주까지 받음', 'no-budget': `하루 한도를 남기려고 쉬는 중(남은 질문 ${state.left ?? 0}개)`, 'no-key': '서버에 API 키가 없음', waiting: '다시 시도할 때를 기다리는 중', error: `지난 시도 실패(${state.error || ''})` };
      out.refresh = words[state.state] || '아직 돌지 않음';
      out.latestWeek = s.latestWeek || null; out.refreshed = s.fresh; out.checkedAt = s.runsCheckedAt ? new Date(s.runsCheckedAt).toISOString() : null;
      // 걸음을 시작했는데 5분 넘게 끝난 기록이 없으면 서버 한도(CPU·메모리)로 끊긴 것이다
      const iso = (t) => (t ? new Date(t).toISOString() : null);
      out.lastStartedAt = iso(s.startedAt); out.lastFinishedAt = iso(state.at);
      if (s.startedAt && s.startedAt - (state.at || 0) > 0 && Date.now() - s.startedAt > 5 * 60 * 1000) out.refresh = '갱신 걸음이 끝나지 못하고 끊김(서버 한도). 스냅샷을 밖에서 다시 만들어 배포해야 함';
    } catch {
      out.refresh = '갱신 저장소에 닿지 못함';
    }
  }
  return out;
}

async function adminRefresh(request, env) {
  const auth = request.headers.get('authorization') || '';
  if (!env.ADMIN_TOKEN || auth !== 'Bearer ' + env.ADMIN_TOKEN) return json({ error: '권한 없음' }, 401);
  if (!env.STORE) return json({ error: '저장소 없음' }, 503);
  // ?reread=N: 새 주가 없어도 앞의 N문항(많아야 12)을 다시 읽어 본다. 걸린 시간(ms)을 함께 돌려준다
  const reread = Math.max(0, Math.min(12, Number(new URL(request.url).searchParams.get('reread')) || 0));
  const t0 = Date.now();
  const out = await env.STORE.get(env.STORE.idFromName('main')).tick(true, reread);
  return json({ ...out, ms: Date.now() - t0 });
}

/* sitemap 은 나눠서 낸다: /sitemap.xml 이 목록이고, 쪽 묶음(/sitemap-main.xml)과 병원 쪽 열여섯 묶음(/sitemap-h-0.xml … f.xml).
   한 번에 9천 줄을 만들지 않아 요청 하나의 계산이 가볍다. */
const HEX = '0123456789abcdef'.split('');
const XML_HEADERS = { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' };
async function sitemapIndex(data, origin) {
  const index = await data.index();
  const names = ['main', 'b', ...HEX.map((x) => 'h-' + x)];
  const body = names.map((n) => `<sitemap><loc>${origin}/sitemap-${n}.xml</loc><lastmod>${index.week}</lastmod></sitemap>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`, { headers: XML_HEADERS });
}
async function sitemapPart(data, origin, name) {
  const index = await data.index();
  const day = index.week;
  const u = (p, d) => `<url><loc>${origin}${p}</loc><lastmod>${d}</lastmod></url>`;
  const parts = [];
  if (name === 'main') {
    parts.push(u('/', day), u('/about', day), u('/find', day), u('/check', day), u('/here', day));
    for (const k of Object.keys(index.leaves)) parts.push(u(`/c/${k}`, day));
    for (const r of await data.regions()) parts.push(u(`/r/${r.slug}`, day));
    for (const [slug, v] of Object.entries(index.qs)) parts.push(u(`/q/${slug}`, v[0] || day));
  } else if (name === 'b') {
    // 건물 쪽은 AI가 부른 곳이 든 건물만 싣는다(나머지 건물 쪽은 열리지만 검색에는 내놓지 않는다)
    for (const id of await data.calledBuildings()) parts.push(u(`/b/${id}`, day));
  } else {
    const head = name.slice(2);
    for (const id of (await data.small('snap/ids.json')) || []) if (id[0] === head) parts.push(u(`/h/${id}`, day));
  }
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${parts.join('\n')}\n</urlset>\n`, { headers: XML_HEADERS });
}

function crumbs(origin, items) {
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: origin + p })) };
}
