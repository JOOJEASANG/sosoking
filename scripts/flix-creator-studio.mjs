import {classificationText,isSingleFilm} from '../public/flix/classification.js';
import {getFirestore,doc,collection,query,where,orderBy,documentId,limit,startAfter,getDocsFromServer,getDocFromServer} from 'firebase/firestore';
import {getAuth,signInWithPopup,GoogleAuthProvider} from 'firebase/auth';
import {memberApp} from './flix-admin-session.mjs';
import {mountPartnership} from './flix-studio-requests.mjs';
import {appendInterview,castList} from '../public/flix/creator-display.js';
import {getStory,picks,socialUrl} from '../public/flix/creator-stories.js';
import {firebaseApp} from './flix-firebase-client.mjs';
import {creatorChannel} from './flix-approval-plan.mjs';
import {readCastPhotos,readPublicCatalog,readRecommendations} from './flix-public-cloud.mjs';
import {youtubeStatsIndex,youtubeCountDisplay} from '../public/flix/youtube-counts.js';
import {creatorWorks,filterCreators,creatorThumbnail} from './flix-creator-directory.mjs';
const $=id=>document.getElementById(id),params=new URLSearchParams(location.search),mode=params.get('mode'),id=params.get('id'),keys=['name','bio','tools','noteTitle','note','news','channel','video'];
const status=s=>$('status').textContent=s;
const el=(tag,text)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;return x};
const link=(text,url)=>{const x=el('a',text);x.href=url;return x};
const publicUrl=id=>'/creator-studio/?id='+encodeURIComponent(id);
const validId=id=>/^[a-f0-9-]{36}$/.test(id||'');
const channelUrl=s=>{try{return creatorChannel(s).url===s||creatorChannel(s).url===s.replace('https://youtube.com/','https://www.youtube.com/')}catch{return false}};
const videoId=s=>/^[A-Za-z0-9_-]{11}$/.test(s||'');
let db,cursor=null,busy=false;
let publicRows=[],catalogRows=[],catalogAvailable=true;
const empty=(message)=>{const x=el('p',message);x.className='empty-state';return x};
const image=(id,alt)=>{const x=el('img');x.src='https://i.ytimg.com/vi/'+id+'/hqdefault.jpg';x.alt=alt;x.loading='lazy';x.referrerPolicy='no-referrer';return x};
function cover(works,name){const x=el('div');x.className='creator-cover';const id=creatorThumbnail(works);if(id){const img=image(id,'대표 작품 썸네일');img.onerror=()=>{x.replaceChildren(el('span',name.slice(0,2)));x.classList.add('cover-empty')};x.append(img)}else{x.classList.add('cover-empty');x.append(el('span',name.slice(0,2)))}return x}
function directory(){const root=$('profiles');root.replaceChildren();const rows=filterCreators(publicRows,catalogRows,$('creatorSearch').value,$('creatorSort').value);for(const {id,d,works} of rows){const card=el('article');card.className='creator-card';const banner=link('',publicUrl(id));banner.setAttribute('aria-label',d.name+' 스튜디오 방문');banner.append(cover(works,d.name));const body=el('div');body.className='creator-card-body';const badge=el('span','소소킹 등록 제작자');badge.className='tag';const meta=el('p',catalogAvailable?'공개 작품 '+works.length+'편':'작품 수 확인 불가');meta.className='muted';const btn=link('스튜디오 방문',publicUrl(id));btn.className='secondary-action';body.append(badge,el('h3',d.name),meta,el('p',(d.bio||'제작자의 작품과 소개를 확인하세요.').slice(0,140)),btn);card.append(banner,body);root.append(card)}if(!rows.length)root.append(empty(publicRows.length?'검색 조건에 맞는 제작자가 없습니다.':'아직 공개된 제작자가 없습니다. 채널 인증 및 제작자 소개 승인 후 이곳에 표시됩니다.'));$('directoryCount').textContent='불러온 제작자 '+publicRows.length+'명 · 표시 '+rows.length+'명';$('directoryHint').textContent= $('more').hidden?'':'검색·정렬은 현재 불러온 제작자 기준입니다. 더 보기를 눌러 이어서 확인하세요.';}
async function catalogForStudio(){try{catalogRows=(await readPublicCatalog())||[];catalogAvailable=true}catch{catalogRows=[];catalogAvailable=false}}

