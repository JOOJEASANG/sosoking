// No AI or network dependency. Versioned device-local project data.
export const fields={
 project:[['title','작품명'],['type','작품 유형','단편영화|장편영화|시리즈 드라마|애니메이션|숏폼'],['genre','장르'],['logline','로그라인'],['story','줄거리 및 세계관','long'],['style','공통 영상 스타일·색감','long'],['rules','작품 공통 고정 조건','long'],['script','전체 시나리오','long']],
 character:[['name','인물명'],['role','역할·성격'],['appearance','외모·체형·헤어','long'],['wardrobe','의상·소품','long'],['voice','목소리·말투'],['reference','참조 자료 이름 / URL','long'],['fixed','변경 금지 조건','long']],
 location:[['name','장소명'],['description','공간 구조·배경','long'],['lighting','기본 조명·색감'],['reference','참조 자료 이름 / URL','long'],['fixed','변경 금지 조건','long']],
 scene:[['title','장면명'],['episode','회차'],['time','시간·날씨'],['purpose','장면 목적'],['script','대본·지문·대사','long']],
 cut:[['title','컷 제목'],['duration','목표 길이(초)','number'],['service','생성 서비스'],['model','모델·모드'],['ratio','화면 비율','16:9|9:16|2.39:1|1:1|4:3'],['resolution','해상도'],['start','시작 구도·자세','long'],['action','행동 및 움직임','long'],['end','종료 구도·자세','long'],['emotion','표정·감정·시선'],['shot','카메라 구도','와이드 샷|풀 샷|미디엄 샷|클로즈업|익스트림 클로즈업|오버 더 숄더|POV'],['camera','카메라 움직임','고정|트래킹|패닝|틸트|돌리 인|돌리 아웃|오빗|핸드헬드'],['angle','카메라 각도','아이 레벨|하이 앵글|로우 앵글|탑 뷰'],['lens','렌즈·초점'],['lighting','조명·색감'],['dialogue','대사·입 모양·음성','long'],['sound','효과음·음악'],['reference','시작·종료 프레임/참조 자료','long'],['continuity','앞뒤 컷 연결 및 인물 상태','long'],['negative','피해야 할 요소','long'],['extra','추가 요청','long']],
 publication:[['url','공개 유튜브 주소'],['title','공개 작품명'],['description','작품 소개','long']]
};

