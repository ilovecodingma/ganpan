# -*- coding: utf-8 -*-
"""쪽마다 다른 공유 그림(og:image, 1200x630 PNG)을 만든다: public/og/home.png, c/*.png, r/*.png, q/*.png
실행: python -X utf8 scripts/og.py [글꼴 파일]
글꼴은 본고딕 가변 글꼴(NotoSansKR-VF.ttf, OFL)을 먼저 찾고 없으면 맑은 고딕을 쓴다. 그림에는 주마다 바뀌는 숫자를 넣지 않는다."""
import json, os, re, sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SNAP = os.path.join(ROOT, 'public', 'data', 'snap')
OUT = os.path.join(ROOT, 'public', 'og')
FONTS = [sys.argv[1]] if len(sys.argv) > 1 else [r'C:\Windows\Fonts\NotoSansKR-VF.ttf', '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', r'C:\Windows\Fonts\malgunbd.ttf']
FONT = next(f for f in FONTS if os.path.exists(f))
WALL, WALL2, FRAME, PANEL, SIGN, LIT, DARK = '#d8d2c4', '#cbc4b3', '#191a1d', '#fbfaf6', '#0f3d2e', '#ffc94d', '#2b2e34'
LEAVES = {
    'services-health-dermatology': ('피부과', '피부과'), 'services-health-plastic-surgery': ('성형외과', '성형외과'),
    'services-health-hair-transplant': ('탈모·모발이식', '피부과·성형외과'), 'services-health-orthopedics': ('정형외과', '정형외과'),
    'services-health-ophthalmology': ('안과', '안과'), 'services-health-ent': ('이비인후과', '이비인후과'),
    'services-health-urology': ('비뇨의학과', '비뇨의학과'), 'services-health-obgyn': ('산부인과', '산부인과'),
    'services-health-pediatrics': ('소아과', '소아청소년과'), 'services-health-mental': ('정신건강의학과', '정신건강의학과'),
    'services-health-fertility': ('난임', '산부인과'),
}
_cache = {}


def font(size, weight=900):
    k = (size, weight)
    if k not in _cache:
        f = ImageFont.truetype(FONT, size)
        try:
            f.set_variation_by_axes([weight])
        except Exception:
            pass
        _cache[k] = f
    return _cache[k]


def fit(d, text, size, max_w, weight=900):
    while size > 30 and d.textlength(text, font=font(size, weight)) > max_w:
        size -= 4
    return font(size, weight), size


def draw(path, big, small, lit):
    im = Image.new('RGB', (1200, 630), WALL)
    d = ImageDraw.Draw(im)
    for y in range(40, 630, 40):
        d.line([(0, y), (1200, y)], fill='#cdc6b6', width=1)
    d.rectangle([0, 0, 1200, 92], fill=FRAME)
    d.text((48, 22), '간판의', font=font(44), fill='#ffffff')
    d.text((48 + d.textlength('간판의', font=font(44)) + 14, 44), '작은 글씨', font=font(22, 700), fill='#ffffff')
    # 간판: 큰 이름 + 절반 크기 글씨
    x0, y0, x1, y1 = 60, 150, 1140, 430
    d.rectangle([x0, y0 + 14, x1, y1 + 14], fill='#9d9788')
    d.rectangle([x0, y0, x1, y1], fill=PANEL, outline=FRAME, width=6)
    f, size = fit(d, big, 124, x1 - x0 - 90)
    d.text((x0 + 44, y0 + 34 + (124 - size) // 2), big, font=f, fill=SIGN)
    fs, _ = fit(d, small, max(40, size // 2), x1 - x0 - 90, 700)
    d.text((x0 + 48, y1 - 84), small, font=fs, fill=SIGN)
    # 창문: 불 켜진 창 = 전문의
    for i in range(6):
        x = 60 + i * 74
        on = i < lit
        if on:
            d.rectangle([x - 5, 475, x + 61, 571], fill='#ecd9a0')
        d.rectangle([x, 480, x + 56, 566], fill=LIT if on else DARK, outline=FRAME, width=6)
    d.text((540, 492), '불 켜진 창 하나가 전문의 한 명', font=font(30, 700), fill=FRAME)
    d.text((540, 536), '출처: GenRank.com · 건강보험심사평가원', font=font(24, 500), fill='#4a463e')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.quantize(colors=24, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(path, optimize=True)


def main():
    index = json.load(open(os.path.join(SNAP, 'index.json'), encoding='utf-8'))
    regions = json.load(open(os.path.join(SNAP, 'regions.json'), encoding='utf-8'))
    n = 0
    draw(os.path.join(OUT, 'home.png'), 'AI가 추천한 병원', '그 과 전문의가 있는지 등록 자료로 봅니다', 3); n += 1
    for k in index['leaves']:
        label, word = LEAVES[k]
        draw(os.path.join(OUT, 'c', k + '.png'), label + ' 추천', 'AI가 부른 병원에 %s 전문의가 있나' % word, 3); n += 1
    for r in regions:
        draw(os.path.join(OUT, 'r', r['slug'] + '.png'), r['name'] + ' 병원 추천', 'AI가 부른 병원, 진료과별 전문의 수', 3); n += 1
    for slug in index['qs']:
        q = json.load(open(os.path.join(SNAP, 'q', slug + '.json'), encoding='utf-8'))
        head = re.sub(r'\s*(추천해\s*줘|추천)\s*$', '', q['text']).strip()
        word = LEAVES[q['leaf']][1]
        # 창문 수는 그 쪽마다 달라 보이게 이름 길이로만 정한다(주마다 바뀌는 값은 쓰지 않는다)
        draw(os.path.join(OUT, 'q', slug + '.png'), head + ' 추천', 'AI가 부른 병원에 %s 전문의가 있나' % word, 2 + len(head) % 3); n += 1
    print('그림', n, '글꼴', os.path.basename(FONT))


if __name__ == '__main__':
    main()
