// 받은 답 확인: 붙여 넣은 글에서 병원 이름을 뽑는 규칙과, 조각을 통째로 풀지 않고 후보 줄만 고르는 길이
// 통째로 견준 결과와 같은지 본다. 여기 나오는 병원 이름은 시험용으로 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { extractNames, shardKeys, placesOfKeys, pickCandidates, sliceRows, checkNames, brandOf, NAMES_MAX } from '../src/paste.js';
import { SHARDS, row } from './helpers.mjs';

const D = 'services-health-dermatology';
const shard = SHARDS['seoul/0'];
const keys = shardKeys(shard);
const places = placesOfKeys(keys, ['서울특별시', '서울']);
const names = (text, opt = { places }) => extractNames(text, opt).names.map((n) => (n.weak ? '?' : '') + n.name);

test('목록·굵은 글씨·조사가 붙은 줄에서 병원 이름을 뽑는다', () => {
  assert.deepEqual(names('1. **가람피부과의원** – 역삼역 근처\n2. 다솜피부과는 논현동에 있습니다.\n- 한빛대학교병원과 금촌치과의원을 추천합니다'),
    ['가람피부과의원', '다솜피부과', '한빛대학교병원', '금촌치과의원']);
  assert.deepEqual(names('가람피부과의원, 가람피부과의원이 좋습니다. 가람 피부과 의원'), ['가람피부과의원']);          // 같은 이름은 한 번만
  assert.equal(brandOf('가람피부과의원'), '가람'); assert.equal(brandOf('피부과의원'), '');
});

test('이름이 아닌 말은 뽑지 않는다: 지역+과목, 꾸미는 말, 흔한 낱말, 병원 안의 진료과', () => {
  assert.deepEqual(names('강남 피부과를 추천해 드릴게요. 역삼 피부과도 많습니다.'), []);
  assert.deepEqual(names('유명한 피부과, 동네 의원, 대학병원, 종합병원, 전문병원, 동물병원, 여성병원'), []);
  assert.deepEqual(names('한빛대학교병원 피부과 교수 출신'), ['한빛대학교병원']);
  assert.deepEqual(names('불안과 우울, 국회의원, 피부과 전문의, 결과'), []);
  assert.deepEqual(names('This clinic is good. ABC Dermatology'), []);
});

test('띄어 적은 이름과 지역 낱말만 앞에 붙은 이름은 약한 후보로 두고, 지점 낱말은 이름에 붙인다', () => {
  assert.deepEqual(names('플러스 안과 의원: 라식\n아름다운 피부과'), ['?플러스안과의원', '?아름다운피부과']);
  assert.deepEqual(names('강남피부과도 있습니다'), ['?강남피부과']);
  assert.deepEqual(names('가람의원 강남점, 다솜피부과(역삼점), 나래의원 장점: 친절'), ['가람의원 강남점', '다솜피부과 역삼점', '나래의원']);
  assert.deepEqual(names('가람피부과 의원'), ['가람피부과의원']);
});

test('읽는 이름 수에는 끝이 있고, 넘치면 넘쳤다고 알린다', () => {
  const many = Array.from({ length: NAMES_MAX + 3 }, (_, i) => `${i + 1}. 가나${'다라마바사아자차카타파하거너더'[i]}의원`).join('\n');
  const r = extractNames(many);
  assert.equal(r.names.length, NAMES_MAX); assert.equal(r.more, true);
  assert.equal(extractNames('가람의원').more, false);
});

test('열쇠로 고른 후보 줄만 견줘도 조각 전체를 견준 것과 결과가 같다', () => {
  const dups = new Set();
  for (const text of ['가람피부과의원\n다솜의원\n다솜성형외과\n미금나래피부과\n더나인피부과\n한빛대병원\n금촌치과\n어디에도없는의원', '가람의원\n나래의원 미금점\n다솜피부과 논현점', '보람피부과의원']) {
    const found = extractNames(text, { places }).names;
    const ids = pickCandidates(found, keys);
    const some = checkNames(found, shard.rows.filter((r) => ids.includes(r[0])), shard.sgg, D, { dups });
    const all = checkNames(found, shard.rows, shard.sgg, D, { dups });
    assert.deepEqual(some, all, text);
    assert.ok(ids.length < shard.rows.length || found.length > 3, '후보는 전체보다 적다');
  }
});

test('조각 파일의 글에서 고른 줄만 꺼낸다(촘촘한 JSON 과 쉼표 뒤를 띈 JSON 모두)', () => {
  const odd = { sido: 'seoul', sgg: '강남구', rows: [...shard.rows, row('aaaaaaaaaa99', '괄호[와] "따옴표" \\ 의원', { addr: '시험시 [가]동 {1}' })] };
  const ids = ['aaaaaaaaaa02', 'aaaaaaaaaa07', 'aaaaaaaaaa99'];
  const want = odd.rows.filter((r) => ids.includes(r[0]));
  assert.deepEqual(sliceRows(JSON.stringify(odd), ids), want);
  assert.deepEqual(sliceRows(JSON.stringify(odd).replace(/","/g, '", "'), ids), want);
  assert.deepEqual(sliceRows(JSON.stringify(odd), ['aaaaaaaaaa99', 'aaaaaaaaaa02', 'zzzzzzzzzzzz']).map((r) => r[0]), ['aaaaaaaaaa99', 'aaaaaaaaaa02']);   // 순서가 달라도, 없는 id 가 있어도
});

test('맞춘 결과: 등록 이름과 다르게 부른 이름, 주소와 이어지지 않는 지점 낱말, 여럿이라 못 정한 이름', () => {
  const run = (text, opt = { dups: new Set() }) => checkNames(extractNames(text, { places }).names, shard.rows, shard.sgg, D, opt);
  const a = run('미금나래피부과');
  assert.equal(a.items[0].st, 'one'); assert.equal(a.items[0].id, 'aaaaaaaaaa05'); assert.equal(a.items[0].rn, 1);
  assert.equal(run('미금나래피부과', { dups: null }).items[0].st, 'none');           // 전국 이름 목록을 못 읽으면 과목만 다른 이름은 맞추지 않는다
  const b = run('가람피부과의원 부산점');
  assert.equal(b.items[0].st, 'one'); assert.equal(b.items[0].br, '부산점');        // 주소(역삼동)와 이어지지 않는 지점 낱말
  assert.equal(run('가람피부과의원 역삼점').items[0].br, undefined);
  assert.deepEqual(run('강남 피부과, 아름다운 피부과').items, []);                    // 약한 후보는 등록 자료와 맞지 않으면 세지 않는다
  assert.equal(run('어디에도없는의원').items[0].st, 'none'); assert.equal(run('어디에도없는의원').items[0].q, '어디에도없는');
});
