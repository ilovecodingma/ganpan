// 등록 자료 조각마다 맞추기용 열쇠를 써 둔다: public/data/reg/{시도}/{번호}.k.json
// 「받은 답 확인」(/check)이 요청을 받을 때 수천 줄짜리 조각을 통째로 풀지 않고, 견줄 만한 줄만 고르는 데 쓴다.
// 등록 자료를 새로 만들면(npm run registry) 이어서 돌린다.
//   node scripts/keys.mjs
import fs from 'node:fs';
import path from 'node:path';
import { DATA, regIndex } from './lib.mjs';
import { shardKeys } from '../src/paste.js';

const index = regIndex();
let files = 0; let rows = 0; let total = 0; let biggest = ['', 0];
for (const [sido, sggs] of Object.entries(index.sidos)) {
  sggs.forEach((_, i) => {
    const shard = JSON.parse(fs.readFileSync(path.join(DATA, 'reg', sido, i + '.json'), 'utf8'));
    const body = JSON.stringify(shardKeys(shard));
    fs.writeFileSync(path.join(DATA, 'reg', sido, i + '.k.json'), body);
    files++; rows += shard.rows.length; total += body.length;
    if (body.length > biggest[1]) biggest = [`${sido}/${i}`, body.length];
  });
}
console.log('열쇠 파일', files, '개, 줄', rows, ',', (total / 1048576).toFixed(1), 'MB(글자 수 기준), 가장 큰 것', biggest[0], (biggest[1] / 1024).toFixed(0), 'KB');
