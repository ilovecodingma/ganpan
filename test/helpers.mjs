// 시험 공용 도구: 디스크의 public/ 을 읽는 ASSETS 흉내, 지어낸 등록 자료·응답(시험용이며 실제 병원이 아니다)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/** public/ 폴더를 그대로 내주는 ASSETS 바인딩 흉내 */
export function diskAssets(extra = {}) {
  return {
    async fetch(req) {
      const u = new URL(typeof req === 'string' ? req : req.url);
      const p = decodeURIComponent(u.pathname);
      if (extra[p] !== undefined) return new Response(JSON.stringify(extra[p]), { status: 200 });
      const file = path.join(ROOT, 'public', p);
      if (!file.startsWith(path.join(ROOT, 'public')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return new Response('없음', { status: 404 });
      return new Response(fs.readFileSync(file), { status: 200 });
    },
  };
}
/** 메모리에 든 파일만 내주는 ASSETS 흉내: {'/data/…json': 값} */
export function memAssets(files) {
  return {
    async fetch(req) {
      const u = new URL(typeof req === 'string' ? req : req.url);
      const v = files[decodeURIComponent(u.pathname)];
      return v === undefined ? new Response('없음', { status: 404 }) : new Response(JSON.stringify(v), { status: 200 });
    },
  };
}

// 등록 자료 한 줄: [id, 이름, 종별, 읍면동, 주소, 전화, 개설, 의사, 일반의, 전문의, {과목 번호: 전문의 수}, x, y, 난임 표시, 전문병원]
export function row(id, name, o = {}) {
  return [id, name, o.kind || '의원', o.emd || '가상동', o.addr || '시험시 시험구 가상로 1', o.tel || '02-000-0000', o.opened || '2015-03',
    o.doctors ?? 2, o.gp ?? 0, o.sp ?? 2, o.subj || {}, o.x ?? 127.03, o.y ?? 37.5, o.fl || '', o.spec || []];
}
export const REG_INDEX = { month: '2026-09', sidos: { seoul: ['강남구', '서초구'], busan: ['부산진구', '부산해운대구'], gyeonggi: ['수원권선구', '수원영통구', '성남분당구', '평택시'] } };
export const SHARDS = {
  'seoul/0': { sido: 'seoul', sgg: '강남구', rows: [
    row('aaaaaaaaaa01', '가람피부과의원', { subj: { 0: 2 }, emd: '역삼동' }),
    row('aaaaaaaaaa02', '다솜의원', { subj: { 0: 0 }, gp: 3, sp: 0, doctors: 3, emd: '논현동' }),
    row('aaaaaaaaaa03', '다솜성형외과의원', { subj: { 1: 1 } }),
    row('aaaaaaaaaa04', '금촌치과의원', { kind: '치과의원' }),
    row('aaaaaaaaaa05', '미금나래의원', { subj: { 0: 0 }, emd: '미금동' }),
    row('aaaaaaaaaa06', '한빛대학교병원', { kind: '종합병원', subj: { 0: 9 }, doctors: 300, sp: 250 }),
    row('aaaaaaaaaa07', '더나인(The Nine)피부과의원', { subj: { 0: 1 } }),
  ] },
  'seoul/1': { sido: 'seoul', sgg: '서초구', rows: [row('aaaaaaaaaa11', '보람피부과의원', { subj: { 0: 3 }, emd: '서초동' })] },
  'busan/0': { sido: 'busan', sgg: '부산진구', rows: [row('bbbbbbbbbb01', '라온의원', { subj: { 0: 0 }, emd: '부전동' }), row('bbbbbbbbbb03', '새봄의원', { subj: { 0: 0 }, emd: '부전동' })] },
  'busan/1': { sido: 'busan', sgg: '부산해운대구', rows: [row('bbbbbbbbbb02', '라온의원', { subj: { 0: 1 }, emd: '우동' })] },
};
// 예시 자리(37.50498, 127.04916) 앞의 「시험로 10」 한 채(네 곳)와 약 110m 떨어진 「시험로 20」 한 채(한 곳), 그리고 2km 밖의 한 곳
export const HERE_AT = { lat: 37.50498, lng: 127.04916 };
export const HERE_ROWS = [
  row('aaaaaaaaaa01', '가람피부과의원', { subj: { 0: 2 }, addr: '서울특별시 강남구 시험로 10, 5층 501호 (역삼동, 가람빌딩)', x: 127.04916, y: 37.50498 }),
  row('aaaaaaaaaa02', '다솜의원', { subj: { 0: 0, 1: 0 }, gp: 3, sp: 0, doctors: 3, addr: '서울특별시 강남구 시험로 10, 3층 (역삼동, 가람빌딩)', x: 127.04917, y: 37.50499 }),
  row('cccccccccc01', '시험내과의원', { subj: {}, sp: 1, doctors: 1, addr: '서울특별시 강남구 시험로 10, 201~203호 (역삼동, 가람빌딩)', x: 127.04916, y: 37.50498 }),
  row('cccccccccc02', '시험치과의원', { kind: '치과의원', subj: {}, sp: 0, gp: 2, doctors: 2, addr: '서울특별시 강남구 시험로 10, (역삼동)', x: 127.04916, y: 37.50498 }),
  row('cccccccccc03', '옆건물정형외과의원', { subj: { 2: 1 }, sp: 1, doctors: 1, addr: '서울특별시 강남구 시험로 20, 2층 (역삼동)', x: 127.04916, y: 37.50598 }),
  row('cccccccccc04', '먼곳의원', { subj: { 0: 0 }, sp: 0, gp: 1, doctors: 1, addr: '서울특별시 강남구 먼길 1, 1층 (개포동)', x: 127.07, y: 37.49 }),
];
export async function loadShard(sido, i) { return SHARDS[`${sido}/${i}`] || { sido, sgg: REG_INDEX.sidos[sido][i], rows: [] }; }

export const REGIONS = [
  { id: 'r-seoul', slug: 'seoul', level: 'sido', parent_id: null, name_ko: '서울특별시', aliases: ['서울'] },
  { id: 'r-gangnam', slug: 'seoul-gangnam', level: 'sigungu', parent_id: 'r-seoul', name_ko: '강남구', aliases: ['강남', '역삼'] },
  { id: 'r-busan', slug: 'busan', level: 'sido', parent_id: null, name_ko: '부산광역시', aliases: ['부산'] },
  { id: 'r-seomyeon', slug: 'busan-seomyeon', level: 'sigungu', parent_id: 'r-busan', name_ko: '부산진구', aliases: ['서면'] },
  { id: 'r-haeundae', slug: 'busan-haeundae', level: 'sigungu', parent_id: 'r-busan', name_ko: '해운대구', aliases: ['해운대', '센텀'] },
];
const MODELS = ['openai/gpt-6-luna', 'anthropic/claude-haiku-5.5', 'google/gemini-3.5-flash-lite', 'serpapi/google-ai-overview', 'serpapi/naver-ai-overview', 'serpapi/naver-ai-mode'];
/** /questions/results 의 results[] 한 칸 흉내. answers: {모델 번호: [이름…]}, past: {이름: [모델 번호별 지난 3주에 부른 수…]} 를 주면 cells_4w 도 만든다 */
export function result(slug, regionId, week, answers, text = '시험 질문', past = null) {
  const cells = [];
  if (past) {
    const names = new Set(Object.keys(past));
    for (const list of Object.values(answers)) for (const n of list) names.add(n);
    for (const n of names) MODELS.forEach((m, i) => cells.push({
      entity_id: 'e-' + n, model_id: m, trials: 4, mentions: ((past[n] || [])[i] || 0) + ((answers[i] || []).includes(n) ? 1 : 0), mean_rank: null, cited: null,
    }));
    // 패널에 없는 AI의 칸은 세지 않아야 한다
    cells.push({ entity_id: 'e-패널밖이름', model_id: 'serpapi/bing-copilot', trials: 1, mentions: 1, mean_rank: 1, cited: null });
  }
  return {
    ...(past ? { cells_4w: { from_week: '2026-11-29', to_week: week, cells } } : {}),
    question: { slug, text, region_id: regionId, status: 'active' }, week_start: week,
    models: MODELS.map((m) => ({ model_id: m })),
    responses: MODELS.map((m, i) => ({
      model_id: m, status: answers[i] ? 'ok' : 'empty', measured_at: week + 'T03:00:00Z', week_start: week,
      response_text: (answers[i] || []).map((n) => `- ${n}: 전문의 진료`).join('\n'),
      entities: (answers[i] || []).map((n, k) => ({ id: 'e-' + n, slug: n + '-x', name: n, rank: k + 1 })),
    })),
  };
}

/** 지어낸 등록 자료와 응답으로 작은 사이트 한 벌을 메모리에 만든다(실제 스냅샷 없이 쪽을 그려 보는 시험용) */
export async function miniAssets() {
  const { assemble } = await import('../src/snapshot.js');
  const D = 'services-health-dermatology'; const P = 'services-health-plastic-surgery'; const W = '2026-12-20';
  const leaves = [{ key: D, published: true }, { key: P, published: true }];
  const regions = REGIONS.map((r) => ({ ...r, leaves: r.level === 'sigungu' || r.slug === 'busan' ? leaves : [] }));
  const results = new Map([
    [`${D}--seoul-gangnam`, result(`${D}--seoul-gangnam`, 'r-gangnam', W, { 0: ['가람피부과의원', '다솜피부과'], 5: ['다솜의원', '어디에도없는의원', '대한피부과학회'] }, '강남 피부과 추천해 줘',
      // 지난 3주: 가람피부과의원은 두 AI가 2번·3번, 다솜피부과는 한 번, 지금은 안 나오는 「지난주의원」이 4번·4번·4번(답의 절반)
      { 가람피부과의원: [2, 3], 다솜피부과: [1], 지난주의원: [3, 3, 3, 3] })],
    [`${D}--busan-seomyeon`, result(`${D}--busan-seomyeon`, 'r-seomyeon', W, { 1: ['새봄의원'] }, '서면 피부과 추천해 줘', {})],
    [`${D}--busan`, result(`${D}--busan`, 'r-busan', W, { 2: ['라온의원'] }, '부산 피부과 추천해 줘')],
    [`${P}--seoul-gangnam`, result(`${P}--seoul-gangnam`, 'r-gangnam', W, {}, '강남 성형외과 추천해 줘')],
  ]);
  const { files, index } = await assemble({ results, regions, regIndex: REG_INDEX, loadShard, now: new Date('2026-12-23T00:00:00Z') });
  const mem = { '/data/reg/index.json': REG_INDEX };
  for (const [k, v] of Object.entries(files)) mem['/data/snap/' + k] = v;
  const near = {};
  const { shardKeys } = await import('../src/paste.js');
  for (const [k, shard] of Object.entries(SHARDS)) {
    mem[`/data/reg/${k}.json`] = shard;
    mem[`/data/reg/${k}.k.json`] = shardKeys(shard);
    shard.rows.forEach((r, n) => {
      for (const [subj, sp] of Object.entries(r[10])) if (sp > 0) (near[`${subj}/${shard.sido}`] || (near[`${subj}/${shard.sido}`] = [])).push([r[0], r[1], shard.sgg, r[4], r[5], sp, r[11] + n * 0.01, r[12]]);
    });
  }
  for (const [k, v] of Object.entries(near)) mem[`/data/near/${k}.json`] = v;
  // 「지금 서 있는 건물」: 예시 자리 둘레의 지어낸 건물 두 채를 격자 칸에 넣는다(가람피부과의원·다솜의원은 위 질문에서 AI가 부른 곳)
  const { cellOf, buildingIndex } = await import('../src/here.js');
  for (const r of HERE_ROWS) {
    const [a, g] = cellOf(r[12], r[11]);
    (mem[`/data/grid/${a}/${g}.json`] || (mem[`/data/grid/${a}/${g}.json`] = [])).push(r);
  }
  // 건물 번호표(scripts/grid.mjs 가 만드는 것과 같은 모양)
  const bi = buildingIndex(HERE_ROWS, new Set(files['ids.json']));
  for (const [k, v] of Object.entries(bi.shards)) mem[`/data/grid/b/${k}.json`] = v;
  mem['/data/grid/called-b.json'] = bi.called;
  return { assets: memAssets(mem), index, files, mem };
}
