# 훕라 리딩클럽 웹앱 설계

- 작성일: 2026-12-12
- 상태: **승인됨** (사용자가 2026-12-12에 첫 메시지의 설계 요약을 승인. 아래 "제 판단" 항목은 구현 후 검토 요청)
- 원본 요구사항: 사용자가 대화에 붙여 넣은 명세. 이 문서가 그 명세를 대체하며, 시드 원문과 제약은 빠짐없이 옮겼다.

## 1. 의도

2027년 1~3월 철학 고전 모임(『자유론』 1/16, 『소피의 세계』 2/13 + 3월 3부)에 참여하는 동문이 **책 한 권을 고르면 진도·인상 깊은 문장·토론이 한 화면에서 이어지는** 가벼운 웹앱.

- 기존 동문 사이트(`www.hufslifeacademy.com`)가 따로 있으므로 친목·근황 커뮤니티 기능은 만들지 않는다.
- 성공 기준: 멤버가 링크를 열어 로그인 없이 읽고, 이메일만으로 로그인해 진도 체크·문장 기록·토론을 하고, 운영진이 책 정보·표준 목차·발제를 직접 관리한다. 기존 `https://datedate.site/`(8081) 서비스는 영향받지 않는다.

## 2. 목표 / 비목표 / 안티목표

**목표**
- 책 중심 단일 흐름(홈 → 도서 상세 한 화면: 안내 → 진도·멤버 현황 → 문장 서랍/책 토론).
- 무인증 이메일 로그인 + 닫을 수 없는 별칭 팝업, 운영진은 `ADMIN_EMAILS` 부트스트랩 + 화면에서 추가.
- 소프트 스포일러 실드.
- 256MB 컨테이너 하나, `https://datedate.site/reading/` 하위 경로.

**비목표**
- 일반 게시판·DM·알림·이미지 업로드·이메일 발송/인증·소셜 로그인·검색엔진 노출.
- 글 수정 UI(삭제만), 책 삭제 UI, 회원 탈퇴, 댓글 좋아요, 쓰기 속도 제한(로그인만 제한).

**안티목표 (기술적으로 동작해도 실패)**
- 다른 회원의 이메일이 공개 API·화면에 나타남.
- 사용자 입력이 HTML로 렌더링됨.
- 쿠키·스토리지가 기존 8081 앱과 섞임.
- 이 컨테이너 때문에 기존 사이트가 느려지거나 내려감(메모리 초과, nginx 기동 실패).
- 회원 이메일이 든 DB가 git에 올라감.

## 3. 제약 (사용자 명세 그대로)

1. **단일 런타임**: Node.js 22+ 내장 `node:sqlite`(`DatabaseSync`, `PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON`) + Hono(`@hono/node-server`) / React 19 + TypeScript + Vite + Tailwind CSS. 한 프로세스(`PORT=8080`)가 `/reading/api/*`, 빌드된 SPA(`web/dist`), SPA 폴백을 모두 서빙.
2. **하위 경로**: `BASE_PATH=/reading`. Hono `app.basePath(BASE_PATH)`, Vite `base: '/reading/'`, 라우터 `basename="/reading"`. Nginx는 URL 재작성 없이 전달.
3. **동일 출처 격리**: 세션 쿠키 `rc_session`, `Path=/reading/; HttpOnly; SameSite=Lax`(`NODE_ENV=production`이면 `Secure`). LocalStorage 키는 모두 `rc_` 접두사. 사용자 입력(문장, 토론 제목·본문, 댓글, 별칭)은 순수 텍스트로만 렌더링(`dangerouslySetInnerHTML` 금지). `index.html`에 `<meta name="robots" content="noindex, nofollow">`. `POST /reading/api/auth/login`에 `X-Real-IP`/`X-Forwarded-For` 기반 메모리 Rate Limiter(분당 15회).
4. **저메모리**: `Dockerfile`·`compose.yaml`에 `NODE_OPTIONS="--max-old-space-size=192"`, `mem_limit: 256m`. 외부 네트워크 `calendar_default`, 호스트 포트 없이 `expose: ["8080"]`, `./data:/data`만 마운트.
5. **산출물**: `server/`, `web/`, `package.json`, `tsconfig.json`, `Dockerfile`, `compose.yaml`, `.env.example`, `deploy/nginx-reading.conf`.
6. **검증**: `tsc --noEmit`, `npm run build`, 서버를 실제 기동해 세 시나리오(관리자 로그인·`needsNickname`, 별칭 저장 후 `email` 비노출, 도서→진도→문장→토론·댓글 흐름)를 API 수준에서 확인하고 보고.

