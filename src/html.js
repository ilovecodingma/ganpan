// HTML 을 문자열로 짓는 작은 도구. 바깥에서 온 글자는 전부 esc 를 거친다.
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function esc(v) {
  return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, (c) => MAP[c]);
}
/** 이미 안전한 HTML 조각임을 표시 */
export class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(String(s));
/** html`...` : 끼워 넣는 값은 Raw 가 아니면 esc, 배열은 이어 붙인다 */
export function html(strings, ...vals) {
  let out = '';
  strings.forEach((s, i) => {
    out += s;
    if (i < vals.length) out += flat(vals[i]);
  });
  return new Raw(out);
}
function flat(v) {
  if (v === null || v === undefined || v === false) return '';
  if (Array.isArray(v)) return v.map(flat).join('');
  if (v instanceof Raw) return v.s;
  return esc(v);
}
export function num(n) {
  return Number(n || 0).toLocaleString('ko-KR');
}
export function pct(a, b) {
  return b ? Math.round((100 * a) / b) : 0;
}
/** '2026-12-20' → '2026년 12월 20일 주' */
export function weekLabel(w) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(w || ''));
  return m ? `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일 주` : '측정 주 모름';
}
export function monthLabel(m) {
  const x = /^(\d{4})-(\d{2})/.exec(String(m || ''));
  return x ? `${x[1]}년 ${Number(x[2])}월` : '';
}
