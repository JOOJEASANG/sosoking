import test from 'node:test';
import assert from 'node:assert/strict';
import {authorSynopsis} from './flix-synopsis.mjs';
import {videoSignals} from './flix-discovery-policy.mjs';
import {confirmedSynopsis} from '../public/flix/work-information.js';

test('only the story of a YouTube description is taken, in the words of the creator',()=>{
 const story=(text,expected)=>assert.equal(authorSynopsis(text),expected);
 story('귀신을 보는 소년이 저승의 서원에 들어간다. 그곳에서 만난 스승은 이미 죽은 사람이었다.\n\n구독과 좋아요 부탁드려요!\n#AI영상 #판타지','귀신을 보는 소년이 저승의 서원에 들어간다. 그곳에서 만난 스승은 이미 죽은 사람이었다.');
 story('묵화서원 1화 | 저승의 서원\n\n귀신을 보는 소년 이안.\n어느 날 초대장이 도착한다.\n문을 여는 순간, 모든 것이 바뀐다…\n\n🎬 제작: 테스트\n문의: a@b.com','귀신을 보는 소년 이안. 어느 날 초대장이 도착한다. 문을 여는 순간, 모든 것이 바뀐다…');
 story('안녕하세요, 테스트 채널입니다.\n\n왕이 죽었다.\n\n그리고 그날 밤, 궁녀 하나가 사라졌다. 모두가 그녀를 의심했다.\n\n━━━━\n구독하기','왕이 죽었다. 그리고 그날 밤, 궁녀 하나가 사라졌다. 모두가 그녀를 의심했다.');
 story('까칠한 이웃과 계약 결혼을 하게 된 엘리는 그의 비밀을 알게 됩니다. 두 사람의 마음이 조금씩 녹기 시작합니다.\n원작: 자체 창작','까칠한 이웃과 계약 결혼을 하게 된 엘리는 그의 비밀을 알게 됩니다. 두 사람의 마음이 조금씩 녹기 시작합니다.');
 story('AI가 인간을 지배한 2095년, 마지막 해커가 깨어난다. 남은 시간은 단 하루뿐이다.','AI가 인간을 지배한 2095년, 마지막 해커가 깨어난다. 남은 시간은 단 하루뿐이다.');
 story('얼어붙은 성에 팔려 온 신부.\n그녀를 기다리는 것은 괴물이라 불리는 남자였다.\n\n2화는 다음 주에!','얼어붙은 성에 팔려 온 신부. 그녀를 기다리는 것은 괴물이라 불리는 남자였다.');
});
test('advertising notices and notes about the making are not a story',()=>{
 for(const text of ['"이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다."','현재 이 세계관을 확장한 스핀오프 작품 "정전"(가제) 도 준비 중입니다.','등장인물과 세계관, 스토리 구성, 장면 연출, 영상 편집 등 여러 제작 과정을 직접 구성하여 하나의 영화로 완성하고 있습니다.'])assert.equal(authorSynopsis(text),'',text);
 assert.equal(authorSynopsis('"이 포스팅은 쿠팡 파트너스 활동의 일환으로 수수료를 제공받습니다."\n\n편의점에서 만난 남자는 새로 온 본부장이었다. 그녀의 비밀을 아는 유일한 사람이다.'),'편의점에서 만난 남자는 새로 온 본부장이었다. 그녀의 비밀을 아는 유일한 사람이다.');
 assert.equal(authorSynopsis('평범한 청년이 중세 판타지를 배경으로 한 가상 세계에 접속하게 되는데...\n시댄스 2.0 공부할 겸 시작한 프로젝트...'),'평범한 청년이 중세 판타지를 배경으로 한 가상 세계에 접속하게 되는데...');
 assert.equal(authorSynopsis('✨ [조선 X 판타지] 는 신화 속 몬스터들이 조선을 침략하며 벌어지는 이야기입니다.\n그날 밤, 궁궐의 문이 열린다.'),'[조선 X 판타지] 는 신화 속 몬스터들이 조선을 침략하며 벌어지는 이야기입니다. 그날 밤, 궁궐의 문이 열린다.');
});
test('a labelled story is preferred and ends where the next section starts',()=>{
 assert.equal(authorSynopsis('오늘도 찾아왔습니다. 많은 일이 있었습니다. 정말 긴 하루였다.\n\n[줄거리]\n\n평범한 회사원 민수는 매일 밤 같은 꿈을 꾼다.\n\n[등장인물]\n민수 - 회사원이다.'),'평범한 회사원 민수는 매일 밤 같은 꿈을 꾼다.');
 assert.equal(authorSynopsis('📖 시놉시스: 살아남은 다섯 사람이 마지막 방주를 찾아 떠난다.\n다음 화는 금요일!'),'살아남은 다섯 사람이 마지막 방주를 찾아 떠난다.');
});
test('requests, credits, tools, contacts, lyrics and doubtful texts give nothing',()=>{
 for(const text of ['',null,'#AI드라마 #복수','복수가 시작된다.','안녕하세요 여러분! 이번 영상은 AI로 제작한 단편 영화입니다.\n재밌게 봐주세요.','사용 툴: Midjourney, Kling, Suno\n이메일 a@b.com\nhttps://youtu.be/x','매주 금요일 저녁 업로드됩니다. 멤버십에 가입해 보세요. 큰 힘이 된다.','감독 : 홍길동\n각본 : 김철수','본 영상은 창작물이며 실제 인물과 관련이 없습니다. 무단 복제를 금지합니다.','이번에는 새로운 시도를 해봤습니다. 부족하지만 재밌게 봐주시면 좋겠습니다.','🎶 가사\n너를 기다려 오늘도\n창밖엔 비가 내려요 돌아와 줘요 내게로 와요','0:00 시작\n1:20 만남\n3:40 결말','주인공이 사라졌다. 그를 찾아야 한다. 010-1234-5678 로 알려 달라고 했다.','A lonely robot wakes up in an abandoned city and looks for the girl.'])assert.equal(authorSynopsis(text),'',String(text).slice(0,30));
});
test('a long story ends at a whole sentence and reaches the work with its source',()=>{
 const long=authorSynopsis('소녀는 숲으로 걸어 들어갔다. '.repeat(40));assert.ok(long.length<=300&&long.endsWith('들어갔다.'));
 const signals=videoSignals({snippet:{title:'1화',description:'소년은 문을 열었다. 그 안에는 자신과 똑같은 얼굴이 있었다.\n구독!'},contentDetails:{duration:'PT5M'}});
 assert.equal(signals.sourceSynopsis,'소년은 문을 열었다. 그 안에는 자신과 똑같은 얼굴이 있었다.');
 assert.deepEqual(confirmedSynopsis(signals),{text:signals.sourceSynopsis,label:'제작자 유튜브 소개',source:true});
 assert.equal(confirmedSynopsis({...signals,description:'관리자가 쓴 소개'}).source,undefined,'a text written in the admin comes first');
});