// Optional additions remain compatible with version 1 backups.
Object.assign(fields,{
 prop:[['name','소품 이름'],['description','형태·크기·재질·색상','long'],['condition','기본 상태'],['reference','참조 이미지 파일명·URL','long'],['fixed','변경 금지 특징','long']],
 cast:[['wardrobe','이 컷의 의상·신발·장신구'],['hair','헤어·메이크업 변경'],['position','화면 위치·인물 간 거리'],['poseStart','시작 자세·손 위치'],['movement','개별 행동·이동 방향','long'],['poseEnd','종료 자세·손 위치'],['expression','표정·감정 변화'],['gaze','시선·바라보는 대상'],['dialogue','개별 대사·말투','long'],['condition','부상·오염·소지품 등 상태'],['reference','이 컷의 인물 참조 자료']],
 propState:[['owner','소유자·사용 인물'],['position','시작 위치·방향'],['action','사용 방법·상태 변화','long'],['end','종료 위치·상태']]
});
fields.project.push(['audience','대상 관객·관람 등급'],['period','시대·문화·언어'],['visual','영상 표현 방식·사실성','실사 영화|애니메이션|3D 애니메이션|다큐멘터리|뮤직비디오|기타'],['color','공통 색상 팔레트·필름 질감'],['aspect','기본 화면 비율','16:9|9:16|2.39:1|1:1|4:3'],['tone','연출 원칙·감정 톤','long'],['avoid','공통 제외 요소','long']);
fields.character.push(['age','나이·연령대'],['gender','성별·표현'],['height','키·체격·비율'],['face','얼굴형·눈·코·입·피부'],['hair','헤어스타일·색상'],['marks','흉터·점·고유 특징'],['defaultExpression','기본 표정·습관'],['relationships','인물 관계·호칭','long'],['referenceFront','정면 참조 파일명·URL'],['referenceSide','측면 참조 파일명·URL'],['referenceFull','전신 참조 파일명·URL'],['referenceVoice','음성 참조 파일명·URL']);
fields.location.push(['kind','공간 종류','실내|실외|혼합|가상 공간'],['period','시대·지역'],['layout','공간 배치·출입구·창문·동선','long'],['foreground','전경·중경·후경 고정 요소','long'],['materials','건축·표면·재질·색상'],['time','기본 시간대·날씨'],['lightSource','광원 위치·방향'],['ambient','환경음·분위기'],['referenceWide','전체 공간 참조 파일명·URL'],['referenceReverse','반대 방향 참조 파일명·URL']);
fields.scene.push(['storyTime','극중 날짜·시각'],['continuity','앞 장면과 연결·전환','long'],['mood','감정 흐름·긴장도'],['weather','기상·공기·환경 변화'],['sound','공간 환경음'],['avoid','장면 내 변경 금지 조건','long']);
fields.cut.push(['subject','핵심 피사체·관객이 볼 대상'],['timeOverride','컷 시간대·날씨 변경'],['space','장소 내 세부 위치·전경/후경'],['composition','프레이밍·화면 배치·여백'],['direction','화면 이동 방향·180도 축'],['focus','초점 이동·심도'],['cameraSpeed','카메라 속도·안정성'],['exposure','노출·명암·광원 방향'],['color','색보정·색온도·질감'],['motionTiming','초 단위 동작 흐름','long'],['physics','물리 효과·환경 상호작용','long'],['transition','이전/다음 컷 전환 의도'],['startRef','시작 프레임 파일명·URL'],['endRef','종료 프레임 파일명·URL'],['referenceMode','참조 이미지 적용 방식','텍스트만|시작 프레임|시작+종료 프레임|인물/장소 참조'],['modelOptions','서비스에서 실제 지원하는 옵션·제한','long'],['language','프롬프트 언어','영문+한글 설명|영문만|한글만'],['priority','반드시 지켜야 할 우선 조건','long']);
export const fieldGroups={
 project:[['작품 기본',['title','type','genre','audience','logline','period','story','script']],['비주얼 바이블',['visual','style','color','aspect','tone','rules','avoid']]],
 character:[['인물 정체성',['name','role','age','gender','height','appearance','face','hair','marks','defaultExpression','relationships']],['의상·목소리',['wardrobe','voice','fixed']],['참조 자료',['reference','referenceFront','referenceSide','referenceFull','referenceVoice']]],
 location:[['공간 구조',['name','kind','period','description','layout','foreground','materials']],['환경과 광원',['time','lighting','lightSource','ambient','fixed']],['참조 자료',['reference','referenceWide','referenceReverse']]],
 scene:[['장면 대본 및 연결',['title','episode','storyTime','time','weather','purpose','mood','script','continuity','sound','avoid']]],
 cut:[['① 생성 기본',['title','duration','service','model','ratio','resolution','modelOptions','referenceMode','language']],['② 행동과 시간 흐름',['subject','start','action','motionTiming','end','emotion','physics']],['③ 촬영과 화면 구성',['shot','angle','camera','cameraSpeed','lens','focus','composition','direction']],['④ 배경·조명·색감',['timeOverride','space','lighting','exposure','color']],['⑤ 대사·음향·전환',['dialogue','sound','transition','continuity']],['⑥ 참조와 고정 조건',['startRef','endRef','reference','priority','negative','extra']]]
};
export const freshFields=(type)=>Object.fromEntries(fields[type].map(([k])=>[k,'']));
export function previousCut(p,s,c){const i=s.cuts.indexOf(c);if(i>0)return s.cuts[i-1];for(let j=p.scenes.indexOf(s)-1;j>=0;j--){const last=p.scenes[j].cuts.at(-1);if(last)return last}return null}
export function effectiveLocation(p,s,c){return p.locations.find(x=>x.id===(c.locationId||s.locationId))}
export function stageDraft(c){return {requestNote:c.requestNote,answer:c.answer,final:c.final}}
export function switchStage(c,next){if(!stages.includes(next)||next===c.stage)return;c.stageDrafts[c.stage]=stageDraft(c);c.stage=next;const d=c.stageDrafts[next]||{requestNote:'',answer:'',final:''};Object.assign(c,d)}
export function finalFor(c,stage){return stage===c.stage?c.final:c.stageDrafts?.[stage]?.final||''}

