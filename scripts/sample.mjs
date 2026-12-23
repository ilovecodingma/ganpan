// 맞춘 결과를 무작위로 뽑아 사람이 눈으로 본다: node scripts/sample.mjs [개수] [진료과 key]
// 출력: 지역 | AI가 부른 이름 → 등록 이름 (시군구 읍면동) [맞춘 단계]
import fs from 'node:fs';
import path from 'node:path';
import { DATA } from './lib.mjs';

const n = Number(process.argv[2] || 30); const only = process.argv[3] || '';
const dir = path.join(DATA, 'snap', 'q');
const all = []; const lv = { A: 0, B: 0, C: 0 }; let out = 0;
for (const f of fs.readdirSync(dir)) {
  if (only && !f.startsWith(only)) continue;
  const q = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  for (const it of q.items) {
    if (it.st !== 'one') continue;
    lv[it.lv]++; if (it.out) out++;
    const r = q.hosp[it.id];
    all.push(`${q.region} | ${it.n} → ${r[1]} (${r[15]} ${r[3]}) [${it.lv}${it.out ? ' 이웃' : ''}${it.rn ? ' 이름바뀜' : ''}]`);
  }
}
console.log('맞춘 건수', all.length, '단계별', JSON.stringify(lv), '이웃 시군구', out);
let seed = 20261223;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
for (let i = 0; i < n && all.length; i++) console.log(all.splice(Math.floor(rnd() * all.length), 1)[0]);
