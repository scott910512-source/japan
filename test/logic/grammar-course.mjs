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
console.log(`통과 ${pass} / 실패 0`);
