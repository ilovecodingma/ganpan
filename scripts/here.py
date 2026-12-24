# -*- coding: utf-8 -*-
"""「지금 서 있는 건물」을 창 없는 브라우저로 확인한다(화면 스크립트 public/static/app.js, 브라우저의 위치 값은 시험용으로 정해 준다).
실행: python -X utf8 scripts/here.py http://127.0.0.1:8787 [잠금 도구 폴더] [화면 그림 폴더]
1) 첫 화면(폭 390px)의 첫 화면 높이 안에 고르기 칸, 위치 단추, 본보기 건물의 첫 간판이 들어온다
2) 위치를 허용한 채 단추를 누르면 그 자리에서 가장 가까운 병원 건물이 서고, 주소창과 화면에 좌표가 남지 않는다
3) 자리를 옮겨 다시 누르면 다른 건물이 선다
4) 위치를 허용하지 않으면 그 자리에 까닭과 예시 링크가 뜬다
5) 예시 쪽(/here)은 위치 없이 건물을 세우고, 옆 건물을 펼칠 수 있다
6) 예시 쪽의 「이 건물만 따로 열기」로 건물 쪽(/b/{번호})이 위치 없이 열리고, 알리는 글에 그 주소가 들어 있다
7) 휴대폰 폭에서 가로로 넘치지 않고 단추는 44px 이상이다"""
import os
import re
import sys
BASE = sys.argv[1].rstrip('/')
if len(sys.argv) > 2:
    sys.path.insert(0, sys.argv[2])
    import nogpu  # noqa: F401  (잠금·낮은 우선순위)
    ARGS = nogpu.NOGPU_ARGS
else:
    ARGS = ['--disable-gpu']
SHOTS = sys.argv[3] if len(sys.argv) > 3 else ''
from playwright.sync_api import sync_playwright

A = {'latitude': 37.50498, 'longitude': 127.04916}    # 서울 선릉역 사거리
B = {'latitude': 35.15775, 'longitude': 129.05920}    # 부산 서면역
fails = []
def check(ok, what):
    print(('통과 ' if ok else '실패 ') + what)
    if not ok: fails.append(what)

def tidy(pg, what):
    check(pg.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), what + ': 가로로 넘치지 않는다')
    small = pg.evaluate("[...document.querySelectorAll('main .btn, main summary, main select')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).length")
    check(small == 0, what + ': 누르는 곳 높이 44px 이상')

