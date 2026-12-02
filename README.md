# SOSOKING — 소소킹 AI 영상 큐레이션

운영 주소: https://sosoking.co.kr/ · [관리자](https://sosoking.co.kr/admin/) · [공개 해제 요청](https://sosoking.co.kr/rights/)

- 한국어 사이트. 관리자가 공식 YouTube 채널 조회 → 회차·몰아보기 선택 → 원본·권리·재생 검토 → 공개. 신규 자동 공개 없음. 제작자는 무료 스튜디오와 선택적 채널 인증 이용. 채널 소유 확인 후 현재·향후 공개 작품 소개 동의를 한 번 제출할 수 있으며, 영상 등록은 관리자 전담. 동의 철회는 관리자 제작자 관리에서 우선 처리하고 재공개 방지.
- 공개를 원하지 않는 제작자/권리자는 해제 요청. 운영자가 확인하여 공개 중지 및 재등록 차단. 익명 신고는 권리 입증이 아님.
- `public/flix/` 시청 사이트, `flix-review/admin/` 관리자, `scripts/` 빌드/검증/worker. `public/flix/catalog.json`은 로컬 검증 fixture이며 운영은 Firestore `flixPublic/catalog` 사용. 운영 배포는 기존 카탈로그를 읽어 SEO 생성만 수행하고 초기화/재등록하지 않음.
- `YOUTUBE_PUBLIC_API_KEY`는 웹사이트 및 YouTube API 제한 적용한 브라우저용 Actions variable, `YOUTUBE_API_KEY`는 서버 secret. 50개씩 조회, 중복 제외, 5분 캐시, 실패 시 예약 조회. 기존 API 권한 설정 유지.
- `npm ci`, `npm run check`, `npm run test:browser`, `npm run test:rules`. GitHub Actions 검증 성공 후 main 병합·Firebase Hosting 배포. 운영 데이터는 별도 삭제하지 않음.
- 이전 생활정보/도구 및 초기 운영 코드: `archive/pre-final-cleanup-20261201` 브랜치에 보존. `docs/archive/` 및 이전 rules 스냅샷은 실제 보안 규칙 기준 검증에 필요해 유지.
