// scripts 공용: 디스크에 남겨 둔 API 응답 읽기, 등록 자료 조각 읽기
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const DATA = path.join(ROOT, 'public', 'data');

/** 응답을 저장해 둔 폴더에서 질문 결과와 지역 목록을 모은다(파일 이름이 아니라 내용으로 가린다) */
export function readSaved(dir) {
  const results = new Map(); let regions = null; const runs = [];
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    let d;
    try { d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { continue; }
    if (Array.isArray(d.results)) for (const r of d.results) if (r && r.question && r.responses) results.set(r.question.slug, r);
    if (Array.isArray(d.regions)) regions = d.regions;
    if (Array.isArray(d.runs)) runs.push(...d.runs);
  }
  return { results, regions, runs };
}

export function regIndex() {
  return JSON.parse(fs.readFileSync(path.join(DATA, 'reg', 'index.json'), 'utf8'));
}
/** 전국 등록 자료에서 둘 이상 나오는 본이름 묶음(scripts/dups.mjs 가 만든다). 없으면 null */
export function loadDups() {
  try { return new Set(JSON.parse(fs.readFileSync(path.join(DATA, 'reg', 'dups.json'), 'utf8'))); } catch { return null; }
}
const shardCache = new Map();
export async function loadShard(sido, i) {
  const k = sido + '/' + i;
  if (!shardCache.has(k)) shardCache.set(k, JSON.parse(fs.readFileSync(path.join(DATA, 'reg', sido, i + '.json'), 'utf8')));
  return shardCache.get(k);
}
