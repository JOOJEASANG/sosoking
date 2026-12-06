# 제작자 1회 자동 채널 인증 (옵트인 배포)

## 운영 방식
- 안내문 기존 링크 `/creator-studio/approval/?tab=consent&channel=UC...`에서 Google 소셜 로그인 → 본인 YouTube 채널 일치 확인 → 동의 / 거부·철회 선택.
- 기존 Firebase Google 제공자 로그인에 YouTube 읽기 전용 scope를 추가한다. 최초 로그인 시 Firebase Auth 계정은 생성되지만 별도 가입 양식이나 제작자 등급은 부여하지 않는다. 별도 in-memory Firebase Auth 인스턴스로 기존 시청자/관리자 세션과 분리하고 처리 완료/취소 시 종료한다. 서버는 Firebase ID 토큰(프로젝트, Google provider, 최근 로그인), Google access token(tokeninfo: 대상 OAuth 클라이언트·만료·scope), userinfo의 sub와 Firebase Google identity 일치, channels.list(mine=true)를 확인한다.
- 확인된 등록 채널만 상태 조회 및 명시적 선택을 저장한다. 동의 서버는 토큰, Google 이름/이메일을 별도 저장하지 않는다(Firebase Auth 자체 계정 정보는 생성될 수 있음). 기존 flixCreatorConsent 문서와 철회 처리 worker를 그대로 사용하고 기존 UID는 보존한다. 신규 동의 전용 기록은 채널 기반 식별자를 사용한다. 동의는 제작자 공간 권한을 생성하지 않는다.
- 기존 제작자 공간 이용/수동 인증은 별도 선택이며, 인증 실패 시 공식 회신 또는 공개 해제 요청도 가능하다. 자동 인증 기록의 직접 수정은 자동 인증 화면에서 다시 검증 후 진행한다. 기존 사용자 계정 삭제는 별도 운영자 확인 절차이며 이 변경으로 자동 삭제하지 않는다.
- 서버는 동의 전용 요청만 처리한다. 작품, 댓글, 채널 수정 권한을 요청하지 않는다. 철회 요청은 기존 예약 작업이 공개 중단을 처리한다. 미응답은 동의가 아니다.

## 활성화 전 운영자 확인 (기본값 비활성)
1. Google Cloud의 프로젝트 sosoking-481e6에서 YouTube Data API v3 활성화, OAuth 동의 화면 및 Web application OAuth 클라이언트 준비. 허용된 JavaScript origins에 실제 운영 도메인과 사용할 Firebase Hosting 도메인 등록. `https://www.googleapis.com/auth/youtube.readonly` scope 추가 및 필요한 공개 앱 OAuth 검증 완료. 중요: CREATOR_CONSENT_OAUTH_CLIENT_ID는 Firebase Authentication의 Google 로그인 제공자가 실제 사용하는 Web OAuth 클라이언트 ID와 일치해야 한다. 기존 댓글 연결용 OAuth 클라이언트와 다를 수 있다. Firebase Console → Authentication → Sign-in method → Google에서 확인하고 해당 클라이언트의 scope 및 승인 상태를 확인한다.
2. Cloud Run과 Artifact Registry/Cloud Build 등 필요한 API 및 결제 설정 확인. 유료 사용 가능성이 있으므로 승인 없이 자동 생성/배포하지 않는다.
3. 기존 잠금 파일을 사용하여 `Dockerfile.creator-consent`로 컨테이너를 빌드한다. 예시(실제 리전·저장소·서비스 계정에 맞춰 설정):
   ```sh
   gcloud builds submit --project=sosoking-481e6 --config=server/creator-consent-cloudbuild.yaml --substitutions=_IMAGE=asia-northeast3-docker.pkg.dev/sosoking-481e6/CREATOR_REPOSITORY/creator-consent:VERSION .
   gcloud run deploy sosoking-creator-consent --project=sosoking-481e6 --region=asia-northeast3 --image=asia-northeast3-docker.pkg.dev/sosoking-481e6/CREATOR_REPOSITORY/creator-consent:VERSION --service-account=CREATOR_CONSENT_SERVICE_ACCOUNT --allow-unauthenticated --min-instances=0 --max-instances=1 --concurrency=10 --timeout=30 --memory=256Mi --set-env-vars=CREATOR_CONSENT_OAUTH_CLIENT_ID=YOUR_OAUTH_CLIENT_ID
   ```
   저장소와 전용 런타임 서비스 계정은 먼저 준비한다. 런타임에 필요한 Firestore 조회·쓰기 권한만 부여한다(프로젝트 Owner/Editor 사용 금지). 서버는 공개 HTTPS 요청을 받지만 모든 조회/저장마다 Firebase ID 토큰과 동일 계정의 Google 인증 및 채널을 검증한다. 새 소셜 로그인 구현과 호환되는 서버 이미지로 먼저 배포해야 한다. 비용 예산 알림·서비스 한도 및 로그를 확인한다. 예산 알림은 지출 차단이 아니다.
4. GitHub Repository Settings → Secrets and variables → Actions → Variables에 `CREATOR_CONSENT_OAUTH_CLIENT_ID`, `CREATOR_CONSENT_ENDPOINT` (Cloud Run HTTPS URL + `/api/creator-consent`) 등록. 서버의 클라이언트 ID와 동일해야 한다. 둘 중 하나라도 없거나 URL 형식이 다르면 기존 수동 인증으로 유지한다.
5. 배포 후 실제 등록 채널로 동의·철회 테스트. 신규 Firebase Auth 계정 생성과 기존 회원 세션의 분리도 확인한다. 일치하지 않는 채널, OAuth 거절, 브랜드 채널 선택, 기존 동의 유지 및 철회 완료를 확인한다. 제작자 실제 계정 또는 운영 데이터는 테스트에 임의 사용하지 않는다. 기능을 끄려면 두 변수를 제거한 뒤 Hosting만 재배포한다. 기존 동의 기록은 삭제하지 않는다.

## 확인 범위
단위 테스트는 가상 OAuth/Firestore로 검증하며 브라우저 검사는 가상 인증/응답을 사용한다. 실제 OAuth 클라이언트 설정 및 Cloud Run 배포는 운영자 설정이 필요하다. 추가 서비스 배포나 Google Cloud 권한/결제 설정 변경은 이 PR의 자동 배포에 포함되지 않는다.
