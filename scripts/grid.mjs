// 등록 자료 조각을 좌표 격자로 다시 나눈다: public/data/grid/{위도 칸}/{경도 칸}.json
// 「지금 서 있는 건물」(/here)이 좌표 하나로 둘레의 병·의원을 읽을 때 쓴다. 한 칸은 약 1.1km × 1.1km 이고 한 번에 많아야 네 칸을 읽는다.
// 칸을 정하는 식(cellOf)은 src/here.js 것을 그대로 쓴다.
//   node scripts/grid.mjs
import fs from 'node:fs';
import path from 'node:path';
import { DATA, regIndex } from './lib.mjs';
import { cellOf, buildingStats, buildingIndex } from '../src/here.js';

const index = regIndex();
const out = path.join(DATA, 'grid');
fs.rmSync(out, { recursive: true, force: true });

const cells = new Map(); const all = [];
let rows = 0; let skipped = 0;
for (const [sido, sggs] of Object.entries(index.sidos)) {
  for (let i = 0; i < sggs.length; i++) {
    const shard = JSON.parse(fs.readFileSync(path.join(DATA, 'reg', sido, i + '.json'), 'utf8'));
    for (const r of shard.rows) {
      all.push(r);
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

// 건물로 묶어 센 숫자: 스냅샷에서 AI가 부른 병원이 어느 건물에 들어 있는지(/here 맨 아래와 docs/facts.md 에 적는다)
const calledPath = path.join(DATA, 'snap', 'called.json');
const called = fs.existsSync(calledPath) ? new Set(Object.keys(JSON.parse(fs.readFileSync(calledPath, 'utf8')).m)) : null;
if (called) {
  const snap = JSON.parse(fs.readFileSync(path.join(DATA, 'snap', 'index.json'), 'utf8'));
  const s = { week: snap.week, regMonth: index.month, ...buildingStats(all, called) };
  fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify(s));
  console.log('건물', s.buildings, '채, AI가 부른 곳이 든 건물', s.withAi, '채에 병·의원', s.inAi, '곳, 그 가운데 부르지 않은 곳', s.notAi, '곳');
}

// 건물 번호표: 건물 쪽(/b/{번호})이 번호 하나로 그 건물의 격자 칸을 찾는다. 번호 앞 두 글자로 나눈 묶음 grid/b/{두 글자}.json,
// AI가 부른 곳이 든 건물 번호는 grid/called-b.json (sitemap 에 싣는다)
const bi = buildingIndex(all, called || new Set());
fs.mkdirSync(path.join(out, 'b'), { recursive: true });
for (const [k, v] of Object.entries(bi.shards)) fs.writeFileSync(path.join(out, 'b', k + '.json'), JSON.stringify(v));
fs.writeFileSync(path.join(out, 'called-b.json'), JSON.stringify(bi.called));
console.log('건물 번호', bi.count, '개(묶음', Object.keys(bi.shards).length, '개), AI가 부른 곳이 든 건물', bi.called.length, '채');
