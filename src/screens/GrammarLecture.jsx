import { useMemo, useRef, useState } from 'react';
import HunterTutor from '../components/HunterTutor.jsx';
import GrammarLesson from './n3/GrammarLesson.jsx';
import QuizRunner from './n3/QuizRunner.jsx';
import { recordAnswer, markLesson } from '../lib/n3.js';
import {
  lectureById, lectureQuestions, nextLecture, dueLectures, reviewQuestions, verdictOf, sectionOf, isBasicLecture, courseSummary,
  checkLecture, retryQuestions, RETRY_ROUNDS, REVIEW_LECTURES,
} from '../lib/grammarCourse.js';
import { noteLecture } from '../lib/quests.js';
import { todayKey } from '../lib/review.js';
import '../styles/n3.css';   // 강의 화면(GrammarLesson · QuizRunner)의 모양 — N3 코스와 같다
import '../styles/lecture.css';

/* ★ 오늘의 문법 강의 ★ (2026-12-06) — 복습 미션 바로 다음 퀘스트, 문법 메뉴 「강의」 탭
 *   1) 복습 문법 — 들은 강의 중 복습일이 됐거나 약한 것, 문법마다 두 문제(오답 노트에 남은 문제 먼저)
 *   2) 오늘의 강의 — 커리큘럼(lib/grammarCourse.js)의 다음 강의 하나: 설명 → 예문 → 비교 → 회화 → 문제 → 정리
 *   3) 끝 — 다음 퀘스트로
 * 기록은 N3 코스와 같은 곳(회독 저장소의 강의 id · progress.n3). 하던 자리는 기기에 남아 새로고침해도 이어진다
 * (강의 안의 단계 · 답은 GrammarLesson이 따로 적는다). */
/* 오늘의 강의(퀘스트)와 골라 듣는 강의는 자리를 따로 적는다 — 문제 풀이 · 지도에서 강의 하나를 듣고 나와도 오늘의 강의 자리가 지워지지 않게 */
const RUN_KEY = 'jp_lecture_run_v1';
const keyOf = (lessonId) => (lessonId ? `${RUN_KEY}:${lessonId}` : RUN_KEY);
const readRun = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const writeRun = (k, r) => { try { if (r) localStorage.setItem(k, JSON.stringify(r)); else localStorage.removeItem(k); } catch { /* 못 적어도 강의는 된다 */ } };
const VERDICT_KO = { known: '알아요', vague: '애매해요', unknown: '몰라요' };

