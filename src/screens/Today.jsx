import { Fragment } from 'react';
import {
  IconFlame, IconChevron, IconRepeat, IconPlay, IconBook, IconGrid, IconCheck,
} from '../components/Icons.jsx';
import { todayKey } from '../lib/review.js';
import { tripLabel } from '../lib/purpose.js';
import { reviewLeftOf } from '../lib/plan.js';
import { sealedProgress } from '../lib/quests.js';
import { goalTotal } from '../lib/daily.js';
import { goalOf, n3Included } from '../lib/goal.js';
import HunterDashboard from '../components/HunterDashboard.jsx';

/* 헌터 홈의 일일 학습 패널. 계획과 저장된 세션은 기존 엔진을 그대로 쓴다.
 * 앱을 켠 사람이 3초 안에
 * 알아야 하는 건 두 가지다 — 얼마나 남았나 · 어디를 누르나.
 *
 * 정보의 차례를 지킨다.
 *   1 오늘 학습 시작 (큰 버튼 하나. 하던 게 있으면 이어하기)
 *   2 오늘 복습
 *   3 이어서 공부하기 (N3 코스)
 *   4 오늘 진행 상태 (짧은 목록)
 *   5 N3 진도 (머리 밑 한 줄)
 * 그 밖의 통계는 내 학습 탭에 있다. 여기 두면 고르러 왔다가 읽고 나간다.
 *
 * ★ 숫자는 한 곳에서만 나온다 ★ 배정·완료·남은 시간은 오늘의 계획(plan) 하나를
 * 본다. 화면이 따로 세면 「새 단어 2개」인데 들어가면 「볼 게 없어요」가 된다. */

const HELLO = [
  '오늘도 조금씩 쌓아볼까요?',
  '가볍게 한 판 어때요?',
  '오늘 몫만 하면 돼요.',
];

/* 준비도 숫자 — 10% 아래에서는 소수 첫째 자리까지 (조금 풀어도 올라가는 게 보이게) */
const readyShown = (s) => {
  const x = typeof s.exact === 'number' ? s.exact : s.ready;
  return x < 10 ? (Math.round(x * 10) / 10).toString() : Math.round(x).toString();
};

