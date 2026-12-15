import { useMemo, useRef, useState } from 'react';
import HunterTutor from '../components/HunterTutor.jsx';
import QuizRunner from './n3/QuizRunner.jsx';
import GrammarLecture from './GrammarLecture.jsx';
import { recordAnswer } from '../lib/n3.js';
import { buildDrill, drillCounts, lectureById, isBasicLecture, verdictOf, retryQuestions, DRILL_SIZE, RETRY_ROUNDS } from '../lib/grammarCourse.js';
import { cardOf } from '../lib/adverb.js';
import { todayKey, VERDICT } from '../lib/review.js';
import '../styles/n3.css';
import '../styles/lecture.css';

/* ★ 문법 문제 풀이 ★ (2026-12-08) — 강의를 다시 듣지 않고 문제만 많이 푼다.
 *   범위를 고르면(기초 · N4 핵심 · N3 · 부사 · 전체) 20문제. 다 풀면 결과 · 틀린 문제 해설 · 그 강의로 가는 단추 → 「다음 20문제」.
 *   오답 노트에 남은 문제 · 약한 강의 문제가 먼저 나온다(lib/grammarCourse.js buildDrill). 한 판 안에서는 같은 문제를 다시 안 낸다.
 * 기록: 문항마다 오답 노트 · N3 정답률. 한 판이 끝나면 이미 들은 강의만 회독 판정을 올린다(안 들은 강의를 「들음」으로 만들지 않는다).
 * 부사 문제를 틀리면 그 부사 낱말을 몰라요로(부사 연습과 같은 규칙).
 *
 * ★ 강의를 들은 문법만 낸다 ★ (2026-12-12) 문법을 모르는 채로 문제부터 풀면 찍기가 된다. 안 들은 문법(특히 문제로 틀린 것)은
 * 「강의 먼저 듣기」로 내밀고, 이 화면 안에서 강의를 듣고 나면 문제 풀이로 돌아와 그 강의 문제까지 넣어 다시 시작한다. */
