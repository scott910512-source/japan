# 미니컴으로 옮길 때 — 인수인계 메모 (2026-12-27)

이 저장소를 새 컴퓨터(미니컴)에서 이어서 작업하기 위한 정리.
**옮기는 건 작업 환경뿐이다.** 앱 서비스(GitHub Pages)와 서버(Supabase)는 그대로 둔다. 앱 데이터는 Supabase에 있어서 컴퓨터를 바꿔도 사라지지 않는다.

---

## 1. 지금 상태

| 항목 | 상태 |
|---|---|
| 라이브 앱 | https://scott910512-source.github.io/japan/ — 「日本語 HUNTER」 판. 마지막 배포는 PR #243(현지 표현 100문장) |
| `main` | 라이브와 같다. main에 합치면 검사가 돈 뒤 자동 배포된다(`pages.yml`) |
| `claude/japan-travel-pwa-dev-9cq0c4` | 평소 작업 브랜치. main + 문서 커밋(아래 3개 문서)만 있다 |
| `claude/kototabi-rebrand` | **ことたび 리브랜딩 1·2단계**(IP 제거 · 동물 캐릭터 · 여우 로고 · 새 색). 배포 안 함, PR 없음 |

문서:
- `docs/ip-and-menu-structure.md` — 헌터×헌터 요소가 어디 있었는지, 메뉴 구조 현황
- `docs/kototabi-plan.md` — 리브랜딩 단계 계획(1~5단계) · 캐릭터 · 도시 · 5탭 · 색 · 그림 사양 · 진행 상황
- `docs/minipc-handoff.md` — 이 문서

---

## 2. 미니컴 준비 (처음 한 번)

필요한 것: **Git**, **Node.js 22 이상**(`package.json`의 engines), 화면 검사를 돌리려면 **Chromium**.

```sh
git clone https://github.com/scott910512-source/japan.git
cd japan
npm ci                                              # 의존성 설치(package-lock 그대로)
npx playwright@1.62.1 install --with-deps chromium  # 화면 검사용 브라우저(검사 안 돌리면 생략)
```

### 키 · 비밀값 — 따로 옮길 것 없음

- **Supabase 주소 · 공개 키**는 코드에 들어 있다(`src/lib/supabase.js`). 공개용 키라 넣어 둔 게 정상이다. 데이터는 테이블의 RLS가 지킨다
- 배포할 때 쓰는 키는 GitHub 저장소 설정의 Variables(`VITE_SUPABASE_ANON_KEY`)에 있다. 미니컴에서 따로 넣을 필요 없다
- **AI · 음성 키(Gemini · Claude · Google TTS)**는 저장소에 없다. 앱 설정에 사용자가 넣고, 계정 금고(`lib/keyvault.js`)로 기기 사이에 따라온다. 미니컴에서 앱에 로그인하면 그대로 쓴다
- `.env` 파일은 git에 안 올라간다(`.gitignore`). 쓸 일이 생기면 `.env.local`로 만든다

---

## 3. 자주 쓰는 명령

```sh
npm run dev                  # 개발 서버 → http://localhost:5173/japan/
npm run build                # 빌드(dist/)
npx vite preview --port 8932 --strictPort   # 빌드 결과 보기 → http://localhost:8932/japan/
npm run test:logic           # 로직 검사(빠름, 1분 안쪽)
npx vite-node test/logic/kototabi.mjs        # 로직 검사 하나만
CHROMIUM=/경로/chromium node test/ui/hunter-ui.js   # 화면 검사 하나만(preview를 띄워 둔 상태에서)
npm run test:ui              # 화면 검사 전부(오래 걸린다 — 보통은 CI에 맡긴다)
```

- 화면 검사는 `vite preview`(8932번)를 보고 돈다. 바꾼 뒤에는 `npm run build`를 다시 하고 preview를 다시 띄운다
- Chromium 위치가 기본과 다르면 `CHROMIUM=` 으로 준다(`test/run.mjs` 참고)
- 실제 앱(배포본)으로 검사: `APP_URL=https://scott910512-source.github.io/japan/ node test/ui/X.js`

---

## 4. 작업 · 배포 규칙 (요약 — 자세한 건 `CLAUDE.md`)

1. 브랜치에서 작업 → 푸시하면 `claude/**` 브랜치는 **화면 검사 12대(shard)**가 자동으로 돈다
2. PR을 만들고 12개가 모두 통과하면 **squash로 합친다**
3. main에 들어가면 `pages.yml`이 배포한다(같은 코드가 이미 통과했으면 검사를 건너뛴다)
4. 문서만 바꾼 커밋(`*.md`, `docs/`)은 검사도 배포도 안 돈다
5. 합친 뒤에는 작업 브랜치를 main에 다시 맞춘다

