# 훕라 리딩클럽

2027년 1~3월 철학 고전 모임(『자유론』, 『소피의 세계』)을 위한 작은 웹앱입니다. 책 한 권을 고르면 **읽기 진도, 인상 깊은 문장, 책 토론**이 한 화면에서 이어집니다. 친목·근황 게시판은 없습니다(기존 동문 사이트가 따로 있어요).

- 이메일만 입력하면 가입·로그인(비밀번호 없음), 읽기는 로그인 없이 가능, 글쓰기·좋아요는 로그인 필요
- 가벼운 스포일러 처리: 글은 기본으로 모두 펼쳐 두고 "몇 장 기준 글인지" 배지만 달아요. 반전이 있는 책(운영 화면의 "스포일러 표시 허용", 시드에서는 『소피의 세계』)에서 작성자가 "스포일러 포함"을 고른 글만, 아직 그 장을 안 읽은 사람에게 접혀 보여요
- 한 프로세스(Node 22 + Hono + `node:sqlite` + React)가 `https://datedate.site/reading/`의 API와 화면을 모두 서빙해요

설계와 구현 계획은 `docs/superpowers/specs/`, `docs/superpowers/plans/`에 있어요.

## 개발

Node.js 22.13 이상이 필요해요.

```bash
npm install
npm run dev:server   # API와 (빌드된) 화면, http://localhost:8080/reading/ (DB는 ./data, .env 적용)
npm run dev:web      # 화면 개발용(HMR), http://localhost:5173/reading/ (API는 8080으로 프록시)
```

> Windows에서 WSL로 작업한다면 **npm 명령은 WSL 터미널에서만** 실행하세요. PowerShell의 Node가 22.13보다 낮으면 실행되지 않고, 같은 폴더의 `node_modules`(리눅스용 네이티브 바이너리)를 건드려 `Cannot find native binding` 같은 오류를 낼 수 있어요.

| 명령 | 하는 일 |
|---|---|
| `npm test` | 서버·공용·웹 순수 함수 테스트(`node:test`) |
| `npm run typecheck` | `tsc --noEmit`(shared, server, web) |
| `npm run build` | 웹(`web/dist`)과 서버(`dist/`) 빌드 |
| `npm start` | 빌드한 서버 실행(`.env`는 읽지 않아요. 로컬에서는 `npm run dev:server`를 쓰세요) |
| `npm run smoke` | 빌드한 서버를 임시 DB로 실제 기동해 핵심 시나리오 확인 |

처음 기동할 때 DB가 비어 있으면 두 책, 표준 목차, 고정 발제가 자동으로 들어가요. 『소피의 세계』 목차는 Yes24 목차(현암사판)를 따랐고, 운영 화면에서 고칠 수 있어요.

## 환경변수

`.env.example`을 복사해서 `.env`로 쓰세요.

| 이름 | 기본값 | 설명 |
|---|---|---|
| `ADMIN_EMAILS` | (없음) | 쉼표로 구분한 운영진 이메일. 이 이메일로 로그인하면 관리자 |
| `ADMIN_LOGIN_KEY` | (없음) | 설정하면 **관리자 계정만** 로그인할 때 이 키가 더 필요해요. **운영 서버에서는 설정을 권장해요**(아래 보안 참고) |
| `SIGNUP_FORM_URL` | 1월 모임 구글 폼 | 홈의 신청 버튼 링크 |
| `PORT` / `HOST` | `8080` / `0.0.0.0` | 서버 주소 |
| `BASE_PATH` | `/reading` | 하위 경로. 바꾸면 웹도 같은 값으로 다시 빌드해야 해요 |
| `DATA_DIR` | `./data` (컨테이너 `/data`) | DB 폴더 |
| `SESSION_DAYS` | `60` | 로그인 유지 기간 |

## 디자인 시스템

화면의 색·글꼴·간격·모서리는 `design-system/`을 따라요. 원본은 `design-system/tokens.json`이고, `tokens.css`는 거기서 만든 파일, `README.md`는 쓰는 규칙이에요.

- `web/src/styles.css`가 `tokens.css`를 불러와 Tailwind 이름(`bg-paper`, `text-ink-muted`, `p-space-4`, `rounded-md` …)에 이어 줘요. 버튼·카드·태그·입력칸 같은 공통 모양(`.btn`, `.card`, `.tag`, `.input`)도 거기에 토큰으로만 만들어 뒀어요.
- 글자는 `display`·`title`·`heading`·`body`·`label`·`caption` 클래스로만 정하고, 간격은 `space-2/4/6/8`(8·16·24·48px), 모서리는 `radius-sm/md/lg`만 써요. 그림자와 그라디언트는 쓰지 않아요. 간격은 `p-4`가 아니라 `p-space-4`로 적어요(디자인 시스템의 space-8은 48px이라 Tailwind의 8과 달라요).
- 글꼴(Noto Serif KR·Noto Sans KR)은 구글 글꼴 서버 대신 `@fontsource-variable` 패키지로 같은 출처에서 내보내요. 서버의 보안 정책(CSP)이 외부 글꼴을 막고, 방문자 정보가 구글로 가지 않게 하려는 거예요.
- 디자인 시스템에 오류색이 없어서 오류·삭제 같은 곳은 `clay`를 써요.
- `web/src/design-system.test.ts`가 위 규칙(원색 hex, 임의 간격, 그림자, 옛 색 이름, 문구 규칙, Docker 복사 등)을 코드에서 검사해요(`npm test`). `tokens.json`에 토큰이 늘면 이 테스트가 `styles.css`에 이어야 할 곳을 알려 줘요.