## 4. 접근

| 안 | 내용 | 결과 |
|---|---|---|
| A | Hono 단일 프로세스가 API + 정적 SPA를 서빙, `node:sqlite` | **채택** |
| B | API 컨테이너와 웹(nginx) 컨테이너 분리 | 탈락: 메모리 예산(잔여 약 258MiB)에 두 프로세스가 안 맞고 운영 대상만 늘어남 |
| C | SSR(Next 등), `better-sqlite3` | 탈락: 사용자가 스택을 지정했고 메모리·네이티브 빌드 부담 |

세부 선택(모두 제 판단, 이유 포함):

- **서버 빌드**: `tsc`로 `dist/`에 컴파일해 `node dist/server/index.js`로 실행. 런타임 이미지에 TS 도구가 필요 없고 시작이 빠름. 개발·테스트는 Node 22의 타입 제거 실행(`node server/index.ts`)을 쓰기 때문에 상대 경로 import는 `.ts` 확장자로 쓰고(`rewriteRelativeImportExtensions`), 지울 수 있는 문법만 쓴다(`erasableSyntaxOnly`).
- **세션**: DB 테이블에 저장(토큰은 SHA-256 해시만 저장). 서명 쿠키보다 즉시 폐기가 쉽고 서버가 하나라 상태 공유 문제가 없다.
- **스포일러**: 서버가 가리지 않고 클라이언트가 블러 처리("소프트" 실드, 클릭 즉시 해제, 추가 요청 없음).
- **관리자 보호**: 선택형 `ADMIN_LOGIN_KEY`(승인됨, 아래 §9).
- **의존성**: 런타임은 `hono`, `@hono/node-server` 둘뿐. React·Vite·Tailwind·TypeScript는 전부 devDependencies(빌드 때만). 검증 라이브러리·상태 관리 라이브러리는 쓰지 않는다(입력 면이 작음).

## 5. 구조

```
package.json  tsconfig.json(공통 설정, 파일 없음)  Dockerfile  compose.yaml  .env.example  .dockerignore
server/   tsconfig.json  index.ts(기동) app.ts(createApp: 테스트에서 재사용) config.ts db.ts schema.ts seed.ts
          auth.ts rate-limit.ts validate.ts static.ts errors.ts  routes/{auth,users,books,progress,quotes,threads,admin}.ts  *.test.ts
shared/   tsconfig.json  constants.ts(태그·글자수 제한)  api-types.ts(요청/응답 타입)   ← 서버·웹이 같이 import, 환경 중립(DOM/Node 타입 없음)
web/      tsconfig.json  vite.config.ts  index.html  public/  src/{main.tsx, App.tsx, api.ts, auth.tsx, lib/, components/, pages/, styles.css}
deploy/   nginx-reading.conf
scripts/  smoke.mjs   (빌드한 서버를 임시 DB로 기동해 세 시나리오 실행)
docs/superpowers/{specs,plans}/
```

- `npm run build` = `build:web`(vite) + `build:server`(tsc → `dist/server`, `dist/shared`).
- `npm run typecheck` = `tsc --noEmit -p` 를 server / web / shared 각각에 실행.
- 설정은 환경변수: `NODE_ENV`, `PORT=8080`, `HOST=0.0.0.0`, `BASE_PATH=/reading`, `DATA_DIR=./data`(컨테이너 `/data`), `WEB_DIST=./web/dist`, `ADMIN_EMAILS`, `ADMIN_LOGIN_KEY`(선택), `SESSION_DAYS=60`, `SIGNUP_FORM_URL`(기본값: 1월 모임 구글 폼 링크).

