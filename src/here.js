// 「지금 서 있는 건물」: 좌표 하나에서 가장 가까운 병원 건물을 찾아, 그 건물에 등록된 병·의원을 층 순서대로 세운다.
// 등록 자료 행의 주소 「서울특별시 강남구 테헤란로 123, 5층 501호 (역삼동, ○○빌딩)」에서 쉼표 앞이 건물이고 뒤가 층·호수다.
// 좌표는 등록 자료의 [11] 경도, [12] 위도. 격자 조각(public/data/grid)은 scripts/grid.mjs 가 같은 cellOf 로 만든다.

export const HERE_FLOORS_PAGE = 40;   // 건물 쪽(/b/{번호})에 그리는 층 수
export const CELL_LAT = 0.01;     // 한 칸의 높이: 약 1.1km
export const CELL_LNG = 0.0125;   // 한 칸의 너비: 약 1.1km(북위 36도쯤)
export const HERE_NEAR = 250;     // 「옆 건물」로 함께 보여 주는 거리(m)
export const HERE_FAR = 500;      // 가장 가까운 건물이 이보다 멀면 「가까운 건물이 없다」고 말한다. 지름(1km)이 한 칸보다 작아야 읽는 칸이 네 개를 넘지 않는다
export const HERE_SIDE = 3;       // 옆 건물 수
export const HERE_FLOORS = 16;    // 건물 한 채에 그리는 층 수

/** 좌표가 든 격자 칸 [위도 칸, 경도 칸] */
export function cellOf(lat, lng) {
  return [Math.floor(lat / CELL_LAT), Math.floor(lng / CELL_LNG)];
}

/** 반지름 r(m) 안에 걸치는 격자 칸들. 지름(2r)이 한 칸보다 작으면 많아야 네 칸이다 */
export function cellsNear(lat, lng, r) {
  const dLat = r / 111000;
  const dLng = r / (111000 * Math.cos((lat * Math.PI) / 180));
  const [a0, g0] = cellOf(lat - dLat, lng - dLng);
  const [a1, g1] = cellOf(lat + dLat, lng + dLng);
  const out = [];
  for (let a = a0; a <= a1; a++) for (let g = g0; g <= g1; g++) out.push([a, g]);
  return out;
}

/** 우리나라 범위 안의 좌표인가 */
export function inKorea(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat > 32 && lat < 39.5 && lng > 124 && lng < 132.5;
}

