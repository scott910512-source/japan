/* ことたび 세계관 — 캐릭터(여행 동료) · 성장 지도 도시. 학습 · 보상 규칙과는 따로 둔다.
 *
 * ★ 옛 가이드 id도 그대로 받는다 ★
 *   예전 판(헌터 테마)에서 고른 가이드가 계정 설정(settings.hunterGuide)에 'gon' · 'killua' …로 저장돼 있다.
 *   그 값을 지우거나 바꿔 적지 않고 읽을 때 새 캐릭터로 이어 준다(LEGACY_GUIDE). 새로 고르면 새 id로 저장된다.
 *   설정 열쇠 이름(hunterGuide)과 도시 id(kukuroo …)도 기록이 붙어 있어 그대로 둔다 — 보이는 이름만 바뀐다. */
import { charUrl } from './characters.js';

export const GUIDES = [
  { id: 'koto', name: '코토', animal: '여우', role: '메인 가이드', color: '#E8664B', quote: '모르는 건 하나씩 알아가면 돼. 오늘도 같이 떠나자!' },
  { id: 'mochi', name: '모찌', animal: '고양이', role: '단어 · 복습 담당', color: '#398D85', quote: '어제 헷갈린 것부터 다시 보자. 금방 익숙해질 거야.' },
  { id: 'fuku', name: '후쿠', animal: '부엉이', role: '문법 · 한자 담당', color: '#7A64B0', quote: '글자를 이루는 조각을 살펴봐. 이해하면 오래 기억할 수 있어.' },
  { id: 'kuma', name: '쿠마', animal: '곰', role: '성장 기록 담당', color: '#A26E46', quote: '작은 진전도 기록으로 남아. 지금까지 해온 걸 믿어봐.' },
  { id: 'haru', name: '하루', animal: '토끼', role: '듣기 · 회화 · 시험 담당', color: '#D9748A', quote: '조금 어려운 문제에도 도전해 볼까? 틀려도 다시 배우면 돼.' },
].map((guide) => ({ ...guide, image: charUrl(guide.id, 'happy'), portrait: charUrl(guide.id, 'base') }));

/* 예전 판의 가이드 id → 새 캐릭터 */
export const LEGACY_GUIDE = { gon: 'koto', killua: 'mochi', kurapika: 'fuku', leorio: 'kuma', hisoka: 'haru' };

/* 저장된 값(옛 id 포함)으로 가이드를 찾는다. 모르는 값이면 코토 */
export function guideOf(id) {
  const key = LEGACY_GUIDE[id] || id;
  return GUIDES.find((g) => g.id === key) || GUIDES[0];
}

/* 성장 지도 — 일본 여섯 도시. 차례는 미션 내용에 맞췄다(3 교토: 문법 · 한자, 4 오사카: 회화 · 응용).
   id는 예전 지역 id 그대로다(승급 기록 progress.regions가 이 열쇠에 붙어 있다). */
const menu = (title, id, note, view) => ({ title, id, note, view });
export const REGIONS = [
  { id: 'kukuroo', name: '후쿠오카', level: 'N5', kind: '첫 인사 · 문자', icon: '福', x: 24, y: 80, intro: '가나와 첫 단어부터. 여행의 첫 도시에서 기초를 다져요.', missions: [menu('가나·인사 익히기', 'basics', '히라가나 · 가타카나 · 숫자'), menu('첫 단어 익히기', 'words', 'N5 단어와 예문'), menu('기초 문법', 'grammar', '조사와 기본 문장')] },
  { id: 'whale', name: '히로시마', level: 'N5', kind: '기초 단어 · 문장', icon: '広', x: 71, y: 68, intro: '배운 단어를 일상 문장으로 이어보고, 소리로도 만나봐요.', missions: [menu('자주 나오는 단어', 'kiju', '기출 빈도 순으로 학습'), menu('일상 문장 말하기', 'sentences', '상황별 표현과 발음'), menu('듣고 따라 말하기', 'listen', '자동 듣기 · 섀도잉')] },
  { id: 'heavens', name: '교토', level: 'N4', kind: '문법 · 한자', icon: '京', x: 26, y: 53, intro: '조사와 동사 활용을 다지고, 한자의 구조를 눈으로 이해해요.', missions: [menu('N4 문법 복습', 'n3', '기초를 다지는 Chapter 0', { kind: 'curriculum', chapter: 'ch0' }), menu('한자 구조·유래·연상', 'kanji', '한국 한자 연결 · 읽기 · 확인 문제'), menu('동사 활용 연습', 'conjugate', 'ない형 · て형 · 시제')] },
  { id: 'exam', name: '오사카', level: 'N4', kind: '일상 회화 · 응용', icon: '大', x: 71, y: 40, intro: '현재 문법 실력을 확인하고, 실생활 대화로 응용해요.', missions: [menu('N4 문법 진단', 'n3', '15문항 · 결과에 맞춰 복습', { kind: 'test', id: 't:ch0' }), menu('배운 것으로 쭉 퀴즈', 'stream', '이미 본 자료 · 약점 우선'), menu('상황 대화 도전', 'rpg', '편의점 등 실생활 대화')] },
  { id: 'yorknew', name: '나고야', level: 'N3', kind: '독해 · 응용', icon: '名', x: 25, y: 25, intro: '문장을 읽고 직접 만들며, N3의 긴 표현에도 익숙해져요.', missions: [menu('N3 문법 과정', 'n3', '핵심 문형과 확인 문제', { kind: 'curriculum', chapter: 'ch1' }), menu('N3 독해 훈련', 'n3', '짧은 글부터 실전 지문까지', { kind: 'curriculum', chapter: 'ch5' }), menu('문장 만들기', 'compose', '조립 · 빈칸 · 쓰기 · 내 문장')] },
  { id: 'greed', name: '도쿄', level: 'N3', kind: '종합 실전', icon: '東', x: 70, y: 12, intro: '어휘·한자·문법·청해를 함께 다지고 실전 시험에 도전해요.', missions: [menu('오늘의 N3 학습', 'n3', '기존 N3 일일 학습 계획', { kind: 'today' }), menu('N3 청해 훈련', 'n3', '듣기 · 해설 · 섀도잉', { kind: 'curriculum', chapter: 'ch6' }), menu('N3 모의고사', 'n3', '영역별 실전 문제', { kind: 'exam' })] },
];
