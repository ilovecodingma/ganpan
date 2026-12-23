// 전국 등록 자료에서 본이름(「○○의원」「○○병원」)이 둘 이상 나오는 이름을 모아 public/data/reg/dups.json 에 둔다.
// 이웃 시군구에서 이름을 찾을 때 전국에 하나뿐인 이름만 받아들이는 데 쓴다(src/match.js matchName 의 opt.dups).
//   node scripts/dups.mjs     등록 자료(public/data/reg)를 새 달 것으로 바꾼 뒤에 다시 돌린다
import fs from 'node:fs';
import path from 'node:path';
import { DATA, regIndex } from './lib.mjs';
import { parseName } from '../src/match.js';

const idx = regIndex(); const count = new Map(); let rows = 0;
for (const [sido, list] of Object.entries(idx.sidos)) {
  for (let i = 0; i < list.length; i++) {
    const shard = JSON.parse(fs.readFileSync(path.join(DATA, 'reg', sido, i + '.json'), 'utf8'));
    for (const r of shard.rows) { const k = parseName(r[1]).main; count.set(k, (count.get(k) || 0) + 1); rows++; }
  }
}
const dups = [...count].filter(([, n]) => n > 1).map(([k]) => k).sort();
fs.writeFileSync(path.join(DATA, 'reg', 'dups.json'), JSON.stringify(dups));
console.log('등록 기관', rows, '본이름', count.size, '둘 이상 나오는 이름', dups.length);