## 6. 데이터 모델 (SQLite, `PRAGMA user_version`으로 마이그레이션)

시각은 UTC ISO 문자열(`strftime('%Y-%m-%dT%H:%M:%fZ','now')`), 화면에서 KST로 표시.

```sql
users(id PK, email TEXT NOT NULL UNIQUE,            -- trim+lowercase
      nickname TEXT, nickname_key TEXT UNIQUE,       -- NULL 허용. key = NFKC·소문자·공백 제거
      role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin')),
      created_at, last_login_at)
admin_emails(email PK, added_by → users ON DELETE SET NULL, created_at)   -- 사전 등록 운영진
sessions(token_hash PK, user_id → users CASCADE, created_at, expires_at)
books(id PK, title, author, meeting_text, meeting_date NULL /*YYYY-MM-DD*/, meeting_place,
      yes24_url NULL, youtube_url NULL, sort_order, created_at, updated_at)
chapters(book_id → books CASCADE, chapter_no 1..N, title, part NULL, PK(book_id, chapter_no))
progress(user_id → users CASCADE, book_id → books CASCADE, chapter_no DEFAULT 0, page_note NULL,
         updated_at, PK(user_id, book_id))
quotes(id PK, book_id, user_id, chapter_no NULL, page NULL, text, thought NULL, created_at)
threads(id PK, book_id, author_id → users ON DELETE SET NULL /*NULL=운영진 시드*/,
        tag CHECK IN ('discussion','question','stuck'), title, body, chapter_no NULL,
        is_pinned DEFAULT 0, created_at)
comments(id PK, thread_id → threads CASCADE, user_id → users CASCADE, body, created_at)
quote_likes(quote_id, user_id, PK both, CASCADE)   thread_likes(thread_id, user_id, PK both, CASCADE)
```

태그 표시: `discussion`=`#책토론`, `question`=`#질문·발제`, `stuck`=`#읽다막힌부분`.
진행률 % = `round(chapter_no / 장 수 × 100)`, `chapter_no = 0`은 시작 전. 참여자 = `progress` 행이 있는 사용자.

## 7. API 계약 (모두 `/reading/api` 아래, JSON, 오류는 `{ error: { code, message } }` + 한국어 message)

공개 응답에는 **`email`을 절대 넣지 않는다**(본인 정보 `me`/`login` 응답과 관리자 목록만 예외). 공개 목록의 작성자는 `nickname`뿐이고 내부 사용자 id도 노출하지 않는다(`isMine` 플래그 사용).

