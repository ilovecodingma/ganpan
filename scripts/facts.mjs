// 스냅샷에서 센 숫자를 docs/facts.md 로 적는다(README 와 화면의 숫자는 여기서 나온다): node scripts/facts.mjs
import fs from 'node:fs';
import path from 'node:path';
import { DATA, ROOT } from './lib.mjs';
import { LEAVES, MODEL_IDS, modelName, resolveRegion } from '../src/subjects.js';

const index = JSON.parse(fs.readFileSync(path.join(DATA, 'snap', 'index.json'), 'utf8'));
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
const n = (v) => Number(v).toLocaleString('ko-KR');
const L = [];
L.push('# 이번 스냅샷에서 센 것', '', `GenRank.com ${index.week} 주 측정 · 심평원 등록 자료 ${index.regMonth} · 질문 ${Object.keys(index.qs).length}개 · 맞춘 병원 ${n(index.clinics)}곳(중복 없이)`, '',
  '`node scripts/facts.mjs` 가 `public/data/snap/index.json` 에서 만든 표다. 「맞음」은 AI가 부른 이름이 등록 자료의 한 기관으로 정해진 경우, 「여럿」「못 찾음」은 집계에서 뺀 이름이다.', '',
  '## 진료과별', '', '| 진료과 | 지역 질문 | AI 답 | 「전문의」를 말한 답 | 부른 이름 | 맞음 | 여럿 | 못 찾음 | 병원 아닌 이름 | 중복 없는 병원 | 그 과 전문의 없는 병원 | 비율 | 판단 안 함 |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const [k, v] of Object.entries(LEAVES)) {
  const a = index.leaves[k]; if (!a) continue;
  L.push(`| ${v.label} | ${a.q} | ${n(a.answers)} | ${n(a.said)} | ${n(a.names)} | ${n(a.one)} | ${a.many} | ${a.none} | ${a.skip} | ${n(a.uniq.one)} | ${n(a.uniq.zero)} | ${pct(a.uniq.zero, a.uniq.one)}% | ${n(a.uniq.unsure || 0)} |`);
}
L.push('', '탈모·모발이식은 피부과·성형외과 전문의가 둘 다 없는 곳, 난임은 산부인과 전문의가 없는 곳을 센다.', '',
  '「판단 안 함」은 한의원·치과, 등록 의사 수가 0명인 곳, 간판에는 그 과목이 있는데 등록 전문의 수가 0인 곳이다. 「없는 병원」에 넣지 않는다(비율의 분모에는 들어 있다).', '', '## AI 서비스별: 부른 병원 가운데 그 과 전문의가 없는 곳', '',
  '| 진료과 | ' + MODEL_IDS.map(modelName).join(' | ') + ' |', '|---|' + MODEL_IDS.map(() => '---').join('|') + '|');
for (const [k, v] of Object.entries(LEAVES)) {
  const a = index.leaves[k]; if (!a) continue;
  L.push(`| ${v.label} | ` + MODEL_IDS.map((m) => (a.byModel[m] ? `${pct(a.byModel[m].zero, a.byModel[m].one)}% (${n(a.byModel[m].zero)}/${n(a.byModel[m].one)})` : '-')).join(' | ') + ' |');
}
L.push('', '괄호 안은 (전문의 없는 곳을 부른 횟수 / 등록 자료와 맞은 병원을 부른 횟수). 한 병원을 여러 지역 질문에서 부르면 그만큼 센다.', '');

// 그 지역에 그 과 전문의가 등록된 곳 가운데 그 질문의 답에서 AI가 부른 곳. 질문 쪽(src/app.js question)이 세는 방법과 같다
const readJson = (...p) => { const f = path.join(DATA, ...p); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; };
const regIndex = readJson('reg', 'index.json'); const regions = new Map(readJson('snap', 'regions.json').map((r) => [r.slug, r]));
const nearOf = (leafKey, sido) => {
  const out = new Map();
  for (const k of LEAVES[leafKey].subj) for (const r of readJson('near', String(k), sido + '.json') || []) { const o = out.get(r[0]); if (o) o[5] += r[5]; else out.set(r[0], [...r]); }
  return [...out.values()];
};
const cover = {};
for (const slug of Object.keys(index.qs)) {
  const [leafKey, regSlug] = slug.split('--'); const leaf = LEAVES[leafKey]; const reg = regions.get(regSlug);
  if (!leaf || !reg || leaf.fert || leaf.subj.length > 1 || reg.level === 'sido') continue;   // 탈모·난임과 시도 질문은 뺀다(시도는 시군구와 겹친다)
  const q = readJson('snap', 'q', slug + '.json');
  const sggs = new Set(resolveRegion({ slug: reg.slug, level: reg.level, name_ko: reg.name }, reg.parent, regIndex).map((x) => x.sgg));
  const list = nearOf(leafKey, q.sido).filter((r) => sggs.has(r[2]));
  const calledIds = new Set(q.items.filter((it) => it.st === 'one').map((it) => it.id));
  const called = list.filter((r) => calledIds.has(r[0])).length;
  const c = cover[leafKey] || (cover[leafKey] = { q: 0, all: 0, called: 0 });
  c.q++; c.all += list.length; c.called += called;
}
L.push('## 전문의가 등록된 곳 가운데 AI가 부른 곳', '',
  '시군구 질문마다 「그 지역에 그 과 전문의가 등록된 곳」과 「그중 그 질문의 답에서 AI 6곳이 한 번이라도 부른 곳」을 세어 더했다. 질문 쪽 위와 아래 구역에 적는 수와 같은 방법이다(`src/app.js` `question`).', '',
  '| 진료과 | 시군구 질문 | 전문의가 등록된 곳(합) | 그중 AI가 부른 곳 | 비율 |', '|---|---|---|---|---|');
for (const [k, v] of Object.entries(LEAVES)) {
  const c = cover[k]; if (!c) continue;
  L.push(`| ${v.label} | ${c.q} | ${n(c.all)} | ${n(c.called)} | ${pct(c.called, c.all)}% |`);
}
L.push('', '탈모·모발이식과 난임은 전문의 과목(피부과·성형외과, 산부인과)이 그 진료를 하는 곳 전체를 뜻하지 않아 세지 않는다. AI가 부르지 않았다는 것은 그 질문의 그 주 답에 이름이 없었다는 뜻이고, 병원의 좋고 나쁨과는 상관없다. 신촌처럼 두 구에 걸친 동네를 묻는 질문에서는 AI가 부른 곳의 등록 주소가 이웃 구인 경우가 있는데, 그런 곳은 그 지역의 수에 넣지 않고 질문 쪽에 따로 적는다.', '',
  '병원의 좋고 나쁨이 아니라 답에 오른 곳의 등록 사실이다. 전문의가 아니어도 그 과목을 진료할 수 있다.', '');
fs.writeFileSync(path.join(ROOT, 'docs', 'facts.md'), L.join('\n'));
console.log(L.slice(8, 22).join('\n'));
