// 달력 일정 파일(.ics, RFC 5545) 한 건. 「다음 주에 이 질문을 다시 보기」를 기기 달력에 넣는 데 쓴다.
const pad = (n) => String(n).padStart(2, '0');
const stamp = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** 한 줄을 75바이트(UTF-8)에서 접는다. 글자 가운데를 자르지 않는다 */
export function fold(line) {
  const enc = new TextEncoder();
  const out = []; let cur = ''; let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; size = 0; }
    cur += ch; size += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/**
 * @param {{uid: string, start: Date, minutes?: number, summary: string, description?: string, url?: string, now?: Date}} o
 * @returns {string} CRLF 로 끝나는 .ics 본문
 */
export function icsEvent(o) {
  const end = new Date(o.start.getTime() + (o.minutes || 15) * 60000);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ganpan//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${o.uid}`, `DTSTAMP:${stamp(o.now || new Date())}`, `DTSTART:${stamp(o.start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(o.summary)}`,
    ...(o.description ? [`DESCRIPTION:${esc(o.description)}`] : []),
    ...(o.url ? [`URL:${o.url}`] : []),
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** 측정 주(일요일, YYYY-MM-DD)의 다음 주 측정이 반영된 뒤인 월요일 낮 12시(한국 시간) */
export function remindAt(week) {
  const d = new Date(`${week}T03:00:00Z`);          // 한국 낮 12시 = 03:00Z
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + 8);
  return d;
}