| 메서드·경로 | 권한 | 설명 |
|---|---|---|
| `GET /health` | 공개 | `{ ok: true }` (Docker healthcheck) |
| `POST /auth/login` | 공개, 분당 15회/IP | `{ email, adminKey? }` → `{ user, needsNickname }` + 쿠키. 이메일 정규화, 없으면 가입, `ADMIN_EMAILS`·사전 등록이면 `admin` 부여. `ADMIN_LOGIN_KEY`가 설정돼 있고 관리자 계정이면 키 필요(401 `admin_key_required`/`admin_key_invalid`) |
| `POST /auth/logout` | 공개 | 세션 삭제, 쿠키 만료 |
| `GET /auth/me` | 공개 | `{ user\|null, needsNickname }` (비로그인도 200) |
| `PATCH /users/me/nickname` | 로그인 | `{ nickname }` 1~20자, 중복 시 409 |
| `GET /users/me/activity` | 로그인 | 도서별 내 진도·문장·토론·댓글 |
| `GET /books` | 공개 | 홈용 요약: 내 진행률, 참여자·문장·토론 수, 장 수, `nextMeetingBookId`, `signupFormUrl` |
| `GET /books/:bookId` | 공개 | 도서 정보 + 표준 목차 + 내 진도 |
| `GET /books/:bookId/progress` | 공개 | 멤버별 `{ nickname, chapterNo, chapterTitle, percent, pageNote, updatedAt, isMe }` |
| `PUT /books/:bookId/progress` | 로그인+별칭 | `{ chapterNo, pageNote? }` upsert |
| `GET/POST /books/:bookId/quotes` | 읽기 공개 / 쓰기 로그인+별칭 | 문장 `{ text, chapterNo?, page?, thought? }`, 커서 `before`, `limit`(기본 100, 최대 200) |
| `DELETE /quotes/:id` | 작성자·관리자 | |
| `PUT/DELETE /quotes/:id/like`, `/threads/:id/like` | 로그인+별칭 | 멱등 좋아요 → `{ likeCount, likedByMe }` |
| `GET/POST /books/:bookId/threads` | 읽기 공개 / 쓰기 로그인+별칭 | 토론 `{ tag, title, body, chapterNo? }`. 목록은 본문 발췌(`excerpt`)만, 고정 글 먼저 |
| `GET /threads/:id` | 공개 | 전문 + 댓글 |
| `DELETE /threads/:id` | 작성자·관리자 | |
| `PATCH /threads/:id/pin` | 관리자 | `{ pinned }` |
| `POST /threads/:id/comments`, `DELETE /comments/:id` | 로그인+별칭 / 작성자·관리자 | |
| `POST /admin/books`, `PUT /admin/books/:bookId` | 관리자 | 제목·저자·모임 일시(`meetingText`, `meetingDate?`)·장소·Yes24·YouTube·정렬 순서·`chapters:[{title, part?}]` |
| `GET /admin/members` | 관리자 | 이메일 포함 회원 목록 + 사전 등록 대기 목록, `isEnvAdmin` 표시 |
| `POST /admin/admins` | 관리자 | `{ email }`: 기존 회원이면 승격, 아니면 사전 등록 |
| `DELETE /admin/admins/:userId`, `DELETE /admin/pending-admins/:id` | 관리자 | 해제. **마지막 관리자는 409 `last_admin`**, `ADMIN_EMAILS` 관리자는 409 `env_admin` |

쓰기 요청은 `Content-Type: application/json`만 받는다(415). 본문 64KB 제한. 알 수 없는 `/reading/api/*`는 JSON 404.
인증 경계: 쓰기 API는 로그인하지 않으면 401 `login_required`, 별칭이 없으면 403 `nickname_required`(팝업은 UX, 강제는 서버).

## 8. 화면과 흐름

라우트(`basename=/reading`): `/` 홈, `/books/:bookId` 도서 상세, `/books/:bookId/threads/:threadId` 토론 상세, `/me` 마이페이지, `/admin` 운영, 그 외 404.

- **홈**: 시즌 배너("너는 누구니?" / 철학 고전 2권 함께 읽기), 다가오는 모임(일정·장소, `meetingDate`가 오늘(KST) 이후인 첫 책), 1월 모임 신청 링크, 도서 카드(내 진행률, 참여자·문장·토론 수) → 클릭하면 상세.
- **도서 상세 한 화면**: ① 도서 안내(Yes24 링크, 유튜브 미리 보기, 모임 일시·장소) ② 읽기 진도: 표준 목차에서 한 번 눌러 "여기까지 읽었어요", 쪽수 메모(선택), 멤버별 진행률 바(별칭·현재 장·%) ③ 탭 `문장 서랍` / `책 토론`: 같은 페이지에서 작성·열람. 토론은 태그 필터와 고정 글 상단.
- **로그인**: 읽기는 로그인 없이. 쓰기·좋아요 시 로그인 대화상자(이메일 한 칸, 서버가 키를 요구하면 키 칸 추가). 로그인 직후 `needsNickname`이면 **닫을 수 없는**(Esc·바깥 클릭 무시) 별칭 대화상자. 네이티브 `<dialog>`로 포커스 가둠.
- **스포일러 실드**: `item.chapterNo > 내 chapterNo`(비로그인·진도 없음은 0)이면 흐린 가림막 + "스포일러 주의 · 내용 보기"; 클릭하면 그 항목만 해제. 장 태그 없는 글은 가리지 않음. 토론 상세의 댓글도 같은 글이 가려져 있으면 함께 가림. 가림막 아래 내용은 `aria-hidden`.
- **마이페이지**: 별칭 수정, 가입 이메일(읽기 전용), 도서별 내 진도·문장·토론·댓글, 로그아웃.
- **운영**: 도서 등록·수정(목차는 한 줄에 한 장, `## 1부` 줄은 묶음 제목), 회원 목록·관리자 권한 부여/해제, 이메일로 사전 등록.
- **유튜브**: 링크에서 영상 ID를 뽑아 썸네일 없는 카드로 보여 주고, 눌렀을 때만 `youtube-nocookie.com` iframe을 불러온다(제3자 요청 지연, `referrerpolicy=strict-origin-when-cross-origin`).
- **시각 방향**: 원고지 칸에 쓴 질문(홈 배너가 이 앱의 기억에 남는 한 곳) + 형광펜(진행률 바는 형광펜 선, 인상 깊은 문장은 형광펜 밑줄). 책마다 형광펜 색이 다르다. 세부 색·글꼴은 프런트엔드 작업에서 정하고, 흔한 기본값(크림 배경+세리프+테라코타, 검정+산성 녹색, 동일 카드 반복)에 빠지지 않았는지 검토한다. 모바일 우선, 키보드 포커스 표시, `prefers-reduced-motion` 존중. 모션은 홈 배너 한 번뿐.

