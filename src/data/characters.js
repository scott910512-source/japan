/* ことたび 캐릭터 — 이 앱에서 직접 그린 그림이다(코드로 그리는 SVG).
 *
 * ★ 왜 그림 파일이 아니라 코드인가 ★
 *   표정이 일곱 가지라 다섯 명이면 35장이다. 얼굴은 같고 눈 · 입 · 작은 표시만 바뀌니
 *   부분을 코드로 조립하면 한 벌로 끝난다. 오프라인에서도 그대로 보이고(data: 주소), 용량도 작다.
 *   나중에 일러스트를 받으면 charUrl만 그 파일을 돌려주게 바꾸면 된다 — 부르는 쪽은 그대로다.
 *
 * 표정(mood):
 *   base 기본 · happy 기쁨 · think 고민 · cheer 응원 · correct 정답 · wrong 오답 · sleepy 졸림
 * 말풍선이 쓰는 기분(celebrate · encourage · explain)은 moodOf로 바꿔 부른다. */

export const MOODS = ['base', 'happy', 'think', 'cheer', 'correct', 'wrong', 'sleepy'];
const MOOD_ALIAS = { celebrate: 'happy', encourage: 'cheer', explain: 'base' };
export const moodOf = (m) => (MOODS.includes(m) ? m : MOOD_ALIAS[m] || 'base');

const INK = '#2B3640';

