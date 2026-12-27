import { GUIDES, LEGACY_GUIDE } from './hunterTheme.js';
import { charUrl, moodOf } from './characters.js';

/* 말풍선 선생님 — 여행 동료 다섯 명이 역할에 따라 선생님을 겸한다.
 * 대사는 모두 이 앱이 쓴 문구다. 화면은 guide id(아래 표)와 기분(mood)만 넘긴다.
 *
 * 예전 판의 선생님 id(wing · satotsu …)도 받는다 — 맡던 역할의 캐릭터로 이어 준다. */
const BY_ID = Object.fromEntries(GUIDES.map((g) => [g.id, g]));
const LEGACY_TUTOR = {
  ...LEGACY_GUIDE,
  satotsu: 'koto',   // 수련 안내 → 메인 가이드
  wing: 'fuku',      // 기초 원리 → 문법 · 한자
  zushi: 'mochi',    // 함께 배우는 동료 → 단어 · 복습
  hanzo: 'mochi',    // 집중 퀴즈 → 단어 · 복습
  menchi: 'kuma',    // 식당 회화 → 쿠마(먹는 걸 좋아한다)
  buhara: 'kuma',
  netero: 'haru',    // 시험 → 하루
  canary: 'haru',    // 정중한 표현 → 회화
};
export const tutorOf = (id) => BY_ID[LEGACY_TUTOR[id] || id] || BY_ID.koto;
export const TUTORS = new Proxy(BY_ID, { get: (t, id) => (typeof id === 'string' ? tutorOf(id) : undefined) });

/* 표정이 들어간 얼굴 */
export const tutorFace = (id, mood) => charUrl(tutorOf(id).id, moodOf(mood));

/* 말풍선 위 작은 장면 이름 — 도시 이름은 안 쓴다(화면마다 도시가 달라지면 헷갈린다) */
export const HUNTER_SCENES = {
  island: { name: '여행 준비', label: '함께 떠나는 학습' },
  arena: { name: '원리 노트', label: '원리를 익히는 학습' },
  city: { name: '거리 회화', label: '실생활 표현 연구' },
  cards: { name: '지식 카드', label: '한 장씩 쌓는 지식' },
  exam: { name: '관문 시험', label: '배운 것을 확인하는 도전' },
};

// 가르치는 글 · 낸 답에만 쓴다. 아직 안 푼 문제에는 쓰지 않는다.
export function conversationTutor(text = '') {
  if (/食|飲|料理|注文|メニュー|レストラン|ラーメン|弁当|ご飯|お箸|식당|음식|주문|먹|마시/.test(text)) return 'kuma';
  return 'haru';
}

export function questionTutor(text = '') {
  if (/한자|유래|부수|구조|漢字/.test(text)) return 'fuku';
  if (/문법|조사|활용|に와|で와|は와|が와/.test(text)) return 'fuku';
  return conversationTutor(text);
}