- 검사 시간이 들쭉날쭉하면 마지막 줄 `UI_TIMES {...}`를 보고 `test/run.mjs`의 `UI_SECONDS`를 고친다
- `keepalive.yml`이 매일 Supabase를 깨운다(무료 프로젝트 일시정지 방지). 저장소에 두 달 넘게 활동이 없으면 GitHub가 이걸 멈추니, 가끔 푸시하면 된다

---

## 5. ことたび 리브랜딩 — 이어서 할 것

미니컴에서 받기:

```sh
git fetch origin claude/kototabi-rebrand
git switch -c kototabi-rebrand origin/claude/kototabi-rebrand
npm run build && npx vite preview --port 8932 --strictPort
```

**해 둔 것 (1·2단계)**
- 캐릭터 5명 × 표정 7가지를 코드로 직접 그림 — `src/data/characters.js`. 일러스트를 받으면 `charUrl`만 그 파일을 돌려주게 바꾸면 된다
- 옛 설정 값(`hunterGuide: 'gon'` 등)은 그대로 두고 읽을 때 새 캐릭터로 연결(`src/data/hunterTheme.js`의 `LEGACY_GUIDE`, `src/data/hunterTutors.js`의 `tutorOf`)
- 지역 → 도시(후쿠오카 · 히로시마 · 교토 · 오사카 · 나고야 · 도쿄), 승급시험 → 관문 시험, 등급 → 여행자
- 앱 이름 ことたび, 새 아이콘(`tools/render-icons.mjs`로 다시 만든다), 공식 캐릭터 이미지 · H×H 아이콘 삭제
- 색: 종이 #FAF8F2 · 흰 카드 · 주홍 · 청록 · 노랑 · 먹색(`src/styles/hunter-app.css` 맨 위). 기본 테마는 밝게
- 지킴이 검사 `test/logic/kototabi.mjs` — 화면에 옛 작품 이름 · 그림이 다시 들어오면 실패한다
- 내부 id · 파일 이름(`HunterTutor`, `hunterGuide`, `kukuroo` …)은 기록이 붙어 있어 일부러 안 바꿨다

**남은 것**
- 3단계: 하단 5탭(오늘 · 학습 · 연습 · 여행 · 마이) 재구성
- 4단계: 여행 게임 요소(스탬프 · 여권 · 도감 · 기념품 — 기존 기록에서 계산)
- 5단계: 도시별 콘텐츠(음식 · 명소 등)
- 결정 대기: 도시 순서(지금은 3 교토 · 4 오사카), 캐릭터 그림을 일러스트로 바꿀지, **ことたび 상표 확인**
- 합치기 전: main이 그 사이 바뀌었으면 브랜치에 main을 먼저 합치고 검사를 다시 돌린다

**검사 결과 (2026-12-27, GitHub CI)**
- 첫 푸시(8b3bf15): 화면 검사 12대 중 11대 통과, 1대 실패 — `grammar-use-ui.js`가 옛 캐릭터 이름(키르아 · 윙)을 기대하고 있었다. 검사를 새 캐릭터(모찌 · 후쿠)로 고쳐 로컬에서 58/58 통과, 다시 올렸다
- 고친 뒤(7799b75): **화면 검사 12대 모두 통과** — 리브랜딩 브랜치는 검사상 합칠 수 있는 상태다(합칠지는 결정 대기)
- 로직 검사 전부 통과. 지킴이 검사에 「검사 파일에도 옛 이름이 없어야 한다」를 더했다

**알려진 것**
- `test/ui/story-ui.js`의 「해석 칸에도 누가 한 말인지 보인다」 1개는 리브랜딩 전 코드에서도 실패한다(리브랜딩과 무관)

---

## 6. 사용자가 직접 확인할 것 (밀린 일)

- **Supabase 사용량**: 하루 전송량(egress)이 거의 0으로 줄었는지 가끔 확인. 결제 주기 리셋은 매달 20일, 유예 기간은 2027-01-13까지. 그때까지 한도를 넘지 않으면 문제없다(넘어도 데이터는 안 지워지고 요청만 막힌다)
- `docs/supabase.sql`의 6 · 7번 구역 실행 여부 확인
- Supabase Auth 설정 점검
- Google API 키에 사이트 제한(HTTP referrer) 걸기
- (선택) github.io 공용 주소 대신 개인 도메인

---

## 7. 미니컴에서 Claude Code를 쓸 때

- 저장소의 `CLAUDE.md`가 작업 규칙(검사 12대 · squash 등)을 알려 준다. 새 대화에서 이 문서(`docs/minipc-handoff.md`)를 먼저 읽게 하면 이어서 작업하기 쉽다
- 미니컴에서 서버(Supabase 대신 자체 서버)까지 돌릴 계획이면 따로 상의 — 이전 검토 결론은 「지금은 Supabase 유지가 낫다」였다(전송량을 줄였고, 집 서버는 외부 접속 · 백업 · 보안을 직접 챙겨야 한다)
