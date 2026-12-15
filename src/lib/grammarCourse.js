/* ★ 문법 강의 ★ (2026-12-06) — 기초(N5)부터 N3까지 한 줄의 커리큘럼
 *
 *   기초 (N5)        「외운 단어로 문법 활용」의 24개 문법을 강의로 — 설명은 data/grammarUse.js · 문법 카드(gp-*),
 *                    문제는 그 문법의 문장 틀로 만든다(lib/grammarUse.js, 사전 전체에서 · 고정 씨앗이라 늘 같은 문제)
 *   N4 핵심 압축 복습  N3 코스 ch0 15개
 *   N3 기본 문장      ch1 8개
 *   N3 필수 문법      ch2 100개 — 뜻 묶음(이유 · 목적 · 변화 …) 16개로 쪼개서
 *
 * 강의 하나 = 설명 → 예문 → 비교 → 회화 → 문제 → 정리(screens/n3/GrammarLesson.jsx를 그대로 쓴다).
 * 기록은 N3 코스와 같은 곳 — 회독 저장소의 강의 id(g:…) 칸과 progress.n3(완료 · 문제별 정답률 · 오답 노트).
 * 그래서 N3 코스에서 들은 강의는 여기서도 들은 것이고, 반대도 같다.
 *
 * ★ 진단으로 건너뛰기 ★ 「문법 활용」 초기 진단에서 맞힌 기초 · N3 진단(applyDiagnosis)으로 건너뛴 N4 핵심은
 * 「확인됨」으로 두고 강의 차례에서 뺀다. 문법 지도에는 옅은 색으로 남는다.
 *
 * 이 파일은 코스 자료를 다 불러온다 — 홈(메인 묶음)에서는 바로 부르지 말고 hooks/useLecture.js로 늦게 부른다. */
import { GRAMMAR_LESSONS, GRAMMAR_GROUPS, GRAMMAR_QUESTIONS } from '../data/n3/grammar.js';
import { GRAMMAR_USE } from '../data/grammarUse.js';
import { GRAMMAR_POINTS_N5 } from '../data/grammar-points-n5.js';
import { GRAMMAR_POINTS } from '../data/grammar-points.js';
import { ALL_WORDS } from '../data/allWords.js';
import { makeCtx, makeQuestions, statusOf } from './grammarUse.js';
import { BOX, isMastered, todayKey } from './review.js';
import { ALL_ADVERB_ITEMS } from './adverb.js';

export const LECTURE_PREFIX = 'g:b-';
export const basicId = (gid) => `${LECTURE_PREFIX}${gid}`;
const gidOfBasic = (id) => (String(id).startsWith(LECTURE_PREFIX) ? String(id).slice(LECTURE_PREFIX.length) : null);
export const isBasicLecture = (id) => Boolean(gidOfBasic(id));

/* ── 기초 강의 — 문법 활용 자료 + 문법 카드로 같은 모양을 만든다 ── */
const GP = new Map([...GRAMMAR_POINTS_N5, ...GRAMMAR_POINTS].map((g) => [g.id, g]));
const stripLead = (s) => String(s || '').replace(/^접속\s*:\s*/, '').trim();
function buildBasic(g) {
  const cards = (g.gp || []).map((id) => GP.get(id)).filter(Boolean);
  const struct = cards.map((c) => c.note).find((n) => /^접속/.test(n || ''));
  const examples = [];
  const seen = new Set();
  const add = (jp, kana, ko) => { if (!jp || seen.has(jp) || examples.length >= 3) return; seen.add(jp); examples.push({ jp, kana: kana || jp, ko: ko || '' }); };
  for (const c of cards) add(c.example, c.exampleKana, c.exampleKo);
  if (g.ex) add(g.ex.jp, g.ex.kana, g.ex.ko);
  return {
    id: basicId(g.id), ch: 'basic', group: 'basic', title: g.title, short: g.short, gid: g.id, cat: 'grammar', tags: ['기초'],
    meaning: [g.title, ...cards.map((c) => c.mean)].filter((v, i, a) => v && a.indexOf(v) === i).join(' — '),
    structure: struct ? stripLead(struct.split('.')[0]) : `${g.short}${g.ex?.jp ? ` — 예) ${g.ex.jp}` : ''}`,
    why: g.rule,
    compare: g.tip ? [{ a: g.short, b: '', note: g.tip }] : [],
    examples,
    dialog: [],
    quiz: [],   // lectureQuestions가 만든다(문장 틀이라 사전을 다 봐야 해서 처음 열 때 한 번)
  };
}
const BASICS = GRAMMAR_USE.map(buildBasic);

