# 나라장터 입찰공고

조달청 나라장터 **입찰공고정보서비스**(`BidPublicInfoService02`)에서 조건에 맞는 공고를 조회하는 웹 페이지입니다. 브라우저가 공공데이터포털 인증키를 보지 않도록, 서버(또는 서버리스)가 키를 넣고 나라장터를 호출합니다.

## 쓰는 법

1. 왼쪽에서 업무구분·키워드·기간·기관·금액·업종·지역을 정합니다.
2. **조회**를 누르거나, 자동 조회 간격에 맞춰 같은 조건으로 다시 불러옵니다.
3. 목록에서 공고명·기관·추정가격·마감·나라장터 링크를 확인합니다.

조회 기간은 API 한도상 **최대 7일**입니다. 시각은 한국시간입니다.

## 로컬 실행

```bash
npm install
cp .env.example .env.local
# .env.local 의 DATA_GO_KR_SERVICE_KEY 에 공공데이터포털 Decoding 인증키를 넣습니다.
npm run dev
```

키 없이 실행하면 예시 공고만 보여 줍니다. Encoding 키(`%3D%3D`로 끝나는 값)는 쓰지 마세요.

## 배포 (GitHub → Vercel)

키가 클라이언트 번들에 들어가지 않도록 **서버 환경 변수가 있는** 호스트에 올립니다. GitHub Pages는 키를 숨길 수 없어 쓰지 않습니다.

1. 이 저장소를 [Vercel](https://vercel.com)에 Import합니다. Framework Preset은 Next.js입니다.
2. Environment Variable 이름: `DATA_GO_KR_SERVICE_KEY`
3. 값은 공공데이터포털 **일반 인증키(Decoding)**. 나라장터 입찰공고정보서비스 활용이 승인된 키여야 합니다.
4. Production / Preview 모두에 넣고 Deploy합니다.

GitHub Actions 등으로 다른 Node 호스트에 올려도 됩니다. 빌드는 `npm run build`, 실행은 `npm run start`이며 역시 같은 환경 변수만 서버에 두면 됩니다.

## API

- 베이스: `https://apis.data.go.kr/1230000/ad/BidPublicInfoService02`
- 이 앱은 조건검색 `*PPSSrch02`만 업무구분별로 호출합니다.
- 앱 프록시: `GET /api/notices` (쿼리만 받고, 호출 대상 URL은 고정입니다)

인증키를 커밋하거나 `NEXT_PUBLIC_` 접두사로 노출하지 마세요.
