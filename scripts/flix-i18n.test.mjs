import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveLanguage, translateText} from '../public/flix/i18n-core.js';
import {GENRE_CHOICES} from '../public/flix/classification.js';

test('language resolution only accepts supported values and keeps Korean as the default', () => {
  assert.equal(resolveLanguage(null, null), 'ko');
  assert.equal(resolveLanguage('en', 'ko'), 'en');
  assert.equal(resolveLanguage('ko', 'en'), 'ko');
  assert.equal(resolveLanguage('invalid', 'en'), 'en');
  assert.equal(resolveLanguage('EN', '<script>'), 'ko');
});

test('interface translations retain whitespace, unknown text, and Korean source messages', () => {
  assert.equal(translateText('  홈\n', 'en'), '  Home\n');
  assert.equal(translateText('처음 보는 문구', 'en'), '처음 보는 문구');
  assert.equal(translateText('사용자·직접작성', 'en'), '사용자·직접작성');
  assert.equal(translateText('홈', 'ko'), '홈');
  assert.equal(translateText('', 'en'), '');
  assert.equal(translateText('constructor', 'en'), 'constructor');
  assert.equal(translateText('__proto__', 'en'), '__proto__');
  assert.equal(translateText(' · 드라마 · 1시간 20분 · ', 'en'), ' · Drama · 1 hr 20 min · ');
});

test('dynamic episode, rating and account messages translate labels without translating captured names', () => {
  assert.equal(translateText('1화 · 전체 회차 보기 (8편)', 'en'), 'Ep. 1 · All episodes (8)');
  assert.equal(translateText(' · 1화 ', 'en'), ' · Ep. 1 ');
  assert.equal(translateText('▶ 바로 시청', 'en'), '▶ Watch now');
  assert.equal(translateText('내 계정 · 홈', 'en'), 'My account · 홈');
  assert.equal(translateText('홈에게 답글 작성', 'en'), 'Reply to 홈');
  assert.equal(translateText('홈 바로 시청', 'en'), 'Watch 홈');
  assert.equal(translateText('홈 시청 · 신규 회차', 'en'), 'Watch 홈 · New episodes');
  assert.equal(translateText('4.5 / 5 · 12명', 'en'), '4.5 / 5 · 12 ratings');
  assert.equal(translateText('시청 완료 2 / 8회', 'en'), 'Watched 2 / 8 episodes');
  assert.equal(translateText('YouTube 대표 영상 · 조회수·좋아요 확인 중', 'en'), 'YouTube featured video · Statistics pending');
  assert.equal(translateText('조회수 1,234 · 좋아요 56 · 댓글 7', 'en'), '1,234 views · 56 likes · 7 comments');
  assert.equal(translateText('YouTube 원본 영상 전체 통계 · 2026. 12. 15. 오후 1:00:00 기준', 'en'), 'Full statistics for the original YouTube video · As of 2026. 12. 15. PM 1:00:00');
  assert.equal(translateText('2026년 12월', 'en'), 'December 2026');
});

test('every built-in genre has an English display label, with source keys unchanged', () => {
  for (const genre of GENRE_CHOICES) {
    assert.equal(translateText(genre, 'ko'), genre);
    assert.notEqual(translateText(genre, 'en'), genre, genre);
    assert.doesNotMatch(translateText(genre, 'en'), /[가-힣]/);
  }
});
