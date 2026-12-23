// 간판의 작은 글씨 — Cloudflare Worker 들머리.
// fetch: 저장해 둔 자료로 쪽을 그린다(src/app.js). scheduled: 한 시간에 한 번 주간 갱신을 깨운다(src/store.js, src/refresh.js).
import { handleFetch } from './app.js';

export { WeekStore } from './store.js';

export default {
  fetch: handleFetch,
  // 한 시간에 한 번: GenRank.com 의 새 주 측정이 끝났는지(GET /runs 의 completed 주가 저장해 둔 주보다 새로운지) 보고,
  // 새 주가 나왔으면 저장해 둔 질문을 GET /questions/results 로 다시 받아 등록 자료와 다시 맞춘다(src/refresh.js runStep).
  async scheduled(event, env, ctx) {
    if (!env.STORE) return;
    ctx.waitUntil(env.STORE.get(env.STORE.idFromName('main')).tick(false));
  },
};