with sync_playwright() as p:
    b = p.chromium.launch(channel='msedge', headless=True, args=ARGS)
    ctx = b.new_context(viewport={'width': 390, 'height': 780}, device_scale_factor=2, geolocation=A, permissions=['geolocation'])
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))

    # 1) 첫 화면
    pg.goto(BASE + '/', wait_until='networkidle')
    box = lambda sel: pg.locator(sel).first.bounding_box()
    pick = box('.pick--home .btn'); here = box('form.here .btn'); sign = box('.bldg--demo .sign')
    check(pick and pick['y'] + pick['height'] <= 780, f"첫 화면 높이 안에 「간판 보기」 단추 — 아래 끝 {round(pick['y'] + pick['height'])}px")
    check(here and here['y'] + here['height'] <= 780, f"첫 화면 높이 안에 위치 단추 — 아래 끝 {round(here['y'] + here['height'])}px")
    check(sign and sign['y'] + sign['height'] <= 780, f"첫 화면 높이 안에 본보기 건물의 첫 간판 — 아래 끝 {round(sign['y'] + sign['height'])}px")
    dark = box('.bldg--demo .floor--off .win')
    check(dark and dark['y'] + dark['height'] <= 780, f"첫 화면 높이 안에 전문의가 없는 층의 꺼진 창 — 아래 끝 {round(dark['y'] + dark['height']) if dark else '없음'}px")
    check(pg.locator('.bldg--demo .floor').count() >= 2 and pg.locator('.bldg--demo .win').count() >= 2, f"본보기 건물에 층 {pg.locator('.bldg--demo .floor').count()}개와 창")
    tidy(pg, '첫 화면')
    if SHOTS: pg.screenshot(path=os.path.join(SHOTS, 'home-390.png'))

    # 2) 위치 단추 → 가장 가까운 건물
    with pg.expect_navigation():
        pg.locator('form.here .btn').click()
    lead = pg.locator('.lead').first.inner_text()
    check(pg.url.rstrip('/') == BASE + '/here', f'주소는 /here 그대로(물음표 뒤에 아무것도 없다) — {pg.url.replace(BASE, "")}')
    check('강남구' in lead and ('앞입니다' in lead or '가장 가까운 병원 건물은' in lead), '선릉역 사거리에서 누르면 강남구의 건물이 선다 — ' + lead[:60])
    n = pg.locator('.bldg--here').first.locator('.floor').count()
    check(n >= 1, f'건물에 층 {n}개')
    check(pg.locator('.bldg--here').first.locator('.sign').count() == n, '층마다 간판이 있다')
    body = pg.locator('body').inner_text()
    check('37.50' not in body and '127.04' not in body and '37.50' not in pg.content(), '화면과 HTML 에 좌표가 남지 않는다')
    check(pg.locator('meta[name="robots"]').get_attribute('content') == 'noindex,follow' or 'noindex' in (pg.locator('meta[name="robots"]').get_attribute('content') or ''), '내 위치로 그린 쪽은 검색에 싣지 않는다')
    called = pg.locator('.bldg--here .who .ai').count()
    check(True, f'AI가 부른 곳 표시 {called}개')
    if called:
        check(pg.locator('.bldg--here .who a[href*="genrank.com"]').count() >= 1 and pg.locator('.bldg--here .who .wk').count() >= 1, '부른 곳에는 GenRank.com 링크와 측정 주가 붙는다')
    tidy(pg, '건물 쪽')
    if SHOTS: pg.screenshot(path=os.path.join(SHOTS, 'here-390.png')); pg.screenshot(path=os.path.join(SHOTS, 'here-390-full.png'), full_page=True)

    # 3) 자리를 옮겨 다시
    first = lead
    ctx.set_geolocation(B)
    with pg.expect_navigation():
        pg.locator('form.here .btn').click()
    lead = pg.locator('.lead').first.inner_text()
    check('부산진구' in lead and lead != first, '서면역으로 옮겨 다시 누르면 부산진구의 건물이 선다 — ' + lead[:60])

    # 5) 예시 쪽: 위치 없이
    pg.goto(BASE + '/here', wait_until='networkidle')
    lead = pg.locator('.lead').first.inner_text()
    check('예시로 고른 자리' in lead and pg.locator('.bldg--here .floor').count() >= 1, '예시 쪽은 위치 없이 건물을 세운다 — ' + lead[:50])
    side = pg.locator('details.side__b')
    if side.count():
        side.first.locator('summary').click()
        check(side.first.get_attribute('open') is not None and side.first.locator('.floor').count() >= 1, f'옆 건물 {side.count()}채, 누르면 펼쳐진다')
    tidy(pg, '예시 쪽')
    for w in (360, 412):
        pg.set_viewport_size({'width': w, 'height': 780})
        tidy(pg, f'예시 쪽 폭 {w}px')

    # 6) 건물 쪽(/b/{번호}): 예시 쪽의 「이 건물만 따로 열기」로 들어가 같은 건물이 위치 없이 열리는지, 알리는 글에 이 쪽 주소가 들어 있는지
    pg.set_viewport_size({'width': 390, 'height': 780})
    n_here = pg.locator('.bldg--here').first.locator('.floor').count()
    go = pg.locator('.act--b a[href^="/b/"]')
    check(go.count() == 1, '예시 쪽에 「이 건물만 따로 열기」가 있다')
    with pg.expect_navigation(wait_until='networkidle'):
        go.click()
    path = pg.url.replace(BASE, '')
    check(bool(re.fullmatch(r'/b/[0-9a-f]{12}', path)), '건물 쪽 주소는 /b/ 뒤 열두 글자 — ' + path)
    n_b = pg.locator('.bldg--here').first.locator('.floor').count()
    check(n_b >= n_here and pg.locator('form.here').count() == 0, f'건물 쪽은 위치를 묻지 않고 같은 건물을 세운다(층 {n_b}개)')
    tell = pg.locator('.act--b [data-copy]').get_attribute('data-copy') or ''
    check(tell.endswith(path) and '가운데 이번 주에 AI가 부른 곳은' in tell, '알리는 글에 센 수와 이 건물 쪽 주소가 들어 있다')
    check(pg.locator('link[rel="canonical"]').get_attribute('href').endswith(path), 'canonical 이 건물 쪽 주소다')
    if SHOTS: pg.screenshot(path=os.path.join(SHOTS, 'building-390.png'))
    tidy(pg, '건물 쪽')
    for w in (360, 412):
        pg.set_viewport_size({'width': w, 'height': 780})
        tidy(pg, f'건물 쪽 폭 {w}px')
    ctx.close()

    # 4) 위치를 허용하지 않을 때
    ctx = b.new_context(viewport={'width': 390, 'height': 780}, device_scale_factor=2)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE + '/', wait_until='networkidle')
    pg.locator('form.here .btn').click()
    st = pg.locator('form.here .geo__st')
    try:
        st.locator('a').wait_for(timeout=15000)
    except Exception:
        pass
    text = st.inner_text()
    check(('허용하지 않았습니다' in text or '받지 못했습니다' in text) and st.locator('a[href="/here"]').count() == 1, '위치를 허용하지 않으면 까닭과 예시 링크가 뜬다 — ' + text[:40])
    check(pg.url.rstrip('/') == BASE and pg.locator('form.here .btn').is_enabled(), '쪽은 그대로이고 단추는 다시 눌린다')
    check(not errs, '화면 스크립트 오류 없음' + (': ' + errs[0][:80] if errs else ''))
    b.close()

print('모두 통과' if not fails else f'실패 {len(fails)}건')
sys.exit(1 if fails else 0)
