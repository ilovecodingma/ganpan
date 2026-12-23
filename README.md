# 간판의 작은 글씨

AI에게 「강남 피부과 추천해 줘」라고 물어 받은 병원 이름을, 예약 전화를 걸기 전에 등록 자료와 맞대 보는 사이트다.
그 병원에 그 과 전문의가 몇 명 등록돼 있는지를 건물 간판과 불 켜진 창으로 보여 준다.

- 배포 주소: <!-- 배포 뒤 적는다 -->
- GenRank.com 개발·영상 공모전 2027 개발 트랙 참가작 (참가자 ilovecodingma)
- AI 답 출처: [GenRank.com](https://www.genrank.com) API v2 · 등록 자료 출처: 건강보험심사평가원 「전국 병의원 및 약국 현황」

## 누가 언제 쓰나

AI에게 동네 병원을 물어 이름 몇 개를 받은 사람이, **예약 전화를 걸기 직전**에 연다.

우리나라 간판에는 규칙이 있다. 의원을 연 의사가 전문의일 때만 이름 가운데 과목을 넣어 「○○피부과의원」이라고 쓸 수 있고(의료법 시행규칙 제40조 제4호),
그렇지 않으면 「○○의원」이라 쓰고 옆에 「진료과목 피부과」를 이름 글자의 절반 이하 크기로 적는다(제41조 제4항, 제42조).
AI 답에는 이 작은 글씨가 없다. 이 사이트는 AI가 부른 이름마다 그 작은 글씨를 되돌려 놓는다.

화면에서 바로 이어 하는 일:

1. **전화** 단추로 그 병원에 건다.
2. **물을 말 복사**: 「진료하시는 원장님이 피부과 전문의신가요?」 같은 문장을 복사해 전화나 예약 채팅에 쓴다.
3. **지도**로 위치를 본다.
4. **담기**로 후보를 모아 `/my` 에서 견준다. 다음 주 측정에서 AI가 부르는 질문이 바뀌면 표시된다.
5. **내 위치에서 가까운 순으로 보기**: 기기 위치(브라우저 위치 기능)로 그 과 전문의가 있는 가까운 곳을 다시 줄 세운다.
6. **이름으로 찾기**(`/find`): AI가 부르지 않은 병원도 등록 자료에서 찾아 같은 간판으로 본다.

## 이번 스냅샷에서 센 것

GenRank.com 2026년 12월 20일 주 측정, 심평원 2026년 9월 등록 자료. 진료과 11개 × 지역, 질문 646개, AI 6곳(ChatGPT·Claude·Gemini·구글 AI 개요·네이버 AI 브리핑·네이버 AI탭).

| 진료과 | 지역 질문 | AI가 부른 병원(중복 없이, 등록 자료와 맞은 곳) | 그 과 전문의가 없는 곳 | 비율 |
|---|---|---|---|---|
| 피부과 | 72 | 1,268 | 694 | 55% |
| 탈모·모발이식 | 40 | 538 | 356 | 66% |
| 성형외과 | 55 | 648 | 233 | 36% |
| 정형외과 | 72 | 1,349 | 267 | 20% |
| 난임 | 20 | 190 | 29 | 15% |
| 비뇨의학과 | 66 | 765 | 70 | 9% |
| 소아과 | 50 | 847 | 73 | 9% |
| 이비인후과 | 70 | 1,088 | 67 | 6% |
| 안과 | 70 | 877 | 37 | 4% |
| 정신건강의학과 | 61 | 915 | 38 | 4% |
| 산부인과 | 70 | 949 | 31 | 3% |

피부과에서 AI 서비스마다 차이가 크다. 부른 병원 가운데 피부과 전문의가 없는 곳의 비율이 ChatGPT 2%(233번 중 5번), 네이버 AI 브리핑 32%, Claude 40%, Gemini 44%, 구글 AI 개요 49%, 네이버 AI탭 84%(595번 중 502번)다.
같은 주에 피부과 답 432편 가운데 328편이 답 안에서 「전문의」라는 말을 썼다.

전체 표와 세는 방법은 [docs/facts.md](docs/facts.md). 이 숫자는 병원의 좋고 나쁨이 아니라 **답에 오른 곳의 등록 사실**이다. 전문의가 아니어도 그 과목을 진료할 수 있고, 등록 자료 뒤에 의사가 바뀌었을 수 있다. 그래서 화면은 판정 대신 「전화로 물을 말」을 준다.

## 주소

모든 쪽은 서버(Worker)가 그린 HTML 에 내용이 들어 있다. 자바스크립트가 없어도 읽고 전화·지도 연결이 된다.

| 주소 | 내용 | 그리는 곳 |
|---|---|---|
| `/` | 한 줄 설명, 지역·진료과 고르기, 이번 주에 센 것 | `src/render.js` `homeBody` |
| `/q/{진료과}--{지역}` | 질문 하나: AI가 부른 병원을 층마다 간판으로. `?f=zero` 전문의 없는 곳만, `?f=has` 있는 곳만 | `questionBody`, `floor` |
| `/h/{병원 id}` | 병원 하나: 등록 자료, AI가 부른 질문 목록, 가까운 전문의 의원 | `clinicBody` |
| `/c/{진료과}` | 진료과 하나: AI별 비율, 지역별 줄 | `categoryBody` |
| `/r/{지역}` | 지역 하나: 진료과별 줄 | `regionBody` |
| `/find` | 시군구·진료과·이름으로 등록 자료에서 찾기 | `findBody` |
| `/my` | 담아 둔 후보(이 기기에만 저장) | `myBody`, `public/static/app.js` |
| `/about` | 자료와 방법, 지금 자료 상태 | `aboutBody` |
| `/sitemap.xml`, `/robots.txt` | 위의 모든 쪽 주소(질문 646, 병원 8,341, 지역 81, 진료과 11). sitemap 은 목록 하나와 묶음 17개(`/sitemap-main.xml`, `/sitemap-h-0.xml`…`f.xml`)로 나눠 낸다. robots 는 막는 것이 없다 | `src/app.js` |

- 쪽마다 제목·설명·canonical·`og:image`(1200×630)가 다르다: `src/render.js` `page()`, 그림은 `scripts/og.py` 가 쪽마다 만들어 `public/og/` 에 둔다(739장).
- 진료과·지역·질문·병원 주소 규칙은 GenRank.com 의 slug 를 그대로 쓴다. `/q/services-health-dermatology--seoul-gangnam` ↔ `genrank.com/ko-kr/q/services-health-dermatology--seoul-gangnam`.

## GenRank.com 과 이어지는 곳

- 자료를 보여 주는 곳마다 그 GenRank.com 쪽 링크와 측정 주를 붙인다. 질문 쪽 머리(`/ko-kr/q/…`), 층마다(`/ko-kr/e/…` 병원 쪽), 병원 쪽의 질문 목록, 진료과(`/ko-kr/c/…`)·지역(`/ko-kr/r/…`) 쪽, 내 후보 목록. 주는 「2026년 12월 20일 주」처럼 적는다(`src/render.js` 의 `grQuestion`·`grEntity`·`grCategory`·`grRegion`, `class="wk"`).
- 모든 쪽 아래에 「출처: GenRank.com」과 측정 주, 심평원 출처와 기준 달을 적는다.
- AI가 부른 횟수를 품질·인기 순위처럼 말하지 않는다. 답 안의 나열 순서(rank)는 저장하지도 보여 주지도 않는다.

## API 를 쓰는 법

쓴 경로는 세 개다. 사용자의 요청이 API 를 부르는 일은 없다(쪽은 저장해 둔 자료로만 그린다).

| 경로 | 쓰는 곳 | 호출 수 |
|---|---|---|
| `GET /regions?language=ko` | 지역 84곳과 지역마다 측정하는 진료과 목록 | 스냅샷을 만들 때 1번 |
| `GET /questions/results?slugs=…&language=ko` | 질문 결과(AI별 답, 답에 나온 병원 이름). 지역 질문은 `{진료과}--{지역}` slug 로 묶어 읽는다 | 스냅샷 646문항 = 13번(50개씩). 주간 갱신 때 12개씩 54번 |
| `GET /runs?language=ko&scope=regional&weeks=3` | 새 주 측정이 끝났는지 | 6시간에 1번 이하 |

- **키**: 서버 비밀값 `GENRANK_API_KEY` 로만 둔다(`wrangler secret put`, 로컬은 `.dev.vars`). `src/upstream.js` 가 `Authorization` 머리말에만 싣고, 오류문·로그·화면·저장소 어디에도 싣지 않는다(`test/render.test.mjs`, `test/site.test.mjs` 가 확인).
- **저장**: 받은 응답에서 병원 이름과 부른 AI만 뽑아 저장해 두고 쓴다. 처음 값은 Worker 에 함께 올라가는 정적 스냅샷(`public/data/snap`), 그 뒤는 SQLite Durable Object(`src/store.js`, `src/sqlstore.js`).
- **갱신**: 한 시간에 한 번(cron) 깨어나 `/runs` 로 새 주가 `completed` 인지 보고, 새 주가 나왔으면 저장해 둔 질문을 오래된 것부터 다시 읽어 등록 자료와 다시 맞춘다(`src/refresh.js`). 20초에 한 묶음(12문항)씩 받아 18분쯤이면 한 주를 다 받는다. 저장한 응답을 다시 내주는 로컬 서버(`scripts/replay.mjs`)로 646문항 전체가 새 주로 바뀌는 것을 wrangler dev 에서 확인했다.
- **한도**: 하루치의 20%, 한 달치의 10%는 남긴다(`allowance`). 응답 머리말의 남은 양을 보고 정하므로 일요일처럼 한도가 줄어드는 날에는 조금만 받고 다음 날 잇는다. 429 를 받으면 `Retry-After` 만큼 쉰다. 한 주를 다 받는 데 646문항 + `/runs` 몇 번이 든다.
- **받는 동안**: 아직 못 받은 질문 쪽에는 「이 질문은 ○월 ○일 주 측정분입니다」, 묶음 쪽에는 두 주가 섞였다는 알림을 띄운다. 지금 상태는 `/api/status` 와 `/about` 에 나온다.
- 공모전 뒤 한도(하루 100·한 달 1,000)에서는 한 주 전체를 매주 다시 읽지 못한다. 오래된 질문부터 받고, 쪽마다 자기 측정 주를 그대로 적는다.
- **서버 한도와 둘째 길**: 쪽 하나를 그리는 계산은 개발 PC 에서 잰 값으로 1~4ms 다. Cloudflare 무료 요금제의 요청당 CPU 10ms 에 맞추려고 등록 자료 조각은 방금 쓴 몇 개만 기억하고 sitemap 은 나눠서 낸다. 갱신 한 걸음은 등록 자료와 이름을 맞추느라 수 초가 들어 Durable Object 의 CPU 한도(문서 기준 30초)에 기댄다. 걸음이 한도로 끊기면 `/api/status` 의 `refresh` 가 「갱신 걸음이 끝나지 못하고 끊김」으로 바뀌고, 그때는 밖에서 `npm run snapshot -- --live --save ../cache && npm run og && npm run deploy` 로 같은 일을 한다. 어느 쪽이든 화면에는 실제 측정 주가 적힌다.

## 엮은 자료

| 자료 | 출처 | 받는 방법 | 이용 조건 |
|---|---|---|---|
| 건강보험심사평가원 「전국 병의원 및 약국 현황」 2026년 9월 | 공공데이터포털 [15051059](https://www.data.go.kr/data/15051059/fileData.do) | 사이트에서 zip 파일을 내려받는다(로그인·키 없음). `scripts/build_registry.py` 가 zip 안의 병원정보·진료과목정보·특수진료·전문병원 표를 읽는다 | 공공누리 제1유형(출처표시) |
| 의료법 시행규칙 제40조·제41조·제42조 | [국가법령정보센터](https://www.law.go.kr/법령/의료법시행규칙) | 조문을 읽고 화면 설명과 간판 그리는 규칙에 옮겼다 | 법령(자유 이용) |
| 기기 위치 | 브라우저 Geolocation | 단추를 눌렀을 때만 묻는다. 소수 셋째 자리(약 100m)까지만 서버에 보내고 저장하지 않는다 | - |

등록 자료에서 쓰는 값: 기관 이름, 종별, 주소, 전화, 개설 연월, 의사 수(일반의·전문의), 진료과목별 전문의 수, 좌표, 난임시술 지정 여부. 병의원 76,700곳을 시군구 256조각으로 나눠 `public/data/reg` 에 둔다.

## 이름 맞추기

AI 답의 병원 이름을 그 질문 지역(시군구, 시도 질문이면 시도 전체)의 등록 기관과 맞춘다(`src/match.js`).

- A: 이름이 같다(「○○피부과」 ↔ 「○○피부과의원」처럼 종류 말만 다른 경우 포함). 9,702건
- B: 지역·지점 낱말이 앞뒤에 붙은 이름(「강남○○의원」 ↔ 「○○의원 강남점」). 그 낱말이 주소와 맞을 때만. 154건
- C: AI가 과목 말을 붙여 부른 이름(「○○피부과」 ↔ 등록 이름 「○○의원」). 등록 이름에 다른 과목이 없을 때만. 37건
- 시군구 질문에서 못 찾은 이름은 같은 시도의 다른 시군구에서 이름이 하나뿐일 때만 받아들이고, 화면에 「등록 주소는 이 질문의 지역 밖」이라고 적는다. 285건
- **하나로 정해지지 않으면 맞추지 않는다.** 같은 이름이 여럿이거나 등록 자료에 없으면 집계에서 빼고, 질문 쪽 아래에 「같은 이름이 여럿」「등록 자료에서 못 찾은 이름」으로 따로 보여 준다. 피부과는 부른 이름 1,483개 중 1,335개를 맞췄다(여럿 16, 못 찾음 132).

한계: 2026년 9월 뒤에 문을 열었거나 이름을 바꾼 곳은 못 찾는다. 등록된 전문의 수는 그 달의 값이다. 이름이 같은 다른 기관으로 잘못 맞출 수 있어, 맞춘 결과를 무작위로 뽑아 보는 도구(`node scripts/sample.mjs 40`)를 두고 눈으로 확인했다.

## 실행

Node 22.5 이상, Python 3(등록 자료·공유 그림을 다시 만들 때만), Cloudflare 계정(배포할 때).

```sh
npm install
cp .dev.vars.example .dev.vars        # GENRANK_API_KEY 를 채운다
npm run snapshot -- --live --save ../cache    # API 에서 646문항을 받아 public/data/snap 을 만든다(받은 응답은 ../cache 에 남는다)
npm run og                             # 쪽마다 공유 그림 (Pillow 필요)
npm run dev                            # http://127.0.0.1:8787
npm test
```

- 이미 받아 둔 응답으로 다시 만들 때는 `npm run snapshot -- --from ../cache` (호출 0번).
- 등록 자료를 새 달 것으로 바꿀 때: zip 을 받아 `npm run registry -- <zip 경로> 2026-09`.
- 배포: `npx wrangler secret put GENRANK_API_KEY`, `npx wrangler secret put ADMIN_TOKEN`, `npm run deploy`. Durable Object(SQLite)와 cron 은 `wrangler.jsonc` 에 들어 있다.
- 갱신을 손으로 한 걸음 돌리기: `curl -X POST -H "Authorization: Bearer <ADMIN_TOKEN>" https://<주소>/admin/refresh`.
- 한도를 쓰지 않고 갱신을 돌려 보기: `node scripts/replay.mjs ../cache 8798 --next-week` 로 저장한 응답을 다시 내주는 서버를 띄우고, `GENRANK_BASE=http://127.0.0.1:8798` 로 `wrangler dev` 를 띄운다.

## 자료를 다루는 법

- GenRank.com 에서 받은 원래 응답(`../cache`)과 거기서 만든 스냅샷(`public/data/snap`)은 **저장소에 싣지 않는다**(`.gitignore`). 지수 자료를 저장소로 다시 퍼뜨리지 않으려는 것이다. 배포할 때는 디스크의 스냅샷이 Worker 와 함께 올라간다.
- 사이트도 자료 파일을 그대로 내주지 않는다. `/data/*` 는 404 이고, 쪽에 그린 내용으로만 보여 준다.
- 저장하는 것은 병원 이름과 그 이름을 부른 AI 뿐이다. 답 본문, 인용 주소, 나열 순서는 저장하지 않는다.
- 심평원 등록 자료(`public/data/reg`, `public/data/near`)는 공공누리 제1유형이라 저장소에 함께 둔다.

## 빈 결과·느린 응답·오류

| 상황 | 화면 | 코드 |
|---|---|---|
| AI가 병원을 부르지 않았거나 걸러 보니 없음 | 점선 상자 「이 주에는 … 찾지 못했습니다」와 다음에 할 일 | `questionBody` 의 `.empty` |
| 이름으로 찾았는데 없음 | 「○○가 들어간 이름이 … 등록 자료에 없습니다」 | `findBody` |
| 없는 주소 | 404 「이 주소에는 간판이 없습니다」 + 고르기·찾기 단추 | `errorBody(404)` |
| 자료를 읽다 오류 | 500 「자료를 읽지 못했습니다」 + 오류 번호(원인은 서버 로그에만, 비밀값은 지움) | `src/app.js` `handleFetch`, `scrub` |
| 갱신 저장소가 1.5초 안에 답하지 않음 | 저장해 둔 스냅샷으로 먼저 그리고 알림 한 줄 | `src/data.js` `overlay` |
| 가까운 곳 찾기가 느림·거절·실패 | 4초 뒤 「오래 걸리고 있습니다」, 12초에 그만두고 다시 누르라는 안내, 위치 권한이 꺼졌을 때 안내 | `public/static/app.js` |
| 복사가 막힌 브라우저 | 단추 아래에 문장을 펼쳐 고른 채로 보여 준다 | `public/static/app.js` |
| API 한도·오류 | 사용자 화면은 그대로(저장한 자료), 갱신만 쉬고 `/api/status` 에 상태 | `src/refresh.js` |

## 휴대폰 화면

폭 360·390·412px 에서 실제로 잰 값과 화면은 [docs/phone.md](docs/phone.md). 11쪽 × 3폭 모두 가로 넘침 0, 36px 보다 작은 단추 0. 단추 높이 44px 이상, 「진료과목」 글자는 간판 이름 글자의 절반.

## 시험

`npm test` (Node 내장 시험기, 바깥 호출 없음). 47개.

- `test/match.test.mjs` 이름 맞추기 규칙(잘못 맞추면 안 되는 경우 포함)
- `test/snapshot.test.mjs` 응답 → 화면용 기록, 집계
- `test/refresh.test.mjs` 주간 갱신: 새 주 판단, 한도 남기기, 오류 뒤 쉬기, 키를 저장하지 않음(SQLite 로 실제 저장소 코드 실행)
- `test/render.test.mjs` 간판·창문·층, 이스케이프, API 호출부의 키 다루기
- `test/site.test.mjs` 지어낸 자료로 만든 작은 사이트에서 주소마다 쪽을 그려 본다(제목·설명·공유 그림·GenRank.com 링크·측정 주, 빈 결과, 404·405·500, sitemap·robots)
- `test/real.test.mjs` 실제 스냅샷으로 질문 646쪽·진료과 11쪽·지역 81쪽을 모두 그려 본다(스냅샷이 없으면 건너뜀)

## 폴더

```
src/index.js      Worker 입구(fetch, scheduled) · src/app.js 주소 나누기
src/render.js     쪽 그리기 · src/html.js 이스케이프
src/match.js      이름 맞추기 · src/snapshot.js 응답 → 기록·집계 · src/subjects.js 진료과·AI·지역 표
src/upstream.js   GenRank.com API 호출 · src/refresh.js 주간 갱신 · src/store.js, src/sqlstore.js 저장소
src/data.js       저장한 자료 읽기(정적 스냅샷 + 갱신분)
public/static/    화면 CSS·JS · public/og/ 공유 그림 · public/data/reg, near 등록 자료
scripts/          build_registry.py(등록 자료), snapshot.mjs(스냅샷), og.py(공유 그림), phone.py(휴대폰 실측), facts.mjs, sample.mjs, replay.mjs
docs/             facts.md(센 숫자), phone.md·phone.json·shots/(휴대폰 실측)
```

## 만든 사람과 AI 도구

- 참가자: ilovecodingma
- AI 도구가 한 범위: 참가작 겹침 조사, 주제와 자료 고르기, 이 저장소의 코드·시험·문서·그림 만드는 스크립트 전부를 [Claude Code](https://claude.com/claude-code)(Anthropic Claude)로 작성했다. 사람은 과제 조건(공개 자료만, 화면 긁기 없이 API 로만, 광고 없이)을 정하고 계정·키 발급, 배포, 제출을 맡았다.
- 남의 코드: 실행 시 의존하는 라이브러리 없음. 개발 도구로 wrangler(Cloudflare, MIT·Apache-2.0)를 쓴다.
- 글꼴: 화면은 기기 글꼴. 공유 그림은 Noto Sans KR(SIL OFL 1.1)로 그렸다.
- 그림·아이콘: 직접 그린 CSS 와 SVG(`public/static/favicon.svg`)뿐이다.