## 로컬에서 열어 보기

`http://localhost:8080/reading/`을 여는 방법은 두 가지예요. **둘 중 하나만** 켜세요. 둘 다 `./data/reading.db`를 쓰기 때문에 동시에 켜면 DB가 꼬일 수 있어요.

### A. Node로 직접 (가장 간단)

```bash
npm run build:web    # 처음 한 번(화면을 고쳤을 때만 다시). 결과는 web/dist
npm run dev:server   # .env 적용. 서버 코드를 고치면 자동으로 다시 떠요
```

- 서버가 `web/dist`의 화면을 내보내요. 빌드하지 않았으면 `/reading/`이 빌드 안내(503)를 줘요.
- WSL에서 실행해도 Windows 브라우저에서 `http://localhost:8080/reading/`로 열려요.

### B. Docker로 (운영과 같은 이미지)

`compose.yaml`은 일부러 호스트 포트를 열지 않아요(서버에서는 nginx만 컨테이너에 접근해요). 그래서 `docker compose up`만 하면 `localhost:8080`으로 열리지 않아요. 로컬에서만 포트를 여는 `compose.local.yaml`을 함께 쓰세요.

```bash
docker network create calendar_default   # 처음 한 번만. "이미 있다"는 오류가 나면 건너뛰세요(compose.yaml이 이 외부 네트워크를 가정해요)
docker compose -f compose.yaml -f compose.local.yaml up -d --build
docker compose -f compose.yaml -f compose.local.yaml stop    # 끌 때
```

- `127.0.0.1:8080`에만 열려서 같은 네트워크의 다른 기기에서는 접근할 수 없어요.
- 컨테이너는 운영 모드라 세션 쿠키에 `Secure`가 붙어요. 꼭 `http://localhost:8080/reading/`로 접속하세요(IP 주소로 접속하면 브라우저가 쿠키를 받지 않아 로그인이 안 될 수 있어요).
- 컨테이너 IP(`172.x.x.x`)로는 WSL·Windows에서 열리지 않아요(Docker Desktop).
- 소스를 고쳤다면 `--build`로 이미지를 다시 만드세요.

## 서버 배포 순서

GCP e2-micro + Docker 기준이에요. 서버에서는 **이미지를 빌드하지 않아요.** 내 PC에서 빌드한 이미지를 서버로 보내 실행만 해요.

PC는 Windows(PowerShell + Docker Desktop)이고, 서버에는 `gcloud compute ssh`로 접속하는 것을 기준으로 해요. 아래의 `instance-…`와 `--zone=<존>`은 평소 접속할 때 쓰는 값으로 바꾸세요(프로젝트를 지정해 쓴다면 `--project`도 같이).

- 서버 잔여 메모리가 약 258MiB라서요. 같은 빌드(`npm ci` + `npm run build`)에 메모리 한도를 걸어 보니 192MB부터 통과하고 128MB에서는 `npm ci`가 메모리 부족으로 죽었어요. 여유가 70~130MB뿐인 데다 BuildKit·도커 데몬 몫은 빠진 값이라, 모자라면 죽는 건 빌드가 아니라 **이미 떠 있는 다른 서비스**일 수 있어요.
- 이미지는 amd64(e2-micro와 같음)이고, Docker Desktop에서 `docker save`로 저장한 파일은 약 64MB예요.
- 컨테이너는 `mem_limit: 256m`, Node 힙은 `--max-old-space-size=192`로 묶어 뒀어요(실측: 기동 직후 약 17MiB).
- `compose.yaml`은 기존 서비스와 같은 외부 네트워크 `calendar_default`에 붙고, 호스트 포트는 열지 않아요(`expose: 8080`).

### 1. 서버 준비 (처음 한 번)

서버에 접속해서, 접속한 서버 안에서 실행해요.

```powershell
gcloud compute ssh instance-… --zone=<존>
```

```bash
git clone <저장소 주소> && cd reading     # 설정 파일을 받는 용도예요. 서버에서 --build는 하지 마세요
mkdir -p data && sudo chown 1000:1000 data # 컨테이너의 node 사용자(uid 1000)가 DB를 쓸 수 있게
cp .env.example .env                       # ADMIN_EMAILS와 ADMIN_LOGIN_KEY(권장) 채우기
```

`git clone` 대신 `compose.yaml`, `.env.example`, `deploy/nginx-reading.conf` 세 파일만 `gcloud compute scp`로 보내도 돼요. 소스를 두지 않으면 서버에서 실수로 빌드할 일이 없어요.

### 2. 이미지 보내기 (내 PC, PowerShell)

