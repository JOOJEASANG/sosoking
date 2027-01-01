import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {Resvg} from '@resvg/resvg-js';
import {build} from 'esbuild';
import {generateSeo,publicHeader} from './flix-seo.mjs';
import {publicCatalogSnapshot} from '../public/flix/publication-view.js';
import {validateCatalog} from './flix-catalog-validation.mjs';
const src='public/flix',dest='dist-public';
// Published builds (FLIX_SEO_CATALOG) read the public lists directly; other copies never contact live data.
const publicProject=process.env.FLIX_SEO_CATALOG?JSON.parse(fs.readFileSync('.firebaserc','utf8')).projects.default:'';
const bundle=options=>build({...options,external:[...options.external||[],'/cloud-live.js'],define:{PUBLIC_PROJECT:JSON.stringify(publicProject)}});
const asset=fs.readFileSync(path.join(src,'brand-icon-source.jpg'));
const logo=fs.readFileSync(path.join(src,'brand-logo.webp'));
function gitHash(bytes){return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')}
if(gitHash(asset)!=='a9e1f6212f8e61b3e7cf7bd60ce850cbafc4cfe2'||gitHash(logo)!=='fbd9c6e9253f826863c9acb21662e2004e5726f6')throw Error('Brand asset integrity check failed');
fs.rmSync(dest,{recursive:true,force:true});fs.cpSync(src,dest,{recursive:true});
fs.rmSync(path.join(dest,'brand-icon-source.jpg'),{force:true});
fs.mkdirSync(path.join(dest,'icons'),{recursive:true});
const uri='data:image/jpeg;base64,'+asset.toString('base64');
// Preserve the original brand artwork. The JPEG has white rounded-square corners;
 // clip only its outer corner area onto the existing opaque dark canvas so the
 // installed app never has a white frame (the OS supplies its own icon mask).
function render(size,maskable=false){
 const inset=maskable?96:0,extent=512-inset*2,radius=extent/4;
 const svg='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="512" height="512" viewBox="0 0 512 512"><defs><clipPath id="brandCorners"><rect x="'+inset+'" y="'+inset+'" width="'+extent+'" height="'+extent+'" rx="'+radius+'"/></clipPath></defs><rect width="512" height="512" fill="#10080e"/><image x="'+inset+'" y="'+inset+'" width="'+extent+'" height="'+extent+'" clip-path="url(#brandCorners)" xlink:href="'+uri+'"/></svg>';
 const png=new Resvg(svg,{fitTo:{mode:'width',value:size}}).render().asPng();
 if(png.readUInt32BE(16)!==size||png.readUInt32BE(20)!==size)throw Error('Wrong icon size');
 return png;
}
for(const size of [32,180,192,512])fs.writeFileSync(path.join(dest,'icons','ai-brand-'+size+'.png'),render(size));
fs.writeFileSync(path.join(dest,'icons','ai-brand-maskable-512.png'),render(512,true));
// Keep old icon URLs compatible for previously installed PWA clients.
for(const size of [192,512])fs.copyFileSync(path.join(dest,'icons','ai-brand-'+size+'.png'),path.join(dest,'icons','flix-'+size+'.png'));
console.log('FLIX build and brand asset verification passed');

const adminDir=path.join(dest,'admin');fs.mkdirSync(adminDir,{recursive:true});
const common=fs.readFileSync('flix-review/admin/index.html','utf8');
const login='<header class="adminhead"><a href="/" class="backlink" aria-label="시청 사이트" title="시청 사이트"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M8 5v14l12-7z"/></svg></a><img src="/brand-logo.webp" alt="소소킹 AI영상 플레이어"></header><section id="authPanel"><h2>관리자 로그인</h2><p id="authMessage" role="status">로그인 정보를 확인하는 중입니다.</p><form id="loginForm"><label>이메일 <input id="email" type="email" autocomplete="username" required></label><label>비밀번호 <input id="password" type="password" autocomplete="current-password" required></label><button id="passwordToggle" type="button" aria-pressed="false">비밀번호 표시</button><button id="loginButton" type="submit" disabled>로그인</button></form><button id="googleLogin" disabled>Google 계정 로그인</button><p id="accountInfo" hidden></p><button id="logout" hidden>로그아웃</button></section>';
const statsPanel="<section id=\"viewerDashboard\"><h2>방문 및 시청 통계</h2><p>통계 허용 브라우저 기준 · 한국시간 · 최근 6분 이내 접속 신호 · 기본 5분 간격 갱신 · 실제 재생 시간은 추정치</p><div class=\"stats-grid\"><article><small>전체 회원</small><strong id=\"statMembers\">—</strong></article><article><small>최근 7일 새 회원</small><strong id=\"statMembersNew\">—</strong></article><article><small>최근 접속</small><strong id=\"statLive\">—</strong></article><article><small>재생 중</small><strong id=\"statWatching\">—</strong></article><article><small>오늘 방문</small><strong id=\"statToday\">—</strong></article><article><small>오늘 신규</small><strong id=\"statNew\">—</strong></article><article><small>최근 30일 순 방문</small><strong id=\"statUnique\">—</strong></article><article><small>최근 30일 재방문율</small><strong id=\"statReturning\">—</strong></article><article><small>오늘 평균 체류</small><strong id=\"statActive\">—</strong></article><article><small>오늘 시청자 평균 재생</small><strong id=\"statWatch\">—</strong></article></div><p id=\"statsStatus\" role=\"status\">통계 조회 대기</p><p id=\"membersStatus\">회원 수 집계 대기</p><button id=\"statsRefresh\" type=\"button\">전체 통계 새로고침</button><h3>최근 7일 방문 추이</h3><div id=\"statTrend\"></div><h3>최근 7일 인기 작품 · 시청시간 기준</h3><div id=\"statRank\"></div><p>동일 브라우저의 여러 탭은 가능한 한 중복을 제외합니다. 브라우저 변경, 데이터 삭제, 미동의, 접속 종료 및 네트워크 상태에 따라 실제 인원과 다를 수 있습니다.</p><a href=\"https://console.firebase.google.com/project/sosoking-481e6/analytics\" target=\"_blank\" rel=\"noopener noreferrer\">Google Analytics 상세 통계 (유입 경로·기기)</a></section>";
const intakePanel="<section id=\"intakeAdmin\"><h2>신고·추천</h2><button id=\"intakeReload\" type=\"button\">새로고침</button><p id=\"intakeStatus\" role=\"status\">조회 대기</p><div id=\"intakeList\"></div><details class=\"studio-note\"><summary>처리 기준</summary><p>모든 로그인 없는 권리 신고는 본인 미인증입니다. 채널 전체 중단은 제작자 화면에서 본인 인증된 철회 또는 공식 회신 증빙을 확인해 처리하세요. 개별 영상 신고도 독립적으로 권리와 범위를 확인한 뒤 처리하세요. 신고된 작품은 정기 점검에서 임시로 숨깁니다. 문제가 없으면 다시 공개하고, 숨긴 채로 끝낼 수도 있습니다. 동의가 확인된 채널, 다시 공개한 작품, 하루 한도를 넘은 신고는 자동으로 숨기지 않습니다. 일반 추천은 관리자 검토 후 등록합니다.</p></details></section><section id=\"opsAdmin\"><h2>비용과 사용량</h2><p>실제 청구 금액과 할당량은 아래 공식 화면에서 확인하세요.</p><div class=\"ops-links\"><a href=\"https://console.cloud.google.com/billing\" target=\"_blank\" rel=\"noopener noreferrer\">Google Cloud 결제 보고서</a><a href=\"https://console.cloud.google.com/apis/api/youtube.googleapis.com/quotas?project=sosoking-481e6\" target=\"_blank\" rel=\"noopener noreferrer\">YouTube API 할당량</a><a href=\"https://console.firebase.google.com/project/sosoking-481e6/firestore/usage\" target=\"_blank\" rel=\"noopener noreferrer\">Firestore 사용량</a><a href=\"https://github.com/JOOJEASANG/sosoking/actions/workflows/flix-online-worker.yml\" target=\"_blank\" rel=\"noopener noreferrer\">수집 작업 실행 기록</a></div><details class=\"studio-note\"><summary>운영 한도와 갱신 주기</summary><p>운영 상한: 신규 작품 공개 한국시간 하루 3편(기존 작품 회차 추가 제외) · 전체 점검 요청 1시간에 1회 · 기존 공개 영상 상태 6시간 주기 · 일일 자동 검색 최대 80회(태평양 시간 자정 초기화) · 추천 통계 조회 각각 최대 1,001건 · 작품 추천 기기당 하루 1회.</p><p>목록은 기본 5분, 추천은 1시간 동안 기기에서 재사용합니다. 동의한 시청 통계는 기본 5분마다 저장하며 화면을 떠날 때 가능한 범위에서 반영합니다. 관리자 전체 통계는 같은 탭에서 15분간 재사용하고 수동 새로고침을 지원합니다. API 키 오류 또는 사용량 제한은 작업 실행 실패로 표시합니다.</p></details></section>";
const adminHtml=common.replace('<html lang="ko">','<html lang="ko" data-admin-mode="online">').replace('<title>소소킹 로컬 관리자</title>','<meta name="robots" content="noindex,nofollow"><title>소소킹 온라인 관리자</title>').replace('<h1>소소킹 작품 관리</h1><p>내 PC 전용 관리자 편집 도구입니다. 공개 사이트나 Firebase에는 직접 저장하지 않습니다. 검토한 카탈로그를 내려받아 GitHub PR로 반영하세요.</p>',login+'<main id="workspace" hidden><h1>작품 및 회차 관리</h1><p>변경 저장으로 편집한 후 공개 반영을 눌러 시청 사이트를 업데이트합니다.</p><section><h2>운영 상태</h2><p id="cloudStatus" role="status"></p><button id="publish">검증 후 홈페이지 공개 반영</button><button id="reloadCloud">공개 목록 새로 불러오기</button><a href="https://github.com/JOOJEASANG/sosoking/actions" target="_blank" rel="noopener noreferrer">영상 상태 점검 실행 기록 (GitHub)</a></section>').replace('개별 영상, 여러 링크, 재생목록, 채널 주소를 입력하세요. 키가 없는 경우 개별 영상 ID만 가져오고 제목·제작자는 직접 확인해야 합니다.','영상·재생목록·채널 링크를 입력하면 서버에서 제목, 제작자, 회차 및 재생 가능 여부를 조회합니다. 1화 링크 한 개로 동일 작품의 연속 회차를 찾을 수도 있습니다. 개별 영상과 단일 제작자 채널은 공개 조회 키가 설정되어 있으면 직접 확인합니다. 직접 조회가 불가능하거나 1화 연속 검색이 필요한 경우 서버 예약 실행으로 처리합니다. 예약 실행은 지연될 수 있습니다.').replace('검증 후 카탈로그 내려받기','검증 후 카탈로그 백업').replace('<button id="lookup">영상 정보 가져오기</button>','<button id="lookup">영상 조회</button><button id="seriesLookup" type="button">1화로 연속 회차 찾기</button><button id="manualLookup">영상 ID 직접 등록</button><details class="lookup-recovery"><summary>조회 지연·오류 시</summary><p>직접 조회가 어려우면 서버에서 예약 처리합니다. 반복 조회 대신 아래 실행 페이지에서 수동 실행할 수 있습니다.</p><a href="https://github.com/JOOJEASANG/sosoking/actions/workflows/flix-online-worker.yml" target="_blank" rel="noopener noreferrer">GitHub 수동 실행</a><p>Run workflow → main → Run workflow (강제 전체 검색 선택 불필요)</p></details>').replace('<p id="cloudStatus" role="status"></p>','<p id="healthReport" role="status">재생 상태 기록 확인 중</p><div id="autoHidden"></div><div id="healthList"></div><p id="trackReport" role="status">실행 기록 확인 중</p><p id="searchBudget" role="status">검색 요청 집계 대기</p><div id="careOverview" class="stats-grid"></div><details><summary>최근 자동 처리 결과</summary><div id="careEvents"></div></details><details><summary>자동 변경 이력 및 복구</summary><p>최근 자동 변경 5회 조회. 이후 수정된 작품과 안전상 숨긴 작품은 자동 복구하지 않습니다. 제거 영상은 재등록 차단됩니다.</p><button id="autoHistoryLoad" type="button">최근 변경 이력 조회</button><p id="autoHistoryStatus" role="status">조회 대기</p><div id="autoHistoryList"></div></details><div id="trackDetails"></div>').replace('<section><h2>운영 상태</h2>',statsPanel+intakePanel+'<section><h2>운영 상태</h2>').replace('<script type="module" src="./admin.js"></script></body></html>','</main><script type="module" src="./online.js"></script></body></html>').replace('</style>','[hidden]{display:none!important}.adminhead{display:flex;align-items:center;justify-content:space-between;gap:12px}.adminhead img{width:230px;height:auto;max-width:60%}input,select,textarea{box-sizing:border-box;max-width:100%}label input:not([type=checkbox]),label textarea{display:block;width:100%;max-width:560px;margin:6px 0 12px}#publish{background:#a92139;border-color:#ff6571;font-weight:700}button{min-height:44px}#accountInfo{overflow-wrap:anywhere}.backlink{white-space:nowrap}#cloudStatus{white-space:pre-wrap}.stats-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:10px}.stats-grid article{background:#14151b;border:1px solid #ffffff15;border-radius:10px;padding:14px;min-width:0}.stats-grid small{color:#b4b5c1;display:block}.stats-grid strong{font-size:25px;display:block;margin-top:6px;color:#fff}.stat-row{display:grid;grid-template-columns:minmax(65px,1fr) minmax(60px,2fr) auto;align-items:center;gap:10px;margin:9px 0}.stat-row span{overflow-wrap:anywhere}.stat-bar{height:9px;background:#333540;border-radius:8px;overflow:hidden}.stat-bar i{display:block;height:100%;background:#dd4d66;border-radius:8px}</style>');
if(!adminHtml.includes('id="workspace"')||!adminHtml.includes('id="publish"'))throw Error('Admin template mismatch');
const polishedAdmin=adminHtml.replace('<details id="advancedLookup" open>','<details id="advancedLookup">').replace('</style>','</style><link rel="stylesheet" href="/admin/studio.css?v=responsive20261206">').replace('<title>소소킹 온라인 관리자</title>','<title>소소킹 스튜디오 | 운영 관리자</title>').replace('<header class="adminhead">','<header class="adminhead">').replace('<h2>관리자 로그인</h2>','<div class="login-eyebrow">SOSOKING STUDIO</div><h2>관리자 로그인</h2><p class="login-intro">작품 관리와 서비스 운영을 위한 전용 공간입니다.</p>').replace('<button id="googleLogin" disabled>Google 계정 로그인</button>','<div class="login-divider">또는</div><button id="googleLogin" disabled>Google 계정으로 로그인</button>').replace('<main id="workspace" hidden><h1>작품 및 회차 관리</h1><p>변경 저장으로 편집한 후 공개 반영을 눌러 시청 사이트를 업데이트합니다.</p>','<main id="workspace" hidden><div class="workspace-shell"><aside class="studio-sidebar"><nav id="studioNav" aria-label="관리 메뉴"><button data-panel="links" type="button" aria-pressed="true">영상 등록</button><button data-panel="works" type="button">등록 작품</button><button data-panel="overview" type="button">운영 현황</button><button data-panel="intake" type="button">작품 추천</button><button data-panel="ops" type="button">운영 비용</button><button data-panel="backup" type="button">데이터 관리</button></nav></aside><div class="studio-content"><div class="studio-title"><div><h1 id="studioTitle" tabindex="-1">대시보드</h1></div><div id="studioActions"></div></div><div id="studioDraft" role="status">편집 대기</div><p id="cloudStatus" role="status"></p><div id="studioSummary"></div><p id="studioMessage" role="status"></p>').replace('</main><script type="module" src="./online.js"></script>','</div></div></main><script type="module" src="./online.js"></script>');
fs.writeFileSync(path.join(adminDir,'index.html'),polishedAdmin);
fs.copyFileSync('flix-review/admin/studio.css',path.join(adminDir,'studio.css'));
fs.copyFileSync('flix-review/admin/admin.js',path.join(adminDir,'admin.js'));fs.copyFileSync('public/flix/curation-core.js',path.join(adminDir,'curation-core.js'));fs.copyFileSync('public/flix/quick-review.js',path.join(adminDir,'quick-review.js'));fs.copyFileSync('public/flix/season-core.js',path.join(adminDir,'season-core.js'));
for(const file of ['classification.js','classification-picker.js'])fs.copyFileSync(path.join(src,file),path.join(adminDir,file));
// Serve exactly the validator used by public reads and automated publication.
fs.copyFileSync('scripts/flix-catalog-validation.mjs',path.join(adminDir,'validation.js'));
await bundle({entryPoints:['flix-review/admin/online.js'],outfile:path.join(adminDir,'online.js'),bundle:true,format:'esm',platform:'browser',external:['./admin.js'],minify:true});
await bundle({entryPoints:['scripts/flix-member-auth.mjs'],outfile:path.join(dest,'member-auth.js'),bundle:true,format:'esm',platform:'browser',minify:true});
await bundle({entryPoints:['scripts/flix-public-cloud.mjs'],outfile:path.join(dest,'cloud-catalog.js'),bundle:true,format:'esm',platform:'browser',minify:true});
await bundle({entryPoints:['scripts/flix-public-live.mjs'],outfile:path.join(dest,'cloud-live.js'),bundle:true,format:'esm',platform:'browser',minify:true});
console.log('Online admin and public catalog client built');

await bundle({entryPoints:['scripts/flix-analytics.mjs'],outfile:path.join(dest,'viewer-analytics.js'),bundle:true,format:'esm',platform:'browser',minify:true});

const seoCatalog=JSON.parse(fs.readFileSync(process.env.FLIX_SEO_CATALOG||path.join(src,'catalog.json'),'utf8'));if(process.env.FLIX_SEO_CATALOG){fs.writeFileSync(path.join(dest,'catalog.json'),JSON.stringify(publicCatalogSnapshot(validateCatalog(seoCatalog))));const home=path.join(dest,'index.html');fs.writeFileSync(home,fs.readFileSync(home,'utf8').replace('<html lang="ko">','<html lang="ko" data-live-catalog="required">'));}for(const route of ['creator-studio','terms','privacy','rights']){const file=path.join(dest,route,'index.html');const html=fs.readFileSync(file,'utf8');fs.writeFileSync(file,html.replace(/<header>[\s\S]*?<\/header>/,()=>publicHeader('/'+route+'/')).replace('</head>','<link rel="stylesheet" href="/seo.css?v=responsive20261206"></head>'));}
const seoUrls=generateSeo(dest,seoCatalog);console.log('SEO pages:',seoUrls.length);

await bundle({entryPoints:['scripts/flix-viewer-stats.mjs'],outfile:path.join(dest,'viewer-stats.js'),bundle:true,format:'esm',platform:'browser',minify:true});

const clientId=(process.env.YOUTUBE_OAUTH_CLIENT_ID||'').trim(),publicApiKey=(process.env.YOUTUBE_PUBLIC_API_KEY||'').trim();
if(clientId&&!/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId))throw Error('Invalid public OAuth client ID');
if(publicApiKey&&!/^[A-Za-z0-9_-]{20,100}$/.test(publicApiKey))throw Error('Invalid restricted browser API key');
fs.writeFileSync(path.join(dest,'youtube-config.json'),JSON.stringify({clientId,publicApiKey,oauthApproved:!!clientId&&process.env.YOUTUBE_OAUTH_APPROVED==='true'}));
const consentClient=clientId,consentEndpoint=(process.env.CREATOR_CONSENT_ENDPOINT||'').trim();
fs.writeFileSync(path.join(dest,'creator-consent-config.json'),JSON.stringify({clientId:consentClient,endpoint:consentEndpoint}));

