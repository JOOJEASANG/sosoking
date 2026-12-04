// No AI or network dependency. Versioned device-local project data.
export const fields={
 project:[['title','작품명'],['type','작품 유형','단편영화|장편영화|시리즈 드라마|애니메이션|숏폼'],['genre','장르'],['logline','로그라인'],['story','줄거리 및 세계관','long'],['style','공통 영상 스타일·색감','long'],['rules','작품 공통 고정 조건','long'],['script','전체 시나리오','long']],
 character:[['name','인물명'],['role','역할·성격'],['appearance','외모·체형·헤어','long'],['wardrobe','의상·소품','long'],['voice','목소리·말투'],['reference','참조 자료 이름 / URL','long'],['fixed','변경 금지 조건','long']],
 location:[['name','장소명'],['description','공간 구조·배경','long'],['lighting','기본 조명·색감'],['reference','참조 자료 이름 / URL','long'],['fixed','변경 금지 조건','long']],
 scene:[['title','장면명'],['episode','회차'],['time','시간·날씨'],['purpose','장면 목적'],['script','대본·지문·대사','long']],
 cut:[['title','컷 제목'],['duration','목표 길이(초)','number'],['service','생성 서비스'],['model','모델·모드'],['ratio','화면 비율','16:9|9:16|2.39:1|1:1|4:3'],['resolution','해상도'],['start','시작 구도·자세','long'],['action','행동 및 움직임','long'],['end','종료 구도·자세','long'],['emotion','표정·감정·시선'],['shot','카메라 구도','와이드 샷|풀 샷|미디엄 샷|클로즈업|익스트림 클로즈업|오버 더 숄더|POV'],['camera','카메라 움직임','고정|트래킹|패닝|틸트|돌리 인|돌리 아웃|오빗|핸드헬드'],['angle','카메라 각도','아이 레벨|하이 앵글|로우 앵글|탑 뷰'],['lens','렌즈·초점'],['lighting','조명·색감'],['dialogue','대사·입 모양·음성','long'],['sound','효과음·음악'],['reference','시작·종료 프레임/참조 자료','long'],['continuity','앞뒤 컷 연결 및 인물 상태','long'],['negative','피해야 할 요소','long'],['extra','추가 요청','long']],
 publication:[['url','공개 유튜브 주소'],['title','공개 작품명'],['description','작품 소개','long']]
};
export const stages=['장면 연출','이미지 프롬프트','영상 프롬프트','대사·음성','수정 요청'];
export const checks=['인물·의상·배경 참조 확인','시작 및 종료 상태 확인','모델과 영상 길이 설정 확인','동작·카메라 지시 충돌 확인','최종 프롬프트 직접 검토'];
const id=()=>globalThis.crypto.randomUUID();
const values=(type)=>Object.fromEntries(fields[type].map(([k])=>[k,'']));
export function makeProject(title='새 작품'){return {id:id(),...values('project'),title,type:'단편영화',characters:[],locations:[],scenes:[],publication:values('publication'),submitted:[]}}
export function makeEntity(type){return {id:id(),...values(type)}}
export function makeScene(){return {...makeEntity('scene'),title:'새 장면',locationId:'',cuts:[]}}
export function makeCut(){return {...makeEntity('cut'),title:'새 컷',duration:'5',ratio:'16:9',status:'준비 중',characters:[],stage:stages[2],requestNote:'',answer:'',final:'',history:[],checks:[],attempts:[]}}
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
  const scenes=unique(arr(p.scenes,300).map(s=>({id:ident(s.id),...pick(s,'scene'),locationId:locations.some(x=>x.id===s.locationId)?s.locationId:'',cuts:unique(arr(s.cuts,300).map(c=>{
   const v=pick(c,'cut');if(v.duration&&(!Number.isFinite(Number(v.duration))||Number(v.duration)<=0||Number(v.duration)>600))throw Error('영상 길이는 0~600초 범위');
   return {id:ident(c.id),...v,status:['준비 중','검토 중','확정','생성 완료'].includes(c.status)?c.status:'준비 중',characters:[...new Set(arr(c.characters,150).filter(x=>characters.some(a=>a.id===x)))],stage:stages.includes(c.stage)?c.stage:stages[2],requestNote:text(c.requestNote??''),answer:text(c.answer??'',50000),final:text(c.final??'',50000),checks:[...new Set(arr(c.checks,checks.length).filter(x=>checks.includes(x)))],history:arr(c.history,50).map(h=>({at:text(h.at,80),stage:text(h.stage,100),request:text(h.request,150000),answer:text(h.answer,50000)})),attempts:arr(c.attempts,100).map(h=>({at:text(h.at,80),result:text(h.result,100),note:text(h.note,16000)}))};
  }))})));
  return {id:ident(p.id),...pick(p,'project'),characters,locations,scenes,publication:pick(p.publication??{},'publication'),submitted:arr(p.submitted??[],100).map(x=>({videoId:ident(x.videoId),at:text(x.at,80)}))};
 }))};
}
const lines=(obj,type)=>fields[type].filter(([k])=>obj?.[k]).map(([k,label])=>label+': '+obj[k]).join('\n');
export function requestFor(p,s,c){
 const idx=s.cuts.findIndex(x=>x.id===c.id),prev=s.cuts[idx-1]||p.scenes[p.scenes.indexOf(s)-1]?.cuts.at(-1),location=p.locations.find(x=>x.id===s.locationId);
 const instructions={'장면 연출':'장면 연출안과 컷 구성의 개선안을 제안해줘.','이미지 프롬프트':'일관성 있는 시작/종료 이미지용 프롬프트를 각각 작성해줘.','영상 프롬프트':'영상 생성용 프롬프트를 작성해줘. 움직임을 시간 순으로 명료하게 표현해줘.','대사·음성':'대사와 음성 연출 지시문을 작성해줘.','수정 요청':'이전 결과의 문제를 반영해 프롬프트를 개선해줘.'};
 return ['너는 영화 연출 및 AI 영상 프롬프트 전문가야. '+instructions[c.stage],'확정된 설정을 임의로 바꾸지 말고, 상충하거나 누락된 조건은 별도로 표시해줘. 지정한 모델의 기능이 불확실하면 추측하지 말고 확인 사항으로 표시해줘. 가능한 한 간결하고 구체적으로 영문 프롬프트와 한글 설명을 분리해줘.','[작품 설정]\n'+lines(p,'project'),'[장면]\n'+lines(s,'scene'),'[장소]\n'+lines(location,'location'),'[등장인물]\n'+p.characters.filter(x=>c.characters.includes(x.id)).map(x=>lines(x,'character')).join('\n---\n'),'[이전 컷 종료 상태]\n'+(prev?prev.title+' / '+prev.end:'첫 컷 또는 미등록'),'[현재 컷]\n'+lines(c,'cut'),'[추가 요청 및 실패 원인]\n'+c.requestNote+'\n'+(c.attempts.at(-1)?.note||''),c.stage==='수정 요청'?'[이전 프롬프트/답변]\n'+(c.final||c.answer):''].filter(Boolean).join('\n\n');
}
export function preparation(c){return {ready:!!(c.title.trim()&&c.duration&&c.action.trim()&&c.final.trim()&&c.checks.length===checks.length),missing:[!c.action.trim()?'행동 설명':'',!c.duration?'영상 길이':'',!c.final.trim()?'최종 프롬프트':'',...checks.filter(x=>!c.checks.includes(x))].filter(Boolean)}}
export function projectSummary(p){const cuts=p.scenes.flatMap(s=>s.cuts);return {count:cuts.length,seconds:cuts.reduce((n,c)=>n+(Number(c.duration)||0),0),ready:cuts.filter(c=>preparation(c).ready&&['확정','생성 완료'].includes(c.status)).length}}
