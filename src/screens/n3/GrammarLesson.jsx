import { useEffect, useMemo, useRef, useState } from 'react';
import { IconArrowLeft } from '../../components/Icons.jsx';
import { grammarById } from '../../data/n3/grammar.js';
import { grammarQuestionsOf, verdictFor } from '../../lib/n3.js';
import QuizRunner from './QuizRunner.jsx';
import JpSpeak from './JpSpeak.jsx';
import HunterTutor from '../../components/HunterTutor.jsx';
import { conversationTutor } from '../../data/hunterTutors.js';

/* 문법 레슨 — 설명 → 예문 → 비교 → 회화 → 문제 → 복습. 순서가 고정이다.
 * 「왜 이렇게 쓰는가」를 규칙보다 먼저 읽게 하고, 문제는 끝에.
 * 복습 단계는 방금 틀린 문제와 접속·비교를 한 장으로 다시 본다. */
const STEPS = ['설명', '예문', '비교', '회화', '문제', '복습'];

/* ★ 나갔다 와도 그 단계부터 ★ (2026-11-17 QA B05) 전에는 문제를 다 풀고 「레슨 완료」 대신 「나가기」를 누르면
   단계도 판정도 사라지고, 다시 들어오면 설명부터였다. 레슨마다 마지막 단계를 기기에 적어 두고(완료하면 지운다),
   문제를 풀다 나가면 그때까지 푼 판정은 회독 기록에 넣는다(onPartial) */
const POS_KEY = 'jp_n3_lesson_pos_v1';
const readPos = (id) => { try { const v = JSON.parse(localStorage.getItem(POS_KEY) || '{}')[id]; return Number.isInteger(v) ? Math.min(4, Math.max(0, v)) : 0; } catch { return 0; } };
const writePos = (id, step) => {
  try {
    const all = JSON.parse(localStorage.getItem(POS_KEY) || '{}');
    if (step == null) delete all[id]; else all[id] = step;
    localStorage.setItem(POS_KEY, JSON.stringify(all));
  } catch { /* 자리를 못 적어도 레슨은 된다 */ }
};

/* ★ 푼 답도 문항마다 바로 적는다 ★ (2026-11-18 QA FIX-05) 단계만 남고 답은 사라져서, 다시 들어오면 1/4부터 다시 풀었다.
   { [레슨 id]: { list: [{ qid, ok, picked }], applied: 회독에 넣은 개수 } } — 레슨 완료를 누르면 지운다 */
const ANS_KEY = 'jp_n3_lesson_quiz_v1';
const readAns = (id) => { try { const v = JSON.parse(localStorage.getItem(ANS_KEY) || '{}')[id]; return v && Array.isArray(v.list) ? v : { list: [], applied: 0 }; } catch { return { list: [], applied: 0 }; } };
const writeAns = (id, v) => {
  try {
    const all = JSON.parse(localStorage.getItem(ANS_KEY) || '{}');
    if (v == null) delete all[id]; else all[id] = v;
    localStorage.setItem(ANS_KEY, JSON.stringify(all));
  } catch { /* 못 적어도 레슨은 된다 */ }
};

