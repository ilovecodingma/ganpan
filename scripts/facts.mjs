// 스냅샷에서 센 숫자를 docs/facts.md 로 적는다(README 와 화면의 숫자는 여기서 나온다): node scripts/facts.mjs
import fs from 'node:fs';
import path from 'node:path';
import { DATA, ROOT } from './lib.mjs';
import { LEAVES, MODEL_IDS, modelName, resolveRegion } from '../src/subjects.js';
import { signLabel } from '../src/snapshot.js';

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

// 이름만 보고 알 수 있나: 등록 이름(간판에 쓰는 이름)에 과목이 든 곳과 과목이 없는 의원을 갈라 센다(src/snapshot.js uniqueCounts 의 nm)
L.push('## 이름만 보고 알 수 있나', '',
  'AI가 부른 병원(중복 없이)을 등록 이름으로 가른 수다. 「과목이 든 곳」은 등록 이름에 그 과목 낱말이 들어 있는 곳, 「과목 없는 의원」은 종별이 의원인데 이름에 과목이 없는 곳(「○○의원」), 「그 밖」은 병원·종합병원 등이다.', '',
  '| 진료과 | 과목으로 친 낱말 | 과목이 든 곳 | 그중 전문의 등록 | 과목 없는 의원 | 그중 전문의 등록 | 비율 | 그 밖 | 그중 전문의 등록 |', '|---|---|---|---|---|---|---|---|---|');
for (const [k, v] of Object.entries(LEAVES)) {
  const a = index.leaves[k]; const nm = a && a.uniq.nm; if (!nm || v.fert || v.subj.length !== 1) continue;
  L.push(`| ${v.label} | ${signLabel(k).text.replace(/[「」]/g, '')} | ${n(nm.s[0])} | ${n(nm.s[1])} | ${n(nm.c[0])} | ${n(nm.c[1])} | ${pct(nm.c[1], nm.c[0])}% | ${n(nm.o[0])} | ${n(nm.o[1])} |`);
}
L.push('', '「과목이 든 곳」의 나머지는 등록 의사 수를 알 수 없거나, 이름에는 과목이 있는데 등록 전문의 수가 0으로 나온 곳이다. 이 사이트는 이런 곳을 판단하지 않는다. 탈모·모발이식과 난임은 과목 하나로 말할 수 없어 뺐다.', '');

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

// 지난 4주(이번 주 포함) 동안 같은 질문의 답이 얼마나 바뀌었나: 응답의 cells_4w 를 센 값(src/snapshot.js window4 → 질문 기록의 w4)
const qdir = path.join(DATA, 'snap', 'q');
const w4 = {}; const all4 = { q: 0, names: 0, now: 0, fresh: 0, half: 0, zero: 0 }; let w4from = ''; let w4to = ''; let asked = 0;
for (const f of fs.readdirSync(qdir)) {
  const q = JSON.parse(fs.readFileSync(path.join(qdir, f), 'utf8'));
  if (!q.w4) continue;
  w4from = q.w4.from; w4to = q.w4.to; asked = q.w4.asked;
  const c = w4[q.leaf] || (w4[q.leaf] = { q: 0, names: 0, now: 0, fresh: 0, half: 0, zero: 0 });
  for (const t of [c, all4]) { t.q++; t.names += q.w4.names; t.now += q.w4.now; t.fresh += q.w4.fresh; t.half += q.w4.half; if (!q.w4.half) t.zero++; }
}
if (all4.q) {
  L.push('## 같은 질문의 답은 4주 동안 얼마나 바뀌나', '',
    `GenRank.com 은 같은 질문을 매주 다시 묻는다. 질문 응답의 \`cells_4w\`(${w4from} 주부터 ${w4to} 주까지, 이번 주 포함 4주)에서 이번 주 패널 AI 6곳의 답만 세었다. 질문 하나에 물은 수는 ${asked}번(6곳 × 4주)이다.`, '',
    '| 진료과 | 질문 | 4주 동안 불린 이름 | 이번 주에 불린 이름 | 그중 앞선 3주에 없던 이름 | 답의 절반 이상에 나온 이름 | 그런 이름이 하나도 없는 질문 |', '|---|---|---|---|---|---|---|');
  const line = (label, c) => `| ${label} | ${c.q} | ${n(c.names)} | ${n(c.now)} (${pct(c.now, c.names)}%) | ${n(c.fresh)} (${pct(c.fresh, c.now)}%) | ${n(c.half)} (${pct(c.half, c.names)}%) | ${c.zero} |`;
  for (const [k, v] of Object.entries(LEAVES)) if (w4[k]) L.push(line(v.label, w4[k]));
  L.push(line('**모두**', all4), '',
    '이름은 GenRank.com 이 답에서 뽑은 이름 단위다(등록 자료와 맞추기 전). 「앞선 3주에 없던 이름」은 4주 동안 불린 수가 이번 주에 불린 수와 같은 이름이다. 질문 쪽은 병원마다 「지난 4주 동안은 24번 물어 몇 번」을 적고, 아래 「이 답은 매주 바뀝니다」 구역에 이 질문의 수를 적는다.',
    '많이 불렸다고 좋은 병원이라는 뜻이 아니다. AI가 한 번 부른 이름과 여러 주에 걸쳐 부른 이름을 구별해 보라는 수다.', '');
}
// 건물로 묶어 센 숫자(scripts/grid.mjs 가 적어 둔 public/data/grid/summary.json)
const sumPath = path.join(DATA, 'grid', 'summary.json');
if (fs.existsSync(sumPath)) {
  const s = JSON.parse(fs.readFileSync(sumPath, 'utf8'));
  L.push('', '## 건물로 세어 보면', '',
    '등록 주소의 쉼표 앞 도로명 주소가 같으면 한 건물로 묶었다(`src/here.js` `buildingStats`, `npm run grid` 가 센다). 「지금 서 있는 건물」(`/here`)이 쓰는 묶음과 같다.', '',
    '| 병·의원이 등록된 건물 | 둘 이상 든 건물 | AI가 부른 병원이 든 건물 | 그 건물들에 등록된 병·의원 | 그 가운데 AI가 부른 곳 | 부르지 않은 곳 | 부른 곳과 부르지 않은 곳이 함께 든 건물 |', '|---|---|---|---|---|---|---|',
    `| ${n(s.buildings)} | ${n(s.shared)} | ${n(s.withAi)} | ${n(s.inAi)} | ${n(s.aiIn)} | ${n(s.notAi)} (${pct(s.notAi, s.inAi)}%) | ${n(s.mixed)} |`, '',
    '질문이 다루는 진료과는 ' + Object.keys(LEAVES).length + '개뿐이라, 부르지 않은 곳에는 내과·치과·한의원처럼 묻지 않은 과목의 병·의원도 들어 있다.');
}
fs.writeFileSync(path.join(ROOT, 'docs', 'facts.md'), L.join('\n'));
console.log(L.slice(8, 22).join('\n'));
