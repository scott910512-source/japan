import { useMemo, useRef, useState } from 'react';
import HunterTutor from '../components/HunterTutor.jsx';
import QuizRunner from './n3/QuizRunner.jsx';
import { recordAnswer } from '../lib/n3.js';
import { buildDrill, drillCounts, lectureById, isBasicLecture, verdictOf, DRILL_SIZE } from '../lib/grammarCourse.js';
import { cardOf } from '../lib/adverb.js';
import { todayKey, VERDICT } from '../lib/review.js';
import '../styles/n3.css';
import '../styles/lecture.css';

/* ★ 문법 문제 풀이 ★ (2026-12-08) — 강의를 다시 듣지 않고 문제만 많이 푼다.
 *   범위를 고르면(기초 · N4 핵심 · N3 · 부사 · 전체) 20문제. 다 풀면 결과 · 틀린 문제 해설 · 그 강의로 가는 단추 → 「다음 20문제」.
 *   오답 노트에 남은 문제 · 약한 강의 문제가 먼저 나온다(lib/grammarCourse.js buildDrill). 한 판 안에서는 같은 문제를 다시 안 낸다.
 * 기록: 문항마다 오답 노트 · N3 정답률. 한 판이 끝나면 이미 들은 강의만 회독 판정을 올린다(안 들은 강의를 「들음」으로 만들지 않는다).
 * 부사 문제를 틀리면 그 부사 낱말을 몰라요로(부사 연습과 같은 규칙). */
export default function GrammarDrill({ words = [], review = {}, progress, setProgress, applyVerdicts, onAttempt, settings = {}, onLecture = null, onExit = null, initialScope = null }) {
  const today = todayKey();
  const ctx = { review, n3: progress?.n3 || null, gu: progress?.grammarUse || null, today };
  const counts = useMemo(() => drillCounts(ctx), [review, progress?.n3, progress?.grammarUse]); // eslint-disable-line react-hooks/exhaustive-deps
  const [scope, setScope] = useState(initialScope);
  const [round, setRound] = useState(null);   // { n, questions, restarted }
  const seen = useRef([]);
  const [stats, setStats] = useState({ right: 0, total: 0, rounds: 0 });
  const [last, setLast] = useState(null);   // 방금 끝난 판의 결과 — 끝 화면에 틀린 강의 단추

  const start = (sc) => {
    setLast(null);
    const d = buildDrill({ ...ctx, scope: sc, exclude: seen.current });
    if (d.restarted) seen.current = [];
    seen.current = [...seen.current, ...d.questions.map((q) => q.id)];
    setScope(sc);
    setRound({ n: (round?.n || 0) + 1, questions: d.questions, restarted: d.restarted });
  };

  const answer = (q, ok, picked) => {
    if (q.ref && !isBasicLecture(q.ref)) setProgress?.((p) => ({ ...p, n3: recordAnswer(p.n3, { qid: q.id, ok, cat: q.cat || 'grammar', ref: q.ref, today }) }));
    onAttempt?.({
      id: `lecture:${q.id}`, source: 'lecture', ref: q.ref || null, kind: q.ref ? `문법 문제 · ${lectureById(q.ref)?.title || ''}` : '부사',
      prompt: [q.q, q.ko].filter(Boolean).join('\n'), chosen: picked, correct: q.answer, options: q.options,
      explanation: [q.why?.[picked], q.expl].filter(Boolean).join(' '), ok,
    });
  };
  const finish = (r) => {
    setLast(r);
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
      const heard = Boolean(progress?.n3?.lessons?.[ref]?.done || review?.[ref]?.lastSeen);
      if (!heard) continue;
      const v = verdictOf(a.r, a.t);
      if (v) map[ref] = v;
    }
    if (Object.keys(map).length) applyVerdicts?.(map);
  };

  /* 틀린 문제가 나온 강의 — 결과 화면에서 바로 들으러 간다 */
  const wrongLectures = (results) => [...new Set((results || []).filter((x) => !x.ok && x.q.ref).map((x) => x.q.ref))].slice(0, 4);
  const label = counts.find((c) => c.id === scope)?.label || '';

  if (!round) {
    return (
      <div className="gdrill" data-phase="pick">
        <HunterTutor guide="wing" scene="arena" title="문법 문제 풀이" line={`범위를 고르면 ${DRILL_SIZE}문제씩 계속 풀어요. 틀렸던 문제와 약한 문법이 먼저 나와요.`} compact />
        <div className="gdrill-scopes">
          {counts.map((c) => (
            <button key={c.id} type="button" className={`rowcard gdrill-scope${scope === c.id ? ' on' : ''}`} data-scope={c.id} onClick={() => start(c.id)}>
              <span className="rc-body"><b>{c.label}</b><span>{c.total}문제{c.weak ? ` · 약한 문제 ${c.weak}` : ''}</span></span>
              <span className="lec-st">시작</span>
            </button>
          ))}
        </div>
        <p className="set-note">문제는 문법 강의 · 부사 연습과 같아요. 틀리면 해설이 나오고, 끝나면 그 강의로 바로 갈 수 있어요.</p>
      </div>
    );
  }

  return (
    <div className="gdrill" data-phase="quiz" data-scope={scope} data-round={round.n}>
      <div className="lec-head"><span className="lec-sec">문법 문제 풀이 · {label} · {round.n}번째 판{stats.total ? ` · 지금까지 ${stats.right} / ${stats.total}` : ''}</span></div>
      {round.restarted && <p className="set-note">이 범위의 문제를 한 바퀴 다 풀었어요 — 처음부터 다시 섞었어요.</p>}
      <QuizRunner
        key={round.n}
        questions={round.questions} rate={settings?.speechRate} autoSpeak={false}
        onAnswer={answer} onFinish={finish}
        onDone={() => start(scope)} doneLabel={`다음 ${DRILL_SIZE}문제`}
        onQuit={() => (onExit ? onExit() : setRound(null))}
        finishExtra={(
          <div className="gdrill-after">
            {wrongLectures(last?.results).length > 0 && onLecture && (
              <div className="lec-tags">
                <span className="set-note">틀린 문법 강의 듣기:</span>
                {wrongLectures(last?.results).map((id) => (
                  <button key={id} type="button" className="chip gdrill-lec" onClick={() => onLecture(id)}>{lectureById(id)?.title}</button>
                ))}
              </div>
            )}
            <button type="button" className="ghost-btn gdrill-scope-back" onClick={() => setRound(null)}>범위 바꾸기</button>
          </div>
        )}
      />
    </div>
  );
}
