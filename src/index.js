// 간판의 작은 글씨 — Cloudflare Worker 들머리.
// fetch: 저장해 둔 자료로 쪽을 그린다(src/app.js). scheduled: 한 시간에 한 번 주간 갱신을 깨운다(src/store.js, src/refresh.js).
import { handleFetch } from './app.js';

export { WeekStore } from './store.js';

export default {
  fetch: handleFetch,
  async scheduled(event, env, ctx) {
    if (!env.STORE) return;
    ctx.waitUntil(env.STORE.get(env.STORE.idFromName('main')).tick(false));
  },
};
