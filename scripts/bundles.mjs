// 등록 자료 조각을 시도마다 한 파일로 묶는다: public/data/reg/{시도}/all.json
// 주간 갱신(Durable Object)이 한 걸음에 읽는 파일 수를 줄이려는 것이다.
// Cloudflare 무료 요금제는 한 번의 호출에서 다른 곳을 50번까지만 부를 수 있는데, 조각을 하나씩 읽으면 경기도(44조각) 질문 하나로 그 수를 넘는다.
//   node scripts/bundles.mjs
import fs from 'node:fs';
import path from 'node:path';
import { DATA, regIndex } from './lib.mjs';

const index = regIndex();
let total = 0; let biggest = ['', 0];
for (const [sido, sggs] of Object.entries(index.sidos)) {
  const all = sggs.map((_, i) => JSON.parse(fs.readFileSync(path.join(DATA, 'reg', sido, i + '.json'), 'utf8')));
  const body = JSON.stringify(all);
  fs.writeFileSync(path.join(DATA, 'reg', sido, 'all.json'), body);
  total += body.length;
  if (body.length > biggest[1]) biggest = [sido, body.length];
}
console.log('시도 묶음', Object.keys(index.sidos).length, '개,', (total / 1048576).toFixed(1), 'MB, 가장 큰 것', biggest[0], (biggest[1] / 1048576).toFixed(1), 'MB');