## 9. 보안·프라이버시

- **이메일만 로그인의 구조적 약점**: 이메일을 아는 사람은 누구나 그 계정으로 로그인할 수 있다. 일반 회원은 명세대로 수용(소규모 닫힌 모임, 쓰기 내용이 가벼움). **관리자 계정은** 선택형 `ADMIN_LOGIN_KEY`로 보호: 설정하면 관리자 로그인에 키 필요(상수 시간 비교), 비워 두면 명세 그대로. 이 때문에 "이 이메일이 관리자인가"가 401 응답으로 드러나는 것은 수용(로그인 제한 있음).
- **세션**: 32바이트 난수 토큰, DB에는 SHA-256 해시, 60일 만료, 만료 세션은 기동 시·주기적으로 정리. 쿠키 속성은 §3.
- **CSRF**: `SameSite=Lax` + JSON 전용 + CORS 헤더 없음. Origin 검사는 하지 않는다(프록시가 `Host`를 어떻게 넘기느냐에 따라 정상 요청이 막힐 수 있어 이득보다 위험이 큼).
- **XSS**: React 기본 이스케이프만 사용, `dangerouslySetInnerHTML` 없음. 관리자가 넣는 URL은 서버·클라이언트 모두 `http(s)`만 허용(`javascript:` 차단). 별칭·제목에서 제어 문자와 방향 전환 문자 제거.
- **헤더**: CSP(`default-src 'self'`, `frame-src https://www.youtube-nocookie.com`, `object-src 'none'`, `frame-ancestors 'none'`), `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin`(유튜브 임베드가 Referer를 요구), `X-Robots-Tag: noindex, nofollow`, API는 `Cache-Control: no-store`.
- **로그인 제한**: 키는 `X-Real-IP` → `X-Forwarded-For` 첫 값 → 소켓 주소 순. 고정 1분 창 15회, 초과 시 429 + `Retry-After`. 창이 지난 항목은 주기적으로 지워 메모리 상한 유지. nginx 예시는 `X-Real-IP $remote_addr`, `X-Forwarded-For $remote_addr`로 클라이언트가 보낸 값을 덮어쓴다.
- **개인정보**: 로그에 이메일을 남기지 않는다. `data/`(DB)는 `.gitignore`와 `.dockerignore`에 넣는다.

## 10. 배포