await bundle({entryPoints:['scripts/flix-intake-client.mjs'],outfile:path.join(dest,'intake-client.js'),bundle:true,format:'esm',platform:'browser',minify:true});

const pushKey=process.env.FLIX_PUSH_ENABLED==='true'?(process.env.FLIX_PUSH_VAPID_KEY||'').trim():'';
if(pushKey&&!/^[A-Za-z0-9_-]{80,120}$/.test(pushKey))throw Error('Invalid public VAPID key');
fs.writeFileSync(path.join(dest,'push-config.json'),JSON.stringify({enabled:!!pushKey,vapidKey:pushKey}));
await bundle({entryPoints:['scripts/flix-push-client.mjs'],outfile:path.join(dest,'push-client.js'),bundle:true,format:'esm',platform:'browser',minify:true});

await bundle({entryPoints:['scripts/flix-creator-studio.mjs'],outfile:path.join(dest,'creator-studio','app.js'),bundle:true,format:'esm',platform:'browser',minify:true});

await bundle({entryPoints:['scripts/flix-questions-app.mjs'],outfile:path.join(dest,'talk','app.js'),bundle:true,format:'esm',platform:'browser',minify:true});

await bundle({entryPoints:['scripts/flix-creator-approval.mjs'],outfile:path.join(dest,'creator-studio','approval','app.js'),bundle:true,format:'esm',platform:'browser',minify:true});
const creatorAdmin=path.join(dest,'admin','creators');fs.mkdirSync(creatorAdmin,{recursive:true});fs.writeFileSync(path.join(creatorAdmin,'index.html'),fs.readFileSync(path.join(dest,'creator-studio','approval','index.html'),'utf8').replace('data-workspace="creator"','data-workspace="admin"').replace('<title>제작자 공간 | 소소킹</title>','<title>제작자 관리 | 소소킹 관리자</title>').replace('제작자 공간</h1>','제작자 관리</h1>'));

