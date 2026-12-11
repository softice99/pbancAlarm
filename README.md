# 나라장터 입찰공고

조달청 나라장터 **입찰공고정보서비스**(`BidPublicInfoService02`)에서 조건에 맞는 공고를 조회하는 웹 페이지입니다. 브라우저가 공공데이터포털 인증키를 보지 않도록, 서버(또는 서버리스)가 키를 넣고 나라장터를 호출합니다.

## 쓰는 법

1. 왼쪽에서 업무구분·키워드·기간·기관·금액·업종·지역을 정합니다. **입찰마감 공고 제외**를 켜면 마감 시각이 지난 공고는 목록에 넣지 않습니다.
2. **조회**를 누르거나, 저장한 조회 주기에 맞춰 같은 조건으로 다시 불러옵니다. 자동 조회 때는 시작·종료가 한국시간 오늘 0시~다음날 0시로 맞춰집니다. 예: 매시간 05분 단위면 17:05·17:10에 조회합니다. 우측 상단에는 crontab 식이 아니라 `매시간 05분 단위`, `30분 단위`, `한 시간마다`처럼 읽기 쉬운 문구가 나옵니다.
3. **조건 저장**을 누르면 관리자 비밀번호를 넣은 뒤 팝업에서 조회 주기(분·시·일·월·요일)와 알림 메일을 확인하고 저장합니다. 비밀번호를 입력하면 저장된 조건과 주기가 다시 채워집니다. 메일 주소는 그 팝업에서만 보입니다. 값은 Postgres(`DATABASE_URL`)에 남고, 없으면 로컬 `.pglite`를 씁니다.
4. 저장한 조건으로 새 공고가 나오면 조회가 끝나는 시점에 메일을 보냅니다. **조건 저장** 팝업의 **시험 메일**로 수신을 확인할 수 있습니다. 일부 호스트는 SMTP 포트가 막혀 `RESEND_API_KEY`(HTTPS)가 필요합니다. 예시 공고·이미 알린 공고는 보내지 않으며, 화면 상단에 발송 여부를 보여 줍니다.
5. 목록에서 공고명·기관·추정가격·마감·나라장터 링크를 확인합니다.

조회 기간은 API 한도상 **최대 7일**입니다. 자동 조회는 한국시간 오늘 0시부터 다음날 0시까지입니다.

## 로컬 실행

```bash
npm install
cp .env.example .env.local
# .env.local 에 DATA_GO_KR_SERVICE_KEY, 조건 저장용 ADMIN_PASSWORD,
# 메일 알림용 SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS / SMTP_FROM 를 넣습니다.
# SMTP가 막힌 호스트면 RESEND_API_KEY 를 넣습니다.
npm run dev
```

키 없이 실행하면 예시 공고만 보여 줍니다. Encoding 키(`%3D%3D`로 끝나는 값)는 쓰지 마세요.

## 배포 (GitHub → Vercel)

키가 클라이언트 번들에 들어가지 않도록 **서버 환경 변수가 있는** 호스트에 올립니다. GitHub Pages는 키를 숨길 수 없어 쓰지 않습니다. `main`에는 앱이 없고, 앱은 브랜치 `cursor/pbanc-alarm-web-deac`에 있습니다.

1. [Vercel](https://vercel.com)에서 이 저장소를 Import합니다. Framework는 Next.js, Production Branch는 `cursor/pbanc-alarm-web-deac`입니다.
2. Storage에서 Postgres(Neon)를 연결합니다. `DATABASE_URL` 또는 `POSTGRES_URL`이 생깁니다. 이 값이 없으면 저장한 조건이 요청마다 사라집니다.
3. Environment Variables에 기존 시크릿과 같은 이름으로 `DATA_GO_KR_SERVICE_KEY`, `ADMIN_PASSWORD`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`을 넣습니다. 값은 [Apps > App Secrets](https://cursor.com/dashboard/apps/security/secrets)에서 복사하고, 채팅에는 붙여 넣지 않습니다. 긴 임의의 `CRON_SECRET`도 만듭니다.
4. Deploy합니다. 주소는 로그인 없이 열립니다. 처음 한 번은 관리자 비밀번호로 조건과 메일 주소를 다시 저장합니다. Grok 앱의 저장소와는 데이터가 따로입니다.
5. Vercel 함수는 요청이 끝나면 꺼지므로, 화면 안의 15초 타이머는 돌지 않습니다. 무료(Hobby) 크론은 하루에 한 번, 또는 15분 간격보다 짧게 둘 수 없습니다. 기본 주기는 한국시간 매시 0분입니다. [cron-job.org](https://cron-job.org) 같은 외부 호출로 `GET /api/cron`에 `Authorization: Bearer <CRON_SECRET>`를 그 시각에 보내면 됩니다. 비밀은 주소에 넣지 않습니다. Pro 플랜이면 Vercel 크론을 1분마다 같은 주소로 걸 수 있습니다.

GitHub Actions 등으로 프로세스가 계속 떠 있는 Node 호스트에 올려도 됩니다. 빌드는 `npm run build`, 실행은 `npm run start`이며, 그 경우는 외부 크론 없이 프로세스 안의 배치가 돕니다.

## API

- 베이스: `https://apis.data.go.kr/1230000/ad/BidPublicInfoService02`
- 이 앱은 조건검색 `*PPSSrch02`만 업무구분별로 호출합니다.
- 앱 프록시: `GET /api/notices` (쿼리만 받고, 호출 대상 URL은 고정입니다)

인증키를 커밋하거나 `NEXT_PUBLIC_` 접두사로 노출하지 마세요.