export default function Today({
  plan, planNow, settings, streak, session, resumeLabel, flowNow = null, sessionStep = null, onAsk = null,
  grammarLeft, grammarNext, onOpenN3, n3, words, review, progress, stats, onOpen, onSettings, onAttempt, onLearnMistake, homeResetKey,
  onStartAll, onStartWords, onStartReview, onOpenGrammar, onResume, onOpenReview, onLearnMore, weakQuiz = null, onStartWeakQuiz, streamQuest = null, onStartStreamQuest, randomQuest = null, onStartRandomTest, sentenceQuest = null, onStartSentenceQuest, onSkipSentenceQuest, onUndoSkipSentenceQuest, grammarQuest = null, grammarInfo = null, onStartGrammarQuest, onSkipGrammarQuest, onUndoSkipGrammarQuest, lectureQuest = null, lectureInfo = null, onStartLecture, onSkipLecture, onUndoSkipLecture, onOpenProgress, wrongCount = 0, onOpenWrong, onStartRegionExam, questSeal = null,
}) {
  const today = todayKey();

  /* N3 코스 — 요약(코스가 열릴 때 적어 둔 것)과 오늘 몫 */
  const summary = n3?.summary || null;

  const lanes = planNow?.lanes || {};
  /* 복습 수는 복습 탭·배지와 같은 함수에서 — 여기서 따로 세지 않는다 */
  const back = reviewLeftOf(planNow);
  const backLane = { assigned: back.assigned, done: back.done };
  const backLeft = back.left;
  /* 3회독 뒤에도 못 외워 내일로 넘긴 카드 수 — 끝난 것으로 세되, 말은 해 준다 */
  const backCarried = (lanes.review?.carried || 0) + (lanes.weak?.carried || 0);
  const freshLane = { assigned: lanes.fresh?.assigned || 0, done: lanes.fresh?.done || 0 };
  const freshLeft = Math.max(0, freshLane.assigned - freshLane.done);
  /* 큰 버튼이 여는 판의 양 — 복습이 남았으면 복습(+약점), 없으면 새로 배우기. 시간은 전체 예상 시간을 개수 비율로 나눈다 */
  const ctaCount = backLeft > 0 ? backLeft : (freshLeft || planNow?.left || 0);
  const ctaMinutes = Math.max(1, Math.round((planNow?.minutes || 0) * (ctaCount / Math.max(1, planNow?.left || ctaCount))));

  /* 「새로 배우기」에 무엇이 몇 개인지. 있는 것만 적는다. */
  const freshMix = (() => {
    const left = (plan?.assigned || []).filter((x) => x.bucket === 'fresh' && !plan.done[x.id]);
    const w = left.filter((x) => x.kind !== 'sentence').length;
    const s = left.length - w;
    if (w && s) return `단어 ${w} · 문장 ${s}`;
    if (s) return `문장 ${s}개`;
    return `단어 ${w}개`;
  })();

  /* 복습할 카드가 없는 날은 새 카드만 배정돼서 고른 양보다 적다. 말없이 적게 주면 약속을 어긴 것 같아서 이유를 적는다. */
  const chosen = goalTotal(settings?.goals);
  /* 복습할 카드가 아직 없는 날(첫날) — 새 카드만으로 시작한다. 새 카드는 하루 최소 20장이라(FRESH_MIN)
     고른 분량보다 많을 수도 있어서, 분량과 견주지 않는다 */
  const freshOnly = (planNow?.assigned || 0) > 0 && back.assigned === 0;
  /* 머리 밑 N3 줄 — 코스를 안 열었어도 배운 단어 수는 안다. 「시작 전」에서 안 움직이면 진전이 안 보인다 */
  const learnedWords = Object.values(review || {}).filter((st) => st && st.lastSeen).length;
  /* 줄 이름은 내가 고른 목표(N5·N4·N3). 준비도 %는 N3 코스가 계산하는 것이라 목표가 N3 이상일 때만 쓴다 */
  const goalLevel = goalOf(settings);
  const showReady = Boolean(summary) && n3Included(goalLevel);
  const hello = HELLO[(streak.count || 0) % HELLO.length];
  const hasSession = session?.date === today && session.queue?.length > 0;
  /* ★ 큰 버튼은 퀘스트 순서를 따른다 ★ 하던 판이 지금 차례인 퀘스트의 것일 때만 「이어하기」다.
     다른 단계의 판(예: 쭉 퀴즈 차례인데 열어만 본 새 단어 판)이 남아 있다고 그걸 내밀면 아래 퀘스트 줄과 순서가 어긋난다.
     지금 차례가 없으면(퀘스트를 다 마쳤거나 흐름 밖) 전처럼 하던 판을 내민다. */
  const resuming = hasSession && (!flowNow || sessionStep === flowNow.key);
  const allDone = Boolean(planNow?.finished);
  const backlog = back.backlog;
  const trip = tripLabel(settings, today);
  /* 오늘의 퀘스트는 기존 계획과 N3 일일 진도에서 계산한다.
     별도 점수 저장을 두지 않아 기기 동기화와 기존 학습 기록을 그대로 쓴다. */
  /* ★ 한 번 마친 줄은 그날 계속 마친 것이다 ★ 「10개 더 배우기」나 뒤 단계에서 붙은 것은 덤으로 따로 적는다.
     안 그러면 다 마친 줄이 「20 / 30」으로 돌아가 덜 끝난 것처럼 보인다(lib/quests.js sealedProgress). */
  const backRow = sealedProgress(backLane.done, backLane.assigned, questSeal?.review);
  const freshRow = sealedProgress(freshLane.done, freshLane.assigned, questSeal?.fresh);
  const missions = [
    backLane.assigned > 0 && {
      key: 'review', title: '복습 미션',
      note: backRow.complete ? `오늘 복습을 모두 마쳤어요${backCarried > 0 ? ` · 못 외운 ${backCarried}개는 내일 다시` : ''}${backRow.extraTotal > backRow.extraDone ? ` · 더 할 수 있는 복습 ${backRow.extraTotal - backRow.extraDone}개` : ''}` : `남은 ${backLeft}개 · 복습 ${(lanes.review?.assigned || 0) - (lanes.review?.done || 0)} · 약점 ${(lanes.weak?.assigned || 0) - (lanes.weak?.done || 0)}`,
      done: backRow.done, total: backRow.total, icon: <IconRepeat />, onClick: onStartReview,
    },
    /* ★ 오늘의 문법 강의 ★ 복습 바로 다음 — 복습할 문법 문제 몇 개 → 새 강의 하나(설명 · 예문 · 비교 · 회화 · 문제) */
    lectureQuest && !lectureQuest.skipped && {
      key: 'lecture', title: '오늘의 문법 강의',
      note: lectureQuest.complete
        ? `오늘 강의를 마쳤어요${lectureInfo?.nextTitle ? ` · 다음 「${lectureInfo.nextTitle}」` : ''}`
        : [lectureInfo?.due ? `복습 문법 ${Math.min(3, lectureInfo.due)}개` : '', lectureInfo?.nextTitle ? `새 강의 「${lectureInfo.nextTitle}」` : '', lectureInfo?.nextSection || ''].filter(Boolean).join(' · ') || '설명 → 예문 → 문제로 문법 하나',
      done: lectureQuest.done, total: lectureQuest.total, icon: <IconBook />, onClick: onStartLecture,
      onSkip: onSkipLecture,
    },
    /* ★ 약점 퀴즈 ★ 약한 낱말 다섯 문제. 약점이 하나도 없고 오늘 푼 것도 없으면 줄이 안 뜬다 */
    weakQuiz && weakQuiz.total > 0 && {
      key: 'weakquiz', title: '약점 퀴즈',
      note: weakQuiz.complete ? '오늘 약점 퀴즈를 마쳤어요' : `약한 낱말 ${weakQuiz.total - weakQuiz.done}문제 남았어요`,
      done: weakQuiz.done, total: weakQuiz.total, icon: <IconFlame />, onClick: onStartWeakQuiz,
    },
    /* ★ 쭉 퀴즈 ★ 외운 것을 끊지 않고 이어서 열 문제. 외운 게 없으면 줄이 안 뜬다 */
    streamQuest && {
      key: 'streamquiz', title: '쭉 퀴즈',
      note: streamQuest.complete ? '오늘 쭉 퀴즈를 마쳤어요' : `외운 것을 이어서 ${streamQuest.total - streamQuest.done}문제 남았어요`,
      done: streamQuest.done, total: streamQuest.total, icon: <IconPlay />, onClick: onStartStreamQuest,
    },
    freshLane.assigned > 0 && {
      key: 'fresh', title: '새로 배우기',
      note: freshRow.complete ? `오늘 새 학습을 마쳤어요${freshRow.extraTotal ? ` · 더 배운 것 ${freshRow.extraDone} / ${freshRow.extraTotal}` : ''}` : freshMix,
      done: freshRow.done, total: freshRow.total, icon: <IconBook />, onClick: onStartWords,
    },
    /* ★ 외운 단어로 문법 활용 ★ 외운 단어로 만든 문장에서 문법 하나(처음 열흘은 여럿)를 확인한다. 하루 한 세트 */
    grammarQuest && !grammarQuest.skipped && {
      key: 'grammaruse', title: '외운 단어로 문법 활용',
      note: grammarQuest.complete
        ? `오늘 문법 활용을 마쳤어요${grammarInfo?.label ? ` · ${grammarInfo.label}` : ''}`
        : [grammarInfo?.label, grammarInfo?.note, grammarInfo?.progress].filter(Boolean).join(' · '),
      done: grammarQuest.done, total: grammarQuest.total, icon: <IconBook />, onClick: onStartGrammarQuest,
      onSkip: onSkipGrammarQuest,
    },
    /* ★ 문장 퀘스트 ★ 새 문장을 배우고 바로 조립해 본다. 새로 배우기에는 문장이 안 섞이니 새 문장은 여기로 들어온다.
       건너뛰면(skipped) 오늘 줄에서 빠진다 */
    sentenceQuest && !sentenceQuest.skipped && {
      key: 'sentencequest', title: '문장 퀘스트',
      note: sentenceQuest.complete ? '오늘 새 문장을 배웠어요' : `새 문장 ${sentenceQuest.total - sentenceQuest.done}개 · 배우고 조립해 봐요`,
      done: sentenceQuest.done, total: sentenceQuest.total, icon: <IconBook />, onClick: onStartSentenceQuest,
      onSkip: onSkipSentenceQuest,
    },
    /* ★ 오늘 랜덤 테스트 ★ 하루의 마지막. 오늘 만난 것을 다 섞어서 쉰 문제 */
    randomQuest && {
      key: 'randomtest', title: '오늘 랜덤 테스트',
      note: randomQuest.complete ? '오늘 랜덤 테스트를 마쳤어요' : `오늘 만난 것을 다 섞어서 ${randomQuest.count || 50}문제`,
      done: randomQuest.done, total: randomQuest.total, icon: <IconFlame />, onClick: onStartRandomTest,
    },
  ].filter(Boolean);
  const missionDone = missions.filter((m) => m.done >= m.total).length;
  /* 큰 버튼의 말 — 오늘 아무것도 안 했으면 「오늘 학습 시작」, 하나라도 했으면 「다음: ○○」. 둘째 줄은 그 단계에 남은 양 */
  const started = missions.some((m) => m.done > 0);
  const flowNote = (() => {
    if (!flowNow) return '';
    const k = flowNow.key;
    if (k === 'review') return `복습 ${backLeft}개 · 약 ${ctaMinutes}분`;
    /* 첫 줄이 「다음: 쭉 퀴즈」면 둘째 줄에서 이름을 또 말하지 않는다 */
    const named = (detail) => (started ? detail : `${flowNow.label} · ${detail}`);
    if (k === 'lecture') return named(lectureInfo?.nextTitle ? `새 강의 「${lectureInfo.nextTitle}」` : '설명 → 예문 → 문제로 문법 하나');
    if (k === 'weakquiz') return named(`약한 낱말 ${Math.max(0, (weakQuiz?.total || 0) - (weakQuiz?.done || 0))}문제`);
    if (k === 'stream') return named(`외운 것을 이어서 ${Math.max(0, (streamQuest?.total || 0) - (streamQuest?.done || 0))}문제`);
    if (k === 'fresh') return named(freshMix);
    if (k === 'grammar') return named([grammarInfo?.label, grammarInfo?.note].filter(Boolean).join(' · ') || '외운 단어로 문법 확인');
    if (k === 'sentence') return named(`새 문장 ${Math.max(0, (sentenceQuest?.total || 0) - (sentenceQuest?.done || 0))}개 · 배우고 조립해 봐요`);
    if (k === 'random') return named(`오늘 만난 것을 다 섞어서 ${randomQuest?.count || 50}문제`);
    return started ? '퀘스트를 다 마쳤어요 · 코스로 이어 가요' : flowNow.label;
  })();

  return (
    <HunterDashboard words={words} review={review} progress={progress} stats={stats} streak={streak} settings={settings} onOpen={onOpen} onSettings={onSettings} onReview={onOpenReview} onStartRegionExam={onStartRegionExam} onOpenProgress={onOpenProgress} homeResetKey={homeResetKey} onAsk={onAsk}>
      <div className="hunter-today-main">
      {/* 머리는 한 줄로. 여기에 장식을 얹으면 정작 눌러야 할 것이 아래로 밀린다 */}
      <div className="tdhead">
        <div className="th-body">
          <small>DAILY TRAINING · 하루 약 30분</small>
          <b>{hello}</b>
        </div>
        {streak.count > 0 && (
          <span className="th-streak"><IconFlame />{streak.count}일</span>
        )}
      </div>
      {trip && <div className="td-trip">{trip}</div>}

      {/* N3가 이 앱의 목표다 — 머리 밑에 한 줄. 열어 봤다고 오르지 않는다.
          준비도는 실제로 맞힌 결과에서만 나온다(코스가 적어 둔 요약). */}
      {/* 보기만 한다 — 코스로 들어가는 길은 학습 탭의 「N3 학습하기」 하나다.
          입구가 여럿이면 어느 것이 맞는 길인지 매번 고르게 된다. */}
      {onOpenN3 && (
        <div className="hm-goal" data-ready={summary ? summary.ready : ''}>
          <span className="hg-lab">JLPT {goalLevel}</span>
          <span className="hg-bar"><i style={{ width: `${showReady ? readyShown(summary) : 0}%` }} /></span>
          <b className="hg-pct">{showReady ? `${readyShown(summary)}%` : (learnedWords > 0 ? `${learnedWords}단어 배움` : '시작 전')}</b>
        </div>
      )}

      {/* ★ 누를 것은 하나 ★ 하던 게 있으면 이어하기, 없으면 오늘 학습 시작.
          복습이 남았으면 복습(약점 포함)만 돈다. 새 단어는 새로 배우기 퀘스트에서 —
          복습이 없는 날만 새로 배우기부터 시작한다. */}
      {(!allDone || flowNow) && (
        <button className="bigcta" data-step={resuming ? 'resume' : (flowNow?.key || 'start')} onClick={resuming ? onResume : (flowNow ? flowNow.go : onStartAll)}>
          <span className="bc-icon"><IconPlay /></span>
          <span className="bc-body">
            <b>{resuming ? '이어하기' : (flowNow && started ? `다음: ${flowNow.label}` : '오늘 학습 시작')}</b>
            <span>
              {resuming
                ? `${resumeLabel || '학습'} · ${session.round}회독 · ${session.queue.length}개 남음`
                : flowNow
                  ? flowNote
                  : (planNow?.assigned > 0
                    /* 큰 버튼은 복습부터 한다(새 단어는 새로 배우기 퀘스트에서). 복습이 없는 날만 새로 배우기부터 */
                    ? `${backLeft > 0 ? '복습' : '새로 배우기'} ${ctaCount}개 · 약 ${ctaMinutes}분`
                    : '오늘 배정된 게 없어요 — 학습 탭에서 골라 보세요')}
            </span>
          </span>
          <IconChevron className="chev" />
        </button>
      )}
      {/* 지금 차례가 아닌 판이 남아 있으면 큰 버튼 밑에 작게 둔다 — 길은 남기되 순서를 어지럽히지 않는다 */}
      {hasSession && !resuming && (
        <button className="td-resume-other" onClick={onResume}>
          하던 판 이어하기 · {resumeLabel || '학습'} {session.queue.length}개 남음
        </button>
      )}

      {!allDone && freshOnly && !resuming && (
        <p className="td-firstnote">오늘은 복습할 카드가 없어서 새 카드 {planNow.assigned}장으로 시작해요. 복습이 생기면 고른 분량({chosen}장)만큼 복습도 같이 나와요.</p>
      )}

      {/* ★ 계획을 다 하면 거기서 끝이다 ★ 더 하고 싶으면 명시적으로 늘린다. */}
      {allDone && (
        <div className="td-done">
          {/* 카드만 끝났고 퀘스트가 남았으면 「오늘 학습 완료」라고 하지 않는다 — 위에 남은 퀘스트가 보이는데 다 했다고 하면 어긋난다 */}
          <b>{flowNow ? '오늘 카드 학습 완료' : '오늘 학습 완료'}</b>
          <span>{flowNow
            ? `오늘 정한 카드 ${planNow.assigned}개를 마쳤어요. 남은 퀘스트는 위 버튼으로 이어 가요.`
            : `오늘 정한 ${planNow.assigned}개를 마쳤어요. 내일 복습으로 다시 만나요.`}</span>
          <button className="ghost-btn td-more" onClick={() => onLearnMore(10)}>
            10개 더 배우기
          </button>
        </div>
      )}

      {/* 오늘의 퀘스트 — 기존 학습 큐와 N3 일일 단계를 한곳에서 보여 준다. */}
      {missions.length > 0 && (
        <section className="td-quest" aria-labelledby="tdq-title">
          <div className="tdq-head">
            <div>
              <small>HUNTER QUEST</small>
              <h2 id="tdq-title">오늘의 퀘스트</h2>
            </div>
            <b className="tdq-score">{missionDone}<span> / </span>{missions.length}</b>
          </div>
          <div className="tdq-list tdlist">
            {missions.map((mission, index) => {
              const complete = mission.done >= mission.total;
              const percent = Math.round((mission.done / mission.total) * 100);
              return (
                <Fragment key={mission.key}>
                <button
                  className={'tdq-row tdtask slim' + (complete ? ' complete done' : '')}
                  onClick={mission.onClick}
                  aria-label={mission.title + ', ' + mission.done + ' / ' + mission.total + ', ' + mission.note}
                >
                  <span className="tdq-mark">{complete ? <IconCheck /> : index + 1}</span>
                  <span className="tdq-icon">{mission.icon}</span>
                  <span className="tdq-body">
                    <b>{mission.title}</b>
                    <small>{mission.note}</small>
                    <span className="tdq-meter" aria-hidden="true"><i style={{ width: percent + '%' }} /></span>
                  </span>
                  {/* 남은 개수가 아니라 「한 개 / 전체」 — 끝낸 줄이 0개로 보이면 안 한 것처럼 읽힌다 */}
                  <span className="tdq-count"><b>{Math.min(mission.done, mission.total)}</b><i> / {mission.total}</i></span>
                  <IconChevron className="chev" />
                </button>
                {/* 오늘은 건너뛰기 — 줄을 누르는 단추와 따로 둔다(단추 안에 단추를 넣을 수 없다) */}
                {mission.onSkip && !complete && (
                  <button type="button" className="tdq-skip" data-skip={mission.key} onClick={mission.onSkip}>오늘은 건너뛰기</button>
                )}
                </Fragment>
              );
            })}
          </div>
          {lectureQuest?.skipped && (
            <p className="tdq-skipped" data-skip="lecture">문법 강의는 오늘 건너뛰었어요. <button type="button" className="tdq-undo" onClick={onUndoSkipLecture}>되돌리기</button></p>
          )}
          {grammarQuest?.skipped && (
            <p className="tdq-skipped" data-skip="grammaruse">문법 활용은 오늘 건너뛰었어요. <button type="button" className="tdq-undo" onClick={onUndoSkipGrammarQuest}>되돌리기</button></p>
          )}
          {sentenceQuest?.skipped && (
            <p className="tdq-skipped" data-skip="sentencequest">문장 퀘스트는 오늘 건너뛰었어요. <button type="button" className="tdq-undo" onClick={onUndoSkipSentenceQuest}>되돌리기</button></p>
          )}
        </section>
      )}

      </div>
      <div className="hunter-today-secondary">
      {/* N3 코스 입구는 학습 탭의 「N3 학습하기」 하나다 — 여기에는 두지 않는다(머리 밑 준비도 한 줄은 보기만 한다). */}
      {/* 예정량을 다 못 담은 복습과 선택 문법은 기존처럼 바로 접근할 수 있다. */}
      {backLeft === 0 && backlog > 0 && (
        <button className="tdtask slim hm-backlog" onClick={onOpenReview}>
          <span className="tt-icon"><IconRepeat /></span>
          <span className="tt-body"><b>{backLane.assigned > 0 ? '더 복습할 수도 있어요' : '밀린 복습'}</b><span className="tt-note">오늘 안 담은 복습 {backlog}개 · 복습 탭에서</span></span>
          <IconChevron className="chev" />
        </button>
      )}

      {/* 오답 복습 지름길 — 오답노트는 복습 화면(오답 다시 풀기)에 한 곳이다. 여기는 거기로 가는 짧은 줄만 둔다 */}
      {wrongCount > 0 && (
        <button className="tdtask slim hm-wrong" onClick={onOpenWrong}>
          <span className="tt-icon"><IconRepeat /></span>
          <span className="tt-body"><b>오답 복습 {wrongCount}문제 시작</b><span className="tt-note">틀린 문제를 다시 풀어요 · 복습 화면의 오답 칸으로</span></span>
          <IconChevron className="chev" />
        </button>
      )}

      <div className="tdlist">
        <button className={'tdtask slim tdq-bonus' + (grammarLeft === 0 ? ' done' : '')} onClick={onOpenGrammar}>
        <span className="tt-icon"><IconGrid /></span>
        <span className="tt-body">
          <b>보너스 수련 · 오늘의 문법</b>
          <span className="tt-note">{grammarLeft > 0 ? (grammarNext || ('아직 안 본 것 ' + grammarLeft + '개')) : '한 바퀴 돌았어요'} · 선택 미션</span>
        </span>
        {grammarLeft === 0 ? <span className="tt-done"><IconCheck /></span> : <span className="tt-count"><b>{grammarLeft}</b>개</span>}
        </button>
      </div>
      </div>
    </HunterDashboard>
  );
}
