import test from 'node:test';
import assert from 'node:assert/strict';
import { parseName, matchName, prepareRows, norm, stem } from '../src/match.js';
import { resolveRegion, sggLabel } from '../src/subjects.js';
import { SHARDS, REG_INDEX, row } from './helpers.mjs';

const gangnam = prepareRows(SHARDS['seoul/0']);
const busan = [...prepareRows(SHARDS['busan/0']), ...prepareRows(SHARDS['busan/1'])];
const name = (id) => [...gangnam, ...busan].find((c) => c.id === id).row[1];

test('이름을 앞말·본이름·뒷말로 나눈다', () => {
  const p = parseName('나래의원 미금점');
  assert.equal(p.main, '나래의원'); assert.equal(p.kind, '의원'); assert.deepEqual(p.hints, ['미금']);
  assert.equal(parseName('가람피부과').subj, '피부과');
  assert.equal(parseName('데이뷰의원광주상무점').main, '데이뷰의원');
  assert.equal(parseName('더나인(The Nine)피부과의원').main, '더나인피부과의원');
  assert.equal(stem(parseName('가람피부과의원')), '가람');
  assert.equal(parseName('네이버 예약').clinic, false);
  assert.equal(norm('한빛대병원'), '한빛대학교병원');
});

test('같은 이름, 「의원」을 뺀 이름은 하나로 맞춘다', () => {
  assert.equal(matchName('가람피부과의원', gangnam).id, 'aaaaaaaaaa01');
  const m = matchName('가람피부과', gangnam);
  assert.equal(m.status, 'one'); assert.equal(m.lv, 'A'); assert.equal(name(m.id), '가람피부과의원');
  assert.equal(matchName('한빛대병원 피부과', gangnam).id, 'aaaaaaaaaa06');
});

test('지점 낱말이 앞뒤로 붙은 이름은 그 낱말이 맞을 때만 받아들인다', () => {
  const m = matchName('나래의원 미금점', gangnam);
  assert.equal(m.status, 'one'); assert.equal(m.lv, 'B'); assert.equal(m.id, 'aaaaaaaaaa05');
  assert.equal(matchName('나래의원 판교점', gangnam).status, 'none');
});

test('AI 가 진료과목 낱말을 붙여 부른 이름은 한 기관으로 정하지 않는다', () => {
  // 「다솜피부과」라 불린 곳이 등록 이름 「다솜의원」과 같은 곳이라는 근거는 이름뿐이다
  assert.equal(matchName('다솜피부과', gangnam).status, 'none');
  assert.equal(matchName('다솜피부과의원', gangnam).status, 'none');
  assert.equal(matchName('다솜의원', gangnam).id, 'aaaaaaaaaa02');
});

test('AI 이름에만 붙은 지역 낱말은 그 기관 자신의 주소와 맞아야 한다', () => {
  // 질문 지역의 별칭(「역삼」)만으로는 받지 않는다: 등록 기관은 논현동에 있다
  assert.equal(matchName('역삼다솜의원', gangnam, { words: ['강남구', '강남', '역삼'] }).status, 'none');
  assert.equal(matchName('신촌다솜의원 나만의닥터', gangnam, { words: ['강남구', '신촌'] }).status, 'none');
  // 자기 읍면동·시군구 이름이면 받는다
  const m = matchName('논현다솜의원', gangnam, { words: ['강남구', '강남'] });
  assert.equal(m.status, 'one'); assert.equal(m.lv, 'B'); assert.equal(m.id, 'aaaaaaaaaa02');
  assert.equal(matchName('강남다솜의원', gangnam).id, 'aaaaaaaaaa02');
  assert.equal(matchName('강남역다솜의원', gangnam).id, 'aaaaaaaaaa02');
  // 등록 이름에 지역 낱말이 붙은 쪽은 그대로 받는다
  assert.equal(matchName('나래의원', gangnam).id, 'aaaaaaaaaa05');
});

test('진료과목이 다른 병원, 치과와는 맞추지 않는다', () => {
  assert.equal(matchName('다솜안과', gangnam.filter((c) => c.id !== 'aaaaaaaaaa02')).status, 'none');
  assert.equal(matchName('금촌피부과', gangnam).status, 'none');
});

