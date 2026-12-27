/* ことたび 리브랜딩 — 다른 작품(헌터×헌터)의 이름 · 그림이 앱에 다시 들어오지 않았는가, 옛 설정 값이 새 캐릭터로 이어지는가.
 * 내부 id(hunterGuide · kukuroo · HunterTutor …)는 기록이 붙어 있어 그대로 둔다 — 여기서는 사람 눈에 보이는 것만 본다. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { GUIDES, LEGACY_GUIDE, guideOf, REGIONS } from '../../src/data/hunterTheme.js';
import { tutorOf, tutorFace, conversationTutor, questionTutor, HUNTER_SCENES } from '../../src/data/hunterTutors.js';
import { CHARACTER_IDS, MOODS, charSvg, charUrl, moodOf, LOGO_URL } from '../../src/data/characters.js';
import { hunterProfile } from '../../src/lib/hunter.js';

let pass = 0;
const check = (l, f) => { f(); pass++; console.log('✓', l); };

const walk = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

/* 사람 눈에 보이는 문구로 나오면 안 되는 이름들. 주석은 빼고 본다(옛 판 설명은 남아도 된다) */
const BANNED = ['日本語 HUNTER', 'H×H', 'HUNTER QUEST', 'HUNTER EXAM', '헌터', '곤에게', '키르아', '크라피카', '레오리오', '히소카', '네테로', '사토츠', '비스케', '넨 능력', '쿠쿠루', '기린섬', '헌터시험장', '요크신', '그리드 아일랜드', '천공투기장', 'NEN×IMPACT'];
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const shipped = [...walk('src').filter((f) => /\.(js|jsx|css)$/.test(f)), 'index.html', 'vite.config.js'];

check('화면 · 매니페스트에 옛 작품 이름이 없다', () => {
  const hits = [];
  for (const f of shipped) {
    const s = stripComments(readFileSync(f, 'utf8'));
    for (const w of BANNED) if (s.includes(w)) hits.push(`${f}: ${w}`);
  }
  assert.deepEqual(hits, []);
});
check('검사도 옛 캐릭터 이름 · id를 기대하지 않는다(화면엔 이제 안 나온다)', () => {
  const me = 'test/logic/kototabi.mjs';
  const hits = walk('test').filter((f) => /\.(js|mjs)$/.test(f) && f !== me).flatMap((f) => {
    const s = readFileSync(f, 'utf8');
    return ['키르아', '크라피카', '레오리오', '히소카', '네테로', '사토츠', '즈시', '윙의', 'data-guide="gon"', 'data-guide="killua"', 'data-guide="wing"', "=== 'gon'"].filter((w) => s.includes(w)).map((w) => `${f}: ${w}`);
  });
  assert.deepEqual(hits, []);
});
check('옛 작품의 그림 파일이 없다(캐릭터 폴더 · H×H 아이콘)', () => {
  assert.equal(existsSync('src/assets/hunter/characters'), false);
  const files = [...walk('src'), ...walk('public')].map((f) => f.toLowerCase());
  assert.deepEqual(files.filter((f) => /hxh|gon[-.]|killua|kurapika|leorio|hisoka|netero|satotsu|zushi|hanzo|menchi|buhara|canary|wing\.gif/.test(f)), []);
});
check('앱 이름은 ことたび, 아이콘은 새 파일', () => {
  const html = readFileSync('index.html', 'utf8'); const vite = readFileSync('vite.config.js', 'utf8');
  assert.ok(html.includes('<title>ことたび') && vite.includes("short_name: 'ことたび'"));
  for (const f of ['kototabi.svg', 'kototabi-32.png', 'kototabi-180.png', 'kototabi-192.png', 'kototabi-512.png', 'kototabi-maskable-512.png']) {
    assert.ok(existsSync(`public/icons/${f}`), f);
    assert.ok(html.includes(`icons/${f}`) || vite.includes(`icons/${f}`), `${f}가 어디서도 안 쓰인다`);
  }
});

