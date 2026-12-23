// GenRank.com API v2 를 부르는 한 곳. 키는 서버 비밀값(env.GENRANK_API_KEY)에서만 읽고 응답·로그·오류문에 싣지 않는다.
const BASE = 'https://www.genrank.com/api/v2';

export class UpstreamError extends Error {
  constructor(kind, status, retryAfter) {
    super('GenRank.com API ' + kind + (status ? ' ' + status : ''));
    this.kind = kind;            // 'no-key' | 'rate' | 'quota' | 'http' | 'network' | 'timeout' | 'shape'
    this.status = status || 0;
    this.retryAfter = retryAfter || 0;
  }
}

function num(v) {
  const n = Number(v);
  return v === null || v === undefined || v === '' || Number.isNaN(n) ? null : n;
}

/**
 * @param {{GENRANK_API_KEY?: string, GENRANK_BASE?: string}} env
 * @param {string} path 예: '/runs'
 * @param {Record<string, string|number>} params
 * @param {{fetch?: typeof fetch, timeoutMs?: number}} [opt]
 * @returns {Promise<{body: any, quota: {minute: number|null, day: number|null, dayLimit: number|null, month: number|null, monthLimit: number|null}}>}
 */
export async function fetchUpstream(env, path, params = {}, opt = {}) {
  if (!env.GENRANK_API_KEY) throw new UpstreamError('no-key');
  const url = new URL((env.GENRANK_BASE || BASE) + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), opt.timeoutMs || 25000);
  let res;
  try {
    res = await (opt.fetch || fetch)(url.toString(), {
      headers: { Authorization: 'Bearer ' + env.GENRANK_API_KEY, Accept: 'application/json' },
      signal: ctl.signal,
    });
  } catch (e) {
    throw new UpstreamError(e && e.name === 'AbortError' ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }
  const h = res.headers;
  const quota = {
    minute: num(h.get('X-RateLimit-Remaining')), day: num(h.get('X-Quota-Remaining')), dayLimit: num(h.get('X-Quota-Limit')),
    month: num(h.get('X-Quota-Month-Remaining')), monthLimit: num(h.get('X-Quota-Month-Limit')),
  };
  if (res.status === 429) {
    let code = '';
    try { code = (await res.json()).code || ''; } catch { /* 본문이 없어도 된다 */ }
    throw new UpstreamError(code === 'QUOTA_EXCEEDED' ? 'quota' : 'rate', 429, num(h.get('Retry-After')) || 60);
  }
  if (!res.ok) throw new UpstreamError('http', res.status, num(h.get('Retry-After')) || 0);
  let body;
  try { body = await res.json(); } catch { throw new UpstreamError('shape', res.status); }
  return { body, quota };
}