/* lesson · questionList를 주면 그걸 쓴다 — 문법 강의(lib/grammarCourse.js)의 기초(N5) 강의는 N3 자료에 없다 */
export default function GrammarLesson({ lessonId, lesson = null, questionList = null, rate, onAnswer, onFinish, onQuit, onPartial, mastery }) {
  const l = lesson || grammarById(lessonId);
  const questions = useMemo(() => questionList || grammarQuestionsOf(lessonId), [lessonId, questionList]);
  /* 비교 · 회화가 없는 강의(기초)는 그 단계를 건너뛴다 */
  const emptyStep = (i) => (i === 2 && !l?.compare?.length) || (i === 3 && !l?.dialog?.length);
  /* 전에 풀다 나간 답을 문제 객체로 되돌린다(자료가 바뀌어 없어진 문항은 버린다) */
  const saved = useMemo(() => {
    const v = readAns(lessonId);
    const byId = new Map(questions.map((q) => [q.id, q]));
    const list = v.list.map((r) => (byId.has(r.qid) ? { q: byId.get(r.qid), ok: r.ok, picked: r.picked } : null)).filter(Boolean);
    return { list, applied: Math.min(v.applied || 0, list.length) };
  }, [lessonId, questions]);
  const allDone = questions.length > 0 && saved.list.length >= questions.length;
  const doneResult = allDone ? { right: saved.list.filter((r) => r.ok).length, total: saved.list.length, results: saved.list } : null;
  /* 문제를 다 풀고 나갔으면 복습 단계(결과)로 바로 돌아온다 */
  const [step, setStep] = useState(() => (allDone ? 5 : readPos(lessonId)));
  const [result, setResult] = useState(doneResult);
  const answered = useRef(saved.list);
  const applied = useRef(saved.applied);
  const save = () => writeAns(lessonId, { list: answered.current.map((r) => ({ qid: r.q.id, ok: r.ok, picked: r.picked })), applied: applied.current });
  useEffect(() => { if (step < 5) writePos(lessonId, step); }, [lessonId, step]);
  if (!l) return null;

  const next = () => setStep((s) => { let n = Math.min(STEPS.length - 1, s + 1); while (emptyStep(n) && n < STEPS.length - 1) n += 1; return n; });
  /* 문제를 풀다 나가면 그때까지 푼 것을 넣고 나간다 — 레슨 완료로 치지는 않는다 */
  const quit = () => {
    /* 다 풀어 놓고 「레슨 완료」 없이 나가면 진도에 안 오른다 — 그대로 완료할지 묻는다 */
    if (result) {
      let finish = false;
      try { finish = window.confirm('문제를 다 풀었어요. 레슨 완료로 저장하고 나갈까요?\n(취소하면 답은 남겨 두고 나가요 — 다시 오면 결과부터 보여요)'); } catch { finish = false; }
      if (finish) { writePos(lessonId, null); writeAns(lessonId, null); onFinish?.(result); return; }
    }
    /* 아직 회독에 안 넣은 답만 넣는다 — 나갔다 오기를 거듭해도 같은 답을 두 번 세지 않게 */
    const fresh = answered.current.slice(applied.current);
    if (!result && fresh.length) { onPartial?.({ results: fresh }); applied.current = answered.current.length; save(); }
    onQuit?.();
  };
  const answer = (q, ok, picked) => {
    answered.current = [...answered.current, { q, ok, picked }];
    save();
    onAnswer?.(q, ok, picked);
  };

  return (
    <div className="n3-lesson n3-grammar" data-lesson={l.id} data-step={step}>
      <div className="sub-header inline">
        <button className="sub-back" onClick={quit}><IconArrowLeft /> 나가기</button>
        <div className="sub-title">{l.title}</div>
      </div>
      <div className="n3-steps" role="tablist">
        {STEPS.map((s, i) => (emptyStep(i) ? null : (
          <button key={s} className={`n3-stepdot${i === step ? ' cur' : ''}${i < step ? ' past' : ''}`} onClick={() => (i <= step || result) && setStep(i)} disabled={i > step && !result}
            title={i > step && !result ? '앞 단계를 마치면 열려요' : undefined}>{i > step && !result ? `🔒 ${s}` : s}</button>
        )))}
      </div>
      {/* 잠긴 단계가 왜 안 눌리는지(QA B16) */}
      {step === 0 && !result && <p className="n3-steps-note">설명부터 차례로 열려요 · 나갔다 와도 그 단계부터 이어서 해요</p>}

      {step === 0 && (
        <div className="stack">
          <div className="card n3-gcard">
            <div className="n3-glabel">의미</div>
            <div className="n3-gmeaning">{l.meaning}</div>
            <div className="n3-glabel" style={{ marginTop: 12 }}>구조</div>
            <div className="n3-gstruct">{l.structure}</div>
          </div>
          <HunterTutor guide="fuku" scene="arena" title="왜 이렇게 쓰는가" line="형태만 외우기 전에, 이 표현을 쓰는 이유부터 살펴보자." peer={{ guide: 'mochi', line: '문장에 붙는 모양과 뜻을 같이 보면 되는 거죠?' }}>
            <p className="n3-gwhy">{l.why}</p>
          </HunterTutor>
          {mastery && <div className="set-note">이 문법의 숙련도: <b>{mastery}</b> · 문제를 맞혀야 올라가요</div>}
          <button className="submit-btn" onClick={next}>예문 보기</button>
        </div>
      )}

      {step === 1 && (
        <div className="stack">
          {l.examples.map((ex, i) => (
            <div key={i} className="card n3-ex">
              <div className="n3-exjp" lang="ja">{ex.jp}</div>
              <div className="n3-exkana">{ex.kana}</div>
              <div className="n3-exko">{ex.ko}</div>
              <JpSpeak text={ex.kana} rate={rate} id={`ex:${l.id}:${i}`} />
            </div>
          ))}
          <button className="submit-btn" onClick={next}>{!l.compare?.length ? (l.dialog?.length ? '회화에서는' : `문제 풀기 (${questions.length}문제)`) : '비슷한 표현과 비교'}</button>
        </div>
      )}

      {step === 2 && (
        <div className="stack">
          {l.compare.map((c, i) => (
            <div key={i} className="card n3-cmp">
              <div className="n3-cmphead"><b>{c.a}</b>{c.b && <><span className="n3-vs">vs</span><b>{c.b}</b></>}</div>
              <p>{c.note}</p>
            </div>
          ))}
          <button className="submit-btn" onClick={next}>{l.dialog?.length ? '회화에서는' : `문제 풀기 (${questions.length}문제)`}</button>
        </div>
      )}

      {step === 3 && (
        <div className="stack">
          <HunterTutor guide={conversationTutor(l.title + l.dialog.map((d) => d.jp).join(' '))} scene="city" title="회화에서 써 보기" line="누가 누구에게 하는 말인지 생각하면서, 두 사람의 대화를 읽어 봐요." compact />
          <div className="card n3-dialog">
            {l.dialog.map((d, i) => (
              <div key={i} className={`n3-dline ${d.s === 'B' ? 'b' : 'a'}`}>
                <span className="n3-dwho">{d.s}</span>
                <span className="n3-dbody">
                  <span className="n3-djp" lang="ja">{d.jp}</span>
                  <span className="n3-dko">{d.ko}</span>
                </span>
                <JpSpeak text={d.kana} rate={rate} id={`dl:${l.id}:${i}`} />
              </div>
            ))}
          </div>
          <button className="submit-btn" onClick={next}>문제 풀기 ({questions.length}문제)</button>
        </div>
      )}

      {step === 4 && (
        <QuizRunner onQuit={quit}
          questions={questions}
          resume={saved.list}
          rate={rate}
          autoSpeak={false}
          onAnswer={answer}
          onFinish={(r) => setResult(r)}
          onDone={() => setStep(5)}
          doneLabel="복습으로"
        />
      )}

      {step === 5 && (
        <div className="stack n3-recap">
          <HunterTutor guide="koto" scene="island" mood="encourage" title="오늘 배운 것 정리" line="뜻과 문장 모양을 한 번 더 연결해 보자. 아래 정리 카드로 다시 확인해 보자!" compact />
          <div className="card n3-gcard">
            <div className="n3-glabel">한 줄 정리</div>
            <div className="n3-gmeaning">{l.meaning}</div>
            <div className="n3-gstruct" style={{ marginTop: 6 }}>{l.structure}</div>
          </div>
          {l.compare.slice(0, 1).map((c, i) => (
            <div key={i} className="card n3-cmp"><div className="n3-cmphead"><b>{c.a}</b>{c.b && <><span className="n3-vs">vs</span><b>{c.b}</b></>}</div><p>{c.note}</p></div>
          ))}
          {result && result.results.filter((r) => !r.ok).length > 0 && (
            <div className="card n3-gcard">
              <div className="n3-glabel">다시 볼 것</div>
              {result.results.filter((r) => !r.ok).map(({ q }) => (
                <p key={q.id} className="n3-recapq">{q.q.replace('【　】', `【${q.answer}】`)} — {q.expl}</p>
              ))}
            </div>
          )}
          <div className="set-note">
            {result ? `${result.right} / ${result.total} 맞혔어요 · 판정: ${({ known: '알아요', vague: '애매해요', unknown: '몰라요' })[verdictFor(result.right, result.total)]} — 복습일이 정해졌어요` : ''}
          </div>
          <button className="submit-btn n3-finish-btn" onClick={() => { writePos(lessonId, null); writeAns(lessonId, null); onFinish?.(result || { right: 0, total: questions.length, results: [] }); }}>레슨 완료</button>
        </div>
      )}
    </div>
  );
}