export default function GrammarDrill({ words = [], review = {}, progress, setProgress, applyVerdicts, onAttempt, settings = {}, onExit = null, initialScope = null }) {
  const today = todayKey();
  const ctx = { review, n3: progress?.n3 || null, gu: progress?.grammarUse || null, today };
  const counts = useMemo(() => drillCounts(ctx), [review, progress?.n3, progress?.grammarUse]); // eslint-disable-line react-hooks/exhaustive-deps
  const [scope, setScope] = useState(initialScope);
  const [round, setRound] = useState(null);   // { n, questions, restarted }
  const seen = useRef([]);
  const [stats, setStats] = useState({ right: 0, total: 0, rounds: 0 });
  const [last, setLast] = useState(null);   // 방금 끝난 판의 결과 — 끝 화면에 틀린 강의 단추
  const [lecture, setLecture] = useState(null);   // 문제 풀이 안에서 듣는 강의 { id, back: 범위 }

  const start = (sc) => {
    setLast(null);
    const d = buildDrill({ ...ctx, scope: sc, exclude: seen.current });
    /* 들은 문법이 하나도 없는 범위 — 문제 대신 첫 강의부터 */
    if (!d.questions.length) { if (d.needLecture) setLecture({ id: d.needLecture, back: sc }); setScope(sc); return; }
    if (d.restarted) seen.current = [];
    seen.current = [...seen.current, ...d.questions.map((q) => q.id)];
    setScope(sc);
    setRound({ n: (round?.n || 0) + 1, questions: d.questions, restarted: d.restarted, short: d.questions.length < DRILL_SIZE, next: d.nextLecture, checks: d.checks?.length || 0 });
  };
  /* ★ 틀린 문법은 다른 문제로 바로 한 번 더 ★ (2026-12-15, 문법 강의 복습과 같은 규칙) — 많아야 RETRY_ROUNDS번.
     다시 푼 판은 판정 · 누적 점수에 안 넣는다(다시 풀어 맞힌 것은 「알아요」가 아니다) */
  const startRetry = () => {
    const qs = last?.retry || [];
    if (!qs.length) return;
    seen.current = [...seen.current, ...qs.map((q) => q.id)];
    setLast(null);
    setRound({ n: round.n + 1, questions: qs, retry: true, depth: (round.depth || 0) + 1, next: round.next });
  };
  const listen = (id, back = scope) => { setRound(null); setLecture({ id, back }); };

  const answer = (q, ok, picked) => {
    if (q.ref && !isBasicLecture(q.ref)) setProgress?.((p) => ({ ...p, n3: recordAnswer(p.n3, { qid: q.id, ok, cat: q.cat || 'grammar', ref: q.ref, today }) }));
    onAttempt?.({
      id: `lecture:${q.id}`, source: 'lecture', ref: q.ref || null, kind: q.ref ? `문법 문제 · ${lectureById(q.ref)?.title || ''}` : '부사',
      prompt: [q.q, q.ko].filter(Boolean).join('\n'), chosen: picked, correct: q.answer, options: q.options,
      explanation: [q.why?.[picked], q.expl].filter(Boolean).join(' '), ok,
    });
  };
  const finish = (r) => {
    const retry = (round?.depth || 0) < RETRY_ROUNDS ? retryQuestions(r.results, { used: seen.current }) : [];
    setLast({ ...r, retry });
    if (round?.retry) return;
    setStats((s) => ({ right: s.right + r.right, total: s.total + r.total, rounds: s.rounds + 1 }));
    const agg = {};
    const map = {};
    for (const { q, ok } of r.results || []) {
      if (q.adverb) {
        if (!ok) { const card = cardOf(words, q.adverb); if (card) map[card.id] = VERDICT.UNKNOWN; }
        continue;
      }
      if (!q.ref) continue;
      (agg[q.ref] ||= { r: 0, t: 0 }).t += 1;
      if (ok) agg[q.ref].r += 1;
    }
    for (const [ref, a] of Object.entries(agg)) {
      const heard = Boolean(progress?.n3?.lessons?.[ref]?.done);
      if (!heard) continue;
      const v = verdictOf(a.r, a.t);
      if (v) map[ref] = v;
    }
    if (Object.keys(map).length) applyVerdicts?.(map);
  };

  /* 틀린 문제가 나온 강의 — 결과 화면에서 바로 들으러 간다 */
  const wrongLectures = (results) => [...new Set((results || []).filter((x) => !x.ok && x.q.ref).map((x) => x.q.ref))].slice(0, 4);
  const label = counts.find((c) => c.id === scope)?.label || '';

  /* 문제 풀이 안에서 강의 하나 — 끝나면 「문제 풀이로 돌아가기」가 그 범위를 새로(방금 들은 강의 문제까지) 시작한다 */
  if (lecture) {
    const back = () => { const sc = lecture.back; setLecture(null); if (sc) start(sc); };
    return (
      <div className="gdrill" data-phase="lecture" data-lesson={lecture.id}>
        <p className="set-note gdrill-lecnote">「{lectureById(lecture.id)?.title}」 강의를 먼저 듣고 문제로 돌아가요.</p>
        <GrammarLecture
          key={lecture.id} embedded review={review} progress={progress} setProgress={setProgress} applyVerdicts={applyVerdicts} onAttempt={onAttempt}
          settings={settings} lessonId={lecture.id}
          next={{ label: '문제 풀이로 돌아가기', go: back }}
          onExit={() => setLecture(null)}
        />
      </div>
    );
  }

  if (!round) {
    const firstWeak = counts.find((c) => c.id === 'all')?.unheardWeak ? counts.find((c) => c.id === 'all') : null;
    return (
      <div className="gdrill" data-phase="pick">
        <HunterTutor guide="wing" scene="arena" title="문법 문제 풀이" line={`강의를 들은 문법만 ${DRILL_SIZE}문제씩 계속 풀어요. 안 들은 문법은 강의부터 — 듣고 오면 문제가 늘어나요.`} compact />
        {firstWeak?.next && (
          <button type="button" className="submit-btn gdrill-first" onClick={() => listen(firstWeak.next, null)}>
            틀렸는데 아직 안 배운 문법 {firstWeak.unheardWeak}개 · 「{firstWeak.nextTitle}」 강의부터
          </button>
        )}
        <div className="gdrill-scopes">
          {counts.map((c) => (
            <div key={c.id} className="gdrill-scoperow">
              <button type="button" className={`rowcard gdrill-scope${scope === c.id ? ' on' : ''}`} data-scope={c.id} onClick={() => start(c.id)}>
                <span className="rc-body"><b>{c.label}</b><span>풀 수 있는 문제 {c.ready} / {c.total}{c.weak ? ` · 약한 문제 ${c.weak}` : ''}{c.unheard ? ` · 안 들은 강의 ${c.unheard}` : ''}</span></span>
                <span className="lec-st">{c.ready ? '시작' : '강의부터'}</span>
              </button>
              {c.next && c.ready > 0 && c.unheardWeak > 0 && (
                <button type="button" className="chip gdrill-next" data-scope={c.id} onClick={() => listen(c.next, c.id)}>강의 먼저: 「{c.nextTitle}」</button>
              )}
            </div>
          ))}
        </div>
        <p className="set-note">문제는 문법 강의 · 부사 연습과 같아요. 틀리면 해설이 나오고, 끝나면 그 강의를 다시 들을 수 있어요.</p>
      </div>
    );
  }

  return (
    <div className="gdrill" data-phase="quiz" data-scope={scope} data-round={round.n}>
      <div className="lec-head"><span className="lec-sec">문법 문제 풀이 · {label} · {round.n}번째 판{stats.total ? ` · 지금까지 ${stats.right} / ${stats.total}` : ''}</span></div>
      {round.retry && <p className="set-note gdrill-retrynote">방금 틀린 문법을 다른 문제로 한 번 더 풀어요.</p>}
      {round.checks > 0 && <p className="set-note gdrill-checknote">맞혔던 문법도 {round.checks}문제 섞여 있어요 — 아직 기억하는지 가끔 확인해요.</p>}
      {round.restarted && <p className="set-note">이 범위의 문제를 한 바퀴 다 풀었어요 — 처음부터 다시 섞었어요.</p>}
      {round.short && <p className="set-note gdrill-short">강의를 들은 문법이 아직 적어서 {round.questions.length}문제예요. 강의를 더 들으면 문제가 늘어요.</p>}
      <QuizRunner
        key={round.n}
        questions={round.questions} rate={settings?.speechRate} autoSpeak={false}
        onAnswer={answer} onFinish={finish}
        onDone={() => start(scope)} doneLabel={`다음 ${DRILL_SIZE}문제`}
        onQuit={() => (onExit ? onExit() : setRound(null))}
        finishExtra={(
          <div className="gdrill-after">
            {last?.retry?.length > 0 && (
              <button type="button" className="submit-btn gdrill-retry" onClick={startRetry}>틀린 문법 다시 풀기 · {last.retry.length}문제 (다른 문제로)</button>
            )}
            {wrongLectures(last?.results).length > 0 && (
              <div className="lec-tags">
                <span className="set-note">틀린 문법 강의 다시 듣기:</span>
                {wrongLectures(last?.results).map((id) => (
                  <button key={id} type="button" className="chip gdrill-lec" onClick={() => listen(id)}>{lectureById(id)?.title}</button>
                ))}
              </div>
            )}
            {round.next && (
              <button type="button" className="ghost-btn gdrill-morelec" onClick={() => listen(round.next)}>다음 강의 듣고 문제 늘리기 · 「{lectureById(round.next)?.title}」</button>
            )}
            <button type="button" className="ghost-btn gdrill-scope-back" onClick={() => setRound(null)}>범위 바꾸기</button>
          </div>
        )}
      />
    </div>
  );
}