/* ── 커리큘럼 ── */
export const SECTIONS = [
  { id: 'basic', title: '기초 (N5)', sub: '명사문 · 조사 · ます형 · 형용사 · て형 첫걸음', ids: BASICS.map((l) => l.id) },
  { id: 'ch0', title: 'N4 핵심 압축 복습', sub: 'N3에 꼭 필요한 조사 · 활용', ids: GRAMMAR_LESSONS.filter((l) => l.ch === 'ch0').map((l) => l.id) },
  { id: 'ch1', title: 'N3 기본 문장 만들기', sub: '수식 · 명사화 · 수수 · 수동 · 사역 · 경어', ids: GRAMMAR_LESSONS.filter((l) => l.ch === 'ch1').map((l) => l.id) },
  ...GRAMMAR_GROUPS.map((g) => ({ id: `n3:${g.id}`, title: `N3 · ${g.title}`, sub: g.sub, ids: GRAMMAR_LESSONS.filter((l) => l.ch === 'ch2' && l.group === g.id).map((l) => l.id) })),
].filter((s) => s.ids.length);
export const COURSE = SECTIONS.flatMap((s) => s.ids);
const SECTION_OF = new Map(SECTIONS.flatMap((s) => s.ids.map((id) => [id, s])));
const LESSON = new Map([...BASICS, ...GRAMMAR_LESSONS].map((l) => [l.id, l]));
export const lectureById = (id) => LESSON.get(id) || null;
export const sectionOf = (id) => SECTION_OF.get(id) || null;

/* ── 문제 ── 기초는 문장 틀로(사전 전체 · 고정 씨앗), 나머지는 N3 자료 그대로 */
const BASIC_QUIZ = new Map();
let allKnown = null;
const BASIC_SIZE = 4;
function basicQuiz(gid) {
  if (BASIC_QUIZ.has(gid)) return BASIC_QUIZ.get(gid);
  if (!allKnown) {
    allKnown = {};
    for (const w of ALL_WORDS) if (!w.grammar) allKnown[w.id] = { lastSeen: '2026-01-01', level: 2, box: BOX.KNOWN, fx: { mean: { lv: 2 } } };
  }
  const ctx = makeCtx({ words: ALL_WORDS, review: allKnown, today: '2026-01-01', seed: `lecture|${gid}`, prepMax: 0 });
  const raw = makeQuestions(gid, ctx, BASIC_SIZE * 2, ['choice', 'choice', 'pick', 'choice']).filter((q) => q.options?.length >= 2);
  const ref = basicId(gid);
  const out = raw.slice(0, BASIC_SIZE).map((q, i) => ({
    id: `q:b-${gid}-${i}`, ref, refTitle: LESSON.get(ref)?.title, kind: 'grammar', cat: 'grammar', d: 1,
    q: q.kind === 'pick' ? `「${q.ko}」를 일본어로 하면?` : q.text,
    ko: q.kind === 'pick' ? '' : q.ko,
    options: q.options, answer: q.answer, why: q.why || {}, expl: q.expl || '',
  }));
  BASIC_QUIZ.set(gid, out);
  return out;
}
const N3Q = new Map();
for (const q of GRAMMAR_QUESTIONS) { const list = N3Q.get(q.ref) || []; list.push(q); N3Q.set(q.ref, list); }
export function lectureQuestions(id) {
  const gid = gidOfBasic(id);
  return gid ? basicQuiz(gid) : (N3Q.get(id) || []);
}