export default function GrammarLecture({
  review = {}, progress, setProgress, applyVerdicts, onAttempt, settings = {}, lessonId = null,
  next = null, onHome = null, onExit = null, onToast, embedded = false, onOpenMap = null, exitLabel = '강의 목록으로',
}) {
  const today = todayKey();
  const rate = settings?.speechRate;
  const quest = !lessonId;
  const ctx = { review, n3: progress?.n3 || null, gu: progress?.grammarUse || null, today };

  /* 시작할 때 한 번 정한다 — 답을 적을 때마다 기록이 바뀌어도 풀던 문제 · 강의가 바뀌지 않게 */
  const runKey = keyOf(lessonId);
  const [run, setRun] = useState(() => {
    const kept = readRun(runKey);
    if (kept && kept.day === today && (quest ? kept.quest : kept.lessonId === lessonId) && kept.phase !== 'closed') return kept;
    const id = lessonId || nextLecture(ctx);
    const due = quest ? dueLectures(ctx).filter((x) => x !== id) : [];
    /* 맞힌 문법도 하루 하나는 한 문제로 다시 확인한다(가장 오래전에 본 것) */
    const check = quest ? checkLecture(ctx, [id, ...due.slice(0, REVIEW_LECTURES)]) : null;
    const rq = quest ? [...reviewQuestions(due, { n3: ctx.n3 }), ...(check ? reviewQuestions([check], { n3: ctx.n3, per: 1 }) : [])] : [];
    const r = { day: today, quest, lessonId: id, review: rq.map((q) => [q.ref, q.id]), check, round: 0, retry: [], asked: rq.map((q) => q.id), phase: rq.length ? 'review' : id ? 'lesson' : 'done', result: null, reviewResult: null };
    writeRun(runKey, r);
    return r;
  });
  const save = (r) => { setRun(r); writeRun(runKey, r); };
  const reviewQs = useMemo(() => run.review.map(([ref, qid]) => lectureQuestions(ref).find((q) => q.id === qid)).filter(Boolean), [run.review]);
  const lesson = run.lessonId ? lectureById(run.lessonId) : null;
  const questionList = useMemo(() => (run.lessonId ? lectureQuestions(run.lessonId) : []), [run.lessonId]);
  const section = run.lessonId ? sectionOf(run.lessonId) : null;
  const recorded = useRef(false);

  /* 문제 하나 — 오답 노트(문항) · N3 문제별 정답률(기초 강의 문제는 N3 자료에 없어 안 적는다) */
  const answer = (q, ok, picked) => {
    if (!isBasicLecture(q.ref)) setProgress?.((p) => ({ ...p, n3: recordAnswer(p.n3, { qid: q.id, ok, cat: q.cat || 'grammar', ref: q.ref || null, today }) }));
    onAttempt?.({
      id: `lecture:${q.id}`, source: 'lecture', ref: q.ref, kind: `문법 강의 · ${lectureById(q.ref)?.title || ''}`,
      prompt: [q.q, q.ko].filter(Boolean).join('\n'), chosen: picked, correct: q.answer, options: q.options,
      explanation: [q.why?.[picked], q.expl].filter(Boolean).join(' '), ok,
    });
  };
  /* 결과를 강의 칸의 회독 판정으로 — 같은 강의가 여러 문제면 합쳐서 한 번 */
  const applyResults = (results, forceRef = null) => {
    const agg = {};
    for (const { q, ok } of results || []) {
      const ref = forceRef || q?.ref;
      if (!ref) continue;
      (agg[ref] ||= { r: 0, t: 0 }).t += 1;
      if (ok) agg[ref].r += 1;
    }
    const map = {};
    for (const [ref, a] of Object.entries(agg)) { const v = verdictOf(a.r, a.t); if (v) map[ref] = v; }
    if (Object.keys(map).length) applyVerdicts?.(map);
  };

  /* 판정은 처음 푼 판으로만 — 다시 풀어서 맞힌 것은 「알아요」가 아니다. 틀린 문법은 다른 문제로 바로 한 번 더(많아야 RETRY_ROUNDS번) */
  const round = run.round || 0;
  const finishReview = (r) => {
    if (!round) applyResults(r.results);
    const retry = round < RETRY_ROUNDS ? retryQuestions(r.results, { used: run.asked || [] }) : [];
    save({
      ...run,
      ...(round ? {} : { reviewResult: { right: r.right, total: r.total } }),
      retry: retry.map((q) => [q.ref, q.id]),
      asked: [...(run.asked || []), ...retry.map((q) => q.id)],
    });
  };
  const startRetry = () => save({ ...run, review: run.retry, retry: [], round: round + 1 });
  const toLesson = () => save({ ...run, phase: run.lessonId ? 'lesson' : 'done' });
  const finishLesson = (r) => {
    if (recorded.current) return;
    recorded.current = true;
    const id = run.lessonId;
    applyResults(r.results, id);
    setProgress?.((p) => ({ ...p, n3: markLesson(p.n3, id, { score: r.total ? r.right / r.total : null }), ...(quest ? { quests: noteLecture(p.quests, id, today) } : {}) }));
    onToast?.(r.total ? `${r.right} / ${r.total} 맞혔어요 · 기록했어요` : '강의를 마쳤어요');
    save({ ...run, phase: 'done', result: { right: r.right, total: r.total } });
  };
  /* 들을 강의가 없는 날(다 들었다) — 복습만 해도 오늘 몫으로 친다 */
  const finishReviewOnly = () => {
    if (quest && !recorded.current) { recorded.current = true; setProgress?.((p) => ({ ...p, quests: noteLecture(p.quests, `review:${today}`, today) })); }
    save({ ...run, phase: 'done' });
  };
  const close = (go) => { writeRun(runKey, null); go?.(); };
  const nextInfo = run.phase === 'done' ? courseSummary({ ...ctx }) : null;

  return (
    <div className="lecture" data-phase={run.phase} data-lesson={run.lessonId || ''}>
      {run.phase === 'review' && (
        <div className="stack">
          <HunterTutor guide="fuku" scene="arena" title={round ? '틀린 문법 한 번 더' : '먼저 지난 문법 복습'}
            line={round ? '방금 틀린 문법을 다른 문제로 다시 풀어요. 이번엔 맞혀 보자.' : `전에 들은 문법 ${new Set(reviewQs.map((q) => q.ref)).size}개를 문제로 다시 확인해요. 그다음 오늘의 강의로 넘어가요.`} compact />
          <div className="lec-tags">{[...new Set(reviewQs.map((q) => q.ref))].map((ref) => (
            <span key={ref} className={`chip${ref === run.check && !round ? ' lec-check' : ''}`}>{ref === run.check && !round ? '가끔 확인 · ' : ''}{lectureById(ref)?.title}</span>
          ))}</div>
          <QuizRunner
            key={round}
            finishExtra={run.retry?.length ? (
              <button className="submit-btn lec-retry" onClick={startRetry}>틀린 문법 다시 풀기 · {run.retry.length}문제 (다른 문제로)</button>
            ) : null}
            questions={reviewQs} title={round ? '틀린 문법 다시' : '복습 문법'} rate={rate} autoSpeak={false}
            onAnswer={answer} onFinish={finishReview}
            onDone={run.lessonId ? toLesson : finishReviewOnly} doneLabel={`${run.retry?.length ? '다시 풀지 않고 ' : ''}${run.lessonId ? '오늘의 강의로' : '복습 끝'}`}
            onQuit={() => close(onExit || onHome)}
          />
        </div>
      )}

      {run.phase === 'lesson' && lesson && (
        <>
          <div className="lec-head"><span className="lec-sec">{quest ? '오늘의 강의 · ' : ''}{section?.title}</span></div>
          <GrammarLesson
            lessonId={run.lessonId} lesson={lesson} questionList={questionList} rate={rate}
            onAnswer={answer} onFinish={finishLesson}
            onPartial={(r) => applyResults(r.results, run.lessonId)}
            onQuit={() => close(onExit || onHome)}
          />
        </>
      )}

      {run.phase === 'done' && (
        <div className="stack lec-done">
          <HunterTutor guide="koto" scene="island" mood="celebrate"
            title={run.result ? `「${lesson?.title}」 강의 끝` : '오늘 복습 끝'}
            line={run.result
              ? `${run.result.right} / ${run.result.total} 맞혔어요 · 판정 ${VERDICT_KO[verdictOf(run.result.right, run.result.total)] || '-'} — 복습일에 다시 문제로 확인해요.`
              : '들을 강의를 다 들었어요! 복습일이 된 문법만 다시 확인했어요.'} compact />
          {run.reviewResult && <p className="set-note">복습 문법 {run.reviewResult.right} / {run.reviewResult.total} 맞힘</p>}
          {nextInfo?.nextTitle && <p className="set-note">다음 강의: 「{nextInfo.nextTitle}」 · {nextInfo.nextSection} · 들은 강의 {nextInfo.done} / {nextInfo.total}</p>}
          <div className="gu-actions">
            {next && <button className="submit-btn lec-next" onClick={() => close(next.go)}>다음: {next.label}</button>}
            {onOpenMap && <button className="ghost-btn lec-map" onClick={() => close(onOpenMap)}>문법 지도 보기</button>}
            {!embedded && (onHome || onExit) && <button className="ghost-btn lec-home" onClick={() => close(onHome || onExit)}>오늘로</button>}
            {embedded && onExit && !next && <button className="ghost-btn lec-home" onClick={() => close(onExit)}>{exitLabel}</button>}
          </div>
        </div>
      )}
    </div>
  );
}
