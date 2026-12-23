# -*- coding: utf-8 -*-
"""「지난번 본 뒤 달라진 곳」을 창 없는 브라우저로 확인한다(화면 스크립트 public/static/app.js).
실행: python -X utf8 scripts/since.py http://127.0.0.1:8799 [잠금 도구 폴더]
1) 질문 쪽을 처음 열면 알림이 없고, 이 기기(localStorage)에 그 주에 불린 병원이 적힌다
2) 적어 둔 주를 한 주 앞으로 돌리고 목록에서 두 곳을 빼고 없는 곳 하나를 넣은 뒤 다시 열면 「새로 불린 곳 2곳, 빠진 곳 1곳」과 층의 표시가 나온다
3) 첫 화면에 「지난번에 본 질문」이 뜨고, 적어 둔 주가 지금 주보다 앞이면 「새 측정이 나왔습니다」가 붙는다
4) 걸러 본 쪽(?f=zero)은 적어 둔 것을 바꾸지 않는다
5) 건물 쪽(/b/{번호})도 같다: AI가 부른 층을 적어 두고, 새 주에 다시 열면 새로 불린 층과 빠진 층을 알린다. 위치로 여는 /here 는 적지 않는다"""
import json, sys
BASE = sys.argv[1].rstrip('/')
if len(sys.argv) > 2:
    sys.path.insert(0, sys.argv[2])
    import nogpu  # noqa: F401  (잠금·낮은 우선순위)
    ARGS = nogpu.NOGPU_ARGS
else:
    ARGS = ['--disable-gpu']
from playwright.sync_api import sync_playwright

Q = '/q/services-health-dermatology--seoul-gangnam'
SLUG = Q[3:]
fails = []
def check(ok, what):
    print(('통과 ' if ok else '실패 ') + what)
    if not ok: fails.append(what)

