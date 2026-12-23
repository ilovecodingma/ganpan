// 스냅샷에서 센 숫자를 docs/facts.md 로 적는다(README 와 화면의 숫자는 여기서 나온다): node scripts/facts.mjs
import fs from 'node:fs';
import path from 'node:path';
import { DATA, ROOT } from './lib.mjs';
import { LEAVES, MODEL_IDS, modelName } from '../src/subjects.js';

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
L.push('', '괄호 안은 (전문의 없는 곳을 부른 횟수 / 등록 자료와 맞은 병원을 부른 횟수). 한 병원을 여러 지역 질문에서 부르면 그만큼 센다.', '',
  '병원의 좋고 나쁨이 아니라 답에 오른 곳의 등록 사실이다. 전문의가 아니어도 그 과목을 진료할 수 있다.', '');
fs.writeFileSync(path.join(ROOT, 'docs', 'facts.md'), L.join('\n'));
console.log(L.slice(8, 22).join('\n'));
