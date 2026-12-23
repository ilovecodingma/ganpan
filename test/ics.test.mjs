// 달력 일정 파일(.ics): 「다음 측정 뒤에 이 질문을 다시 보기」
import test from 'node:test';
import assert from 'node:assert/strict';
import { fold, icsEvent, remindAt } from '../src/ics.js';

test('달력 일정 파일: 한 줄은 75바이트를 넘지 않고 글자 가운데를 자르지 않는다', () => {
  const enc = new TextEncoder(); const dec = new TextDecoder('utf-8', { fatal: true });
  const line = 'DESCRIPTION:' + '가나다라마바사아자차카타파하'.repeat(12) + 'abc';
  const parts = fold(line).split('\r\n');
  assert.ok(parts.length > 3);
  for (const p of parts) { assert.ok(enc.encode(p).length <= 75, p); dec.decode(enc.encode(p)); }
  // 이어지는 줄은 빈칸 하나로 시작하고, 접은 것을 풀면 원래 줄이다
  assert.ok(parts.slice(1).every((p) => p.startsWith(' ')));
  assert.equal(parts.map((p, i) => (i ? p.slice(1) : p)).join(''), line);
  assert.equal(fold('짧은 줄'), '짧은 줄');
});

test('달력 일정 파일: 다음 측정 주(일요일)의 이튿날 월요일 낮 12시(한국 시간)로 잡고, 쉼표·쌍반점·줄바꿈은 규격대로 바꾼다', () => {
  assert.equal(remindAt('2026-12-20').toISOString(), '2026-12-28T03:00:00.000Z');
  assert.equal(remindAt('2026-12-27').toISOString(), '2027-01-04T03:00:00.000Z');   // 해가 넘어가도
  assert.equal(remindAt('이상한 값'), null);
  const t = icsEvent({ uid: 'x@ganpan', start: remindAt('2026-12-20'), summary: '강남 피부과, 다시 보기; 끝', description: '첫 줄\n둘째 줄', url: 'https://ganpan.example/q/x', now: new Date('2026-12-23T00:00:00Z') });
  assert.ok(t.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!/[^\r]\n/.test(t), '줄 끝은 모두 CRLF');
  const lines = t.split('\r\n');
  assert.deepEqual(lines.slice(0, 2), ['BEGIN:VCALENDAR', 'VERSION:2.0']);
  for (const need of ['BEGIN:VEVENT', 'UID:x@ganpan', 'DTSTAMP:20261223T000000Z', 'DTSTART:20261228T030000Z', 'DTEND:20261228T031500Z',
    'SUMMARY:강남 피부과\\, 다시 보기\\; 끝', 'DESCRIPTION:첫 줄\\n둘째 줄', 'URL:https://ganpan.example/q/x', 'END:VEVENT']) assert.ok(lines.includes(need), need);
});