with sync_playwright() as p:
    b = p.chromium.launch(channel='msedge', headless=True, args=ARGS)
    ctx = b.new_context(viewport={'width': 390, 'height': 780}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='ko-KR')
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE + Q, wait_until='load'); pg.wait_for_timeout(200)
    seen = json.loads(pg.evaluate("localStorage.getItem('ganpan.seen.v1') || '{}'"))
    floors = pg.evaluate("document.querySelectorAll('.bldg[data-q] > li.floor').length")
    check(pg.evaluate("document.getElementById('since').hidden") is True, '처음 열면 알림이 없다')
    check(SLUG in seen and len(seen[SLUG]['ids']) == floors and seen[SLUG]['t'] == '강남 피부과', f'불린 병원 {floors}곳과 제목을 이 기기에 적는다')
    week = seen[SLUG]['w']
    # 지난주에 본 것처럼 고친다: 두 곳을 빼고(= 그 뒤 새로 불린 곳), 지금은 없는 곳 하나를 넣는다(= 빠진 곳)
    ids = list(seen[SLUG]['ids'].keys()); dropped = ids[:2]
    old = {'w': '2026-12-13', 't': seen[SLUG]['t'], 'at': 1, 'ids': {k: v for k, v in seen[SLUG]['ids'].items() if k not in dropped}}
    old['ids']['000000000000'] = '지난주에만있던의원'
    pg.evaluate("v => localStorage.setItem('ganpan.seen.v1', JSON.stringify(v))", {SLUG: old})
    pg.goto(BASE + '/', wait_until='load'); pg.wait_for_timeout(200)
    row = pg.evaluate("(document.querySelector('#recent:not([hidden]) #recent-l li') || {}).innerText || ''")
    check('강남 피부과' in row and '2026년 12월 13일 주 측정을 봄' in row and '새 측정이 나왔습니다' in row, '첫 화면: 지난번에 본 질문과 「새 측정이 나왔습니다」 — ' + row.replace('\n', ' / '))
    pg.goto(BASE + Q + '?f=zero', wait_until='load'); pg.wait_for_timeout(200)
    check(json.loads(pg.evaluate("localStorage.getItem('ganpan.seen.v1')"))[SLUG]['w'] == '2026-12-13', '걸러 본 쪽은 적어 둔 것을 바꾸지 않는다')
    pg.goto(BASE + Q, wait_until='load'); pg.wait_for_timeout(200)
    text = pg.evaluate("document.getElementById('since').hidden ? '' : document.getElementById('since').innerText")
    check('2026년 12월 13일 주 측정이었습니다' in text and '새로 불린 곳 2곳' in text and '빠진 곳 1곳' in text and '빠진 곳: 지난주에만있던의원' in text, '다시 열면 알림 — ' + text.replace('\n', ' / '))
    tags = pg.evaluate("[...document.querySelectorAll('.floor__new')].map(e => e.closest('li').id)")
    check(sorted(tags) == sorted('h-' + i for i in dropped), '새로 불린 두 층에 표시가 붙는다')
    over = pg.evaluate("[...document.querySelectorAll('main *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).length")
    check(over == 0, '알림이 떠도 가로로 넘치지 않는다')
    now = json.loads(pg.evaluate("localStorage.getItem('ganpan.seen.v1')"))[SLUG]
    check(now['w'] == week and len(now['ids']) == floors, '본 뒤에는 이번 주 목록으로 바꿔 적는다')
    pg.reload(wait_until='load'); pg.wait_for_timeout(200)
    check(pg.evaluate("document.getElementById('since').hidden") is True, '같은 주를 다시 열면 알림이 없다')
    pg.goto(BASE + '/', wait_until='load'); pg.wait_for_timeout(200)
    row = pg.evaluate("(document.querySelector('#recent:not([hidden]) #recent-l li') || {}).innerText || ''")
    check('강남 피부과' in row and '새 측정이 나왔습니다' not in row, '첫 화면: 이번 주를 본 뒤에는 「새 측정」 표시가 없다')
    # 5) 건물 쪽(/b/{번호}): 처음 열면 알림이 없고 AI가 부른 층을 적는다. 적어 둔 주를 한 주 앞으로 돌리고 한 층을 빼고 없는 층 하나를 넣으면 알림이 뜬다
    pg.goto(BASE + '/here', wait_until='load')          # 건물 쪽 주소는 예시 쪽의 「이 건물만 따로 열기」에서 얻는다
    BP = pg.locator('.act--b a[href^="/b/"]').get_attribute('href'); BK = BP[1:]
    pg.goto(BASE + BP, wait_until='load'); pg.wait_for_timeout(200)
    bseen = json.loads(pg.evaluate("localStorage.getItem('ganpan.seen.v1') || '{}'"))
    called = pg.evaluate("[...document.querySelectorAll('.bldg[data-b] > li.floor')].filter(li => li.querySelector('.who .ai')).length")
    check(pg.evaluate("document.getElementById('since').hidden") is True, '건물 쪽: 처음 열면 알림이 없다')
    check(BK in bseen and len(bseen[BK]['ids']) == called and called >= 1 and bool(bseen[BK]['t']), f'건물 쪽: AI가 부른 층 {called}곳과 건물 이름을 이 기기에 적는다')
    bdrop = list(bseen[BK]['ids'].keys())[:1]
    bold = {'w': '2026-12-13', 't': bseen[BK]['t'], 'at': 1, 'ids': {k: v for k, v in bseen[BK]['ids'].items() if k not in bdrop}}
    bold['ids']['000000000000'] = '지난주에만있던의원'
    bseen[BK] = bold
    pg.evaluate("v => localStorage.setItem('ganpan.seen.v1', JSON.stringify(v))", bseen)
    pg.goto(BASE + '/', wait_until='load'); pg.wait_for_timeout(200)
    rows = pg.evaluate("[...document.querySelectorAll('#recent:not([hidden]) #recent-l li')].map(li => li.innerText + ' -> ' + li.querySelector('a').getAttribute('href'))")
    check(any(r.endswith(BP) and '새 측정이 나왔습니다' in r for r in rows), '첫 화면: 지난번에 본 건물이 건물 쪽으로 이어지고 「새 측정이 나왔습니다」가 붙는다')
    pg.goto(BASE + BP, wait_until='load'); pg.wait_for_timeout(200)
    text = pg.evaluate("document.getElementById('since').hidden ? '' : document.getElementById('since').innerText")
    check('지난번에 이 건물을 본 것은 2026년 12월 13일 주 측정이었습니다' in text and '새로 불린 곳 1곳' in text and '빠진 곳 1곳' in text and '빠진 곳: 지난주에만있던의원' in text, '건물 쪽: 다시 열면 알림 — ' + text.replace('\n', ' / '))
    tags = pg.evaluate("[...document.querySelectorAll('.floor__new')].map(e => e.closest('li').id)")
    check(tags == ['h-' + bdrop[0]], '건물 쪽: 새로 불린 층에 표시가 붙는다')
    over = pg.evaluate("[...document.querySelectorAll('main *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).length")
    check(over == 0, '건물 쪽: 알림이 떠도 가로로 넘치지 않는다')
    if len(sys.argv) > 3:
        pg.screenshot(path=sys.argv[3].replace('.png', '-building.png'), full_page=False)
    kept = pg.evaluate("localStorage.getItem('ganpan.seen.v1')")
    pg.goto(BASE + '/here', wait_until='load'); pg.wait_for_timeout(200)
    check(pg.evaluate("localStorage.getItem('ganpan.seen.v1')") == kept, '위치·예시로 여는 쪽(/here)은 이 기기에 적지 않는다')
    if len(sys.argv) > 3:
        pg.goto(BASE + Q, wait_until='load')
        pg.evaluate("v => localStorage.setItem('ganpan.seen.v1', JSON.stringify(v))", {SLUG: old})
        pg.reload(wait_until='load'); pg.wait_for_timeout(200)
        pg.screenshot(path=sys.argv[3], full_page=False)
    check(not errs, '화면 스크립트 오류가 없다' + (' — ' + '; '.join(errs)[:200] if errs else ''))
    b.close()
print('실패 ' + str(len(fails)) + '개' if fails else '모두 통과')
sys.exit(1 if fails else 0)
