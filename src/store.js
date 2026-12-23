// Durable Object: 주간 갱신분을 SQLite 에 두고, cron 이 깨우면 한 걸음씩 다시 읽는다.
import { DurableObject } from 'cloudflare:workers';
import { SqlStore } from './sqlstore.js';
import { runStep } from './refresh.js';

export class WeekStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.store = new SqlStore(ctx.storage.sql);
  }
  async asset(path) {
    const res = await this.env.ASSETS.fetch(new Request('https://assets.local/data/' + path));
    return res.ok ? res.json() : null;
  }
  /** 화면용 요약: {week, fresh, index} 또는 null */
  async overlay() { return this.store.meta('overlay'); }
  async question(slug) { return this.store.question(slug); }
  async clinic(id) { return this.store.clinic(id); }
  async calledAmong(ids) { return this.store.calledAmong(ids); }
  async status() {
    const s = this.store;
    return { state: s.meta('state'), latestWeek: s.meta('latestWeek'), runsCheckedAt: s.meta('runsCheckedAt'), quota: s.meta('quota'), lastError: s.meta('lastError'), startedAt: s.meta('startedAt'), fresh: Object.keys(s.fresh()).length };
  }
  /** cron·알람이 부른다. 받을 것이 남고 한도가 있으면 20초 뒤에 다시 깨어난다(분당 한도 10에서도 안전). */
  async tick(force = false, reread = 0) {
    // cron 과 알람이 겹쳐 같은 묶음을 두 번 받지 않게, 한 번에 한 걸음만 돈다
    if (this.running) return { state: 'busy' };
    this.running = true;
    try {
      const out = await runStep(this.store, { env: this.env, asset: (p) => this.asset(p), now: Date.now(), force, reread });
      if (out.state === 'fetched' && out.left > 0) await this.ctx.storage.setAlarm(Date.now() + 20000);
      return out;
    } finally {
      this.running = false;
    }
  }
  async alarm() { await this.tick(false); }
}
