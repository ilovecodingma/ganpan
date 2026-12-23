# -*- coding: utf-8 -*-
"""휴대폰 폭에서 실제 배치를 재고 화면을 찍는다. 결과: docs/shots/*.png, docs/phone.json
실행: python -X utf8 scripts/phone.py http://127.0.0.1:8799 [잠금 도구 폴더]
창을 띄우지 않고(headless) GPU 없이 돈다. 잠금 도구 폴더를 주면 그 안의 nogpu.py 로 한 번에 하나만 돌린다."""
import json, os, sys
BASE = sys.argv[1].rstrip('/')
if len(sys.argv) > 2:
    sys.path.insert(0, sys.argv[2])
    import nogpu  # noqa: F401  (잠금·낮은 우선순위)
    ARGS = nogpu.NOGPU_ARGS
else:
    ARGS = ['--disable-gpu']
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'docs', 'shots')
os.makedirs(OUT, exist_ok=True)
PAGES = [
    ('home', '/'),
    ('question', '/q/services-health-dermatology--seoul-gangnam'),
    ('question-zero', '/q/services-health-dermatology--seoul-gangnam?f=zero'),
    ('category', '/c/services-health-dermatology'),
    ('region', '/r/busan-haeundae'),
    ('find', '/find?sgg=busan.15&leaf=services-health-dermatology&q='),
    ('empty', '/find?sgg=jeju.0&leaf=services-health-fertility&q=%EC%97%86%EB%8A%94%EC%9D%B4%EB%A6%84'),
    ('notfound', '/q/services-health-dermatology--nowhere'),
    ('about', '/about'),
    ('my', '/my'),
    ('check', '/check'),
    ('check-result', '/check?ex=1'),
    ('quiz', '/quiz/services-health-dermatology--seoul-gangnam'),
    ('here', '/here'),
]
# 병원 쪽은 질문 쪽의 첫 층에서 주소를 얻는다(등록 자료 달이 바뀌어도 그대로 돈다)
import re, urllib.request
_m = re.search(r'href="(/h/[0-9a-f]{12})', urllib.request.urlopen(BASE + PAGES[1][1], timeout=30).read().decode('utf-8'))
if _m:
    PAGES.append(('clinic', _m.group(1)))
_b = re.search(r'href="(/b/[0-9a-f]{12})"', urllib.request.urlopen(BASE + '/here', timeout=30).read().decode('utf-8'))
if _b:
    PAGES.append(('building', _b.group(1)))
WIDTHS = [360, 390, 412]
LABEL = {'home': '첫 화면', 'question': '질문', 'question-zero': '질문(전문의 없는 곳만)', 'category': '진료과', 'region': '지역', 'find': '이름으로 찾기', 'empty': '빈 결과',
         'notfound': '없는 주소', 'about': '자료와 방법', 'my': '내 후보', 'clinic': '병원', 'check': '받은 답 확인', 'check-result': '받은 답 확인(예시 결과)', 'quiz': '맞혀 보기', 'here': '지금 서 있는 건물(예시 자리)', 'building': '건물 한 채'}
MEASURE = """() => {
  const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return {w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left)}; };
  const fs = (sel) => { const e = document.querySelector(sel); return e ? parseFloat(getComputedStyle(e).fontSize) : null; };
  const small = [...document.querySelectorAll('a.btn, button.btn, .chip, .nav a, .pick select, .pick input, .pick textarea')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect()).filter((r) => r.height < 36 || r.width < 36).length;
  const over = [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).length;
  return {
    viewport: window.innerWidth, scrollWidth: document.documentElement.scrollWidth, overflowing: over, smallTargets: small,
    h1: box('.h1'), h1Font: fs('.h1'), sign: box('.bldg .sign'), signName: fs('.bldg .sign__nm'), signSmall: fs('.bldg .sign__jr'),
    firstFloor: box('.bldg .floor'), window: box('.win i'), btn: box('.act .btn'), bodyFont: fs('body'), facts: fs('.facts'),
    firstFloorTop: (document.querySelector('.bldg .floor') || document.body).getBoundingClientRect().top + window.scrollY,
  };
}"""
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(channel='msedge', headless=True, args=ARGS)
    for w in WIDTHS:
        ctx = b.new_context(viewport={'width': w, 'height': 780}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='ko-KR')
        pg = ctx.new_page()
        for name, path in PAGES:
            pg.goto(BASE + path, wait_until='load')
            pg.wait_for_timeout(150)
            res['%s@%d' % (name, w)] = pg.evaluate(MEASURE)
            if w == 390 or name in ('question', 'home'):
                pg.screenshot(path=os.path.join(OUT, '%s-%d.png' % (name, w)), full_page=False)
            if w == 390 and name in ('question', 'home', 'category', 'check-result'):
                pg.screenshot(path=os.path.join(OUT, '%s-%d-full.png' % (name, w)), full_page=True)
        ctx.close()
    b.close()
