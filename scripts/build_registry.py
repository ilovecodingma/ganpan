# -*- coding: utf-8 -*-
"""건강보험심사평가원 「전국 병의원 및 약국 현황」 zip 을 읽어 public/data/reg, public/data/near 를 만든다.

받는 곳: 공공데이터포털 https://www.data.go.kr/data/15051059/fileData.do (공공누리 1유형, 출처표시)
실행:   python -I -X utf8 scripts/build_registry.py <받은 zip 경로> [기준월 예: 2026-09]
받은 파일은 자료로만 읽는다. 이 스크립트는 zip 안의 CSV 두 개(1. 병원정보, 5. 진료과목정보)와 특수진료·전문병원 표만 쓴다.
"""
import csv, hashlib, io, json, os, sys, zipfile

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'data')
# 이 작품이 다루는 진료과목(심평원 진료과목코드명)
SUBJECTS = ['피부과', '성형외과', '정형외과', '안과', '이비인후과', '비뇨의학과', '산부인과', '소아청소년과', '정신건강의학과']
SIDO = {'서울': 'seoul', '부산': 'busan', '대구': 'daegu', '인천': 'incheon', '광주': 'gwangju', '대전': 'daejeon', '울산': 'ulsan',
        '세종시': 'sejong', '경기': 'gyeonggi', '강원': 'gangwon', '충북': 'chungbuk', '충남': 'chungnam', '전북': 'jeonbuk',
        '전남': 'jeonnam', '경북': 'gyeongbuk', '경남': 'gyeongnam', '제주': 'jeju'}
SKIP_KIND = {'보건진료소', '보건지소', '조산원'}


def members(z):
    out = {}
    for i in z.infolist():
        try:
            n = i.filename.encode('cp437').decode('cp949')
        except Exception:
            n = i.filename
        out[n.split('.')[0]] = i
    return out


def rows(z, info):
    raw = z.open(info).read()
    try:
        txt = raw.decode('cp949')
    except UnicodeDecodeError:
        txt = raw.decode('utf-8-sig', 'replace')
    r = csv.reader(io.StringIO(txt))
    head = next(r)
    for x in r:
        if len(x) >= len(head):
            yield dict(zip(head, x))


def num(v):
    try:
        return int(float(v))
    except Exception:
        return 0


def sido_slug(sido, sgg):
    """2026년 자료에는 시도 칸에 「전남광주」가 섞여 있다. 시군구 이름으로 다시 나눈다."""
    if sido in ('전남광주', '광주', '전남'):
        return 'gwangju' if sgg.startswith('광주') else 'jeonnam'
    return SIDO.get(sido)


def main():
    src = sys.argv[1]
    month = sys.argv[2] if len(sys.argv) > 2 else ''
    z = zipfile.ZipFile(src)
    m = members(z)
    subj = {}          # code -> {과목: 전문의 수}
    for r in rows(z, m['5']):
        nm = r['진료과목코드명']
        if nm in SUBJECTS:
            subj.setdefault(r['암호화요양기호'], {})[str(SUBJECTS.index(nm))] = num(r['과목별 전문의수'])
    flags = {}
    for r in rows(z, m['10']):
        if r['검색코드명'] == '난임시술(인공)':
            flags.setdefault(r['암호화요양기호'], set()).add('I')
        elif r['검색코드명'] == '난임시술(체외)':
            flags.setdefault(r['암호화요양기호'], set()).add('V')
    spec = {}
    for r in rows(z, m['11']):
        spec.setdefault(r['암호화요양기호'], []).append(r['검색코드명'])
    shards = {}        # (sido, sgg) -> rows
    near = {}          # (과목 번호, sido) -> rows
    seen = set()
    total = 0
    for r in rows(z, m['1']):
        code = r['암호화요양기호']
        kind = r['종별코드명']
        if code in seen or kind in SKIP_KIND:
            continue
        seen.add(code)
        sgg = r['시군구코드명'].strip() or r['시도코드명'].strip()
        slug = sido_slug(r['시도코드명'].strip(), sgg)
        if not slug:
            continue
        hid = hashlib.sha1(code.encode()).hexdigest()[:12]
        doctors = num(r['총의사수'])
        gp = num(r['의과일반의 인원수']) + num(r['치과일반의 인원수']) + num(r['한방일반의 인원수'])
        sp = num(r['의과전문의 인원수']) + num(r['치과전문의 인원수']) + num(r['한방전문의 인원수'])
        try:
            x = round(float(r['좌표(X)']), 5); y = round(float(r['좌표(Y)']), 5)
        except Exception:
            x = y = 0
        fl = ''.join(sorted(flags.get(code, ())))
        row = [hid, r['요양기관명'].strip(), kind, r['읍면동'].strip(), r['주소'].strip(), r['전화번호'].strip(),
               r['개설일자'][:7], doctors, gp, sp, subj.get(code, {}), x, y, fl, spec.get(code, [])]
        shards.setdefault((slug, sgg), []).append(row)
        total += 1
        for k, n in subj.get(code, {}).items():
            if n > 0 and x and y:
                near.setdefault((k, slug), []).append([hid, row[1], sgg, row[4], row[5], n, x, y])
    index = {'month': month, 'source': '건강보험심사평가원 전국 병의원 및 약국 현황', 'subjects': SUBJECTS, 'sidos': {}}
    for (slug, sgg), rs in sorted(shards.items()):
        s = index['sidos'].setdefault(slug, [])
        s.append(sgg)
        d = os.path.join(OUT, 'reg', slug)
        os.makedirs(d, exist_ok=True)
        rs.sort(key=lambda a: (a[1], a[0]))
        json.dump({'sido': slug, 'sgg': sgg, 'rows': rs}, open(os.path.join(d, '%d.json' % (len(s) - 1)), 'w', encoding='utf-8'),
                  ensure_ascii=False, separators=(',', ':'))
    json.dump(index, open(os.path.join(OUT, 'reg', 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    for (k, slug), rs in near.items():
        d = os.path.join(OUT, 'near', k)
        os.makedirs(d, exist_ok=True)
        json.dump(rs, open(os.path.join(d, slug + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('기관', total, '시군구 조각', len(shards), '근처 조각', len(near))


if __name__ == '__main__':
    main()