async function page(reset=false){if(busy)return;busy=true;try{if(reset){cursor=null;publicRows=[];$('profiles').replaceChildren()}const q=query(collection(db,'flixCreatorPublic'),orderBy(documentId()),...(cursor?[startAfter(cursor)]:[]),limit(30)),result=await getDocsFromServer(q);for(const snap of result.docs){const d=snap.data();if(typeof d.name==='string'&&d.name.trim())publicRows.push({id:snap.id,d})}cursor=result.docs.at(-1)||cursor;$('more').hidden=result.size<30;if(publicRows.length&&(reset||!catalogRows.length))await catalogForStudio();directory();status('')}catch{status('목록을 불러오지 못했습니다. 연결 상태를 확인하세요.')}finally{busy=false}}
function publicSection(root,id,title){const s=el('section');s.id=id;s.className='profile-section';s.append(el('h2',title));root.append(s);return s}
async function showDetail(id){if(!validId(id)){status('올바르지 않은 제작자 주소입니다.');return}const snap=await getDocFromServer(doc(db,'flixCreatorPublic',id));if(!snap.exists()){status('공개 중인 제작자 페이지가 아닙니다.');return}const d=snap.data(),root=$('detail');root.hidden=false;$('title').textContent=d.name;$('intro').textContent='소소킹 등록 제작자 · 작품과 소개';document.title=d.name+' | 소소킹';if(d.sourceChannelId)await catalogForStudio();const works=creatorWorks(d,catalogRows),extra=d.extra||{};
 works.sort((a,b)=>Number(b.id===extra.lead)-Number(a.id===extra.lead));const meta=el('div');meta.className='profile-meta';const tag=el('span','소소킹 등록 제작자');tag.className='tag';meta.append(tag,el('p',catalogAvailable?'공개 작품 '+works.length+'편':'작품 수 확인 불가'));root.append(meta);const actions=el('div');actions.className='profile-actions';if(channelUrl(d.channel)){const yt=link('공식 YouTube 채널',d.channel);yt.className='secondary-action';actions.append(yt)}const share=el('button','스튜디오 공유');share.onclick=async()=>{const url=new URL(publicUrl(id),location.origin).href;try{if(navigator.share){await navigator.share({title:d.name+' | 소소킹',url});return}await navigator.clipboard.writeText(url);status('스튜디오 주소를 복사했습니다.')}catch(e){if(e.name==='AbortError')return;status('공유 주소: '+url)}};const social=socialUrl(extra.social);
 if(social){const a=link('공식 SNS',social);a.target='_blank';a.rel='noopener noreferrer';actions.append(a)}
 actions.append(share,link('전체 제작자 보기','/creator-studio/'));root.append(actions);const nav=el('nav');nav.className='profile-nav';nav.setAttribute('aria-label','제작자 페이지 메뉴');for(const [key,title] of [['studio-works','작품'],['studio-about','소개']])nav.append(link(title,'#'+key));root.append(nav);
 if(extra.premiere){const news=publicSection(root,'studio-news','신작 예고 · 공개 일정');news.append(el('p',extra.premiere))}
 if(extra.openFor)mountPartnership(root,id,d,async()=>{
  const app=memberApp(await firebaseApp()),auth=getAuth(app);await auth.authStateReady();
  const user=auth.currentUser?.providerData.some(x=>x.providerId==='google.com')?auth.currentUser:(await signInWithPopup(auth,new GoogleAuthProvider())).user;
  return {db:getFirestore(app),auth,user};
 });
const metrics=works.length?await readRecommendations().catch(()=>null):null,metricIndex=youtubeStatsIndex(metrics?.youtubeStats);const workSection=publicSection(root,'studio-works','공개 작품'),grid=el('div');grid.className='works';workSection.append(grid);for(const w of works){const card=link('','/?work='+encodeURIComponent(w.id));card.className='work-card';const thumb=creatorThumbnail([w]);if(thumb){const img=image(thumb,'');img.className='work-thumb';card.append(img)}const story=getStory(w);
 if(w.id===extra.lead)card.append(el('small','대표작'));
 if(story?.pick)card.append(el('small',picks[story.pick]));
 card.append(el('strong',w.displayTitle||w.title),el('small',[classificationText(w),w.status,isSingleFilm(w)?'':w.episodes.length+'회'].filter(Boolean).join(' · ')));if(thumb){const stats=el('small',youtubeCountDisplay(metricIndex,thumb).replace('YouTube ','YouTube 대표 영상 · '));stats.className='muted';card.append(stats)}if(story?.hook)card.append(el('p',story.hook));grid.append(card)}if(!works.length)grid.append(empty(catalogAvailable?'현재 공개된 작품이 없습니다.':'작품 목록을 불러오지 못했습니다.'));
 let casts;
 for(const work of works){
  const story=getStory(work),list=story&&castList(story.cast,story.photos?readCastPhotos(story.photos):[]);if(!list)continue;
  if(!casts){casts=publicSection(root,'studio-cast','등장인물');nav.append(link('등장인물','#studio-cast'))}
  const box=el('details');box.open=!casts.querySelector('details');
  box.append(el('summary',work.displayTitle||work.title),list);casts.append(box);
 }
 let interviews;
 for(const work of works){
  const story=getStory(work);
  if(!story?.answer1&&!story?.answer2)continue;
  if(!interviews){
   interviews=publicSection(root,'studio-interviews','제작자 인터뷰');
   nav.append(link('인터뷰','#studio-interviews'));
  }
  appendInterview(interviews,story,work.displayTitle||work.title);
 }
const about=publicSection(root,'studio-about','제작자 소개');about.append(el('p',d.bio||'등록된 소개가 없습니다.'));
 if(extra.milestones)about.append(el('h3','활동과 수상 이력'),el('p',extra.milestones));}
async function start(){if(mode==='admin'){location.replace('/admin/creators/?tab=profiles');return}if(mode==='edit'){location.replace('/creator-studio/approval/?tab=profile');return}db=getFirestore(await firebaseApp());if(id){await showDetail(id);return}
 const channel=params.get('channel');
 if(/^UC[\w-]{22}$/.test(channel||'')){
  const matches=await getDocsFromServer(query(collection(db,'flixCreatorPublic'),where('sourceChannelId','==',channel),limit(2)));
  if(matches.size===1&&validId(matches.docs[0].id)){
   const matched=matches.docs[0].id;history.replaceState(null,'',publicUrl(matched));await showDetail(matched);return;
  }
  $('intro').textContent='이 채널의 공식 소개를 확인할 수 없어 전체 제작자 목록을 표시합니다.';
 }
 $('publicPanel').hidden=false;$('creatorSearch').oninput=directory;$('creatorSort').onchange=directory;$('more').onclick=()=>page();await page(true)}
start().catch(()=>status('스튜디오 연결을 확인해주세요.'));