test('같은 이름이 여럿이면 근거가 있을 때만 고른다', () => {
  assert.equal(matchName('라온의원', busan).status, 'many');
  const places = [{ words: ['서면'], sggs: ['부산진구'] }, { words: ['해운대', '센텀'], sggs: ['부산해운대구'] }];
  assert.equal(matchName('라온의원 서면점', busan, { places }).id, 'bbbbbbbbbb01');
  assert.equal(matchName('라온의원 센텀', busan, { places }).id, 'bbbbbbbbbb02');
  assert.equal(matchName('라온의원', busan, { context: '라온의원은 해운대구 우동에 있습니다' }).id, 'bbbbbbbbbb02');
});

test('과목 낱말이 떨어져 적힌 이름, 상표만 적힌 이름', () => {
  const c = prepareRows({ sido: 'busan', sgg: '부산사하구', rows: [row('dddddddddd01', '시원한의원', { kind: '한의원', emd: '당리동' }), row('dddddddddd02', '시원한이비인후과의원', { subj: { 4: 1 }, emd: '당리동' })] });
  // 「시원한 이비인후과」는 한의원 「시원한의원」이 아니라 「시원한이비인후과의원」이다
  assert.equal(matchName('시원한 이비인후과', c).id, 'dddddddddd02');
  assert.equal(matchName('시원한 이비인후과', c.slice(0, 1)).status, 'none');
  // 띄어 적은 이름은 붙여 적은 이름과 같다(양쪽 모두)
  const d = prepareRows({ sido: 'gg', sgg: '화성동탄구', rows: [row('eeeeeeeeee01', '서울 선 정신건강의학과 의원', { subj: { 8: 1 } }), row('eeeeeeeeee02', '플러스 안과 의원', { subj: { 3: 1 } }), row('eeeeeeeeee03', '깨끗한의원')] });
  assert.equal(matchName('서울선정신건강의학과의원', d).id, 'eeeeeeeeee01');
  assert.equal(matchName('플러스안과', d).id, 'eeeeeeeeee02');
  assert.equal(matchName('플러스 안과 의원', d).id, 'eeeeeeeeee02');
  assert.equal(matchName('깨끗한 의원', d).id, 'eeeeeeeeee03');
  // 종류 낱말 뒤에 붙은 과목 낱말은 이름이 아니다
  assert.equal(parseName('부산대학교병원 피부과').main, '부산대학교병원');
  assert.equal(parseName('부산대학교병원 피부과').tail, '');
});

test('AI 가 과목 낱말을 붙여 부른 의원은 좁은 조건에서만 맞춘다', () => {
  const c = prepareRows({ sido: 'seoul', sgg: '강서구', rows: [row('ffffffffff01', '차앤유의원', { emd: '등촌동' }), row('ffffffffff02', '삼성의원', { emd: '화곡동' }), row('ffffffffff03', '등촌우리들의원', { emd: '등촌동' })] });
  const none = new Set();
  const m = matchName('차앤유 피부과', c, { dups: none });
  assert.equal(m.id, 'ffffffffff01'); assert.equal(m.lv, 'C'); assert.equal(m.renamed, true);
  assert.equal(matchName('차앤유피부과의원', c, { dups: none }).id, 'ffffffffff01');
  // 전국에 같은 등록 이름이 여럿이면 맞추지 않는다
  assert.equal(matchName('차앤유 피부과', c, { dups: new Set(['차앤유의원']) }).status, 'none');
  // 중복 목록이 없으면 맞추지 않는다
  assert.equal(matchName('차앤유 피부과', c).status, 'none');
  // 고유명칭이 두 글자 이하이거나 서로 다르면 맞추지 않는다
  assert.equal(matchName('삼성산부인과', c, { dups: none }).status, 'none');
  assert.equal(matchName('우리들안과의원', c, { dups: none }).status, 'none');
  // 이웃 시군구나 시도 전체에서는 이 규칙을 쓰지 않는다
  assert.equal(matchName('차앤유 피부과', c, { dups: none, needPlace: true, strict: true }).status, 'none');
  assert.equal(matchName('차앤유 피부과', c, { dups: none, strict: true }).status, 'none');
});

test('앱·사이트 이름은 병원으로 치지 않는다', () => {
  assert.equal(matchName('네이버 예약', gangnam).status, 'skip');
  assert.equal(matchName('강남언니', gangnam).status, 'skip');
});