json.dump(res, open(os.path.join(ROOT, 'docs', 'phone.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
def cell(v, key, sub=None):
    x = v.get(key)
    if x is None:
        return '-'
    return str(x[sub]) if sub else (('%g' % x) if isinstance(x, float) else str(x))

lines = ['# 휴대폰 화면 폭에서 잰 실제 배치', '',
         '`scripts/phone.py` 가 창 없는 브라우저(Edge, GPU 없이)로 폭 360·390·412px 에서 쪽을 열어 잰 값이다. 손으로 적은 숫자는 없다.',
         '원본 값은 `docs/phone.json`, 화면은 `docs/shots/` 에 있다. 다시 재려면 `npm run dev` 를 띄우고 `npm run phone -- http://127.0.0.1:8787`.', '',
         '## 질문 쪽 (`/q/services-health-dermatology--seoul-gangnam`)', '',
         '| 폭 | 가로 넘침 | 화면 밖으로 나간 요소 | 36px 보다 작은 단추 | 제목 글자 | 간판 폭×높이 | 간판 이름 글자 | 「진료과목」 글자 | 창 하나 | 단추 높이 | 본문 글자 | 첫 층이 시작하는 높이 |',
         '|---|---|---|---|---|---|---|---|---|---|---|---|']
for w in WIDTHS:
    v = res['question@%d' % w]; z = res['question-zero@%d' % w]
    lines.append('| %dpx | %s | %d | %d | %spx | %s×%s | %spx | %spx | %s×%s | %spx | %spx | %dpx |' % (
        w, '없음' if v['scrollWidth'] <= v['viewport'] else '%dpx' % (v['scrollWidth'] - v['viewport']), v['overflowing'], v['smallTargets'],
        cell(v, 'h1Font'), cell(z, 'sign', 'w'), cell(z, 'sign', 'h'), cell(z, 'signName'), cell(z, 'signSmall'),
        cell(v, 'window', 'w'), cell(v, 'window', 'h'), cell(v, 'btn', 'h'), cell(v, 'bodyFont'), round(v['firstFloorTop'])))
lines += ['', '간판 값은 전문의 없는 층만 걸러 본 쪽의 첫 간판(「진료과목」 작은 글씨가 붙은 간판)에서 쟀다. 이름이 열 글자를 넘는 간판은 글자를 줄여 한 줄에 담는다.',
          '「진료과목」 글자는 간판 이름 글자의 정확히 절반이다(CSS `.sign__jr{font-size:.5em}`, 의료법 시행규칙 제42조의 2분의 1 이내).',
          '단추는 모두 높이 44px 이상(`.btn{min-height:44px}`), 고르기 상자는 48px·글자 16px(아이폰에서 눌렀을 때 화면이 확대되지 않는 크기).', '',
          '## 쪽마다 넘침 검사', '', '| 쪽 | 360px | 390px | 412px |', '|---|---|---|---|']
for name, path in PAGES:
    row = []
    for w in WIDTHS:
        v = res['%s@%d' % (name, w)]
        ok = v['scrollWidth'] <= v['viewport'] and not v['overflowing'] and not v['smallTargets']
        row.append('넘침 없음' if ok else '넘침 %d · 작은 단추 %d' % (v['overflowing'], v['smallTargets']))
    lines.append('| %s `%s` | %s |' % (LABEL.get(name, name), path.split('?')[0] + ('?…' if '?' in path else ''), ' | '.join(row)))
lines += ['', '재는 방법: 쪽을 연 뒤 `document.documentElement.scrollWidth` 가 화면 폭보다 큰지, `main` 안에서 오른쪽 끝이 화면 밖으로 나간 요소가 몇 개인지, 단추·고르기 상자 가운데 높이나 폭이 36px 보다 작은 것이 몇 개인지 센다.']
lines += ['', '## 화면', '', '| 첫 화면 390px | 질문 쪽 390px | 전문의 없는 층만 390px |', '|---|---|---|',
          '| ![첫 화면](shots/home-390.png) | ![질문 쪽](shots/question-390.png) | ![걸러 보기](shots/question-zero-390.png) |', '',
          '| 카테고리 390px | 이름으로 찾기 390px | 빈 결과 390px | 없는 주소 390px |', '|---|---|---|---|',
          '| ![카테고리](shots/category-390.png) | ![찾기](shots/find-390.png) | ![빈 결과](shots/empty-390.png) | ![없는 주소](shots/notfound-390.png) |', '',
          '| 병원 쪽 390px | 지역 쪽 390px | 내 후보(비었을 때) 390px | 자료와 방법 390px |', '|---|---|---|---|',
          '| ![병원 쪽](shots/clinic-390.png) | ![지역](shots/region-390.png) | ![내 후보](shots/my-390.png) | ![자료와 방법](shots/about-390.png) |', '',
          '| 받은 답 확인 390px | 받은 답 확인(예시 결과) 390px | 맞혀 보기 390px | 지금 서 있는 건물 390px |', '|---|---|---|---|',
          '| ![받은 답 확인](shots/check-390.png) | ![예시 결과](shots/check-result-390.png) | ![맞혀 보기](shots/quiz-390.png) | ![지금 서 있는 건물](shots/here-390.png) |', '',
          '폭 360·412px 화면: `shots/home-360.png`, `shots/home-412.png`, `shots/question-360.png`, `shots/question-412.png`. 긴 화면 전체: `shots/home-390-full.png`, `shots/question-390-full.png`, `shots/category-390-full.png`, `shots/check-result-390-full.png`.', '']
open(os.path.join(ROOT, 'docs', 'phone.md'), 'w', encoding='utf-8').write('\n'.join(lines))
bad = {k: v for k, v in res.items() if v['scrollWidth'] > v['viewport'] or v['overflowing'] or v['smallTargets']}
print('쪽×폭', len(res), '넘침·작은 단추 있는 곳', len(bad))
for k, v in bad.items():
    print(' ', k, 'scrollWidth', v['scrollWidth'], 'overflow', v['overflowing'], 'small', v['smallTargets'])
