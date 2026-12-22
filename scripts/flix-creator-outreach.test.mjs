import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {outreachDraft,outreachComment,outreachEmailHtml,creatorPreviewUrl,creatorConsentUrl,officialChannelLink,mailDraft,copyAndVisit,defaultOutreachTemplate,recommendedOutreachTemplate,validateOutreachTemplate,renderOutreachTemplate,registeredChannelNotice,validateManualConsent} from './flix-creator-outreach.mjs';
test('concise invitation includes approval, original rights and optional free studio',()=>{const d=outreachDraft('하루','작품 A');assert.match(d.subject,/하루/);assert.match(d.body,/작품 A/);assert.match(d.body,/현재 및 향후 공개 작품의 소개에 동의합니다/);assert.match(d.body,/원본 권리는 기존 권리자에게 그대로/);assert.match(d.body,/공개 해제 요청/);assert.match(d.body,/https:\/\/sosoking.co.kr\/rights\//);assert.match(d.body,/무료 제작자 공간/);assert.match(d.body,/https:\/\/sosoking.co.kr\/creator-studio\/approval\//);assert.ok(d.body.length<1100)});
test('mail drafts are manual and safe; channel links use canonical ID',()=>{const d=outreachDraft('하루');assert.match(mailDraft('a@example.com',d.subject,d.body),/^mailto:a%40example.com\?subject=/);assert.throws(()=>mailDraft('a@example.com?bcc=x','x','y'));assert.throws(()=>mailDraft('a@example.com','x\r\nbcc:y','z'));assert.equal(officialChannelLink('UC'+'a'.repeat(22),'https://bad.example'),'https://www.youtube.com/channel/UC'+'a'.repeat(22));assert.throws(()=>officialChannelLink('bad'))});

test('invitation can prefill verified channel without granting access',()=>{const id='UC'+'a'.repeat(22);assert.match(outreachDraft('제작자','작품',id).body,new RegExp('approval/\\?channel='+id));assert.doesNotMatch(outreachDraft('제작자','작품','bad').body,/channel=bad/)});

test('invitation respects the creator decision without promises or unnecessary details',()=>{const d=outreachDraft('제작자','작품 A');assert.match(d.subject,/작품 소개 동의를 여쭙습니다/);assert.match(d.body,/유튜브 공식 플레이어와 원본 링크/);assert.match(d.body,/영상 복제나 재업로드는 하지 않습니다/);assert.match(d.body,/답변은 자유/);assert.match(d.body,/확인하는 대로 공개를 중단/);assert.match(d.body,/비용이나 관리 의무는 없습니다/);assert.doesNotMatch(d.body,/조회수 증가 보장|수익 증가 보장|협업/)});

test('personal operator invitation and copy then visit',async()=>{const id='UC'+'a'.repeat(22),d=outreachDraft('테스트');assert.match(d.body,/이어 볼 수 있도록 소개하고 있습니다/);assert.match(d.body,/소개하고 있습니다/);assert.match(d.body,/소소킹 운영자 드림/);assert.doesNotMatch(d.body,/운영팀/);const calls=[],tab={opener:{},location:{replace(url){calls.push(url)}},close(){calls.push('close')}};assert.deepEqual(await copyAndVisit(id,'draft',{openTab:()=>tab,writeText:async text=>calls.push(text)}),{copied:true,opened:true});assert.equal(tab.opener,null);assert.deepEqual(calls,['draft',officialChannelLink(id)]);assert.deepEqual(await copyAndVisit(id,'draft',{openTab:()=>null,writeText:async()=>{}}),{copied:true,opened:false});assert.deepEqual(await copyAndVisit(id,'draft',{openTab:()=>tab,writeText:async()=>{throw Error('clipboard')}}),{copied:false,opened:false});assert.equal(calls.at(-1),'close')});

test('saved common template renders creator, work and scoped link without recursive replacement',()=>{const t=defaultOutreachTemplate(),id='UC'+'a'.repeat(22);assert.deepEqual(renderOutreachTemplate(t,'제작자','작품',id),outreachDraft('제작자','작품',id));assert.deepEqual(renderOutreachTemplate(t,'제작자','',id),outreachDraft('제작자','',id));const custom={subject:'안내 {{creator}}',body:'{{work}} 소개\n{{studioUrl}}'};assert.match(renderOutreachTemplate(custom,'{{work}}','작품',id).subject,/\{\{work\}\}/);assert.throws(()=>validateOutreachTemplate({subject:'a\nb',body:t.body}));assert.throws(()=>validateOutreachTemplate({subject:'제목',body:'{{unknown}} {{studioUrl}}'}));assert.throws(()=>validateOutreachTemplate({subject:'제목',body:'주소 없음'}))});

test('shared comment requests permission and respects original rights and choice',()=>{const c=outreachComment('테스트','작품 A');assert.match(c,/작품 A/);assert.match(c,/유튜브 공식 플레이어/);assert.match(c,/현재 및 향후 공개 작품의 소개에 동의/);assert.match(c,/기존 권리자/);assert.match(c,/답변은 자유/);assert.match(c,/확인하는 대로 공개를 중단/);assert.match(c,/무료 제작자 공간/);assert.ok(c.length<1100);assert.doesNotMatch(c,/조회수 증가 보장|수익 증가 보장/)});

test('email and comment explain original video attribution with YouTube conditions',()=>{for(const body of [outreachDraft('제작자','작품 A').body,outreachComment('제작자','작품 A')]){assert.match(body,/조회수는 유튜브 집계 기준에 따라 원본 영상에 반영/);assert.match(body,/계정 연결 후 정상 등록한 좋아요와 댓글도 원본에 반영/);assert.doesNotMatch(body,/모든 조회수|100% 반영/);}});

test('email, comments and existing template token point to public guest preview and retain valid channel scope',()=>{const id='UC'+'d'.repeat(22),url=creatorPreviewUrl(id),parsed=new URL(url);assert.equal(parsed.pathname,'/creator-studio/approval/');assert.equal(parsed.searchParams.get('preview'),'creator');assert.equal(parsed.searchParams.get('channel'),id);assert.ok(outreachDraft('제작자','작품',id).body.includes(url));assert.ok(outreachComment('제작자','작품',id).includes(url));assert.ok(renderOutreachTemplate({subject:'안내',body:'제작자 공간: {{studioUrl}}'},'제작자','',id).body.includes(url));assert.equal(new URL(creatorPreviewUrl('bad')).searchParams.has('channel'),false);assert.equal(new URL(creatorPreviewUrl()).searchParams.get('preview'),'creator');});

test('curated invitation emphasizes personal appreciation in both formats and default template',()=>{for(const body of [outreachDraft('제작자','작품 A').body,outreachComment('제작자','작품 A'),renderOutreachTemplate(defaultOutreachTemplate(),'제작자','작품 A').body]){assert.match(body,/인상 깊게 감상/);assert.match(body,/무료 제작자 공간/);assert.match(body,/작품 A/);assert.match(body,/회차별로 편하게 이어 볼 수 있도록 소개/);}});

test('voluntary consent invitation distinguishes preview and actual authenticated consent page',()=>{const id='UC'+'e'.repeat(22),url=creatorConsentUrl(id),parsed=new URL(url);assert.equal(parsed.pathname,'/creator-studio/approval/');assert.equal(parsed.searchParams.get('tab'),'consent');assert.equal(parsed.searchParams.get('channel'),id);assert.equal(parsed.searchParams.has('preview'),false);assert.equal(new URL(creatorConsentUrl('bad')).searchParams.has('channel'),false);for(const body of [outreachDraft('제작자','작품',id).body,renderOutreachTemplate(defaultOutreachTemplate(),'제작자','작품',id).body]){assert.ok(body.includes(url));assert.ok(body.includes(creatorPreviewUrl(id)));assert.match(body,/현재 및 향후 공개 작품/);assert.match(body,/작품 소개 동의하기/);assert.match(body,/철회/);assert.match(body,/답변은 자유/)}assert.ok(defaultOutreachTemplate().body.includes('{{consentUrl}}'));assert.ok(renderOutreachTemplate({subject:'안내',body:'{{studioUrl}} {{consentUrl}}'},'제작자','',id).body.includes(url));});

test('manual replies need evidence and homepage is first',()=>{const c=outreachComment('제작자');assert.ok(c.startsWith('https://sosoking.co.kr/\n'));assert.match(c,/답글이나 이메일 회신/);assert.match(c,/별도 선택: 제 영상에 소소킹 홍보 댓글을 1회/);for(const state of ['agreed','agreedPromo','withdrawn','declined']){assert.throws(()=>validateManualConsent(state,'  '));assert.doesNotThrow(()=>validateManualConsent(state,'공식 채널 회신 확인'));}assert.doesNotThrow(()=>validateManualConsent('waiting',''));});

test('notice leads with creator benefits, clear consent and easy withdrawal',()=>{for(const body of [outreachDraft('제작자','작품').body,outreachComment('제작자','작품')]){assert.ok(body.indexOf('2) 거부')<body.indexOf('공개 해제 요청:'));assert.match(body,/미회신은 동의로 간주하지 않습니다/);assert.match(body,/로그인 없이 신청/);assert.match(body,/별도 선택: 제 영상에 소소킹 홍보 댓글을 1회/);assert.ok(body.length<900)}});
test('unpublished channels never receive a currently-published claim from the built-in template',()=>{for(const body of [outreachDraft('제작자','작품','',{published:false}).body,outreachComment('제작자','작품','',{published:false}),renderOutreachTemplate(defaultOutreachTemplate(),'제작자','작품','',{published:false}).body]){assert.match(body,/소개하고자 합니다/);assert.doesNotMatch(body,/이어 볼 수 있도록 소개하고 있습니다/)}});
test('custom saved notices remain untouched',()=>{const custom={subject:'직접 작성',body:'직접 작성한 본문 {{studioUrl}}'};assert.deepEqual(recommendedOutreachTemplate(custom),custom)});

test('email and comment share the same text and greeting for both publication states',()=>{for(const published of [true,false]){const args=['제작자','작품','UC'+'a'.repeat(22),{published}];const draft=outreachDraft(...args);assert.equal(outreachComment(...args),draft.body);assert.match(draft.body,/제작자님 안녕하세요! AI 영상 큐레이션 사이트 소소킹AI플레이/);assert.match(draft.body,/1인 운영/);}});
test('rich email copy links the brand to the trusted homepage and escapes edited content',()=>{const html=outreachEmailHtml('안녕하세요 소소킹AI플레이 <script> & "text"');assert.match(html,/<a href="https:\/\/sosoking\.co\.kr\/"[^>]*>소소킹AI플레이<\/a>/);assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('&amp;'));assert.ok(!html.includes('<script>'));});

test('registered channel copy includes the selected official channel and both scoped links',()=>{
 const a='UC'+'a'.repeat(22),b='UC'+'b'.repeat(22);
 const first=registeredChannelNotice(null,'채널 A',a,{published:true}),second=registeredChannelNotice(null,'채널 B',b,{published:false});
 for(const [draft,name,id,other] of [[first,'채널 A',a,b],[second,'채널 B',b,a]]){
  assert.ok(draft.body.includes(name));assert.ok(draft.body.includes(officialChannelLink(id)));assert.ok(draft.body.includes(creatorPreviewUrl(id)));assert.ok(draft.body.includes(creatorConsentUrl(id)));assert.ok(!draft.body.includes(other));assert.match(draft.body,/미회신은 동의로 간주하지 않습니다/);
 }
 assert.match(first.body,/소개하고 있습니다/);assert.match(second.body,/소개하고자 합니다/);
 const custom=registeredChannelNotice({subject:'안내',body:'직접 작성 {{studioUrl}}'},'채널 C',a);
 assert.match(custom.body,/직접 작성/);assert.ok(custom.body.includes('대상 채널: 채널 C'));assert.ok(custom.body.includes(creatorConsentUrl(a)));
 assert.throws(()=>registeredChannelNotice(null,'채널','bad'));
});

test('registered channel notice opens only the selected official channel after copying',async()=>{
 const id='UC'+'z'.repeat(22),notice=registeredChannelNotice(null,'테스트 채널',id,{published:true}),calls=[];
 let allowed=true;
 const tab={opener:{},location:{replace(url){calls.push(url)}},close(){calls.push('close')}};
 const openTab=()=>{calls.push('reserve');return tab};
 const writeText=async()=>{calls.push('copy');assert.ok(notice.body.includes(officialChannelLink(id)))};
 assert.deepEqual(await copyAndVisit(id,'',{openTab,writeText,canVisit:()=>allowed}),{copied:true,opened:true});
 assert.deepEqual(calls,['reserve','copy',officialChannelLink(id)]);assert.equal(tab.opener,null);
 calls.length=0;
 assert.deepEqual(await copyAndVisit(id,notice.body,{openTab,writeText,openAfterCopy:true}),{copied:true,opened:true});
 assert.deepEqual(calls,['copy','reserve',officialChannelLink(id)]);
 calls.length=0;
 assert.deepEqual(await copyAndVisit(id,notice.body,{openTab,writeText:async()=>{allowed=false},canVisit:()=>allowed}),{copied:true,opened:false});
 assert.deepEqual(calls,['reserve','close']);
 calls.length=0;
 assert.deepEqual(await copyAndVisit(id,notice.body,{openTab,writeText:async()=>{throw Error('clipboard')},openAfterCopy:true}),{copied:false,opened:false});
 assert.deepEqual(calls,[]);
});

test('consent link appears before withdrawal, with correct channel scope',()=>{const id='UC'+'g'.repeat(22),d=registeredChannelNotice(null,'제작자',id);assert.ok(d.body.indexOf('작품 소개 동의하기')<d.body.indexOf('공개 해제 요청:'));assert.ok(d.body.includes('https://sosoking.co.kr/rights/?channel='+id));assert.ok(d.body.includes(creatorConsentUrl(id)));assert.ok(d.body.includes('YouTube 계정·채널 인증'));const custom=renderOutreachTemplate({subject:'직접 작성',body:'{{studioUrl}}'},'제작자','작품',id);assert.ok(custom.body.includes('작품 소개 동의하기'));assert.ok(custom.body.includes(creatorConsentUrl(id)))});

test('notice separates channel verification from the login-free request and explains the temporary hold',()=>{const id='UC'+'a'.repeat(22),d=outreachDraft('제작자','작품',id);assert.match(d.body,/거부 및 철회 \(YouTube 계정·채널 인증\)/);assert.match(d.body,/본인 채널 인증 후 선택/);assert.match(d.body,/임시로 숨기고 확인/);assert.ok(d.body.includes(creatorConsentUrl(id)));assert.ok(d.body.includes('/rights/?channel='+id))});

// Exact built-in texts that administrators may have saved before the wording changed.
test('saved copies of earlier built-in notices migrate to the current wording',()=>{
 const [online,reply]=JSON.parse(readFileSync(new URL('./flix-prior-outreach-templates.json',import.meta.url),'utf8'));
 const google={...online,body:online.body.replace('아래 링크에서 YouTube 계정 연결 및 본인 채널 인증 후 동의해 주세요.','아래 링크에서 Google 로그인·채널 인증 후 동의하기를 눌러주세요.').replace('(YouTube 계정·채널 인증):','(Google 로그인·채널 인증):')};
 for(const old of [online,reply,google])for(const options of [{},{quickConsentAvailable:false}]){
  assert.notDeepEqual(old,defaultOutreachTemplate(options));assert.deepEqual(recommendedOutreachTemplate(old,options),defaultOutreachTemplate(options));
 }
 const edited={...reply,body:'직접 추가한 인사\n'+reply.body};assert.deepEqual(recommendedOutreachTemplate(edited),edited);
 const rendered=renderOutreachTemplate(edited,'제작자','작품','',{quickConsentAvailable:false});assert.equal(rendered.body.split('sosoday1976@gmail.com').length,2,'edited notices keep a single contact line');
});

test('reply notice does not promise likes or comments before account linking is available',()=>{const d=outreachDraft('제작자','작품','',{quickConsentAvailable:false});assert.doesNotMatch(d.body,/좋아요/);assert.match(d.body,/1\) 동의/);assert.match(d.body,/2\) 거부/);assert.ok(d.body.length<900)});

