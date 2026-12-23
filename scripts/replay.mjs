// 디스크에 남겨 둔 GenRank.com 응답을 그대로 다시 내주는 작은 서버(로컬 확인용).
// 한도를 쓰지 않고 주간 갱신(src/refresh.js, Durable Object)이 도는지 보는 데 쓴다.
//   node scripts/replay.mjs <응답 폴더> [포트=8798] [--next-week]
// --next-week: 저장한 응답의 주를 7일 뒤로 옮겨 「새 주가 나온 상황」을 만든다(내용은 저장한 실제 응답 그대로).
import http from 'node:http';
import { readSaved } from './lib.mjs';

const dir = process.argv[2]; const port = Number(process.argv[3] || 8798); const shift = process.argv.includes('--next-week');
const { results } = readSaved(dir);
const plus7 = (d) => new Date(Date.parse(d + 'T00:00:00Z') + 7 * 86400000).toISOString().slice(0, 10);
let week = '';
for (const r of results.values()) if (r.week_start > week) week = r.week_start;
const outWeek = shift ? plus7(week) : week;
let day = 900;
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const send = (code, body) => { res.writeHead(code, { 'content-type': 'application/json', 'X-Quota-Remaining': String(day), 'X-Quota-Limit': '1000', 'X-Quota-Month-Remaining': '9000', 'X-Quota-Month-Limit': '10000', 'X-RateLimit-Remaining': '29' }); res.end(JSON.stringify(body)); };
  if (!/^Bearer \S+/.test(req.headers.authorization || '')) return send(401, { error: 'no key', code: 'UNAUTHORIZED' });
  if (u.pathname.endsWith('/runs')) { day -= 1; return send(200, { runs: [{ week_start: outWeek, scope: 'regional', status: 'completed' }] }); }
  if (u.pathname.endsWith('/questions/results')) {
    const slugs = String(u.searchParams.get('slugs') || '').split(',').filter(Boolean).slice(0, 50);
    const out = slugs.map((s) => results.get(s)).filter(Boolean).map((r) => (shift ? { ...r, week_start: outWeek } : r));
    day -= out.length;
    console.log(new Date().toISOString().slice(11, 19), 'results', slugs.length, '→', out.length);
    return send(200, { results: out, missing: slugs.filter((s) => !results.has(s)) });
  }
  send(404, { error: 'not found', code: 'NOT_FOUND' });
}).listen(port, '127.0.0.1', () => console.log(`replay http://127.0.0.1:${port} 질문 ${results.size}개, 주 ${outWeek}`));
