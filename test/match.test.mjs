import test from 'node:test';
import assert from 'node:assert/strict';
import { parseName, matchName, prepareRows, norm, stem } from '../src/match.js';
import { resolveRegion, sggLabel } from '../src/subjects.js';
import { SHARDS, REG_INDEX } from './helpers.mjs';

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

test('AI 가 진료과목 낱말을 붙여 부른 이름은 표시를 남긴다', () => {
  const m = matchName('다솜피부과', gangnam);
  assert.equal(m.status, 'one'); assert.equal(m.lv, 'C'); assert.equal(m.renamed, true); assert.equal(m.id, 'aaaaaaaaaa02');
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

test('앱·사이트 이름은 병원으로 치지 않는다', () => {
  assert.equal(matchName('네이버 예약', gangnam).status, 'skip');
  assert.equal(matchName('강남언니', gangnam).status, 'skip');
});

test('이웃 시군구에서 찾을 때는 더 엄격하다', () => {
  const seocho = prepareRows(SHARDS['seoul/1']);
  assert.equal(matchName('보람피부과의원', seocho, { strict: true, needPlace: true }).id, 'aaaaaaaaaa11');
  assert.equal(matchName('보람피부과의원 사당점', seocho, { strict: true, needPlace: true }).status, 'none');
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
});