/* ── 눈 ── */
function eyes(mood, [lx, rx], y, size = 1) {
  const r = 3.4 * size;
  const dot = (x, big = 1, dx = 0, dy = 0) => `<ellipse cx="${x + dx}" cy="${y + dy}" rx="${r * big}" ry="${r * 1.2 * big}" fill="${INK}"/><circle cx="${x + dx + r * 0.35}" cy="${y + dy - r * 0.45}" r="${r * 0.38 * big}" fill="#fff"/>`;
  const arc = (x) => `<path d="M${x - 4.5 * size} ${y + 1.5} Q${x} ${y - 4.5 * size} ${x + 4.5 * size} ${y + 1.5}" stroke="${INK}" stroke-width="${2.6 * size}" fill="none" stroke-linecap="round"/>`;
  const line = (x) => `<path d="M${x - 4.5 * size} ${y} Q${x} ${y + 2.6 * size} ${x + 4.5 * size} ${y}" stroke="${INK}" stroke-width="${2.4 * size}" fill="none" stroke-linecap="round"/>`;
  switch (mood) {
    case 'happy':
    case 'correct':
      return arc(lx) + arc(rx);
    case 'sleepy':
      return line(lx) + line(rx);
    case 'cheer':
      return dot(lx, 1.15) + dot(rx, 1.15);
    case 'think':
      return dot(lx, 1, 1.2, -1.2) + dot(rx, 1, 1.2, -1.2)
        + `<path d="M${rx - 5} ${y - 9} Q${rx} ${y - 12.5} ${rx + 5} ${y - 9.5}" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    case 'wrong':
      return dot(lx, 0.85) + dot(rx, 0.85)
        + `<path d="M${lx - 5} ${y - 7} L${lx + 4} ${y - 9.5}" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`
        + `<path d="M${rx + 5} ${y - 7} L${rx - 4} ${y - 9.5}" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`;
    default:
      return dot(lx) + dot(rx);
  }
}

/* ── 입 ── */
function mouth(mood, x, y) {
  switch (mood) {
    case 'happy':
    case 'cheer':
    case 'correct':
      return `<path d="M${x - 6} ${y - 1} Q${x} ${y + 9} ${x + 6} ${y - 1} Z" fill="#8C3B3B"/><path d="M${x - 3} ${y + 3.2} Q${x} ${y + 1.5} ${x + 3} ${y + 3.2} Q${x} ${y + 6.5} ${x - 3} ${y + 3.2} Z" fill="#EE8A86"/>`;
    case 'think':
      return `<path d="M${x - 2} ${y + 1.5} L${x + 4} ${y}" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`;
    case 'wrong':
      return `<path d="M${x - 6} ${y + 2} q3 -3 6 0 q3 3 6 0" stroke="${INK}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    case 'sleepy':
      return `<ellipse cx="${x}" cy="${y + 1.5}" rx="2.4" ry="2.8" fill="#8C3B3B"/>`;
    default:
      return `<path d="M${x - 4.5} ${y} Q${x - 2.2} ${y + 3} ${x} ${y} Q${x + 2.2} ${y + 3} ${x + 4.5} ${y}" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  }
}

/* ── 표정 옆 작은 표시 ── */
function marks(mood) {
  const star = (x, y, s, c) => `<path d="M${x} ${y - s} L${x + s * 0.3} ${y - s * 0.3} L${x + s} ${y} L${x + s * 0.3} ${y + s * 0.3} L${x} ${y + s} L${x - s * 0.3} ${y + s * 0.3} L${x - s} ${y} L${x - s * 0.3} ${y - s * 0.3} Z" fill="${c}"/>`;
  switch (mood) {
    case 'correct': return star(100, 22, 8, '#F4BE58') + star(110, 40, 4, '#F4BE58');
    case 'cheer': return star(104, 26, 6, '#E8664B') + star(16, 34, 4, '#F4BE58');
    case 'happy': return star(104, 24, 5, '#F4BE58');
    case 'wrong': return '<path d="M101 26 Q96 36 101 39 Q106 36 101 26 Z" fill="#7CC4E8"/>';
    case 'think': return `<text x="98" y="30" font-size="18" font-weight="800" fill="${INK}" font-family="sans-serif">?</text>`;
    case 'sleepy': return `<text x="92" y="28" font-size="13" font-weight="800" fill="#6B7B85" font-family="sans-serif">z</text><text x="102" y="18" font-size="10" font-weight="800" fill="#6B7B85" font-family="sans-serif">z</text>`;
    default: return '';
  }
}

const cheeks = (lx, rx, y, c = '#F29C93') => `<ellipse cx="${lx}" cy="${y}" rx="5.5" ry="3.4" fill="${c}" opacity=".55"/><ellipse cx="${rx}" cy="${y}" rx="5.5" ry="3.4" fill="${c}" opacity=".55"/>`;

/* ── 동물 얼굴 ── 각자 배경 원 · 얼굴 · 눈 자리 · 입 자리를 정한다 */
const FACES = {
  /* 여우 — 코토. 주홍 얼굴, 끝이 짙은 귀, 흰 주둥이 */
  koto: (m) => `
    <circle cx="60" cy="60" r="60" fill="#FCE6D8"/>
    <path d="M24 58 L30 16 L56 42 Z" fill="#E8664B"/><path d="M30 24 L33 16 L40 26 Z" fill="#5A3326"/><path d="M31 49 L34 27 L48 41 Z" fill="#FFE9D6"/>
    <path d="M96 58 L90 16 L64 42 Z" fill="#E8664B"/><path d="M90 24 L87 16 L80 26 Z" fill="#5A3326"/><path d="M89 49 L86 27 L72 41 Z" fill="#FFE9D6"/>
    <path d="M60 34 C86 34 100 50 100 68 C100 90 82 104 60 104 C38 104 20 90 20 68 C20 50 34 34 60 34 Z" fill="#EE7A45"/>
    <path d="M24 74 C34 70 46 74 60 86 C74 74 86 70 96 74 C94 94 78 104 60 104 C42 104 26 94 24 74 Z" fill="#FFF6EC"/>
    ${cheeks(34, 86, 80)}
    ${eyes(m, [45, 75], 66)}
    <ellipse cx="60" cy="81" rx="4" ry="3" fill="${INK}"/>
    ${mouth(m, 60, 88)}`,
  /* 고양이 — 모찌. 하얀 떡 같은 얼굴, 한쪽 귀에 회색 무늬, 수염 */
  mochi: (m) => `
    <circle cx="60" cy="60" r="60" fill="#DDF0EC"/>
    <path d="M24 56 Q24 22 30 20 Q38 22 54 38 Z" fill="#FFFBF4" stroke="#D9CFC2" stroke-width="2"/><path d="M30 46 Q30 30 33 28 Q38 30 46 39 Z" fill="#F6B8B3"/>
    <path d="M96 56 Q96 22 90 20 Q82 22 66 38 Z" fill="#B7AA9C" stroke="#A39586" stroke-width="2"/><path d="M90 46 Q90 30 87 28 Q82 30 74 39 Z" fill="#F6B8B3"/>
    <ellipse cx="60" cy="70" rx="40" ry="34" fill="#FFFBF4" stroke="#D9CFC2" stroke-width="2"/>
    <path d="M72 40 C80 38 90 44 92 52 C84 50 76 48 72 40 Z" fill="#C9BCAD"/>
    ${cheeks(36, 84, 80)}
    ${eyes(m, [45, 75], 68)}
    <path d="M57 78 L63 78 L60 81.5 Z" fill="#E98A8A"/>
    <path d="M18 76 L36 78 M18 84 L36 82 M102 76 L84 78 M102 84 L84 82" stroke="#B9AC9E" stroke-width="1.6" stroke-linecap="round"/>
    ${mouth(m, 60, 85)}`,
  /* 부엉이 — 후쿠. 갈색 몸, 밝은 얼굴 판, 동그란 안경, 귀깃 */
  fuku: (m) => `
    <circle cx="60" cy="60" r="60" fill="#E9E4F4"/>
    <path d="M26 40 L30 18 L46 34 Z" fill="#8A5B3C"/><path d="M94 40 L90 18 L74 34 Z" fill="#8A5B3C"/>
    <ellipse cx="60" cy="68" rx="40" ry="38" fill="#9C6B47"/>
    <path d="M60 50 C50 38 26 40 24 62 C24 82 40 90 60 84 C80 90 96 82 96 62 C94 40 70 38 60 50 Z" fill="#F1DFC4"/>
    <circle cx="44" cy="64" r="12" fill="#fff" stroke="${INK}" stroke-width="2.4"/><circle cx="76" cy="64" r="12" fill="#fff" stroke="${INK}" stroke-width="2.4"/>
    <path d="M56 63 Q60 60 64 63" stroke="${INK}" stroke-width="2.4" fill="none"/>
    ${eyes(m, [44, 76], 64, 1.05)}
    <path d="M55 74 L65 74 L60 82 Z" fill="#F0A33C"/>
    <path d="M44 96 q4 -4 8 0 q4 -4 8 0 q4 -4 8 0 q4 -4 8 0" stroke="#7A4E31" stroke-width="2" fill="none" stroke-linecap="round"/>
    ${m === 'base' || m === 'think' ? '' : mouth(m, 60, 86)}`,
  /* 곰 — 쿠마. 둥근 귀, 밝은 주둥이, 큰 코 */
  kuma: (m) => `
    <circle cx="60" cy="60" r="60" fill="#FBEFD3"/>
    <circle cx="30" cy="34" r="14" fill="#A26E46"/><circle cx="30" cy="34" r="7.5" fill="#E2B98E"/>
    <circle cx="90" cy="34" r="14" fill="#A26E46"/><circle cx="90" cy="34" r="7.5" fill="#E2B98E"/>
    <ellipse cx="60" cy="68" rx="40" ry="36" fill="#AE7A50"/>
    <ellipse cx="60" cy="84" rx="19" ry="15" fill="#EBCFAD"/>
    ${cheeks(32, 88, 78)}
    ${eyes(m, [43, 77], 64)}
    <ellipse cx="60" cy="78" rx="6.5" ry="4.8" fill="${INK}"/><ellipse cx="58" cy="76.5" rx="2" ry="1.2" fill="#fff" opacity=".6"/>
    ${mouth(m, 60, 88)}`,
  /* 토끼 — 하루. 긴 귀, 머스터드 머리띠(활발한 성격) */
  haru: (m) => `
    <circle cx="60" cy="60" r="60" fill="#FDE3E3"/>
    <ellipse cx="44" cy="24" rx="10" ry="24" fill="#FFFDFB" stroke="#E5D5D2" stroke-width="2" transform="rotate(-10 44 24)"/><ellipse cx="44" cy="26" rx="5" ry="17" fill="#F7B9BC" transform="rotate(-10 44 26)"/>
    <ellipse cx="76" cy="24" rx="10" ry="24" fill="#FFFDFB" stroke="#E5D5D2" stroke-width="2" transform="rotate(12 76 24)"/><ellipse cx="76" cy="26" rx="5" ry="17" fill="#F7B9BC" transform="rotate(12 76 26)"/>
    <ellipse cx="60" cy="74" rx="38" ry="32" fill="#FFFDFB" stroke="#E5D5D2" stroke-width="2"/>
    <path d="M24 60 Q60 40 96 60 L95 67 Q60 48 25 67 Z" fill="#F4BE58"/>
    ${cheeks(36, 84, 84)}
    ${eyes(m, [46, 74], 72)}
    <path d="M56.5 81 Q60 79 63.5 81 Q60 85 56.5 81 Z" fill="#E98A8A"/>
    ${mouth(m, 60, 88)}`,
};

export const CHARACTER_IDS = Object.keys(FACES);

export function charSvg(id, mood = 'base') {
  const face = FACES[id] || FACES.koto;
  const m = moodOf(mood);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${face(m)}${marks(m)}</svg>`.replace(/\s{2,}/g, ' ');
}

const cache = new Map();
export function charUrl(id, mood = 'base') {
  const key = `${id}:${moodOf(mood)}`;
  if (!cache.has(key)) cache.set(key, `data:image/svg+xml,${encodeURIComponent(charSvg(id, mood))}`);
  return cache.get(key);
}

/* 앱 로고 — 코토 얼굴을 단순하게(배경 없이). 아이콘 · 상단 바 · 로그인 화면이 같이 쓴다 */
export function logoSvg({ bg = null } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${bg ? `<rect width="120" height="120" fill="${bg}"/>` : ''}
    <path d="M18 60 L26 12 L56 40 Z" fill="#E8664B"/><path d="M26 22 L29 12 L38 24 Z" fill="#5A3326"/>
    <path d="M102 60 L94 12 L64 40 Z" fill="#E8664B"/><path d="M94 22 L91 12 L82 24 Z" fill="#5A3326"/>
    <path d="M60 32 C90 32 106 50 106 70 C106 94 86 110 60 110 C34 110 14 94 14 70 C14 50 30 32 60 32 Z" fill="#EE7A45"/>
    <path d="M18 76 C30 72 44 76 60 90 C76 76 90 72 102 76 C100 98 82 110 60 110 C38 110 20 98 18 76 Z" fill="#FFF6EC"/>
    <path d="M38 68 Q44 62 50 68" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M70 68 Q76 62 82 68" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/>
    <ellipse cx="60" cy="86" rx="5" ry="3.6" fill="${INK}"/></svg>`.replace(/\s{2,}/g, ' ');
}
export const LOGO_URL = `data:image/svg+xml,${encodeURIComponent(logoSvg())}`;
