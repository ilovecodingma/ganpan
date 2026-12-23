# 휴대폰 화면 폭에서 잰 실제 배치

`scripts/phone.py` 가 창 없는 브라우저(Edge, GPU 없이)로 폭 360·390·412px 에서 쪽을 열어 잰 값이다. 손으로 적은 숫자는 없다.
원본 값은 `docs/phone.json`, 화면은 `docs/shots/` 에 있다. 다시 재려면 `npm run dev` 를 띄우고 `npm run phone -- http://127.0.0.1:8787`.

## 질문 쪽 (`/q/services-health-dermatology--seoul-gangnam`)

| 폭 | 가로 넘침 | 화면 밖으로 나간 요소 | 36px 보다 작은 단추 | 제목 글자 | 간판 폭×높이 | 간판 이름 글자 | 「진료과목」 글자 | 창 하나 | 단추 높이 | 본문 글자 | 첫 층이 시작하는 높이 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 360px | 없음 | 0 | 0 | 25.2px | 256×70 | 22.68px | 11.34px | 20×24 | 48px | 16px | 605px |
| 390px | 없음 | 0 | 0 | 27.3px | 286×73 | 24.57px | 12.285px | 20×24 | 48px | 16px | 562px |
| 412px | 없음 | 0 | 0 | 28.84px | 308×76 | 25.956px | 12.978px | 20×24 | 48px | 16px | 517px |

간판 값은 전문의 없는 층만 걸러 본 쪽의 첫 간판(「진료과목」 작은 글씨가 붙은 간판)에서 쟀다. 이름이 열 글자를 넘는 간판은 글자를 줄여 한 줄에 담는다.
「진료과목」 글자는 간판 이름 글자의 정확히 절반이다(CSS `.sign__jr{font-size:.5em}`, 의료법 시행규칙 제42조의 2분의 1 이내).
단추는 모두 높이 44px 이상(`.btn{min-height:44px}`), 고르기 상자는 48px·글자 16px(아이폰에서 눌렀을 때 화면이 확대되지 않는 크기).

## 쪽마다 넘침 검사

| 쪽 | 360px | 390px | 412px |
|---|---|---|---|
| 첫 화면 `/` | 넘침 없음 | 넘침 없음 | 넘침 없음 |
| 질문 `/q/services-health-dermatology--seoul-gangnam` | 넘침 없음 | 넘침 없음 | 넘침 없음 |
| 질문(전문의 없는 곳만) `/q/services-health-dermatology--seoul-gangnam?…` | 넘침 없음 | 넘침 없음 | 넘침 없음 |
| 진료과 `/c/services-health-dermatology` | 넘침 없음 | 넘침 없음 | 넘침 없음 |
| 지역 `/r/busan-haeundae` | 넘침 없음 | 넘침 없음 | 넘침 없음 |
| 이름으로 찾기 `/find?…` | 넘침 없음 | 넘침 없음 | 넘침 없음 |
| 빈 결과 `/find?…` | 넘침 없음 | 넘침 없음 | 넘침 없음 |
| 없는 주소 `/q/services-health-dermatology--nowhere` | 넘침 없음 | 넘침 없음 | 넘침 없음 |
| 자료와 방법 `/about` | 넘침 없음 | 넘침 없음 | 넘침 없음 |
| 내 후보 `/my` | 넘침 없음 | 넘침 없음 | 넘침 없음 |
| 받은 답 확인 `/check` | 넘침 없음 | 넘침 없음 | 넘침 없음 |
| 받은 답 확인(예시 결과) `/check?…` | 넘침 없음 | 넘침 없음 | 넘침 없음 |
| 맞혀 보기 `/quiz/services-health-dermatology--seoul-gangnam` | 넘침 없음 | 넘침 없음 | 넘침 없음 |
| 지금 서 있는 건물(예시 자리) `/here` | 넘침 없음 | 넘침 없음 | 넘침 없음 |
| 병원 `/h/55f68395e46f` | 넘침 없음 | 넘침 없음 | 넘침 없음 |
| 건물 한 채 `/b/7f253fb6bf5a` | 넘침 없음 | 넘침 없음 | 넘침 없음 |

재는 방법: 쪽을 연 뒤 `document.documentElement.scrollWidth` 가 화면 폭보다 큰지, `main` 안에서 오른쪽 끝이 화면 밖으로 나간 요소가 몇 개인지, 단추·고르기 상자 가운데 높이나 폭이 36px 보다 작은 것이 몇 개인지 센다.

## 화면

| 첫 화면 390px | 질문 쪽 390px | 전문의 없는 층만 390px |
|---|---|---|
| ![첫 화면](shots/home-390.png) | ![질문 쪽](shots/question-390.png) | ![걸러 보기](shots/question-zero-390.png) |

| 카테고리 390px | 이름으로 찾기 390px | 빈 결과 390px | 없는 주소 390px |
|---|---|---|---|
| ![카테고리](shots/category-390.png) | ![찾기](shots/find-390.png) | ![빈 결과](shots/empty-390.png) | ![없는 주소](shots/notfound-390.png) |

| 병원 쪽 390px | 지역 쪽 390px | 내 후보(비었을 때) 390px | 자료와 방법 390px |
|---|---|---|---|
| ![병원 쪽](shots/clinic-390.png) | ![지역](shots/region-390.png) | ![내 후보](shots/my-390.png) | ![자료와 방법](shots/about-390.png) |

| 받은 답 확인 390px | 받은 답 확인(예시 결과) 390px | 맞혀 보기 390px | 지금 서 있는 건물 390px |
|---|---|---|---|
| ![받은 답 확인](shots/check-390.png) | ![예시 결과](shots/check-result-390.png) | ![맞혀 보기](shots/quiz-390.png) | ![지금 서 있는 건물](shots/here-390.png) |

폭 360·412px 화면: `shots/home-360.png`, `shots/home-412.png`, `shots/question-360.png`, `shots/question-412.png`. 긴 화면 전체: `shots/home-390-full.png`, `shots/question-390-full.png`, `shots/category-390-full.png`, `shots/check-result-390-full.png`.