test('invitations offer official replies while automatic channel consent is unconfigured',()=>{
 const channel='UC'+'h'.repeat(22),options={published:false,quickConsentAvailable:false};
 const manual=defaultOutreachTemplate(options),online=defaultOutreachTemplate();
 for(const template of [null,online,manual]){
  const notice=renderOutreachTemplate(template,'제작자','별빛',channel,options);
  assert.match(notice.body,/소개하고자 합니다/);
  assert.match(notice.body,/공식 채널.*답글.*이메일로 회신/);
  assert.match(notice.body,/sosoday1976@gmail\.com/);
  assert.ok(notice.body.includes(creatorPreviewUrl(channel)));
  assert.ok(notice.body.includes('/rights/?channel='+channel));
  assert.ok(!notice.body.includes(creatorConsentUrl(channel)));
  assert.equal(outreachComment('제작자','별빛',channel,options),notice.body);
  const quickCopy=registeredChannelNotice(template,'제작자',channel,options);
  assert.ok(!quickCopy.body.includes(creatorConsentUrl(channel)));
  assert.ok(quickCopy.body.includes(officialChannelLink(channel)));
 }
 assert.deepEqual(recommendedOutreachTemplate(manual,{quickConsentAvailable:true}),online);
 assert.deepEqual(recommendedOutreachTemplate(online,options),manual);
 const custom={subject:'직접 작성',body:'안녕하세요 {{creator}}님\n{{studioUrl}}'};
 assert.deepEqual(recommendedOutreachTemplate(custom,options),custom);
 const rendered=registeredChannelNotice(custom,'꽃길',channel,options);
 assert.ok(rendered.body.startsWith('안녕하세요 꽃길님\n'+creatorPreviewUrl(channel)));
 assert.match(rendered.body,/이메일로 회신/);
});