export const stages=['장면 연출','이미지 프롬프트','시작 프레임','종료 프레임','영상 프롬프트','대사·음성','수정 요청'];
export const checks=['인물·의상·배경 참조 확인','시작 및 종료 상태 확인','모델과 영상 길이 설정 확인','동작·카메라 지시 충돌 확인','최종 프롬프트 직접 검토'];
const id=()=>globalThis.crypto.randomUUID();
const values=(type)=>Object.fromEntries(fields[type].map(([k])=>[k,'']));
export function makeProject(title='새 작품'){return {id:id(),...values('project'),title,type:'단편영화',characters:[],locations:[],props:[],scenes:[],publication:values('publication'),submitted:[]}}
export function makeEntity(type){return {id:id(),...values(type)}}
export function makeScene(){return {...makeEntity('scene'),title:'새 장면',locationId:'',characters:[],props:[],cuts:[]}}
export function makeCut(){return {...makeEntity('cut'),title:'새 컷',duration:'5',ratio:'16:9',status:'준비 중',characters:[],cast:[],props:[],propStates:[],locationId:'',stageDrafts:{},stage:'영상 프롬프트',requestNote:'',answer:'',final:'',history:[],checks:[],attempts:[]}}
const text=(v,n=16000)=>{if(typeof v!=='string'||v.length>n)throw Error('텍스트 형식 또는 길이 오류');return v};
const arr=(v,n)=>{if(!Array.isArray(v)||v.length>n)throw Error('목록 형식 또는 개수 제한 초과');return v};
const ident=v=>{if(!/^[a-zA-Z0-9_-]{1,80}$/.test(v||''))throw Error('ID 형식 오류');return v};
const unique=(rows)=>{if(new Set(rows.map(x=>x.id)).size!==rows.length)throw Error('중복 ID');return rows};
const pick=(row,type)=>Object.fromEntries(fields[type].map(([k])=>[k,text(row[k]??'')]));
export function validate(data){
 if(!data||data.version!==1)throw Error('지원하지 않는 백업 버전');
 return {version:1,projects:unique(arr(data.projects,30).map(p=>{
  const characters=unique(arr(p.characters,150).map(c=>({id:ident(c.id),...pick(c,'character')})));
  const locations=unique(arr(p.locations,150).map(c=>({id:ident(c.id),...pick(c,'location')})));
  const props=unique(arr(p.props??[],150).map(c=>({id:ident(c.id),...pick(c,'prop')})));
  const refs=(list,entities)=>[...new Set(arr(list??[],150).filter(x=>entities.some(a=>a.id===x)))];
  const detailRows=(list,entities,type)=>unique(arr(list??[],150).filter(x=>entities.some(a=>a.id===x.id)).map(x=>({id:ident(x.id),...pick(x,type)})));
  const draftMap=c=>Object.fromEntries(stages.filter(k=>c.stageDrafts?.[k]).map(k=>{const d=c.stageDrafts[k];return [k,{requestNote:text(d.requestNote??''),answer:text(d.answer??'',50000),final:text(d.final??'',50000)}]}));
  const scenes=unique(arr(p.scenes,300).map(s=>({id:ident(s.id),...pick(s,'scene'),locationId:locations.some(x=>x.id===s.locationId)?s.locationId:'',characters:refs(s.characters,characters),props:refs(s.props,props),cuts:unique(arr(s.cuts,300).map(c=>{
   const v=pick(c,'cut');if(v.duration&&(!Number.isFinite(Number(v.duration))||Number(v.duration)<=0||Number(v.duration)>600))throw Error('영상 길이는 0~600초 범위');
   return {id:ident(c.id),...v,status:['준비 중','검토 중','확정','생성 완료'].includes(c.status)?c.status:'준비 중',characters:refs(c.characters,characters),cast:detailRows(c.cast,characters,'cast').filter(x=>refs(c.characters,characters).includes(x.id)),props:refs(c.props,props),propStates:detailRows(c.propStates,props,'propState').filter(x=>refs(c.props,props).includes(x.id)),locationId:locations.some(x=>x.id===c.locationId)?c.locationId:'',stageDrafts:draftMap(c),stage:stages.includes(c.stage)?c.stage:'영상 프롬프트',requestNote:text(c.requestNote??''),answer:text(c.answer??'',50000),final:text(c.final??'',50000),checks:[...new Set(arr(c.checks,checks.length).filter(x=>checks.includes(x)))],history:arr(c.history,50).map(h=>({at:text(h.at,80),stage:text(h.stage,100),request:text(h.request,150000),answer:text(h.answer,50000)})),attempts:arr(c.attempts,100).map(h=>({at:text(h.at,80),result:text(h.result,100),note:text(h.note,16000)}))};
  }))})));
  return {id:ident(p.id),...pick(p,'project'),characters,locations,props,scenes,publication:pick(p.publication??{},'publication'),submitted:arr(p.submitted??[],100).map(x=>({videoId:ident(x.videoId),at:text(x.at,80)}))};
 }))};
}
const lines=(obj,type)=>fields[type].filter(([k])=>obj?.[k]).map(([k,label])=>label+': '+obj[k]).join('\n');
export function requestFor(p,s,c){
 const prev=previousCut(p,s,c),location=effectiveLocation(p,s,c);
 const instructions={'장면 연출':'장면 연출안과 컷 구성의 개선안을 제안해줘.','이미지 프롬프트':'일관성 있는 시작/종료 이미지용 프롬프트를 각각 작성해줘.','시작 프레임':'영상 시작 시점의 정지 이미지 프롬프트를 작성해줘. 구도와 인물 자세를 고정하고 움직임 명령은 제외해줘.','종료 프레임':'영상 마지막 시점의 정지 이미지 프롬프트를 작성해줘. 시작 프레임과 동일한 인물 정체성·배경을 유지하면서 의도된 상태 변화만 반영해줘.','영상 프롬프트':'영상 생성용 프롬프트를 작성해줘. 움직임을 시간 순으로 명료하게 표현해줘.','대사·음성':'대사와 음성 연출 지시문을 작성해줘.','수정 요청':'이전 결과의 문제를 반영해 프롬프트를 개선해줘.'};
 return ['너는 영화 연출 및 AI 영상 프롬프트 전문가야. '+instructions[c.stage],'확정된 설정을 임의로 바꾸지 말고, 상충하거나 누락된 조건은 별도로 표시해줘. 지정한 모델의 기능이 불확실하면 추측하지 말고 확인 사항으로 표시해줘. 모델에서 지원하는 기능만 반영하고, 프롬프트에 넣을 내용과 서비스 UI에서 별도로 설정할 값을 구분해줘. 한 컷에 실행하기 어려운 동작은 별도 컷으로 나누는 제안을 해줘. 출력 언어는 컷 설정을 따르되 미지정 시 영문 프롬프트와 한글 설명을 구분해줘. 등장하지 않는 인물과 소품을 임의로 추가하지 마. 입력된 참조 파일명/URL은 실제 이미지가 첨부되었다는 의미가 아니므로 사용자가 외부 AI에 직접 첨부하도록 안내해줘.','[작품 설정]\n'+lines(p,'project'),'[장면]\n'+lines(s,'scene'),'[장소]\n'+lines(location,'location'),'[등장인물]\n'+p.characters.filter(x=>c.characters.includes(x.id)).map(x=>lines(x,'character')+'\n[이 컷에서의 상태·행동]\n'+lines(c.cast?.find(a=>a.id===x.id),'cast')).join('\n---\n'),'[소품]\n'+(p.props||[]).filter(x=>c.props?.includes(x.id)).map(x=>lines(x,'prop')+'\n'+lines(c.propStates?.find(a=>a.id===x.id),'propState')).join('\n---\n'),'[이전 컷 종료 상태 — 연속 장면인 경우만 적용]\n'+(prev?prev.title+' / '+prev.end+'\n'+(prev.cast||[]).map(a=>(p.characters.find(x=>x.id===a.id)?.name||'')+': '+[a.poseEnd,a.condition,a.wardrobe].filter(Boolean).join(' / ')).join('\n')+'\n'+(prev.propStates||[]).map(a=>(p.props?.find(x=>x.id===a.id)?.name||'')+': '+a.end).join('\n'):'첫 컷 또는 미등록'),'[현재 컷]\n'+lines(c,'cut'),'[추가 요청 및 실패 원인]\n'+c.requestNote+'\n'+(c.attempts.at(-1)?.note||''),c.stage==='수정 요청'?'[이전 프롬프트/답변]\n'+(c.final||c.answer||finalFor(c,'영상 프롬프트')||finalFor(c,'이미지 프롬프트')):['영상 프롬프트','종료 프레임'].includes(c.stage)?['이미지 프롬프트','시작 프레임','종료 프레임'].filter(k=>k!==c.stage&&finalFor(c,k)).map(k=>'[보관된 '+k+']\n'+finalFor(c,k)).join('\n\n'):''].filter(Boolean).join('\n\n');
}
export function preparation(c){const validDuration=Number.isFinite(Number(c.duration))&&Number(c.duration)>0&&Number(c.duration)<=600;const final=finalFor(c,'영상 프롬프트');const missing=[!c.title.trim()?'컷 제목':'',!c.action.trim()?'행동 설명':'',!validDuration?'영상 길이':'',!final.trim()?'최종 영상 프롬프트':'',...checks.filter(x=>!c.checks.includes(x))].filter(Boolean);return {ready:missing.length===0,missing}}
export function preflight(p,s,c){const notes=[];if(!effectiveLocation(p,s,c))notes.push('장소가 선택되지 않았습니다. 배경이 없는 컷이면 그 의도를 명시하세요.');if(!c.characters.length&&!c.subject.trim())notes.push('등장인물 또는 핵심 피사체를 지정하세요.');if(!c.start.trim()||!c.end.trim())notes.push('시작·종료 자세 또는 구도를 작성하면 컷 연결성을 높일 수 있습니다.');if(!c.service.trim()||!c.model.trim())notes.push('사용할 생성 서비스·모델을 지정하고 지원 기능을 확인하세요.');if(!c.shot||!c.camera)notes.push('카메라 구도·움직임이 미지정입니다.');if(c.referenceMode==='시작 프레임'&&!c.startRef.trim())notes.push('시작 프레임 참조 파일명/URL을 기록하세요.');if(c.referenceMode==='시작+종료 프레임'&&(!c.startRef.trim()||!c.endRef.trim()))notes.push('시작과 종료 참조 자료가 모두 필요합니다. 모델 지원 여부도 확인하세요.');for(const id of c.characters){const person=p.characters.find(x=>x.id===id);if(person&&!person.appearance&&!person.face&&!person.reference&&!person.referenceFront)notes.push(person.name+': 외형 또는 참조 자료를 보완하세요.')}if(c.dialogue&&!c.sound)notes.push('대사가 있는 컷은 실제 음성·립싱크 지원 방식 및 음향 처리를 확인하세요.');return notes}
export function projectSummary(p){const cuts=p.scenes.flatMap(s=>s.cuts);return {count:cuts.length,seconds:cuts.reduce((n,c)=>n+(Number(c.duration)||0),0),ready:cuts.filter(c=>preparation(c).ready&&['확정','생성 완료'].includes(c.status)).length}}
