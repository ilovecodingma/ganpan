# -*- coding: utf-8 -*-
"""「맞혀 보기」를 창 없는 브라우저로 확인한다(화면 스크립트 public/static/app.js).
실행: python -X utf8 scripts/quiz.py http://127.0.0.1:8787 [잠금 도구 폴더] [화면 그림 경로]
1) 처음에는 답이 접혀 있고 맞힌 수가 보이지 않는다
2) 이름마다 고르면 그 병원의 간판이 펼쳐지고 「맞혔습니다/아닙니다」가 붙으며 단추는 다시 눌리지 않는다
3) 다 고르면 맞힌 수가 뜨고, 「결과 복사」에 맞힌 수가 든 글이 들어간다
4) 휴대폰 폭에서 가로로 넘치지 않는다
5) 「다음 문제」를 누르면 다른 질문의 문제가 열린다"""
import sys
BASE = sys.argv[1].rstrip('/')
if len(sys.argv) > 2:
    sys.path.insert(0, sys.argv[2])
    import nogpu  # noqa: F401  (잠금·낮은 우선순위)
    ARGS = nogpu.NOGPU_ARGS
else:
    ARGS = ['--disable-gpu']
from playwright.sync_api import sync_playwright

Q = '/quiz/services-health-dermatology--seoul-gangnam'
fails = []
def check(ok, what):
    print(('통과 ' if ok else '실패 ') + what)
    if not ok: fails.append(what)

with sync_playwright() as p:
    b = p.chromium.launch(channel='msedge', headless=True, args=ARGS)
    pg = b.new_page(viewport={'width': 360, 'height': 780}, device_scale_factor=2)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE + Q, wait_until='networkidle')
    items = pg.locator('.quiz__q')
    n = items.count()
    check(n >= 2, f'문제 {n}개')
    check(pg.locator('.quiz__ans[open]').count() == 0 and pg.locator('#quizScore').is_hidden(), '처음에는 답이 접혀 있고 맞힌 수가 없다')
    want = 0
    for i in range(n):
        li = items.nth(i)
        a = li.get_attribute('data-a')
        g = '1' if i % 2 == 0 else '0'           # 번갈아 고른다
        if g == a: want += 1
        li.locator(f'[data-g="{g}"]').click()
        ok = li.locator('.quiz__ans').get_attribute('open') is not None and li.locator('.quiz__r').inner_text() == ('맞혔습니다.' if g == a else '아닙니다.')
        if i == 0:
            check(ok, f'고르면 간판이 펼쳐지고 결과가 붙는다 — {li.locator(".quiz__r").inner_text()}')
            check(li.locator('[data-g="1"]').is_disabled() and li.locator('[data-g="0"]').is_disabled(), '고른 뒤에는 단추가 다시 눌리지 않는다')
            check(li.locator('.sign').count() == 1 and li.locator('.win').count() == 1, '펼친 답에 간판과 창이 있다')
        elif not ok:
            check(False, f'{i + 1}번 문제의 결과')
    score = pg.locator('#quizScore')
    check(score.is_visible() and pg.locator('.quiz__n').inner_text() == f'{n}곳 중 {want}곳을 맞혔습니다.', f'다 고르면 맞힌 수 — {pg.locator(".quiz__n").inner_text()}')
    share = pg.locator('#quizShare').get_attribute('data-copy') or ''
    check(f'{n}곳 중 {want}곳 맞힘' in share and '/quiz/services-health-dermatology--seoul-gangnam' in share and '{n}' not in share, '「결과 복사」 글에 맞힌 수와 주소가 들어간다')
    check(pg.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), '가로로 넘치지 않는다')
    small = pg.evaluate("[...document.querySelectorAll('.quiz .btn, #quizScore .btn')].filter(e => e.getBoundingClientRect().height < 44).length")
    check(small == 0, '단추 높이 44px 이상')
    if len(sys.argv) > 3:
        pg.screenshot(path=sys.argv[3], full_page=True)
    nxt = pg.locator('#quizScore a[href^="/quiz/"]')
    ok = nxt.count() == 1 and nxt.inner_text().startswith('다음 문제: ')
    check(ok, '다 고른 뒤 「다음 문제」가 있다' + (' — ' + nxt.inner_text() if ok else ''))
    if ok:
        href = nxt.get_attribute('href')
        nxt.click(); pg.wait_for_load_state('networkidle')
        check(pg.url.endswith(href) and href != Q and pg.locator('.quiz__q').count() >= 2 and pg.locator('#quizScore').is_hidden(), '「다음 문제」를 누르면 다른 질문의 문제가 열린다 — ' + pg.locator('h1').inner_text().replace('\n', ' '))
    check(not errs, '화면 스크립트 오류가 없다' + (': ' + '; '.join(errs) if errs else ''))
    b.close()
print('모두 통과' if not fails else f'실패 {len(fails)}건')
sys.exit(1 if fails else 0)
