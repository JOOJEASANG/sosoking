# 제작자 1회 자동 채널 인증 (옵트인 배포)

## 운영 방식
- 안내문 기존 링크 `/creator-studio/approval/?tab=consent&channel=UC...`에서 YouTube 계정 선택 → 서버의 본인 채널 확인 → 동의 / 거부·철회 선택.
- 별도 Firebase Auth 회원을 생성하지 않는다. 기존 댓글·좋아요에 사용되는 Google Identity Services의 계정 선택 방식(prompt: select_account)과 동일 OAuth 클라이언트를 사용하되, 별도의 YouTube 읽기 전용 OAuth 토큰으로 서버가 tokeninfo(대상 OAuth 클라이언트·만료·scope) 및 channels.list(mine=true)를 확인한다.
- 확인된 등록 채널만 상태 조회 및 명시적 선택을 저장한다. 토큰, Google 이름/이메일은 저장하지 않는다. 기존 flixCreatorConsent 문서와 철회 처리 worker를 그대로 사용하고 기존 UID는 보존한다. 신규 동의 전용 기록은 채널 기반 식별자를 사용한다. 동의는 제작자 공간 권한을 생성하지 않는다.
- 기존 제작자 공간 이용/수동 인증은 별도 선택이며, 인증 실패 시 공식 회신 또는 공개 해제 요청도 가능하다. 자동 인증 기록의 직접 수정은 자동 인증 화면에서 다시 검증 후 진행한다. 기존 사용자 계정 삭제는 별도 운영자 확인 절차이며 이 변경으로 자동 삭제하지 않는다.
- 서버는 동의 전용 요청만 처리한다. 작품, 댓글, 채널 수정 권한을 요청하지 않는다. 인증 서버의 철회는 공개 목록과 동의 상태를 단일 트랜잭션으로 중단 처리한다. 기존 예약 작업은 이전 대기 요청과 수동 인증 경로의 안전망으로 유지한다. 처리 완료 후에도 시청 캐시(최대 5분)와 검색엔진 갱신 지연이 있을 수 있다. 인스턴스당 1분 전역 120회/토큰별 8회 제한을 적용하며 메모리만 사용한다. 이는 분산 공격에 대한 완전한 방어가 아니다. 인증 실패 및 권리 문의: sosoday1976@gmail.com. 미응답은 동의가 아니다.

## 활성화 전 운영자 확인 (기본값 비활성)
1. Google Cloud의 프로젝트 sosoking-481e6에서 YouTube Data API v3 활성화, OAuth 동의 화면 및 Web application OAuth 클라이언트 준비. 허용된 JavaScript origins에 실제 운영 도메인과 사용할 Firebase Hosting 도메인 등록. `https://www.googleapis.com/auth/youtube.readonly` scope 추가 및 필요한 공개 앱 OAuth 검증 완료. 기존 댓글·좋아요용 Web OAuth 클라이언트(`YOUTUBE_OAUTH_CLIENT_ID`)를 그대로 사용한다. 기존 youtube.force-ssl 권한은 유지하며 동의·철회에는 youtube.readonly만 요청한다.
2. Cloud Run과 Artifact Registry/Cloud Build 등 필요한 API 및 결제 설정 확인. 유료 사용 가능성이 있으므로 승인 없이 자동 생성/배포하지 않는다.
3. 기존 잠금 파일을 사용하여 `Dockerfile.creator-consent`로 컨테이너를 빌드한다. 예시(실제 리전·저장소·서비스 계정에 맞춰 설정):
   ```sh
   gcloud builds submit --project=sosoking-481e6 --config=server/creator-consent-cloudbuild.yaml --substitutions=_IMAGE=asia-northeast3-docker.pkg.dev/sosoking-481e6/CREATOR_REPOSITORY/creator-consent:VERSION .
   gcloud run deploy sosoking-creator-consent --project=sosoking-481e6 --region=asia-northeast3 --image=asia-northeast3-docker.pkg.dev/sosoking-481e6/CREATOR_REPOSITORY/creator-consent:VERSION --service-account=CREATOR_CONSENT_SERVICE_ACCOUNT --allow-unauthenticated --min-instances=0 --max-instances=1 --concurrency=10 --timeout=30 --memory=256Mi --set-env-vars=CREATOR_CONSENT_OAUTH_CLIENT_ID=YOUR_OAUTH_CLIENT_ID
   ```
   저장소와 전용 런타임 서비스 계정은 먼저 준비한다. 런타임에 필요한 Firestore 조회·쓰기 권한만 부여한다(프로젝트 Owner/Editor 사용 금지). 서버는 공개 HTTPS 요청을 받지만 모든 동의 조회/저장마다 Google 인증을 검증한다. 비용 예산 알림·서비스 한도 및 로그를 확인한다. 예산 알림은 지출 차단이 아니다.
4. GitHub Repository Settings → Secrets and variables → Actions → Variables에 기존 `YOUTUBE_OAUTH_CLIENT_ID`를 유지하고 `CREATOR_CONSENT_ENDPOINT` (Cloud Run HTTPS URL + `/api/creator-consent`)를 등록한다. 서버 환경변수 `CREATOR_CONSENT_OAUTH_CLIENT_ID`는 기존 `YOUTUBE_OAUTH_CLIENT_ID`와 동일한 값이어야 한다. 클라이언트 ID 또는 URL이 유효하지 않으면 자동 인증 버튼을 비활성화하고 공식 회신/미인증 권리 신고 및 기존 인증 제작자 공간을 안내한다.
5. 배포 후 실제 등록 채널로 동의·철회 테스트. 일치하지 않는 채널, OAuth 거절, 브랜드 채널 선택, 기존 동의 유지 및 철회 완료를 확인한다. 제작자 실제 계정 또는 운영 데이터는 테스트에 임의 사용하지 않는다. 기능을 끄려면 `CREATOR_CONSENT_ENDPOINT`만 제거한 뒤 Hosting을 재배포한다. 기존 댓글·좋아요 설정은 유지한다. 기존 동의 기록은 삭제하지 않는다.

## 확인 범위
단위 테스트는 가상 OAuth/Firestore로 검증하며 브라우저 검사는 가상 인증/응답을 사용한다. 실제 OAuth 클라이언트 설정 및 Cloud Run 배포는 운영자 설정이 필요하다. 추가 서비스 배포나 Google Cloud 권한/결제 설정 변경은 이 PR의 자동 배포에 포함되지 않는다.
