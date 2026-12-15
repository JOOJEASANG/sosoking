import {english} from './i18n-messages.js';

const message = key => Object.hasOwn(english, key) ? english[key] : undefined;

export const LANGUAGE_KEY = 'sosoking.flix.language';
export const validLanguage = value => value === 'en' || value === 'ko';
export function resolveLanguage(urlValue, savedValue) {
  return validLanguage(urlValue) ? urlValue : validLanguage(savedValue) ? savedValue : 'ko';
}

// Match complete interface messages, never replace Korean words within arbitrary
// text. Captured names/titles are returned verbatim. User content is additionally
// excluded at the rendering boundary with data-i18n-ignore.
const patterns = [
  [/^(\d+)분 (\d+)초$/, (_, m, s) => `${m} min ${s} sec`],
  [/^(\d+)시간 (\d+)분$/, (_, h, m) => `${h} hr ${m} min`],
  [/^(\d+)시간 (이내|초과)$/, (_, n, relation) => `${relation === '이내' ? 'Up to' : 'Over'} ${n} hr`],
  [/^(\d+)분 (이내|초과)$/, (_, n, relation) => `${relation === '이내' ? 'Up to' : 'Over'} ${n} min`],
  [/^(\d+)시간$/, (_, n) => `${n} hr`],
  [/^(\d+)분$/, (_, n) => `${n} min`],
  [/^(\d+)초$/, (_, n) => `${n} sec`],
  [/^(\d+)화$/, (_, n) => `Ep. ${n}`],
  [/^(\d+)회$/, (_, n) => `${n} episode${n === '1' ? '' : 's'}`],
  [/^(\d+)편$/, (_, n) => `${n} work${n === '1' ? '' : 's'}`],
  [/^(\d+)명$/, (_, n) => `${n} creator${n === '1' ? '' : 's'}`],
  [/^(\d+)개$/, (_, n) => `${n} results`],
  [/^(\d+)점$/, (_, n) => `${n} star${n === '1' ? '' : 's'}`],
  [/^(\d+)개 (작품|영상|시즌|재생 항목)$/, (_, n, kind) => `${n} ${{작품:'works',영상:'videos',시즌:'seasons','재생 항목':'videos'}[kind]}`],
  [/^시즌 (\d+)( 보기)?( ▶)?$/, (_, n, watch, play) => `${watch ? 'Watch season' : 'Season'} ${n}${play || ''}`],
  [/^(\d+)~(\d+)화 몰아보기$/, (_, from, to) => `Episodes ${from}–${to} compilation`],
  [/^다음 (\d+)화 ▶$/, (_, n) => `Next: episode ${n} ▶`],
  [/^(\d{4})년 (\d{2})월$/, (_, y, m) => new Intl.DateTimeFormat('en', {year:'numeric', month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(Number(y), Number(m)-1, 1)))],
  [/^(\d+) \/ (\d+)개 선택$/, (_, n, max) => `${n} / ${max} selected`],
  [/^선택한 장르를 추천에 반영합니다\.$/, () => 'Your selected genres help shape recommendations.'],
  [/^전체 작품 (\d+)편$/, (_, n) => `All works: ${n}`],
  [/^작품 (\d+)편$/, (_, n) => `${n} works`],
  [/^작품 (\d+)개$/, (_, n) => `${n} works`],
  [/^등록 작품 (\d+)개$/, (_, n) => `${n} listed works`],
  [/^공개 작품 (\d+)편$/, (_, n) => `${n} public works`],
  [/^시청 완료 (\d+) \/ (\d+)회$/, (_, done, total) => `Watched ${done} / ${total} episodes`],
  [/^전체 회차 보기 \((\d+)편\)$/, (_, n) => `All episodes (${n})`],
  [/^개별 회차 번호 누락: ([\d, ]+)$/, (_, numbers) => `Missing episode numbers: ${numbers}`],
  [/^조회수 ([\d,]+|—)$/, (_, n) => `${n} views`],
  [/^좋아요 ([\d,]+|—)$/, (_, n) => `${n} likes`],
  [/^댓글 ([\d,]+|—)$/, (_, n) => `${n} comments`],
  [/^YouTube 조회수 ([\d,]+|—)$/, (_, n) => `YouTube ${n} views`],
  [/^(YouTube )?조회 ([\d,]+)회$/, (_, youtube, n) => `${youtube || ''}${n} views`],
  [/^YouTube 대표 영상$/, () => 'YouTube featured video'],
  [/^YouTube 원본 영상 전체 통계$/, () => 'Full statistics for the original YouTube video'],
  [/^([^·]+) 기준$/, (_, date) => `As of ${date.replace('오전 ', 'AM ').replace('오후 ', 'PM ')}`],
  [/^AI ([^·]+)$/, (_, genre) => `AI ${translateText(genre, 'en')}`],
  [/^(.+) 추천$/, (source, genre) => message(genre) ? `${message(genre)} picks` : source],
  [/^([\d.]+) \/ 5 · (\d+)명$/, (_, average, count) => `${average} / 5 · ${count} ratings`],
  [/^(.+)님의 AI 드라마 공간$/, (_, name) => `${name}’s AI video library`],
  [/^내 계정 · (.+)$/, (_, name) => `My account · ${name}`],
  [/^(.+)에게 답글 작성$/, (_, name) => `Reply to ${name}`],
  [/^(.+) 작품 소개 동의·거절 \(제작자 본인 인증 필요\)$/, (_, name) => `${name}: listing consent / decline (creator verification required)`],
  [/^(.+) 바로 시청$/, (_, title) => `Watch ${title}`],
  [/^(.+) 추천 보기$/, (_, title) => `Show recommendation: ${title}`],
  [/^이어서 시청 · (.+) (\d+)화$/, (_, title, number) => `Continue watching · ${title} · Ep. ${number}`],
  [/^(.+) 시청(?: · (.+))?$/, (_, title, note) => `Watch ${title}${note ? ' · ' + (message(note) || note) : ''}`],
  [/^([^·].*) (\d+)화(?: · (.+))?$/, (_, title, number, note) => `${title} · Ep. ${number}${note ? ' · ' + (message(note) || note) : ''}`],
  [/^공유된 (\d+)회차 시청하기$/, (_, n) => `Watch shared episode ${n}`],
  [/^응답 감사합니다\. (.+) 항목을 선택했습니다\.$/, (_, label) => `Thank you. You selected: ${message(label) || label}.`],
  [/^(.+\.) 다시 재생하거나 다음 회차를 선택할 수 있습니다\.$/, (_, message) => `${translateText(message, 'en')} Retry playback or select the next episode.`],
  [/^(.+\.) 제작자 검토 설정에 따라 공개가 지연될 수 있습니다\.$/, (_, message) => `${translateText(message, 'en')} Publication may be delayed by the creator’s moderation settings.`],
  [/^유튜브 요청 실패 \((\d+)\)\. 원본 영상 또는 계정 권한을 확인해주세요\.$/, (_, code) => `YouTube request failed (${code}). Check the original video or account permissions.`],
];

export function translateText(value, language = 'ko') {
  if (language !== 'en' || typeof value !== 'string' || !value.trim()) return value;
  const text = value.trim();
  let result = message(text);
  if (result === undefined && text.startsWith('▶ ')) result = '▶ ' + translateText(text.slice(2), language);
  if (result === undefined) {
    for (const [pattern, format] of patterns) {
      const match = text.match(pattern);
      if (match) { result = format(...match); break; }
    }
  }
  // Interface metadata is composed of individually translated labels. Content
  // nodes never enter this path. Keep whitespace and separators intact.
  if (result === undefined && /\s+·|·\s+/.test(text)) result = text.split(/(\s+·\s*|\s*·\s+)/).map((part, i) => i % 2 ? part : translateText(part, language)).join('');
  if (result === undefined) return value;
  return value.slice(0, value.indexOf(text)) + result + value.slice(value.indexOf(text) + text.length);
}

export function original(node) { node.setAttribute('data-i18n-ignore', ''); return node; }
