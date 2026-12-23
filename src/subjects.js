// 이 작품이 다루는 GenRank.com 카테고리(지역 질문이 있는 진료과)와 심평원 진료과목의 짝.
// SUBJECTS 의 순서는 scripts/build_registry.py 의 SUBJECTS 와 같아야 한다(등록 자료 행의 과목 번호).
export const SUBJECTS = ['피부과', '성형외과', '정형외과', '안과', '이비인후과', '비뇨의학과', '산부인과', '소아청소년과', '정신건강의학과'];

/** @type {Record<string, {label: string, subj: number[], word: string, fert?: boolean}>} */
export const LEAVES = {
  'services-health-dermatology': { label: '피부과', subj: [0], word: '피부과' },
  'services-health-plastic-surgery': { label: '성형외과', subj: [1], word: '성형외과' },
  'services-health-hair-transplant': { label: '탈모·모발이식', subj: [0, 1], word: '피부과·성형외과' },
  'services-health-orthopedics': { label: '정형외과', subj: [2], word: '정형외과' },
  'services-health-ophthalmology': { label: '안과', subj: [3], word: '안과' },
  'services-health-ent': { label: '이비인후과', subj: [4], word: '이비인후과' },
  'services-health-urology': { label: '비뇨의학과', subj: [5], word: '비뇨의학과' },
  'services-health-obgyn': { label: '산부인과', subj: [6], word: '산부인과' },
  'services-health-pediatrics': { label: '소아과', subj: [7], word: '소아청소년과' },
  'services-health-mental': { label: '정신건강의학과', subj: [8], word: '정신건강의학과' },
  'services-health-fertility': { label: '난임', subj: [6], word: '산부인과', fert: true },
};
export const LEAF_KEYS = Object.keys(LEAVES);

// GenRank.com 이 측정하는 AI 서비스 여섯 곳(2026-12-20 주). 화면에는 짧은 이름으로 적는다.
export const MODELS = {
  'openai/gpt-6-luna': 'ChatGPT',
  'anthropic/claude-haiku-5.5': 'Claude',
  'google/gemini-3.5-flash-lite': 'Gemini',
  'serpapi/google-ai-overview': '구글 AI 개요',
  'serpapi/naver-ai-overview': '네이버 AI 브리핑',
  'serpapi/naver-ai-mode': '네이버 AI탭',
};
export const MODEL_IDS = Object.keys(MODELS);
export function modelName(id) {
  return MODELS[id] || String(id).split('/').pop();
}

export const SIDO_NAME = {
  seoul: '서울', busan: '부산', daegu: '대구', incheon: '인천', gwangju: '광주', daejeon: '대전', ulsan: '울산', sejong: '세종',
  gyeonggi: '경기', gangwon: '강원', chungbuk: '충북', chungnam: '충남', jeonbuk: '전북', jeonnam: '전남', gyeongbuk: '경북', gyeongnam: '경남', jeju: '제주',
};
export const SIDO_ORDER = Object.keys(SIDO_NAME);
/** 서울부터 제주까지 행정 순서로 */
export function bySido(a, b) {
  return SIDO_ORDER.indexOf(a) - SIDO_ORDER.indexOf(b);
}
const METRO = new Set(['busan', 'daegu', 'incheon', 'gwangju', 'daejeon', 'ulsan']);

/**
 * GenRank.com 지역 하나가 심평원 자료의 어느 시군구 조각들에 해당하는지 찾는다.
 * @param {{slug: string, level: string, name_ko: string}} region
 * @param {string|null} parentSlug 시군구 지역이면 그 시도의 slug
 * @param {{sidos: Record<string, string[]>}} regIndex public/data/reg/index.json
 * @returns {{sido: string, i: number, sgg: string}[]}
 */
export function resolveRegion(region, parentSlug, regIndex) {
  const sido = region.level === 'sido' ? region.slug : parentSlug;
  const list = (regIndex.sidos && regIndex.sidos[sido]) || [];
  const all = list.map((sgg, i) => ({ sido, i, sgg }));
  if (region.level === 'sido') return all;
  const name = String(region.name_ko || '').trim();
  const parts = name.split(/\s+/);
  let want;
  if (parts.length === 2) want = (s) => s === parts[0].replace(/시$/, '') + parts[1];
  else if (METRO.has(sido)) want = (s) => s === SIDO_NAME[sido] + name || s === name;
  else if (sido === 'sejong') want = () => true;
  else if (sido === 'seoul') want = (s) => s === name;
  else {
    const stem = name.replace(/시$/, '');
    want = (s) => s === name || (s.startsWith(stem) && s.length > stem.length && /구$/.test(s));
  }
  return all.filter((a) => want(a.sgg));
}

/** 화면에 적는 시군구 이름: 「부산해운대구」→「해운대구」, 「성남분당구」→「성남 분당구」 */
export function sggLabel(sido, sgg) {
  const m = SIDO_NAME[sido];
  if (METRO.has(sido) && sgg.startsWith(m) && sgg !== m + '진구' ) return sgg.slice(m.length);
  if (METRO.has(sido) && sgg === '부산진구') return '부산진구';
  // 도에 있는 「구」는 모두 두 글자 시 이름 뒤에 붙는다: 수원·성남·고양·용인·부천·안산·안양·화성·청주·천안·전주·포항·창원
  const g = /^(.{2})(.{1,5}구)$/.exec(sgg);
  if (g && !METRO.has(sido) && sido !== 'seoul' && !/시$/.test(sgg) && !/군$/.test(sgg)) return g[1] + ' ' + g[2];
  return sgg;
}