// Load one shared link-button system after all page-specific styles, including generated SEO routes.
function polishPageLinks(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())polishPageLinks(file);else if(entry.name.endsWith('.html')){let html=fs.readFileSync(file,'utf8');if(!/<head\b[^>]*>[\s\S]*?<\/head>/i.test(html))throw Error('Missing explicit HTML head: '+file);if(process.env.FLIX_SEO_CATALOG&&html.includes('id="seoWorkContent"')){html=html.replace('<html lang="ko">','<html lang="ko" data-live-catalog="required">');html=html.replace(/<a class="original-link" href="([^"]+)"/g,'<a class="original-link" data-verified-href="$1" aria-disabled="true"');}if(!html.includes('rel="icon"'))html=html.replace('</head>','<link rel="icon" href="/icons/ai-brand-32.png"></head>');html=html.replace('</head>','<link rel="stylesheet" href="/link-buttons.css?v=footer20261203"></head>');if(!file.startsWith(path.join(dest,'admin')+path.sep))html=html.replace('</head>','<link rel="stylesheet" href="/design.css?v=20261222"></head>');if(file===path.join(dest,'admin','index.html')||file===path.join(dest,'admin','creators','index.html'))html=html.replace('</head>','<link rel="stylesheet" href="/admin-mobile-nav.css?v=uniform20261206b"></head>');fs.writeFileSync(file,html)}}}
polishPageLinks(dest);

// Tell the viewer's entry which modules to fetch together. The list follows the real imports, so it cannot go stale.
const viewerEntry=path.join(dest,'viewer-entry.js'),entrySource=fs.readFileSync(viewerEntry,'utf8');
const viewerModules=new Set(['/cloud-catalog.js']);
(function collect(address){
 if(viewerModules.has(address))return;viewerModules.add(address);
 const source=fs.readFileSync(path.join(dest,address.split('?')[0]),'utf8');
 for(const [,target] of source.matchAll(/\b(?:import|export)\s*(?:[\w$*{},\s]+?\bfrom\s*)?'(\.\/[^']+)'/g)){const url=new URL(target,'https://sosoking.co.kr'+address);collect(url.pathname+url.search)}
})(entrySource.match(/import\('(\/flix\.js[^']*)'\)/)[1]);
if(!entrySource.includes('const MODULES=[];'))throw Error('Viewer entry module list missing');
fs.writeFileSync(viewerEntry,entrySource.replace('const MODULES=[];',()=>'const MODULES='+JSON.stringify([...viewerModules])+';'));
console.log('Viewer modules fetched together:',viewerModules.size);

await bundle({entryPoints:['scripts/flix-plaza-app.mjs'],outfile:path.join(dest,'plaza','app.js'),bundle:true,format:'esm',platform:'browser',external:['/plaza/vote.js'],minify:true});
await bundle({entryPoints:['scripts/flix-plaza-vote.mjs'],outfile:path.join(dest,'plaza','vote.js'),bundle:true,format:'esm',platform:'browser',minify:true});