/* ── 상태 ── 문법 지도 · 목록 · 다음 강의가 같은 셈을 쓴다
 *   fresh 아직 · skip 진단으로 확인됨 · learning 들었는데 아직 맞힌 날이 없음 · review1/2 날짜를 두고 맞힘 · master 익숙함
 *   weak  들었는데 마지막 판정이 몰라요 · 애매해요이거나, 오답 노트에 남은 문제가 있다(덧칠) */
/* ★ 「들었다」는 강의를 끝까지 마친 것뿐이다 ★ (2026-12-12) 전에는 회독 기록이 있기만 해도 들은 것으로 쳤다 — N3 코스의 시험 ·
   복습 · 모의고사 문제를 풀면 그 강의 칸에 판정이 적히기 때문에, 강의는 한 번도 안 듣고 문제로만 만난 문법이 「들음」이 되어
   복습 문제로 바로 나왔다(문법을 모르는데 문제부터). 이제 progress.n3.lessons의 완료만 「들음」. 문제로만 만난 것은 tested —
   틀렸으면 약점으로 칠하고 다음 강의 차례에서 앞으로 당긴다(nextLecture). */
export function lectureStatus(id, { review = {}, n3 = null, gu = null, today = todayKey() } = {}) {
  const st = review?.[id] || null;
  const gid = gidOfBasic(id);
  const done = Boolean(n3?.lessons?.[id]?.done);
  const tested = !done && Boolean(st?.lastSeen);
  const guSt = gid ? statusOf(gu, gid, today) : null;
  const skipped = !done && (Boolean(n3?.skip?.[id]) || Boolean(gid && (gu?.place?.res?.[gid] === 1 || (guSt?.level || 0) >= 1)));
  const wrongLeft = Object.values(n3?.wrong || {}).some((w) => w?.ref === id);
  const weak = Boolean(st?.lastSeen && st.box > BOX.NEW && st.box < BOX.KNOWN) || wrongLeft || Boolean(guSt?.weak);
  let state = 'fresh';
  if (skipped) state = 'skip';
  else if (done) {
    const lv = st?.level || 0;
    state = st && isMastered(st) ? 'master' : lv >= 2 ? 'review2' : lv >= 1 ? 'review1' : 'learning';
  }
  return { id, state, done, tested, skipped, weak, ready: done || skipped, due: Boolean(done && st?.due && st.due <= today), dueOn: st?.due || null };
}

/* 다음에 들을 강의 — ① 강의는 안 들었는데 문제로 틀린 문법(모르는 게 확인된 것)을 커리큘럼 차례로 먼저
   ② 그다음 커리큘럼 차례에서 아직 안 듣고 진단으로 건너뛰지도 않은 첫 강의 */
export function nextLecture(ctx) {
  const all = COURSE.map((id) => lectureStatus(id, ctx));
  return (all.find((s) => !s.done && s.weak) || all.find((s) => !s.done && !s.skipped))?.id || null;
}
/* 아직 안 들은 강의 중 틀린 것 — 문제 풀이 화면이 「강의 먼저」로 내민다 */
export function unheardWeak(ctx, ids = COURSE) {
  return ids.filter((id) => { const s = lectureStatus(id, ctx); return !s.done && s.weak; });
}

