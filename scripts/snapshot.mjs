// 저장해 둔 GenRank.com 응답(또는 방금 받은 응답)과 등록 자료로 public/data/snap 을 만든다.
//   node scripts/snapshot.mjs --from <응답 폴더>          디스크에 남긴 응답으로 만들기(호출 0)
//   node scripts/snapshot.mjs --live --save <응답 폴더>   API 에서 받아 저장하고 만들기(키는 .dev.vars 나 환경 변수 GENRANK_API_KEY)
import fs from 'node:fs';
import path from 'node:path';
import { DATA, ROOT, readSaved, regIndex, loadShard, loadDups } from './lib.mjs';
import { assemble } from '../src/snapshot.js';
import { LEAVES, LEAF_KEYS } from '../src/subjects.js';
import { fetchUpstream } from '../src/upstream.js';

const arg = (k) => { const i = process.argv.indexOf(k); return i < 0 ? null : (process.argv[i + 1] || ''); };
const from = arg('--from'); const live = process.argv.includes('--live'); const save = arg('--save') || from;
if (!from && !live) { console.error('쓰는 법: node scripts/snapshot.mjs --from <응답 폴더> | --live --save <폴더>'); process.exit(1); }

// 키는 환경 변수나 .dev.vars 에서 읽고, 어디에도 찍지 않는다
function keyFromDevVars() {
  try { const m = /^GENRANK_API_KEY=(.+)$/m.exec(fs.readFileSync(path.join(ROOT, '.dev.vars'), 'utf8')); return m ? m[1].trim() : ''; } catch { return ''; }
}

let { results, regions } = from ? readSaved(from) : { results: new Map(), regions: null };
if (live) {
  const key = process.env.GENRANK_API_KEY || keyFromDevVars();
  if (!key) { console.error('GENRANK_API_KEY 가 없다(.dev.vars 나 환경 변수에 둔다)'); process.exit(1); }
  const env = { GENRANK_API_KEY: key, GENRANK_BASE: process.env.GENRANK_BASE };
  const keep = (name, body) => { if (save) { fs.mkdirSync(save, { recursive: true }); fs.writeFileSync(path.join(save, name), JSON.stringify(body)); } };
  if (!regions) { const r = await fetchUpstream(env, '/regions', { language: 'ko' }); regions = r.body.regions; keep('regions.json', r.body); }
  const want = [];
  for (const r of regions) for (const l of r.leaves) if (LEAVES[l.key]) { const s = l.key + '--' + r.slug; if (!results.has(s)) want.push(s); }
  for (let i = 0; i < want.length; i += 50) {
    const part = want.slice(i, i + 50);
    const r = await fetchUpstream(env, '/questions/results', { slugs: part.join(','), language: 'ko' });
    for (const x of r.body.results || []) results.set(x.question.slug, x);
    keep(`results_${Date.now()}_${i}.json`, r.body);
    console.log('받음', i + part.length, '/', want.length, '오늘 남은 한도', r.quota.day);
    if (r.quota.day !== null && r.quota.day < 60) { console.error('하루 한도가 얼마 안 남아 멈춤'); break; }
    await new Promise((ok) => setTimeout(ok, 2500));
  }
}
if (!regions) { console.error('지역 목록(/regions 응답)이 폴더에 없다'); process.exit(1); }

const { files, index, questions } = await assemble({ results, regions, regIndex: regIndex(), loadShard, dups: loadDups() });
const out = path.join(DATA, 'snap');
fs.rmSync(out, { recursive: true, force: true });
for (const [name, body] of Object.entries(files)) {
  const file = path.join(out, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(body));
}
console.log('질문', questions, '병원', index.clinics, '주', index.week);
for (const k of LEAF_KEYS) { const a = index.leaves[k]; if (a) console.log(LEAVES[k].label, `맞음 ${a.one} 없음 ${a.zero} (${Math.round(100 * a.zero / a.one)}%) 여럿 ${a.many} 못찾음 ${a.none} | 중복 없이 ${a.uniq.one}곳 중 ${a.uniq.zero}곳 (${Math.round(100 * a.uniq.zero / a.uniq.one)}%)`); }
