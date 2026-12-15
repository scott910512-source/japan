/* 문법 강의 커리큘럼 · 상태 · 복습 · 오늘 퀘스트 (lib/grammarCourse.js · lib/quests.js) */
import assert from 'node:assert/strict';
import * as C from '../../src/lib/grammarCourse.js';
import { noteLecture, skipLectureQuest, lectureQuestState, mergeQuests } from '../../src/lib/quests.js';
import { BOX } from '../../src/lib/review.js';

let pass = 0;
const check = (l, f) => { f(); pass++; console.log('✓', l); };
const T = '2026-12-06';

check('★ 커리큘럼: 기초 24 → N4 핵심 15 → N3 기본 8 → N3 필수 100(뜻 묶음 16) = 147 ★', () => {
  assert.equal(C.COURSE.length, 147);
  assert.deepEqual(C.SECTIONS.slice(0, 3).map((s) => [s.id, s.ids.length]), [['basic', 24], ['ch0', 15], ['ch1', 8]]);
  assert.equal(C.SECTIONS.filter((s) => s.id.startsWith('n3:')).length, 16);
  assert.equal(new Set(C.COURSE).size, 147, '강의 id가 겹친다');
});
check('★ 강의마다 설명 · 예문 · 문제가 있다(기초도) ★', () => {
  for (const id of C.COURSE) {
    const l = C.lectureById(id);
    assert.ok(l.meaning && l.structure && l.why, `${id} 설명`);
    assert.ok(l.examples.length >= 1, `${id} 예문`);
    const qs = C.lectureQuestions(id);
    assert.ok(qs.length >= 3, `${id} 문제 ${qs.length}`);
    for (const q of qs) assert.ok(q.options.includes(q.answer) && q.ref === id && q.id.startsWith('q:'), `${id} ${q.id}`);
  }
});
check('기초 강의 문제는 늘 같다(고정 씨앗) · 빈칸 표시는 N3와 같은 【　】', () => {
  const a = C.lectureQuestions('g:b-o').map((q) => q.q);
  assert.ok(a.every((t) => t.includes('【　】') || t.startsWith('「')));
  assert.equal(new Set(C.lectureQuestions('g:b-o').map((q) => q.id)).size, 4);
});
check('★ 진단으로 건너뛰기: 문법 활용 진단에서 맞힌 기초 · N3 진단으로 건너뛴 N4 핵심 ★', () => {
  const ctx = { gu: { place: { day: T, res: { desu: 1, wa: 1, masu: 0 } } }, n3: { skip: { 'g:wa-ga': true } }, today: T };
  assert.equal(C.lectureStatus('g:b-desu', ctx).state, 'skip');
  assert.equal(C.lectureStatus('g:b-masu', ctx).state, 'fresh');
  assert.equal(C.lectureStatus('g:wa-ga', ctx).state, 'skip');
  assert.equal(C.nextLecture(ctx), 'g:b-masu');
});
check('★ 들은 강의: 판정 단계로 색 · 몰라요 · 오답 노트면 약점 ★', () => {
  const review = { 'g:b-desu': { lastSeen: T, level: 2, box: BOX.KNOWN, due: '2026-12-20' }, 'g:b-wa': { lastSeen: T, level: 0, box: BOX.UNKNOWN, due: T } };
  const n3 = { lessons: { 'g:b-desu': { done: true }, 'g:b-wa': { done: true }, 'g:ni-de': { done: true } }, wrong: { 'q:ni-de-1': { c: 1, ref: 'g:ni-de' } } };
  const ctx = { review, n3, today: T };
  assert.equal(C.lectureStatus('g:b-desu', ctx).state, 'review2');
  assert.equal(C.lectureStatus('g:b-wa', ctx).weak, true);
  assert.equal(C.lectureStatus('g:ni-de', ctx).weak, true);
  assert.equal(C.nextLecture(ctx), 'g:b-masu');
  const due = C.dueLectures(ctx);
  assert.ok(due.includes('g:b-wa') && due.includes('g:ni-de') && !due.includes('g:b-desu'));
  const rq = C.reviewQuestions(due, { n3, rnd: () => 0.5 });
  assert.ok(rq.length <= C.REVIEW_LECTURES * C.REVIEW_PER);
  assert.equal(rq.filter((q) => q.ref === 'g:ni-de')[0].id, 'q:ni-de-1', '오답 노트에 남은 문제 먼저');
});
check('문법 지도: 묶음마다 칸 · 짧은 이름', () => {
  const m = C.lectureMap({ today: T });
  assert.equal(m.reduce((n, s) => n + s.cells.length, 0), 147);
  assert.ok(m.every((s) => s.cells.every((c) => c.short && c.short.length <= 14)));
  assert.equal(C.shortTitle({ title: '～ため(に) (원인)' }), 'ため(に)');
});
check('★ 오늘 퀘스트: 강의 하나면 끝 · 건너뛰기 · 두 기기 합치기 ★', () => {
  let q = noteLecture(null, 'g:b-masu', T);
  assert.deepEqual(lectureQuestState({ quests: q }, T), { skipped: false, done: 1, total: 1, complete: true, ids: ['g:b-masu'] });
  assert.equal(noteLecture(q, 'g:b-masu', T), q, '같은 강의 두 번은 그대로');
  const s = skipLectureQuest(null, true, T, 5);
  assert.equal(lectureQuestState({ quests: s }, T).skipped, true);
  const m = mergeQuests(q, skipLectureQuest(q, false, T, 9));
  assert.deepEqual(m.lectureIds, ['g:b-masu']);
  assert.equal(m.lectureSkip, false);
});
check('판정: 다 맞음 알아요 · 반 이상 애매해요 · 그 밖 몰라요', () => {
  assert.equal(C.verdictOf(4, 4), 'known'); assert.equal(C.verdictOf(2, 4), 'vague'); assert.equal(C.verdictOf(1, 4), 'unknown');
});
check('★ 문법 문제 풀이: 범위마다 문제 은행 ★', () => {
  const n = Object.fromEntries(C.DRILL_SCOPES.map((s) => [s.id, C.drillPool(s.id).length]));
  assert.equal(n.basic, 96); assert.ok(n.n4 >= 50 && n.n3 >= 300 && n.adverb >= 20);
  assert.equal(n.all, n.basic + n.n4 + n.n3 + n.adverb);
  assert.ok(C.drillPool('adverb').every((q) => q.adverb && q.options.includes(q.answer)));
});
const ALL_HEARD = { n3: { lessons: Object.fromEntries(C.COURSE.map((id) => [id, { done: true }])), wrong: {} } };
check('★ 20문제 · 한 판 안에서 겹치지 않음 · 다 돌면 처음부터 ★', () => {
  let seen = [];
  const a = C.buildDrill({ ...ALL_HEARD, scope: 'basic', exclude: seen });
  assert.equal(a.questions.length, 20); assert.equal(new Set(a.questions.map((q) => q.id)).size, 20);
  seen = a.questions.map((q) => q.id);
  const b = C.buildDrill({ ...ALL_HEARD, scope: 'basic', exclude: seen });
  assert.ok(b.questions.every((q) => !seen.includes(q.id)));
  const all = C.drillPool('basic').map((q) => q.id);
  const c = C.buildDrill({ ...ALL_HEARD, scope: 'basic', exclude: all.slice(0, 90) });
  assert.equal(c.restarted, true); assert.equal(c.questions.length, 20);
});
check('★ 오답 노트에 남은 문제 · 약한 강의가 먼저 ★', () => {
  const n3 = { wrong: { 'q:ni-de-1': { c: 1, ref: 'g:ni-de' } }, lessons: ALL_HEARD.n3.lessons };
  for (let i = 0; i < 10; i += 1) assert.ok(C.buildDrill({ scope: 'n4', n3, size: 10 }).questions.some((q) => q.id === 'q:ni-de-1'), '오답 문제가 빠졌다');
  const many = { lessons: ALL_HEARD.n3.lessons, wrong: Object.fromEntries(C.drillPool('n4').slice(0, 30).map((q) => [q.id, { c: 1, ref: q.ref }])) };
  const d = C.buildDrill({ scope: 'n4', n3: many });
  const w = d.questions.filter((q) => many.wrong[q.id]).length;
  assert.ok(w >= 12 && w < 20, `오답 ${w}개 — 적어도 12개는 오답, 새 문제도 섞인다`);
});
check('★ 「들었다」는 강의를 마친 것뿐 — 시험 문제로만 만난 문법은 안 들은 것(틀렸으면 약점) ★', () => {
  const review = { 'g:volitional': { lastSeen: T, level: 0, box: BOX.UNKNOWN, due: T } };
  const s = C.lectureStatus('g:volitional', { review, n3: { lessons: {} }, today: T });
  assert.equal(s.done, false); assert.equal(s.tested, true); assert.equal(s.weak, true); assert.equal(s.ready, false);
  assert.ok(!C.dueLectures({ review, n3: { lessons: {} }, today: T }).includes('g:volitional'), '안 들은 강의가 복습 문제로 나오면 안 된다');
});
check('★ 다음 강의: 문제로 틀렸는데 안 들은 문법이 먼저 ★', () => {
  const review = { 'g:volitional': { lastSeen: T, level: 0, box: BOX.UNKNOWN, due: T } };
  assert.equal(C.nextLecture({ review, n3: { lessons: {} }, today: T }), 'g:volitional');
  assert.equal(C.nextLecture({ review: {}, n3: { lessons: {} }, today: T }), 'g:b-desu');
});
check('★ 문제 풀이는 들은(또는 진단으로 확인한) 문법만 · 없으면 강의부터 ★', () => {
  const ctx = { n3: { lessons: { 'g:b-masu': { done: true } } }, gu: { place: { res: { desu: 1 } } }, today: T };
  const ready = C.readyPool('basic', ctx);
  assert.ok(ready.length === 8 && ready.every((q) => ['g:b-masu', 'g:b-desu'].includes(q.ref)), ready.map((q) => q.ref).join());
  const d = C.buildDrill({ ...ctx, scope: 'basic' });
  assert.equal(d.questions.length, 8); assert.equal(d.nextLecture, 'g:b-wa');
  const n3 = C.buildDrill({ ...ctx, scope: 'n3' });
  assert.equal(n3.questions.length, 0); assert.equal(n3.needLecture, C.drillLectures('n3')[0]);
  assert.equal(C.readyPool('adverb', {}).length, 20, '부사는 강의가 없어서 늘 풀 수 있다');
  const c = C.drillCounts(ctx).find((x) => x.id === 'basic');
  assert.equal(c.ready, 8); assert.equal(c.total, 96); assert.equal(c.unheard, 22);
});
check('★ 맞힌 문법도 가끔: 복습일 안 된 들은 문법 중 가장 오래전에 본 것 하나 ★', () => {
  const lessons = { 'g:b-desu': { done: true }, 'g:b-wa': { done: true }, 'g:b-masu': { done: true } };
  const review = {
    'g:b-desu': { lastSeen: '2026-12-01', level: 2, box: BOX.KNOWN, due: '2026-12-20' },
    'g:b-wa': { lastSeen: '2026-11-20', level: 2, box: BOX.KNOWN, due: '2026-12-22' },
    'g:b-masu': { lastSeen: T, level: 0, box: BOX.UNKNOWN, due: T },
  };
  const ctx = { review, n3: { lessons }, today: T };
  assert.equal(C.checkLecture(ctx), 'g:b-wa', '가장 오래전에 본 것');
  assert.equal(C.checkLecture(ctx, ['g:b-wa']), 'g:b-desu', '이미 고른 건 빼고');
  assert.equal(C.checkLecture(ctx, ['g:b-wa', 'g:b-desu']), null, '약한 것(복습 문제로 이미 나온다)은 가끔 확인이 아니다');
  assert.equal(C.reviewQuestions(['g:b-wa'], { per: 1 }).length, 1, '가끔 확인은 한 문제');
});
check('★ 틀린 문법은 바로 한 번 더 — 같은 문법의 다른 문제로 ★', () => {
  const qs = C.lectureQuestions('g:b-o');
  const results = [{ q: qs[0], ok: false }, { q: C.lectureQuestions('g:b-wa')[0], ok: true }];
  const r = C.retryQuestions(results, { used: [qs[0].id] });
  assert.equal(r.length, 1); assert.equal(r[0].ref, 'g:b-o'); assert.notEqual(r[0].id, qs[0].id, '같은 문제가 아니라 다른 문제');
  const all = C.retryQuestions([{ q: qs[0], ok: false }], { used: qs.map((q) => q.id) });
  assert.equal(all[0].id, qs[0].id, '다른 문제가 없으면 같은 문제로');
  assert.equal(C.retryQuestions([{ q: qs[0], ok: true }]).length, 0, '다 맞히면 다시 풀 것 없음');
});
check('★ 문제 풀이도: 약한 문법이 판을 채워도 맞혀서 쉬는 문법을 15%(3문제) 끼워 확인 ★', () => {
  const ids = C.drillLectures('basic');
  const lessons = Object.fromEntries(ids.map((id) => [id, { done: true }]));
  const review = Object.fromEntries(ids.map((id, i) => [id, i < 20
    ? { lastSeen: T, level: 0, box: BOX.UNKNOWN, due: T }
    : { lastSeen: '2026-11-01', level: 2, box: BOX.KNOWN, due: '2026-12-30' }]));
  const resting = new Set(ids.slice(20));
  const d = C.buildDrill({ review, n3: { lessons }, today: T, scope: 'basic' });
  assert.equal(d.questions.length, 20);
  assert.equal(d.checks.length, 3);
  assert.ok(d.checks.every((id) => resting.has(d.questions.find((q) => q.id === id).ref)), '확인 문제는 쉬는 문법에서');
});
check('부사도 틀리면 다시 — 부사마다 문제가 하나라 같은 문제로(보기 자리는 화면이 다시 섞는다)', () => {
  const q = C.drillPool('adverb')[0];
  const r = C.retryQuestions([{ q, ok: false }], { used: [q.id] });
  assert.equal(r.length, 1); assert.equal(r[0].adverb, q.adverb);
});
console.log(`통과 ${pass} / 실패 0`);