/* 오늘 다시 볼 강의 — 들은 강의 중 복습일이 됐거나 약한 것. 문법마다 두 문제(오답 노트에 남은 문제 먼저), 많아야 REVIEW_MAX */
export const REVIEW_LECTURES = 3;
export const REVIEW_PER = 2;
export function dueLectures(ctx) {
  return COURSE.map((id) => lectureStatus(id, ctx)).filter((s) => s.done && (s.due || s.weak))
    .sort((a, b) => Number(b.weak) - Number(a.weak) || String(a.dueOn || '').localeCompare(String(b.dueOn || '')))
    .map((s) => s.id);
}
export function reviewQuestions(ids, { n3 = null, rnd = Math.random, per = REVIEW_PER, max = REVIEW_LECTURES } = {}) {
  const out = [];
  for (const id of ids.slice(0, max)) {
    const qs = lectureQuestions(id);
    const wrong = qs.filter((q) => n3?.wrong?.[q.id]);
    const rest = qs.filter((q) => !n3?.wrong?.[q.id]).map((q) => [rnd(), q]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    out.push(...[...wrong, ...rest].slice(0, per));
  }
  return out;
}

/* ★ 맞힌 문법도 가끔 ★ (2026-12-15) 복습일이 안 됐고 약하지도 않은 들은 문법은 복습 문제에 안 나와서, 한 번 맞히면
   복습일까지 다시 볼 일이 없었다. 매일 하나 — 그중 가장 오래전에 본 것을 한 문제로 끼워 확인한다.
   맞히면 그대로(복습일이 뒤로), 틀리면 약점이 되어 다음부터 복습 문제로 돌아온다. */
export function checkLecture(ctx, exclude = []) {
  const skip = new Set(exclude);
  const rows = COURSE.map((id, i) => ({ s: lectureStatus(id, ctx), i }))
    .filter(({ s }) => s.done && !s.due && !s.weak && !skip.has(s.id))
    .sort((a, b) => String(ctx?.review?.[a.s.id]?.lastSeen || '').localeCompare(String(ctx?.review?.[b.s.id]?.lastSeen || '')) || a.i - b.i);
  return rows[0]?.s.id || null;
}

/* ★ 틀린 문법은 바로 한 번 더 ★ 틀린 문제마다 같은 문법의 다른 문제로(이번 판에 안 나온 것 먼저 · 없으면 같은 문제).
   활용은 같고 문제는 바뀐다 — 답을 외워서 맞히지 않게. */
/* 같은 문법의 다른 문제 — 강의 문제는 그 강의의 문제, 부사는 같은 부사가 답인 문제 */
function siblingsOf(q) {
  if (q.ref) return lectureQuestions(q.ref);
  if (q.adverb) return ADVERB_QS.filter((x) => x.adverb === q.adverb);
  return [q];
}
export function retryQuestions(results, { used = [], rnd = Math.random } = {}) {
  const seen = new Set(used);
  const out = [];
  for (const { q, ok } of results || []) {
    if (ok || !q || (!q.ref && !q.adverb)) continue;
    const fresh = siblingsOf(q).filter((x) => !seen.has(x.id)).map((x) => [rnd(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    const pick = fresh[0] || q;
    seen.add(pick.id);
    out.push(pick);
  }
  return out;
}
export const RETRY_ROUNDS = 2;

/* 판정 — 맞힌 비율로(N3 코스와 같은 셈) */
export function verdictOf(right, total) {
  if (total <= 0) return null;
  if (right >= total) return 'known';
  if (right * 2 >= total) return 'vague';
  return 'unknown';
}

/* ── 문법 지도 ── 묶음마다 칸, 칸 색은 상태(단어 지도와 같은 단계 색) */
export const LECTURE_STATES = [
  { id: 'fresh', label: '아직' },
  { id: 'skip', label: '진단으로 확인' },
  { id: 'learning', label: '들음' },
  { id: 'review1', label: '확인 1' },
  { id: 'review2', label: '확인 2+' },
  { id: 'master', label: '익숙함' },
];
export function lectureMap(ctx) {
  return SECTIONS.map((s) => {
    const cells = s.ids.map((id) => {
      const l = LESSON.get(id);
      return { ...lectureStatus(id, ctx), title: l?.title || id, short: shortTitle(l) };
    });
    const count = (k) => cells.filter((c) => c.state === k).length;
    return { id: s.id, title: s.title, sub: s.sub, cells, done: cells.filter((c) => c.done || c.skipped).length, weak: cells.filter((c) => c.weak).length, count };
  });
}
/* 칸에 적을 짧은 이름 — 「～ため(に) (원인)」 → 「ため(に)」, 「동사 활용 — 1·2·3그룹과 ます형」 → 「동사 활용」 */
export function shortTitle(l) {
  if (!l) return '';
  if (l.short) return l.short;
  const t = String(l.title || '').split(/\s[—-]\s/)[0].replace(/^～/, '').replace(/\s*\((?:[^)]*)\)\s*$/, '').trim();
  return t.length > 14 ? `${t.slice(0, 13)}…` : t;
}

/* 요약 — 오늘 화면 · 목록 머리 */
export function courseSummary(ctx) {
  const all = COURSE.map((id) => lectureStatus(id, ctx));
  const next = nextLecture(ctx);
  return {
    total: all.length,
    done: all.filter((s) => s.done).length,
    skipped: all.filter((s) => s.skipped).length,
    weak: all.filter((s) => s.weak).length,
    due: dueLectures(ctx).length,
    next, nextTitle: next ? LESSON.get(next)?.title : null, nextSection: next ? SECTION_OF.get(next)?.title : null,
  };
}

/* ═══════════ 문법 문제 풀이 ═══════════ (2026-12-08)
 * 강의를 다시 듣지 않고 문제만 많이 푼다. 범위(기초 · N4 핵심 · N3 · 부사 · 전체)에서 20문제씩, 다 풀면 다음 20문제.
 * 고르는 순서(무게): 오답 노트에 남은 문제 > 약한 강의 > 복습일이 된 강의 > 그 밖. 한 판에서 이미 낸 문제는 다시 안 낸다
 * (범위의 문제를 다 냈으면 처음부터 다시). 부사는 「부사 연습」(lib/adverb.js)의 문제를 그대로 쓴다. */

export const DRILL_SIZE = 20;
export const CHECK_SHARE = 0.15;   // 한 판에서 맞힌 문법을 다시 확인하는 몫
const N3_SECTIONS = SECTIONS.filter((s) => s.id === 'ch1' || s.id.startsWith('n3:')).map((s) => s.id);
export const DRILL_SCOPES = [
  { id: 'basic', label: '기초 (N5)', sections: ['basic'] },
  { id: 'n4', label: 'N4 핵심', sections: ['ch0'] },
  { id: 'n3', label: 'N3', sections: N3_SECTIONS },
  { id: 'adverb', label: '부사', sections: [], adverb: true },
  { id: 'all', label: '전체', sections: SECTIONS.map((s) => s.id), adverb: true },
];
const ADVERB_QS = ALL_ADVERB_ITEMS.map((it) => ({
  id: `adv:${it.id}`, q: it.jp, ko: it.ko, options: it.options, answer: it.answer, why: it.why || {}, expl: it.note || '',
  ref: null, adverb: it.answer, kind: 'grammar', cat: 'adverb', refTitle: '부사',
}));
function scopeOf(scopeId) { return DRILL_SCOPES.find((s) => s.id === scopeId) || DRILL_SCOPES[0]; }
/* 범위 안의 강의 id — 커리큘럼 차례 */
export function drillLectures(scopeId) {
  const sc = scopeOf(scopeId);
  return SECTIONS.filter((s) => sc.sections.includes(s.id)).flatMap((s) => s.ids);
}
export function drillPool(scopeId) {
  return [...drillLectures(scopeId).flatMap((id) => lectureQuestions(id)), ...(scopeOf(scopeId).adverb ? ADVERB_QS : [])];
}
/* ★ 강의를 들은(또는 진단으로 확인한) 문법의 문제만 ★ (2026-12-12) — 문법을 모르는 채로 문제부터 풀면 찍기가 된다.
   안 들은 문법은 「강의 먼저 듣기」로 내밀고, 듣고 나면 그 강의 문제가 이 판에 들어온다 */
export function readyPool(scopeId, ctx) {
  const st = new Map();
  const ready = (ref) => { if (!st.has(ref)) st.set(ref, lectureStatus(ref, ctx).ready); return st.get(ref); };
  return drillPool(scopeId).filter((q) => !q.ref || ready(q.ref));
}
/* 범위에서 다음에 들을 강의 — 문제로 틀렸는데 안 들은 것 먼저, 그다음 커리큘럼 차례 */
export function nextLectureIn(scopeId, ctx) {
  const all = drillLectures(scopeId).map((id) => lectureStatus(id, ctx));
  return (all.find((s) => !s.ready && s.weak) || all.find((s) => !s.ready))?.id || null;
}
/* 범위마다 — 풀 수 있는 문제 · 전체 문제 · 안 들은 강의 수 · 약한 문제 · 다음에 들을 강의 */
export function drillCounts(ctx) {
  return DRILL_SCOPES.map((sc) => {
    const pool = drillPool(sc.id);
    const ready = readyPool(sc.id, ctx);
    const lectures = drillLectures(sc.id).map((id) => lectureStatus(id, ctx));
    const weak = ready.filter((q) => ctx?.n3?.wrong?.[q.id] || (q.ref && lectureStatus(q.ref, ctx).weak)).length;
    const next = nextLectureIn(sc.id, ctx);
    return {
      id: sc.id, label: sc.label, total: pool.length, ready: ready.length, weak,
      unheard: lectures.filter((s) => !s.ready).length, unheardWeak: lectures.filter((s) => !s.ready && s.weak).length,
      next, nextTitle: next ? LESSON.get(next)?.title : null,
    };
  });
}
export function buildDrill({ scope = 'basic', exclude = [], size = DRILL_SIZE, rnd = Math.random, ...ctx } = {}) {
  const full = readyPool(scope, ctx);
  const next = nextLectureIn(scope, ctx);
  if (!full.length) return { questions: [], restarted: false, poolSize: 0, needLecture: next };
  let pool = full;
  const skip = new Set(exclude);
  const fresh = pool.filter((q) => !skip.has(q.id));
  const restarted = fresh.length < Math.min(size, pool.length);
  if (!restarted) pool = fresh;
  const st = new Map();
  const weight = (q) => {
    if (!q.ref) return 2;
    if (!st.has(q.ref)) st.set(q.ref, lectureStatus(q.ref, ctx));
    const s = st.get(q.ref);
    return s.weak ? 5 : s.due ? 3 : 2;
  };
  /* ① 오답 노트에 남은 문제는 반드시 먼저(한 판의 60%까지) ② 나머지는 무게를 둔 무작위 — 약한 강의 > 복습일 > 그 밖
     (Efraimidis–Spirakis: 무게가 크면 뽑힐 확률이 크다). 판 안에서 섞는 건 문제 화면이 한다 */
  const wrongFirst = pool.filter((q) => ctx?.n3?.wrong?.[q.id]).map((q) => [rnd(), q]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).slice(0, Math.ceil(size * 0.6));
  const taken = new Set(wrongFirst.map((q) => q.id));
  /* ★ 맞힌 문법도 가끔 ★ (2026-12-15) 오답 · 약한 문법이 판을 다 채우면 맞힌 문법은 복습일까지 안 나왔다.
     한 판에 CHECK_SHARE(15%)만큼은 맞혀서 쉬고 있는 문법(들음 · 안 약함 · 복습일 전)에서 — 오래전에 본 것일수록 잘 뽑힌다 */
  const checkN = Math.min(Math.ceil(size * CHECK_SHARE), size - wrongFirst.length);
  const resting = (q) => {
    if (!q.ref || taken.has(q.id) || ctx?.n3?.wrong?.[q.id]) return false;
    if (!st.has(q.ref)) st.set(q.ref, lectureStatus(q.ref, ctx));
    const s = st.get(q.ref);
    return s.done && !s.weak && !s.due;
  };
  const age = (q) => { const d = ctx?.review?.[q.ref]?.lastSeen; return d ? Math.max(1, (Date.parse(ctx.today || todayKey()) - Date.parse(d)) / 864e5) : 30; };
  const checks = pool.filter(resting).map((q) => [Math.pow(rnd(), 1 / age(q)), q]).sort((a, b) => b[0] - a[0]).slice(0, checkN).map((x) => x[1]);
  for (const q of checks) taken.add(q.id);
  const rest = pool.filter((q) => !taken.has(q.id)).map((q) => [Math.pow(rnd(), 1 / weight(q)), q]).sort((a, b) => b[0] - a[0]).slice(0, size - wrongFirst.length - checks.length).map((x) => x[1]);
  const picked = [...wrongFirst, ...checks, ...rest].map((q) => [rnd(), q]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  return { questions: picked, restarted, poolSize: full.length, needLecture: null, nextLecture: next, checks: checks.map((q) => q.id) };
}