/** 두 좌표 사이 거리(m) */
export function distance(lat1, lng1, lat2, lng2) {
  const R = 6371000; const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

/**
 * 등록 주소를 건물·층 표기·건물 이름으로 가른다.
 * 「서울특별시 강남구 테헤란로 123, 5층 501호 (역삼동, ○○빌딩)」 → {key: '서울특별시 강남구 테헤란로 123', detail: '5층 501호', name: '○○빌딩'}
 */
export function splitAddr(addr) {
  const s = String(addr || '').replace(/\s+/g, ' ').trim();
  const i = s.indexOf(',');
  let head = i < 0 ? s : s.slice(0, i);
  let rest = i < 0 ? '' : s.slice(i + 1);
  let paren = '';
  const m = /\(([^()]*)\)\s*$/.exec(i < 0 ? head : rest);
  if (m) {
    paren = m[1];
    if (i < 0) head = head.slice(0, m.index); else rest = rest.slice(0, m.index);
  }
  // 괄호 안 「역삼동, ○○빌딩」에서 동 이름 뒤가 건물 이름
  const parts = paren.split(',').map((x) => x.trim()).filter(Boolean);
  return { key: head.trim(), detail: rest.trim(), name: parts.length > 1 ? parts.slice(1).join(' ') : '' };
}

/** 건물 주소를 화면에 적을 때는 시도를 뗀다: 「강남구 테헤란로 123」 */
export function shortAddr(key) {
  const parts = String(key || '').split(' ');
  return parts.length > 2 ? parts.slice(1).join(' ') : String(key || '');
}

const NUM = '(?:지하\\s*|지상\\s*|[Bb])?\\d{1,2}';
const TAIL = '\\s*(?:\\(?\\s*일부\\s*\\)?)?\\s*층';
const FLOOR_RE = new RegExp(`(?<!\\d)(${NUM}(?:\\s*[~\\-,·]\\s*${NUM})*)${TAIL}`);
// 「2층~3층」「2층, 3층」처럼 층마다 「층」을 붙여 쓴 것을 「2~3층」「2,3층」으로 고쳐 읽는다
const JOIN_RE = new RegExp(`층\\s*([~\\-,·])\\s*(?=${NUM}${TAIL})`, 'g');
const ROOM_RE = /(지하\s*|[Bb])?(\d{3,4})(?:\s*[~\-,·]\s*\d{3,4})*\s*호/;

/**
 * 층·호수 표기에서 층을 읽는다. top 은 놓을 자리(여러 층이면 가장 높은 층, 지하는 음수), label 은 층 팻말에 적을 글.
 * 「3층」 3F · 「3~5층」 3~5F · 「2,3층」 2·3F · 「지하1층」 B1 · 「302호」 3F · 읽지 못하면 {top: null, label: ''}
 */
export function floorOf(detail) {
  const d = String(detail || '').replace(JOIN_RE, '$1');
  const m = FLOOR_RE.exec(d);
  if (m) {
    const nums = [...m[1].matchAll(/(지하\s*|지상\s*|[Bb])?(\d{1,2})/g)]
      .map((x) => (x[1] && !/지상/.test(x[1]) ? -Number(x[2]) : Number(x[2])))
      .filter((n) => n !== 0);
    if (nums.length) {
      const name = (n) => (n < 0 ? `B${-n}` : String(n));
      const top = Math.max(...nums);
      const range = /[~-]/.test(m[1]) && nums.length === 2;
      const label = nums.length === 1 ? `${name(nums[0])}${nums[0] < 0 ? '' : 'F'}`
        : range ? `${name(Math.min(...nums))}~${name(top)}${top < 0 ? '' : 'F'}`
          : `${nums.slice().sort((a, b) => a - b).map(name).join('·')}${top < 0 ? '' : 'F'}`;
      return { top, label };
    }
  }
  const r = ROOM_RE.exec(d);
  if (r) {
    const n = Math.floor(Number(r[2]) / 100);
    if (n > 0) return r[1] ? { top: -n, label: `B${n}` } : { top: n, label: `${n}F` };
  }
  return { top: null, label: '' };
}

/**
 * 좌표에서 가까운 건물들. 같은 도로명 주소(쉼표 앞)를 한 건물로 묶고, 건물 안은 높은 층부터 놓는다.
 * 가장 가까운 건물 하나(far 안)와, 그다음으로 가까운 옆 건물(near 안) side 채까지.
 * 둘레의 행이 천 개를 넘을 수 있어, 먼저 거리로 걸러 묶고 고른 건물에서만 주소를 자세히 읽는다.
 * @param {any[][]} rows 등록 자료 행들
 * @returns {{key: string, name: string, d: number, total: number, floors: {row: any[], top: number|null, label: string}[]}[]}
 */
export function buildingsNear(rows, lat, lng, o = {}) {
  const near = o.near ?? HERE_NEAR; const far = o.far ?? HERE_FAR; const side = o.side ?? HERE_SIDE; const cap = o.floors ?? HERE_FLOORS;
  const mLat = 111000; const mLng = 111000 * Math.cos((lat * Math.PI) / 180);
  const map = new Map();
  const seen = new Set();
  for (const r of rows) {
    const x = r[11]; const y = r[12];
    if (typeof x !== 'number' || typeof y !== 'number' || !x || !y) continue;
    const dy = (y - lat) * mLat; const dx = (x - lng) * mLng;
    if (dy > far || dy < -far || dx > far || dx < -far) continue;
    const d = Math.round(Math.sqrt(dx * dx + dy * dy));
    if (d > far || seen.has(r[0])) continue;
    seen.add(r[0]);
    const key = addrKey(r[4]);
    if (!key) continue;
    let b = map.get(key);
    if (!b) { b = { key, d, rows: [] }; map.set(key, b); }
    if (d < b.d) b.d = d;
    b.rows.push(r);
  }
  const list = [...map.values()].sort((p, q) => p.d - q.d || (p.key < q.key ? -1 : 1));
  if (!list.length) return [];
  return [list[0], ...list.slice(1).filter((b) => b.d <= near).slice(0, side)].map((b) => shape(b.key, b.rows, b.d, cap));
}

/** 건물을 묶는 열쇠: 등록 주소에서 첫 쉼표 앞(도로명 주소). 빈칸은 하나로 줄인다 */
export function addrKey(addr) {
  const s = String(addr || '');
  const c = s.indexOf(',');
  return (c < 0 ? splitAddr(s).key : s.slice(0, c)).replace(/\s+/g, ' ').trim();
}

/** 건물 주소(열쇠)로 만든 열두 글자 번호. 건물 쪽 주소 /b/{번호} 에 쓴다. 같은 주소면 언제나 같은 번호가 나온다(FNV-1a 두 번) */
export function bid(key) {
  const h = (seed) => {
    let x = seed >>> 0;
    for (let i = 0; i < key.length; i++) { x ^= key.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
    return x.toString(16).padStart(8, '0');
  };
  return (h(2166136261) + h(0x9747b28c)).slice(0, 12);
}

/** 한 건물의 행들을 층 순서로 놓는다: 높은 층부터, 층을 읽지 못한 곳은 맨 아래. 건물 이름은 가장 여러 곳이 적은 것 */
function shape(key, rows, d, cap) {
  const names = new Map();
  const floors = rows.map((row) => {
    const a = splitAddr(row[4]);
    if (a.name) names.set(a.name, (names.get(a.name) || 0) + 1);
    return { row, ...floorOf(a.detail) };
  }).sort((p, q) => (q.top ?? -99) - (p.top ?? -99) || (p.row[1] < q.row[1] ? -1 : 1));
  const name = [...names.entries()].sort((p, q) => q[1] - p[1] || (p[0] < q[0] ? -1 : 1)).map((e) => e[0])[0] || '';
  return { key, name, d, total: floors.length, floors: floors.slice(0, cap) };
}

const hasXY = (r) => typeof r[11] === 'number' && typeof r[12] === 'number' && !!r[11] && !!r[12];

/** 번호로 건물 한 채를 찾는다: 격자 칸에서 읽은 행 가운데 주소 열쇠의 번호가 같은 곳들. 없으면 null. lat·lng 는 옆 건물을 찾을 자리 */
export function buildingOf(rows, id, cap = HERE_FLOORS_PAGE) {
  const seen = new Set(); const own = []; let key = '';
  for (const r of rows) {
    if (!hasXY(r) || seen.has(r[0])) continue;
    const k = addrKey(r[4]);
    if (!k || bid(k) !== id) continue;
    seen.add(r[0]); own.push(r); key = k;
  }
  if (!own.length) return null;
  return { ...shape(key, own, 0, cap), lat: own[0][12], lng: own[0][11] };
}

/**
 * 등록 자료 전체로 건물 번호표를 만든다(scripts/grid.mjs): 번호 → 그 건물의 행이 든 격자 칸들.
 * shards 는 번호 앞 두 글자로 나눈 묶음 {'3f': {번호: [[위도 칸, 경도 칸], …]}}, called 는 AI가 부른 곳이 든 건물 번호(차례대로).
 * 다른 주소가 같은 번호를 받으면 멈춘다.
 */
export function buildingIndex(rows, called = new Set()) {
  const cells = new Map(); const keys = new Map(); const hit = new Set();
  for (const r of rows) {
    if (!hasXY(r)) continue;
    const k = addrKey(r[4]);
    if (!k) continue;
    const id = bid(k);
    if (keys.has(id) && keys.get(id) !== k) throw new Error(`건물 번호가 겹칩니다: ${k} / ${keys.get(id)}`);
    keys.set(id, k);
    let s = cells.get(id);
    if (!s) { s = new Set(); cells.set(id, s); }
    s.add(cellOf(r[12], r[11]).join('/'));
    if (called.has(r[0])) hit.add(id);
  }
  const shards = {};
  for (const [id, set] of cells) (shards[id.slice(0, 2)] || (shards[id.slice(0, 2)] = {}))[id] = [...set].sort().map((c) => c.split('/').map(Number));
  return { shards, count: cells.size, called: [...hit].sort() };
}

/** 거리를 글로: 「바로 앞」 · 「약 40m」 · 「약 320m」 */
export function distanceLabel(d) {
  if (d < 15) return '바로 앞';
  return `약 ${Math.round(d / 10) * 10}m`;
}

/**
 * 등록 자료 전체를 건물(쉼표 앞 도로명 주소)로 묶어 센다. called 는 AI가 부른 병원 id 묶음(Set).
 * buildings 건물 수, shared 병·의원이 둘 이상 든 건물, withAi AI가 부른 곳이 든 건물, inAi 그 건물들에 등록된 병·의원,
 * aiIn 그 가운데 AI가 부른 곳, notAi 부르지 않은 곳, mixed 부른 곳과 부르지 않은 곳이 함께 든 건물.
 */
export function buildingStats(rows, called) {
  const by = new Map();
  for (const r of rows) {
    const k = splitAddr(r[4]).key;
    if (!k) continue;
    let b = by.get(k);
    if (!b) { b = [0, 0]; by.set(k, b); }
    b[0]++;
    if (called.has(r[0])) b[1]++;
  }
  const s = { buildings: by.size, shared: 0, withAi: 0, inAi: 0, aiIn: 0, notAi: 0, mixed: 0 };
  for (const [n, a] of by.values()) {
    if (n > 1) s.shared++;
    if (!a) continue;
    s.withAi++; s.inAi += n; s.aiIn += a; s.notAi += n - a;
    if (a < n) s.mixed++;
  }
  return s;
}
