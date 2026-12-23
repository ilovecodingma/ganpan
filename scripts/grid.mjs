// 등록 자료 조각을 좌표 격자로 다시 나눈다: public/data/grid/{위도 칸}/{경도 칸}.json
// 「지금 서 있는 건물」(/here)이 좌표 하나로 둘레의 병·의원을 읽을 때 쓴다. 한 칸은 약 1.1km × 1.1km 이고 한 번에 많아야 네 칸을 읽는다.
// 칸을 정하는 식(cellOf)은 src/here.js 것을 그대로 쓴다.
//   node scripts/grid.mjs
import fs from 'node:fs';
import path from 'node:path';
import { DATA, regIndex } from './lib.mjs';
import { cellOf } from '../src/here.js';

const index = regIndex();
const out = path.join(DATA, 'grid');
fs.rmSync(out, { recursive: true, force: true });

const cells = new Map();
let rows = 0; let skipped = 0;
for (const [sido, sggs] of Object.entries(index.sidos)) {
  for (let i = 0; i < sggs.length; i++) {
    const shard = JSON.parse(fs.readFileSync(path.join(DATA, 'reg', sido, i + '.json'), 'utf8'));
    for (const r of shard.rows) {
      if (typeof r[11] !== 'number' || typeof r[12] !== 'number' || !r[11] || !r[12]) { skipped++; continue; }
      const [a, g] = cellOf(r[12], r[11]);
      const k = a + '/' + g;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(r);
      rows++;
    }
  }
}

let total = 0; let biggest = ['', 0];
for (const [k, list] of cells) {
  const [a, g] = k.split('/');
  fs.mkdirSync(path.join(out, a), { recursive: true });
  const body = JSON.stringify(list);
  fs.writeFileSync(path.join(out, a, g + '.json'), body);
  total += Buffer.byteLength(body);
  if (list.length > biggest[1]) biggest = [k, list.length];
}
console.log('격자', cells.size, '칸, 기관', rows, '곳(좌표 없는', skipped, '곳은 뺌),', (total / 1048576).toFixed(1), 'MB, 가장 많은 칸', biggest[0], biggest[1], '곳');
