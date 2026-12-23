// 저장해 둔 자료 읽기. 정적 스냅샷(public/data)이 바탕이고, 주간 갱신분(Durable Object)이 있으면 그것을 앞세운다.
// 사용자 요청은 GenRank.com API 를 부르지 않는다.
import { LEAVES, resolveRegion } from './subjects.js';

const memo = new Map();   // 작은 정적 파일만 기억(인덱스·지역 목록)
const MEMO_MS = 5 * 60 * 1000;
// 큰 등록 자료 조각은 방금 쓴 몇 개만 들고 있는다(같은 시군구를 잇달아 찾을 때 다시 풀지 않게). 달마다 바뀌는 자료라 배포 전에는 변하지 않는다.
const recent = new Map(); const RECENT_MAX = 6;
function keep(path, v) {
  recent.delete(path); recent.set(path, v);
  if (recent.size > RECENT_MAX) recent.delete(recent.keys().next().value);
  return v;
}

export class Data {
  /** @param {{ASSETS: {fetch: Function}, STORE?: any}} env */
  constructor(env) {
    this.env = env;
    this.notes = [];        // 화면에 알릴 일(갱신분을 못 읽음 등)
    this._overlay = undefined;
  }

  async asset(path) {
    const res = await this.env.ASSETS.fetch(new Request('https://assets.local/data/' + path));
    if (!res.ok) return null;
    return res.json();
  }
  async small(path) {
    const hit = memo.get(path);
    if (hit && Date.now() - hit.t < MEMO_MS) return hit.v;
    const v = await this.asset(path);
    if (v) memo.set(path, { t: Date.now(), v });
    return v;
  }
  /** 등록 자료처럼 크고 배포 사이에 바뀌지 않는 파일 */
  async big(path) {
    if (recent.has(path)) return keep(path, recent.get(path));
    const v = await this.asset(path);
    return v ? keep(path, v) : v;
  }
  store() {
    const ns = this.env.STORE;
    return ns ? ns.get(ns.idFromName('main')) : null;
  }
  /** 갱신분 요약: {week, index, fresh: {slug: week}} 또는 null. 느리거나 실패하면 정적 스냅샷으로 간다. */
  async overlay() {
    if (this._overlay !== undefined) return this._overlay;
    const st = this.store();
    if (!st) return (this._overlay = null);
    const hit = memo.get('#overlay');
    if (hit && Date.now() - hit.t < 60 * 1000) return (this._overlay = hit.v);
    try {
      const v = await withTimeout(st.overlay(), 1500);
      memo.set('#overlay', { t: Date.now(), v });
      this._overlay = v;
    } catch (e) {
      this.notes.push(e && e.message === 'timeout' ? 'slow-store' : 'store-error');
      this._overlay = null;
    }
    return this._overlay;
  }
  async index() {
    const base = await this.small('snap/index.json');
    const ov = await this.overlay();
    return ov && ov.index ? ov.index : base;
  }
  async regions() { return (await this.small('snap/regions.json')) || []; }
  async regIndex() { return this.small('reg/index.json'); }
  async region(slug) {
    return (await this.regions()).find((r) => r.slug === slug) || null;
  }
  async question(slug) {
    if (!/^[a-z0-9-]+--[a-z0-9-]+$/.test(slug)) return null;
    const ov = await this.overlay();
    if (ov && ov.fresh && ov.fresh[slug]) {
      try {
        const q = await withTimeout(this.store().question(slug), 1500);
        if (q) return q;
      } catch (e) {
        this.notes.push(e && e.message === 'timeout' ? 'slow-store' : 'store-error');
      }
    }
    return this.asset('snap/q/' + slug + '.json');
  }
  async clinic(id) {
    if (!/^[0-9a-f]{12}$/.test(id)) return null;
    const shard = await this.asset('snap/h/' + id.slice(0, 2) + '.json');
    let c = shard && shard[id] ? shard[id] : null;
    const ov = await this.overlay();
    if (ov && ov.fresh && Object.keys(ov.fresh).length) {
      try {
        const extra = await withTimeout(this.store().clinic(id), 1500);
        if (extra) {
          const keep = (c ? c.m : []).filter((m) => !ov.fresh[m[0]]);
          c = { row: extra.row || (c && c.row), sido: extra.sido || (c && c.sido), m: [...keep, ...extra.m] };
          if (!c.row) c = null;
        } else if (c) {
          c = { ...c, m: c.m.filter((m) => !ov.fresh[m[0]]) };
        }
      } catch (e) {
        this.notes.push(e && e.message === 'timeout' ? 'slow-store' : 'store-error');
      }
    }
    return c;
  }
  /** 그 진료과 전문의가 있는 기관(등록 자료) — 시도 단위 조각 */
  async near(leafKey, sido) {
    const out = new Map();
    for (const k of LEAVES[leafKey].subj) {
      const rows = (await this.big(`near/${k}/${sido}.json`)) || [];
      for (const r of rows) {
        const o = out.get(r[0]);
        if (o) o[5] += r[5]; else out.set(r[0], [...r]);
      }
    }
    return [...out.values()];
  }
  async sggsOf(region) {
    const idx = await this.regIndex();
    return resolveRegion({ slug: region.slug, level: region.level, name_ko: region.name }, region.parent, idx);
  }
  async regShard(sido, i) { return this.big(`reg/${sido}/${i}.json`); }
  /** 건물 번호 → 그 건물의 행이 든 격자 칸들(scripts/grid.mjs 의 번호표). 없는 번호면 null */
  async bldgCells(id) {
    const s = await this.big(`grid/b/${id.slice(0, 2)}.json`);
    return s && s[id] ? s[id] : null;
  }
  /** AI가 부른 곳이 든 건물 번호들(sitemap 에 싣는다) */
  async calledBuildings() { return (await this.small('grid/called-b.json')) || []; }
  /** 건물로 묶어 센 숫자(scripts/grid.mjs 가 스냅샷을 만든 주의 값으로 적어 둔다). 없으면 null */
  async gridSummary() { return this.small('grid/summary.json'); }
  /** 좌표 격자 한 칸의 등록 자료 행들(scripts/grid.mjs 가 만든다). 병·의원이 없는 칸은 파일이 없어 빈 배열 */
  async gridCell(a, g) { return (await this.big(`grid/${a}/${g}.json`)) || []; }
  /**
   * 이 병원들 가운데 지금 자료에서 AI가 부른 곳(Set). 건물 한 채의 층들을 한 번에 가린다(/here).
   * 정적 스냅샷의 표(snap/called.json)에서 그 병원을 부른 질문을 찾되, 주간 갱신으로 다시 받은 질문은 저장소의 새 답을 따른다:
   * 새 주에 처음 불린 곳은 넣고, 다시 받은 질문에서만 불렸다가 빠진 곳은 뺀다. 저장소가 느리거나 실패하면 정적 표 그대로.
   */
  async calledIn(ids) {
    const base = (await this.small('snap/called.json')) || { slugs: [], m: {} };
    const ov = await this.overlay();
    const fresh = ov && ov.fresh && Object.keys(ov.fresh).length ? ov.fresh : null;
    let extra = null;
    if (fresh && ids.length) {
      try { extra = (await withTimeout(this.store().calledAmong(ids), 1500)) || {}; } catch (e) {
        this.notes.push(e && e.message === 'timeout' ? 'slow-store' : 'store-error');
      }
    }
    const out = new Set();
    for (const id of ids) {
      const st = base.m[id] || [];
      if (!extra) { if (st.length) out.add(id); continue; }
      if (st.some((i) => !fresh[base.slugs[i]]) || (extra[id] && extra[id].some((s) => fresh[s]))) out.add(id);
    }
    return out;
  }
  /** 조각의 맞추기용 열쇠(scripts/keys.mjs). 없으면 null */
  async regKeys(sido, i) { return this.big(`reg/${sido}/${i}.k.json`); }
  /** 조각 파일을 풀지 않은 글 그대로(줄 몇 개만 꺼낼 때) */
  async regText(sido, i) {
    const res = await this.env.ASSETS.fetch(new Request(`https://assets.local/data/reg/${sido}/${i}.json`));
    return res.ok ? res.text() : null;
  }
}

export function withTimeout(p, ms) {
  let t;
  const timer = new Promise((_, no) => { t = setTimeout(() => no(new Error('timeout')), ms); });
  return Promise.race([Promise.resolve(p), timer]).finally(() => clearTimeout(t));
}

/** 두 좌표 사이 거리(m) */
export function meters(lat1, lng1, lat2, lng2) {
  const R = 6371000; const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}
