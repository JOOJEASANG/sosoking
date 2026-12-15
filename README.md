# SOSOKING — 소소킹 AI 영상 큐레이션

운영 주소: https://sosoking.co.kr/ · [관리자](https://sosoking.co.kr/admin/) · [공개 해제 요청](https://sosoking.co.kr/rights/)

- 시청자 화면은 한국어·영어 전환을 지원합니다. [언어 전환 안내](docs/language-switch-20261215.md). 제작자 작업 공간과 관리자 화면은 한국어입니다. 관리자가 공식 YouTube 채널 조회 → 회차·몰아보기 선택 → 원본·권리·재생 검토 → 공개. 신규 자동 공개 없음. 제작자는 무료 스튜디오와 선택적 채널 인증 이용. 채널 소유 확인 후 현재·향후 공개 작품 소개 동의를 한 번 제출할 수 있으며, 영상 등록은 관리자 전담. 동의 철회는 관리자 제작자 관리에서 우선 처리하고 재공개 방지.
- 공개를 원하지 않는 제작자/권리자는 해제 요청. 운영자가 확인하여 공개 중지 및 재등록 차단. 익명 신고는 권리 입증이 아님.
- [작품 분류 선택과 일괄 수정 안내](docs/work-classification-20261209.md)
- `public/flix/` 시청 사이트, `flix-review/admin/` 관리자, `scripts/` 빌드/검증/worker. `public/flix/catalog.json`은 로컬 검증 fixture이며 운영은 Firestore `flixPublic/catalog` 사용. 운영 배포는 기존 카탈로그를 읽어 SEO 생성만 수행하고 초기화/재등록하지 않음.
- `YOUTUBE_PUBLIC_API_KEY`는 웹사이트 및 YouTube API 제한 적용한 브라우저용 Actions variable, `YOUTUBE_API_KEY`는 서버 secret. 50개씩 조회, 중복 제외, 5분 캐시, 실패 시 예약 조회. 기존 API 권한 설정 유지.
- `npm ci`, `npm run check`, `npm run test:browser`, `npm run test:rules`. GitHub Actions 검증 성공 후 main 병합·Firebase Hosting 배포. 운영 데이터는 별도 삭제하지 않음.
- 이전 생활정보/도구 및 초기 운영 코드: `archive/pre-final-cleanup-20261201` 브랜치에 보존. `docs/archive/` 및 이전 rules 스냅샷은 실제 보안 규칙 기준 검증에 필요해 유지.
- 2026-12-09 정리: 과거 변경 기록, 초기 시드/승인 예제 및 폐기된 일회성 카탈로그 초기화 코드와 전용 테스트는 [정리 전 보존 브랜치](/JOOJEASANG/sosoking/tree/archive/pre-repository-cleanup-20261209)에 보관. 현행 운영 절차는 [운영 체크리스트](docs/final-operation-checklist-20261206.md), [제작자 인증 설정](docs/creator-quick-consent-20261206.md), [원본 회차 관리](docs/episode-number-gaps-20261208.md), [작품 분류](docs/work-classification-20261209.md) 참고. 이전 보안 규칙 및 현행 검증은 유지하며 운영 데이터는 변경하지 않음.

- [제작자 소개·홍보 카드·주간 리포트와 협업 문의 운영 안내](docs/creator-services.md)