- **Dockerfile**: `node:22-alpine` 멀티스테이지. 빌드 단계에서 `npm ci` + `npm run build`, 런타임 단계에서 `npm ci --omit=dev` 후 `dist/`, `web/dist`만 복사. `ENV NODE_ENV=production NODE_OPTIONS=--max-old-space-size=192`, 비루트 `node` 사용자, `EXPOSE 8080`, `HEALTHCHECK`는 `wget`으로 `/reading/api/health`. 실행은 `node --disable-warning=ExperimentalWarning dist/server/index.js`. SIGTERM에서 서버를 닫고 DB를 닫는다.
- **compose.yaml**: 서비스·컨테이너 이름 `reading-club`, `mem_limit: 256m`, `init: true`, `expose: ["8080"]`(ports 없음), `./data:/data`, `restart: unless-stopped`, 로그 크기 제한, 외부 네트워크 `calendar_default`. `./data`는 컨테이너의 `node`(uid 1000)가 쓸 수 있어야 한다는 안내를 파일 주석과 README에 적는다.
- **nginx-reading.conf**: `server` 블록 안에 넣는 조각. `location = /reading`은 `/reading/`로 301, `location /reading/`은 변수 + `resolver 127.0.0.11 valid=10s`로 **요청 시점에 업스트림을 해석**(컨테이너가 없어도 nginx가 뜸), URI 부분 없는 `proxy_pass`라 경로 재작성 없음. `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto` 전달, 본문 64KB 제한.

## 11. 검증 계획

1. `node:test` API 테스트(`app.request`, 메모리 DB): 인증·관리자 부트스트랩·별칭·이메일 비노출·레이트 리미트·권한 경계·도서/진도/문장/토론/댓글/좋아요·관리자 규칙·시드·정적 폴백. 기능마다 실패하는 테스트를 먼저 쓴다.
2. `npm run typecheck`, `npm run build`.
3. `scripts/smoke.mjs`: 빌드한 서버를 임시 `DATA_DIR`과 임의 포트로 실제 기동해 세 시나리오를 HTTP로 실행하고 결과표 출력.
4. 브라우저(Playwright)로 홈·도서 상세·모달·스포일러 블러·마이페이지·운영 화면을 모바일/데스크톱 크기로 확인하고 콘솔의 CSP 위반이 없는지 본다.
5. Docker: 이미지 빌드, 로컬에 `calendar_default` 네트워크를 만들어 `compose up`, `docker stats`로 메모리 확인, nginx 컨테이너에 `deploy/nginx-reading.conf`를 붙여 `nginx -t`와 `/reading/` 프록시(재작성 없음)·컨테이너 부재 시 nginx 기동 확인.

## 12. 제 판단 목록 (검토 요청)

승인받은 것: `ADMIN_LOGIN_KEY` 선택 기능, nginx 지연 DNS 해석.

1. 좋아요는 문장·토론 글에만 토글. 댓글에는 없음. (명세가 "좋아요 시 로그인"만 언급하고 기능을 정의하지 않음)
2. 별칭 중복 불가(NFKC·소문자·공백 제거 기준). 사칭 방지.
3. 비로그인 방문자는 진도 0으로 보고 장 태그 글을 기본 가림.
4. 시드 발제 작성자는 "운영진"(`author_id` 없음), 관리자 배지로 표시.
5. 『소피의 세계』 장 제목은 Yes24 목차(현암사판)를 따름. 명세의 "에덴 동산"은 책 표기대로 "에덴동산". 앞뒤 부록(한국의 독자들에게, 옮긴이의 말 등)은 제외.
6. 장 라벨은 두 책 모두 "제N장 …" 형식으로 제목에 포함해 저장(『자유론』은 명세 원문 그대로). 1~3부는 `part`로 묶음.
7. 도서에 `meeting_date`(선택, `YYYY-MM-DD`)를 추가: 자유 서식인 모임 일시 문구로는 "다가오는 모임"을 판별할 수 없어서.
8. 글 수정은 없고 삭제만(작성자·관리자). 책 삭제 UI 없음.
9. `ADMIN_EMAILS` 관리자는 화면에서 해제 불가(로그인 때 다시 부여되므로). 환경변수에서 지워야 한다. 지운 뒤에는 일반 관리자처럼 해제 가능.
10. 쓰기 API는 서버에서도 별칭 필수.
11. 토론 목록은 본문 발췌만, 상세에서 전문과 댓글.
12. 세션 60일. 컨테이너는 비루트 실행.
13. 장 목록을 수정하면 장 번호는 순서로 다시 매겨진다. 줄어들면 초과한 진도는 마지막 장으로 맞추고, 초과한 장 태그는 비운다. 가급적 제목 수정·뒤에 추가만 쓸 것.
14. `.gitignore`에 `data/`, `dist/`, `web/dist/`, `*.db*` 추가. 변경은 커밋하지 않고 사용자가 요청할 때만 커밋.