서버에 접속해 있지 않아도 돼요. 이미지를 파일로 저장해 `gcloud compute scp`로 올리고, 서버에서 `docker load`로 읽어요.

```powershell
cd <프로젝트 폴더>
docker build -t reading-club:latest .                  # 코드가 바뀌었으면 매번 새로 빌드해요

cd $env:TEMP
docker save reading-club:latest -o reading-club.tar    # 약 64MB
gcloud compute scp reading-club.tar instance-…:~/ --zone=<존>
gcloud compute ssh instance-… --zone=<존> --command "docker load -i reading-club.tar && rm reading-club.tar"
Remove-Item reading-club.tar
```

- 파이프(`docker save … | gcloud compute ssh …`)는 쓰지 마세요. Windows PowerShell 5.1은 `|`로 넘기는 바이너리를 텍스트로 처리해서 데이터가 깨져요(시험해 보니 100KB가 67KB가 됐어요). 그래서 파일로 옮겨요.
- `scp`에 `C:\…` 같은 드라이브 경로를 쓰면 콜론 앞이 호스트로 읽힐 수 있어서 파일 이름만 적었어요.
- `docker save` 파일은 이미 압축된 레이어라 gzip이 필요 없어요.
- `docker load`에서 `permission denied … docker.sock`이 나면, 서버에서 한 번 `sudo usermod -aG docker $USER`를 실행하고 다시 접속하거나, 명령을 `sudo docker load -i reading-club.tar`로 바꾸세요.

### 3. 실행 (서버)

서버 안에서 실행해요(접속은 1번의 `gcloud compute ssh`).

```bash
cd reading
docker compose up -d --force-recreate    # 새 이미지로 컨테이너를 확실히 다시 만들어요
docker compose ps                        # healthy 인지 확인
```

접속하지 않고 PC에서 한 줄로 해도 돼요.

```powershell
gcloud compute ssh instance-… --zone=<존> --command "cd reading && docker compose up -d --force-recreate && docker compose ps"
```

2번보다 먼저 3번을 하면 서버에 이미지가 없어서 compose가 서버에서 빌드를 시도해요. 순서를 지키세요.

### 4. nginx 연결

`deploy/nginx-reading.conf`의 `location` 조각을 `datedate.site`의 `server { }` 안에 넣고 `nginx -t`로 확인한 뒤 reload하세요. URL을 고쳐 쓰지 않고 그대로 전달해요.

- `proxy_pass`는 일부러 변수(`set $reading_upstream ...`)와 `resolver 127.0.0.11`로 썼어요. 리터럴로 쓰면 이 컨테이너가 꺼진 채 nginx가 재시작될 때 `host not found in upstream`으로 nginx가 못 떠서 **기존 사이트까지 내려가요**. 변수로 쓰면 그 경우에도 nginx는 뜨고 `/reading/`만 502가 돼요.

### 5. 확인

- `docker compose ps`(healthy), `docker stats --no-stream reading-club`, `docker compose logs -f`
- `curl -s -o /dev/null -w '%{http_code}\n' https://datedate.site/reading/` 가 `200`이면 끝이에요.

### 업데이트와 롤백

새 버전의 첫 기동 때 DB 마이그레이션(`PRAGMA user_version`)이 자동으로 적용돼요. 업데이트 전에 DB(`data/reading.db`)를 백업하세요.

```bash
# 서버에서, 새 이미지를 받기 전에
cd reading
docker tag reading-club:latest reading-club:prev                          # 롤백용으로 지금 이미지를 표시
docker compose stop && cp -a data "data.bak-$(date +%F)" && docker compose start   # DB 백업(정상 종료 때 WAL이 정리돼요)

# 내 PC에서 2번(이미지 보내기), 서버에서 3번(실행)을 다시 합니다

# 문제가 생기면 이전 이미지로 되돌리기(마이그레이션이 원인이면 백업한 data도 복원)
cd reading && docker tag reading-club:prev reading-club:latest && docker compose up -d --force-recreate
```

## 보안·개인정보 메모

- **이메일만 로그인의 한계**: 이메일을 아는 사람은 그 계정으로 로그인할 수 있어요. 일반 회원은 명세대로 그대로 두었지만, `ADMIN_EMAILS`를 아는 사람이 곧 관리자가 되지 않도록 운영 서버에서는 `ADMIN_LOGIN_KEY`를 설정하세요.
- 공개 API와 화면에는 별칭만 나가요. 이메일은 본인(`/me`)과 운영진의 회원 목록에서만 보여요.
- 세션 쿠키는 `rc_session`(`Path=/reading/; HttpOnly; SameSite=Lax`, 운영에서는 `Secure`). 모든 입력은 순수 텍스트로만 그려요.
- 로그인은 IP당 분당 15회로 제한해요(nginx가 넘겨 주는 `X-Real-IP` 기준).
- `data/`에는 회원 이메일이 들어 있어요. git과 이미지에 들어가지 않게 `.gitignore`/`.dockerignore`에 올려 뒀어요.
- `ADMIN_EMAILS`로 지정한 관리자는 화면에서 해제할 수 없어요(로그인 때마다 다시 부여돼요). 서버 설정에서 지우세요.