check('여행 동료 다섯: 코토 · 모찌 · 후쿠 · 쿠마 · 하루', () => {
  assert.deepEqual(GUIDES.map((g) => g.name), ['코토', '모찌', '후쿠', '쿠마', '하루']);
  assert.deepEqual(GUIDES.map((g) => g.id), CHARACTER_IDS);
  for (const g of GUIDES) assert.ok(g.image.startsWith('data:image/svg+xml,') && g.portrait.startsWith('data:image/svg+xml,'));
});
check('★ 예전에 고른 가이드(gon · killua …)는 맡던 역할의 새 캐릭터로 이어진다 ★', () => {
  assert.deepEqual(Object.fromEntries(Object.keys(LEGACY_GUIDE).map((k) => [k, guideOf(k).id])), { gon: 'koto', killua: 'mochi', kurapika: 'fuku', leorio: 'kuma', hisoka: 'haru' });
  assert.equal(guideOf('mochi').id, 'mochi');
  assert.equal(guideOf(undefined).id, 'koto');
  assert.equal(guideOf('모르는값').id, 'koto');
});
check('옛 선생님 id도 새 캐릭터로(화면 · 저장된 값 어디서 와도 안 깨진다)', () => {
  const map = Object.fromEntries(['satotsu', 'wing', 'zushi', 'hanzo', 'menchi', 'buhara', 'netero', 'canary', 'koto', 'nobody'].map((k) => [k, tutorOf(k).id]));
  assert.deepEqual(map, { satotsu: 'koto', wing: 'fuku', zushi: 'mochi', hanzo: 'mochi', menchi: 'kuma', buhara: 'kuma', netero: 'haru', canary: 'haru', koto: 'koto', nobody: 'koto' });
});
check('회화 담당: 음식 이야기는 쿠마, 그 밖은 하루. 문법 · 한자 질문은 후쿠', () => {
  assert.equal(conversationTutor('ラーメンを注文します'), 'kuma');
  assert.equal(conversationTutor('駅はどこですか'), 'haru');
  assert.equal(questionTutor('이 한자 유래가 뭐야'), 'fuku');
  assert.equal(questionTutor('は와 が 차이'), 'fuku');
});
check('장면 이름도 바뀌었다', () => {
  assert.deepEqual(Object.values(HUNTER_SCENES).map((s) => s.name), ['여행 준비', '원리 노트', '거리 회화', '지식 카드', '관문 시험']);
});

check('표정 7가지 × 5명 = 35장이 모두 다르다', () => {
  const all = new Set(CHARACTER_IDS.flatMap((id) => MOODS.map((m) => charSvg(id, m))));
  assert.equal(all.size, 35);
});
check('말풍선 기분은 표정으로 바꿔 부른다', () => {
  assert.equal(moodOf('celebrate'), 'happy'); assert.equal(moodOf('encourage'), 'cheer'); assert.equal(moodOf('explain'), 'base'); assert.equal(moodOf('???'), 'base');
  assert.equal(tutorFace('wing', 'celebrate'), charUrl('fuku', 'happy'));
});
check('그림은 바깥 주소를 안 부른다(오프라인 · CSP)', () => {
  for (const id of CHARACTER_IDS) for (const m of MOODS) assert.ok(!/https?:|href=/.test(charSvg(id, m).replace('http://www.w3.org/2000/svg', '')));
  assert.ok(LOGO_URL.startsWith('data:image/svg+xml,'));
});

check('도시 여섯 — 후쿠오카 · 히로시마 · 교토 · 오사카 · 나고야 · 도쿄, id는 예전 그대로', () => {
  assert.deepEqual(REGIONS.map((r) => r.name), ['후쿠오카', '히로시마', '교토', '오사카', '나고야', '도쿄']);
  assert.deepEqual(REGIONS.map((r) => r.id), ['kukuroo', 'whale', 'heavens', 'exam', 'yorknew', 'greed']);
  assert.deepEqual(REGIONS.map((r) => r.level), ['N5', 'N5', 'N4', 'N4', 'N3', 'N3']);
});
check('등급 이름은 여행자', () => {
  const lv = (n) => { const review = Object.fromEntries(Array.from({ length: n }, (_, i) => [`w${i}`, { lastSeen: '2026-11-01', level: 1, rounds: 1 }])); return hunterProfile({ review }).rank; };
  assert.equal(hunterProfile().rank, '여행 준비생');
  assert.equal(lv(40), '초보 여행자');
});

console.log(`\n통과 ${pass} / 실패 0`);
process.exit(0);