## 13. 시드 데이터 (서버 최초 기동 시 `books`가 비어 있으면 한 트랜잭션으로 적재)

**도서 1 『자유론』** (`sort_order` 1, `meeting_date` 2027-01-16)
- 제목: `자유론` / 저자: `존 스튜어트 밀 (박문재 역 / 현대지성)`
- 모임 일시: `2027-01-16(토) 10:00 ~ 12:00`
- 모임 장소: `서초구 효령로60길 23-11 서전빌딩 1층 (모임비 없음)`
- Yes24: `https://www.yes24.com/product/goods/61158900` / YouTube: `https://youtu.be/qWIT6dlHrys`
- 표준 목차(5장, 묶음 없음): `제1장 서론`, `제2장 사상과 토론의 자유`, `제3장 인류의 복리를 위해 필수적인 개성`, `제4장 사회가 개인에 대해 가지는 권한의 한계`, `제5장 적용`
- 고정 발제(`#질문·발제`, 작성자 운영진)
  - 제목: `"내 생각이 틀렸다고 확신하는 사람들 앞에서도, 나는 말할 자유가 있을까?"`
  - 본문: `틀린 의견도 보호해야 한다는 밀의 논증에 대해 어떻게 생각하시나요?`

**도서 2 『소피의 세계』** (`sort_order` 2, `meeting_date` 2027-02-13)
- 제목: `소피의 세계` / 저자: `요슈타인 가아더 (장영은 역 / 현암사)`
- 모임 일시: `2027-02-13(토) 1~2부 / 3월 중 3부 (설 연휴 2/6~2/9 집중 독서 구간)`
- 모임 장소: `서초구 효령로60길 23-11 서전빌딩 1층`
- Yes24: `https://www.yes24.com/product/goods/23670224` / YouTube: `https://www.youtube.com/watch?v=stC_Y3WF5Pc`
- 표준 목차(35장, 출처: Yes24 목차):
  - 1부(14): 에덴동산, 마술사의 모자, 신화, 자연철학자들, 데모크리토스, 운명, 소크라테스, 아테네, 플라톤, 소령의 오두막, 아리스토텔레스, 헬레니즘, 우편엽서, 두 문화권
  - 2부(10): 중세, 르네상스, 바로크, 데카르트, 스피노자, 로크, 흄, 버클리, 비에르켈리, 계몽주의
  - 3부(11): 칸트, 낭만주의, 헤겔, 키르케고르, 마르크스, 다윈, 프로이트, 우리들의 시대, 가든파티, 대위법, 빅뱅
  - 저장 형식은 `제1장 에덴동산` … `제35장 빅뱅`
- 고정 발제(`#질문·발제`, 작성자 운영진)
  - 제목: `"너는 누구니?", "세계는 어디에서 생겨났을까?"`
  - 본문: `소피가 받은 첫 편지의 질문에 여러분이라면 어떻게 답하시겠어요?`

홈 배너·모임 요약 외 고정 문구: 1월 모임 신청 링크 `https://forms.gle/2vp2rajPZM7z6Juh9`.

## 14. 빌더에게 남긴 것

- 화면 문구는 사용자 입장의 평이한 한국어로(버튼은 동작 그대로 "저장", 오류는 무엇이 잘못됐고 어떻게 고치는지).
- 색·글꼴·간격 토큰과 와이어프레임은 프런트엔드 작업 시작 때 정하고 기본값 회피 검토를 거친다.
- 입력 글자 수 제한(별칭 1~20자 등)은 `shared/constants.ts`에 한 번만 정의한다.
- 서버 시계는 주입 가능하게 만들어 "다가오는 모임" 같은 날짜 의존 로직을 테스트한다.
