// 주간 갱신분 저장소. Durable Object 의 SQLite(ctx.storage.sql)와 같은 exec(query, ...params).toArray() 모양만 쓴다.
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS q(slug TEXT PRIMARY KEY, week TEXT, checked INTEGER, answers INTEGER, said INTEGER, tally TEXT, json TEXT);
CREATE TABLE IF NOT EXISTS pair(slug TEXT, id TEXT, has INTEGER);
CREATE INDEX IF NOT EXISTS pair_slug ON pair(slug);
CREATE TABLE IF NOT EXISTS hm(id TEXT, slug TEXT, m TEXT);
CREATE INDEX IF NOT EXISTS hm_id ON hm(id);
CREATE INDEX IF NOT EXISTS hm_slug ON hm(slug);
CREATE TABLE IF NOT EXISTS hrow(id TEXT PRIMARY KEY, sido TEXT, row TEXT);
`;

export class SqlStore {
  /** @param {{exec: (q: string, ...p: any[]) => {toArray: () => any[]}}} sql */
  constructor(sql) {
    this.sql = sql;
    for (const stmt of SCHEMA.split(';').map((s) => s.trim()).filter(Boolean)) sql.exec(stmt);
  }
  meta(k) {
    const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray();
    return r.length ? JSON.parse(r[0].v) : null;
  }
  setMeta(k, v) {
    this.sql.exec('INSERT INTO meta(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, JSON.stringify(v));
  }
  /** slug → {week, checked, answers, said, tally} */
  fresh() {
    const out = {};
    for (const r of this.sql.exec('SELECT slug, week, checked, answers, said, tally FROM q').toArray()) {
      out[r.slug] = { week: r.week, checked: r.checked, answers: r.answers, said: r.said, tally: r.tally ? JSON.parse(r.tally) : null };
    }
    return out;
  }
  question(slug) {
    const r = this.sql.exec('SELECT json FROM q WHERE slug = ? AND json IS NOT NULL', slug).toArray();
    return r.length ? JSON.parse(r[0].json) : null;
  }
  putQuestion(q, pm, now) {
    this.sql.exec('INSERT INTO q(slug, week, checked, answers, said, tally, json) VALUES(?, ?, ?, ?, ?, ?, ?) ON CONFLICT(slug) DO UPDATE SET week = excluded.week, checked = excluded.checked, answers = excluded.answers, said = excluded.said, tally = excluded.tally, json = excluded.json',
      q.slug, q.week, now, q.answers, q.said, JSON.stringify(q.tally), JSON.stringify(q));
    this.sql.exec('DELETE FROM pair WHERE slug = ?', q.slug);
    this.sql.exec('DELETE FROM hm WHERE slug = ?', q.slug);
    for (const [id, has] of pm.pairs) this.sql.exec('INSERT INTO pair(slug, id, has) VALUES(?, ?, ?)', q.slug, id, has);
    for (const x of pm.mentions) {
      this.sql.exec('INSERT INTO hm(id, slug, m) VALUES(?, ?, ?)', x.id, q.slug, JSON.stringify(x.m));
      this.sql.exec('INSERT INTO hrow(id, sido, row) VALUES(?, ?, ?) ON CONFLICT(id) DO UPDATE SET sido = excluded.sido, row = excluded.row', x.id, q.sido, JSON.stringify(x.row));
    }
  }
  /** 응답에 없던 질문: 확인한 때만 적는다 */
  touch(slug, now) {
    this.sql.exec('INSERT INTO q(slug, week, checked) VALUES(?, ?, ?) ON CONFLICT(slug) DO UPDATE SET checked = excluded.checked', slug, '', now);
  }
  pairsOf(slug) {
    return this.sql.exec('SELECT id, has FROM pair WHERE slug = ?', slug).toArray().map((r) => [r.id, r.has]);
  }
  /** 갱신분에서 이 병원들을 부른 질문: {id: [slug, …]}. 건물 한 채의 층들을 한 번에 묻는다(/here) */
  calledAmong(ids) {
    const out = {};
    const list = [...new Set(ids)].filter((id) => /^[0-9a-f]{12}$/.test(id)).slice(0, 200);
    for (let i = 0; i < list.length; i += 40) {
      const part = list.slice(i, i + 40);
      for (const r of this.sql.exec(`SELECT id, slug FROM hm WHERE id IN (${part.map(() => '?').join(',')})`, ...part).toArray()) (out[r.id] || (out[r.id] = [])).push(r.slug);
    }
    return out;
  }
  clinic(id) {
    const m = this.sql.exec('SELECT m FROM hm WHERE id = ?', id).toArray().map((r) => JSON.parse(r.m));
    const row = this.sql.exec('SELECT sido, row FROM hrow WHERE id = ?', id).toArray();
    if (!m.length && !row.length) return null;
    return { row: row.length ? JSON.parse(row[0].row) : null, sido: row.length ? row[0].sido : null, m };
  }
}