test('이웃 시군구에서 찾을 때는 더 엄격하다', () => {
  const seocho = prepareRows(SHARDS['seoul/1']);
  const none = new Set();
  assert.equal(matchName('보람피부과의원', seocho, { strict: true, needPlace: true, dups: none }).id, 'aaaaaaaaaa11');
  assert.equal(matchName('보람피부과의원 사당점', seocho, { strict: true, needPlace: true, dups: none }).status, 'none');
  // 동네 낱말이 그곳 주소와 맞으면 받는다
  assert.equal(matchName('보람피부과의원 서초점', seocho, { strict: true, needPlace: true, dups: new Set(['보람피부과의원']) }).id, 'aaaaaaaaaa11');
  // 전국에 같은 이름이 또 있으면, 동네 근거 없이는 받지 않는다(흔한 이름을 먼 곳의 같은 이름과 맞추지 않는다)
  assert.equal(matchName('보람피부과의원', seocho, { strict: true, needPlace: true, dups: new Set(['보람피부과의원']) }).status, 'none');
  // 같은 이름 묶음을 못 읽었으면 받지 않는다
  assert.equal(matchName('보람피부과의원', seocho, { strict: true, needPlace: true }).status, 'none');
  // 지역 별칭으로만 맞는 동네 낱말은 근거로 치지 않는다(「방배벌」을 「방배」로 읽지 않는다)
  const places = [{ words: ['서초', '방배'], sggs: ['서초구'] }];
  assert.equal(matchName('보람피부과의원 방배벌', seocho, { strict: true, needPlace: true, places, dups: new Set(['보람피부과의원']) }).status, 'none');
  assert.equal(matchName('보람피부과의원 방배벌', seocho, { strict: true, needPlace: true, places, dups: none }).id, 'aaaaaaaaaa11');
  // 별칭과 글자가 모두 같으면 근거로 친다
  assert.equal(matchName('보람피부과의원 방배역점', seocho, { strict: true, needPlace: true, places, dups: new Set(['보람피부과의원']) }).id, 'aaaaaaaaaa11');
});

test('고유명칭이 없는 이름은 글자가 모두 같을 때만 맞춘다', () => {
  const c = prepareRows({ sido: 'seoul', sgg: '강남구', rows: [row('cccccccccc01', '역삼9 정형외과의원', { emd: '역삼동' })] });
  assert.equal(matchName('강남역정형외과의원', c).status, 'none');
  assert.equal(matchName('정형외과의원', c).status, 'none');
  assert.equal(matchName('역삼9 정형외과의원', c).id, 'cccccccccc01');
});

test('GenRank.com 지역을 심평원 시군구 조각으로 푼다', () => {
  const r = (slug, level, name, parent) => resolveRegion({ slug, level, name_ko: name }, parent, REG_INDEX).map((x) => x.sgg);
  assert.deepEqual(r('seoul-gangnam', 'sigungu', '강남구', 'seoul'), ['강남구']);
  assert.deepEqual(r('busan-seomyeon', 'sigungu', '부산진구', 'busan'), ['부산진구']);
  assert.deepEqual(r('busan-haeundae', 'sigungu', '해운대구', 'busan'), ['부산해운대구']);
  assert.deepEqual(r('gg-suwon', 'sigungu', '수원시', 'gyeonggi'), ['수원권선구', '수원영통구']);
  assert.deepEqual(r('gg-bundang', 'sigungu', '성남시 분당구', 'gyeonggi'), ['성남분당구']);
  assert.deepEqual(r('gg-pyeongtaek', 'sigungu', '평택시', 'gyeonggi'), ['평택시']);
  assert.equal(r('busan', 'sido', '부산광역시', null).length, 2);
  assert.equal(sggLabel('busan', '부산해운대구'), '해운대구');
  assert.equal(sggLabel('busan', '부산진구'), '부산진구');
  assert.equal(sggLabel('gyeonggi', '성남분당구'), '성남 분당구'); assert.equal(sggLabel('gyeonggi', '고양일산서구'), '고양 일산서구');
  assert.equal(sggLabel('gyeongnam', '창원마산합포구'), '창원 마산합포구'); assert.equal(sggLabel('gyeongbuk', '포항남구'), '포항 남구');
  assert.equal(sggLabel('gyeonggi', '평택시'), '평택시'); assert.equal(sggLabel('seoul', '강남구'), '강남구'); assert.equal(sggLabel('gyeonggi', '양평군'), '양평군');
});
