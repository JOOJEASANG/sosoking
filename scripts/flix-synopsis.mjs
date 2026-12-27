// Takes only the story a creator wrote in a YouTube description. The sentences are kept as written;
// requests, links, credits, tools and contacts are left out, and a doubtful text gives nothing.
const MAX=300,MIN=30;
const label=/^[^\p{L}\p{N}]*(?:(?:작품|영화|드라마|에피소드|전체)\s*)?(?:줄거리|시놉시스|스토리|로그\s*라인|작품\s*소개|synopsis|logline|plot|story)[^\p{L}\p{N}]*(?:$|[:：\-–—|\]】〉>)]\s*)/iu;
const stops=[
 /https?:|www\.|\.com|\.kr\b|@|#\S/i,
 /구독|좋아요|알림\s*(?:설정|을)|댓글|시청해|시청자|감상해|즐감|감사합니다|감사드|고맙습니다|안녕하세요|여러분|구경\s*오|놀러\s*오|응원|많은\s*관심|기대해\s*주|공유\s*(?:해|부탁)|부탁/,
 /봐\s*주|봐\s*줘|겠습니다|드립니다|드려요|(?:^|\s)(?:저는|제가|저희|이번에는?|이번엔)(?=\s)|새로운\s*시도|오랜만에\s*(?:새|영상|업)|준비했|재미?있게|재밌게|즐겁게|부족하지만|소개합니다|작업(?:했|한|물)/,
 /후원|계좌|은행\s*\d|멤버십|협업|비즈니스|제휴|광고|문의|연락|이메일|e-?mail|카카오|카톡|오픈\s*채팅|인스타|instagram|틱톡|tiktok|블로그|네이버|디스코드|채널/i,
 /저작권|무단|재업로드|copyright|ⓒ|©|all rights|라이선스|licen[sc]e|허구이?며?|실제\s*(?:인물|사건)|본\s*(?:영상|작품|콘텐츠)|이\s*(?:영상|작품|콘텐츠|채널)/i,
 /^\s*(?:\S+\s+)?(?:제작|기획|감독|각본|극본|연출|출연|성우|음악|작곡|편집|원작|글|그림|bgm|ost|music|cast|director|credits?|tools?|made\s+(?:with|by)|사용\s*(?:툴|도구|프로그램|ai))\s*(?:[:：|ㅣ\-]|$)/i,
 /midjourney|미드저니|\bkling\b|클링|runway|런웨이|\bsuno\b|\bveo\s*\d?|\bsora\b|chat\s*gpt|챗\s*gpt|gemini|제미나이|nano\s*banana|나노\s*바나나|seedance|hailuo|elevenlabs|capcut|캡컷|프리미어|comfyui|stable\s*diffusion/i,
 /(?:\bAI\b|인공지능|에이아이)(?:로|를|을|의)?[^.!?]{0,14}(?:제작|만든|만들|영상|활용|생성|기술|도구|툴|애니|드라마|영화|단편|시리즈|웹|콘텐츠|창작|작품)/i,
 /업로드|공개됩니다|공개\s*예정|연재\s*(?:중|됩|합)|매주|재생\s*목록|플레이리스트|playlist|정주행|몰아보기|(?:다음|이전|지난)\s*(?:화|회|편)|\d+\s*(?:화|회|편|부작)(?:[는은가이을를에의도와과부로]|(?!\p{L}))|(?:EP|episode|part)\.?\s*\d|시즌\s*\d|\d{1,2}:\d{2}/iu,
 /\d{2,4}[-.\s]\d{3,4}[-.\s]\d{4}/,
 // Advertising notices and notes about making the video.
 /쿠팡|파트너스|수수료|협찬|소정의|포스팅/,
 /제작\s*과정|장면\s*연출|영상\s*편집|스핀\s*오프|\(가제\)|준비\s*중입니다|프롬프트|시댄스|씬\s*컨트롤|퀄리티|공부할\s*겸/,
];
// Everything below one of these headings is something other than the story.
const otherSection=/^[^\p{L}\p{N}]*(?:노래\s*)?(?:가사|lyrics|등장\s*인물|인물\s*소개|캐릭터(?:\s*소개)?|제작진|크레딧|credits?|타임\s*라인|timeline|목차)[^\p{L}\p{N}]*(?:$|[:：])/iu;
const heading=/\d+\s*(?:화|회|편)(?!\p{L})|\b(?:EP|episode|part)\b|시즌\s*\d/iu;
// Korean narration: at least one plain sentence, not only a list of phrases.
const narrated=/(?:다|까|가|라|지|는|은)[.!?…]|…|\.{3}|다["'”’]?$/u;
const clean=line=>line.replace(/[\u200b-\u200f\u2060\ufeff\ufe0f]/g,'').replace(/\s+/g,' ').trim();
const closing={'[':']','〈':'〉','<':'>','【':'】'};
// Ornaments go, but the opening bracket of a name such as "[제목] 는" stays with its closing one.
const undecorated=line=>{
 const front=line.match(/^[^\p{L}\p{N}"'“‘「『《(]+/u)?.[0]||'',rest=line.slice(front.length).trim(),open=front.trim().at(-1);
 return closing[open]&&rest.includes(closing[open])?open+rest:rest;
};
const korean=text=>(text.match(/[가-힣]/g)||[]).length;
const ended=line=>/(?:[.!?…。~]|다|요|까|죠|네)["'”’」』)]*$/u.test(line);
const divider=line=>!/[\p{L}\p{N}]/u.test(line);
const unwanted=line=>{const plain=line.normalize('NFKC');return stops.some(rule=>rule.test(plain))};
// Keeps whole sentences only, so a long text never stops in the middle of one.
function fit(text){
 if(text.length<=MAX)return text;
 const cut=text.slice(0,MAX),end=Math.max(...['.','!','?','…','。'].map(mark=>cut.lastIndexOf(mark)));
 return end>=MIN?cut.slice(0,end+1).trim():'';
}
// A block is a run of lines without an empty line. Story blocks that follow each other belong together.
function story(lines,labelled){
 const blocks=[];let block=[];
 for(const line of [...lines,'']){if(line&&!divider(line))block.push(undecorated(line));else{if(block.length)blocks.push(block);block=[];if(line)blocks.push(null)}}
 const taken=[];
 for(const item of blocks){
  if(!item){if(taken.length)break;continue}
  while(item.length>1&&heading.test(item[0])&&!ended(item[0]))item.shift();
  const at=item.findIndex(unwanted),usable=at<0?item:item.slice(0,at),text=usable.join(' ');
  const good=text&&ended(usable.at(-1))&&(labelled||korean(text)>=4);
  if(good)taken.push(text);
  if(taken.length&&(!good||at>=0)||labelled&&!good)break;
 }
 const text=fit(taken.join(' '));
 return text.length>=(labelled?20:MIN)&&(labelled||korean(text)>=20&&narrated.test(text))&&!unwanted(text)?text:'';
}
export function authorSynopsis(description){
 const lines=String(description||'').normalize('NFC').split(/\r?\n/).map(clean),other=lines.findIndex(line=>otherSection.test(line));
 if(other>=0)lines.splice(other);
 for(let i=0;i<lines.length;i++){
  if(!label.test(lines[i]))continue;
  const rest=[lines[i].replace(label,''),...lines.slice(i+1)];while(rest.length&&(!rest[0]||divider(rest[0])))rest.shift();
  const found=story(rest,true);if(found)return found;
 }
 return story(lines,false);
}
