import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  IconSpeaker, IconRewind, IconCheck, IconX, IconPlus, IconArrowLeft, IconEye, IconBulb, IconTriangle,
  IconChat,
} from '../components/Icons.jsx';
import MicButton from '../components/MicButton.jsx';
import MemoBox from '../components/MemoBox.jsx';
import AskSheet from '../components/AskSheet.jsx';
import HunterTutor from '../components/HunterTutor.jsx';
/* 머리와 완주 카드는 제 파일로 — 이 파일이 700줄이라 떼어 냈다. 동작은 그대로다 */
import StudyHeader from './study/StudyHeader.jsx';
import FinishCard, { finishPrimary } from './study/FinishCard.jsx';
import { readingText, speakJapanese, speakSlow } from '../lib/tts.js';
import { cardSpeech } from '../lib/jptext.js';
import { releaseMic } from '../lib/stt.js';
import { kanaToHangul } from '../lib/hangul.js';
import { STEP, STEP_HINT, STEP_LABEL, facetForStep, hidesFront, needsSound, settingsForStep, stepFor, stepForFacet } from '../lib/steps.js';
import { useHotkeys, useHasKeyboard } from '../lib/useHotkeys.js';
import KeyboardHelp from '../components/KeyboardHelp.jsx';
import { stepOfDeck } from '../lib/dayflow.js';
import { normalizeGoals } from '../lib/daily.js';
import {
  VERDICT, advanceSession, buildDailySession, buildNextRound, buildRound1, facetLevels, isWeak, isWordCard, nextRoundOf,
  facetsEven, selfKnownLabel, stateOf, todayKey, weakestFacet, withFacets,
} from '../lib/review.js';
/* 끝 화면이 뜬 뒤 Enter를 받기까지 두는 틈 — 마지막 카드를 판정한 Enter가 이어져 끝 화면을 건너뛰지 않게 */
const FINISH_ENTER_WAIT_MS = 500;


/* 읽어 줄 때는 한자가 아니라 가나를 보낸다.
 * 한자 한 글자만 던지면 음성 엔진이 음독을 고르기 쉽다 — 「海」를 うみ가 아니라
 * 海鮮처럼 カイ로 읽어 버린다. 가나는 읽는 법 그 자체라 헷갈릴 여지가 없고,
 * 어차피 우리가 외우게 하려는 것도 그 소리다. */
/* 문법 카드는 조사 は · へ를 소리 나는 대로(わ · え) — lib/jptext.js cardSpeech */
function readingOf(word) {
  return cardSpeech(word);
}

// 카드 앞/뒷면에 무엇을 띄울지. 회독 방향과 "히라가나를 읽을 수 있는지"에 따라 달라진다.
function facesOf(word, settings) {
  const beginner = settings.canReadKana === false;

  if (settings.direction === 'mean-kanji') {
    return {
      front: { main: word.mean, sub: null, isKo: true },
      back: { main: word.kanji, sub: word.kana },
      speak: readingOf(word),
    };
  }
  if (settings.direction === 'kanji-kana') {
    return {
      front: { main: word.kanji, sub: null },
      back: { main: word.kana, sub: word.mean },
      speak: readingOf(word),
    };
  }
  // 기본: 한자 → 뜻. 가나를 못 읽으면 앞면을 히라가나로 바꿔 카드가 그림이 되지 않게 한다.
  // 이때 앞면이 이미 가나이므로 읽는 법을 또 붙이지 않고, 한자는 뒷면에서 보여준다.
  if (beginner) {
    return {
      front: { main: word.kana, isKana: true },
      back: { main: word.mean, sub: word.kanji === word.kana ? null : word.kanji },
      speak: readingOf(word),
    };
  }
  return {
    front: { main: word.kanji },
    back: { main: word.mean, sub: word.kana },
    speak: readingOf(word),
  };
}

/* 판정 음성이 끝나기를 기다리는 시간. 단어 한 개 길이면 충분하다. */
const JUDGE_SPEAK_GAP = 950;

/* 글자 수에 따라 카드 앞면 크기를 고른다.
 *
 * 앞면은 단어 한두 글자를 크게 보여 주려고 52px 한 줄로 못 박혀 있었다.
 * 그 자리에 문장이 들어오자 「子供料金はありますか。」가 좌우로 삐져나갔다 —
 * 390px 화면에서 양쪽으로 306px씩, 가로 스크롤도 안 돼서 앞글자를 못 읽었다.
 * 2.6배라 크기만 줄여서는 안 되고 줄바꿈이 같이 필요하다. */
function sizeOf(text) {
  const n = String(text || '').length;
  if (n <= 6) return 'len-s';
  if (n <= 12) return 'len-m';
  return 'len-l';
}

export default function Study({
  deck, review, settings, session, bookmarks, memos, onSaveMemo,
  asks, onAsks, onAddWord,
  onReviewChange, onSessionChange, onSettingsChange, onBookmark, onClose, onNext, onToast,
  /* 하루 흐름 — 다음 단계(flowNext)와 「10개 더」(onMore). 없으면 예전 그대로 */
  flowNext, onMore, onFinished,
  /* 「홈으로」 — 닫기(onClose)는 오던 자리로 돌아가지만, 판을 끝내고 누르는
     홈으로는 글자 그대로 홈이어야 한다. 복습 탭에서 시작했어도 끝나면 홈에서
     오늘 진도가 오른 것을 본다. 없으면 닫기로 대신한다. */
  onHome = null,
}) {
  const cards = deck.cards;
  const byId = useMemo(() => new Map(cards.map((w) => [w.id, w])), [cards]);

  /* "뒤집었다"를 boolean으로 들고 있으면 카드가 바뀐 뒤에도 한 박자 동안 true로 남는다.
   * 그 틈에 자동 음성이 돌아 아직 뒤집지도 않은 다음 카드의 정답을 읽어 버렸다.
   * 그래서 "어느 카드의 몇 번째 방문을 뒤집었는지"를 들고, revealed는 거기서 끌어낸다.
   * 카드가 바뀌는 즉시 같은 렌더에서 false가 되므로 틈이 없다. */
  const [revealedFor, setRevealedFor] = useState(null);
  const [peekKana, setPeekKana] = useState(false);
  const [showExample, setShowExample] = useState(false);
  const [asking, setAsking] = useState(false);      // 궁금한 거 물어보는 창
  const [locked, setLocked] = useState(false);   // 카드 전환 중 연타로 오판정되는 것을 막는다
  const [finished, setFinished] = useState(null);
  /* 시작하자마자 문제가 뜨면 뭘 하는 판인지 모른 채로 들어간다.
     오늘의 학습처럼 앱이 짜 준 판은 한 장 먼저 보여 준다. */
  const [introSeen, setIntroSeen] = useState(false);
  const history = useRef([]);
  /* 끝나고 보여 줄 결과. 판정할 때마다 세어 둔다 — 회독 기록에서 되짚으면
     오늘 이 판에서 무엇을 눌렀는지가 아니라 카드의 누적 상태가 나온다. */
  const tally = useRef({ known: 0, vague: 0, unknown: 0, master: 0 });
  const startedAt = useRef(Date.now());
  const micTrigger = useRef(null);   // M키로 단어 마이크를 켜고 끈다
  const hasKeyboard = useHasKeyboard();

  // 학습을 끝내면 마이크를 실제로 놓아 준다 — 안 그러면 녹음 표시등이 계속 켜져 있다
  useEffect(() => releaseMic, []);

  // 세션이 없으면 새로 만든다. 이어하기는 App이 넘겨준 session을 그대로 쓴다.
  useEffect(() => {
    if (session && session.deckId === deck.id && session.date === todayKey()) {
      /* 이 덱이 못 찾는 카드가 큐에 남아 있으면 화면이 빈 채로 멈춘다.
         실제로 그랬다 — 하던 판이 있는데 시작을 다시 눌러 큐를 새로 짜면
         옛 세션의 남은 카드가 새 덱에 없었고, 나갈 길도 없었다. */
      const clean = session.queue.filter((id) => byId.has(id));
      if (clean.length !== session.queue.length) {
        onSessionChange({
          ...session,
          queue: clean,
          roundIds: (session.roundIds || []).filter((id) => byId.has(id)),
        });
      }
      return;
    }

    // 오늘 학습 덱만 "복습 섞기 + 신규"로 짠다.
    // 복습 덱·취약 덱은 이미 추려진 목록이라 그대로 다 돈다.
    const ids = cards.map((w) => w.id);
    /* 큐를 밖에서 짜서 넘겨줄 수 있다. 「오늘의 학습」이 그렇다 —
       복습·약점·신규를 섞고 순서까지 잡아 놓은 걸 여기서 다시 섞으면
       그 계산이 통째로 헛것이 된다. */
    const queue = deck.queue
      ? deck.queue.filter((id) => byId.has(id))
      : deck.daily
        ? buildDailySession(ids, review, {
          goal: normalizeGoals(settings.goals ?? settings.dailyGoal).fresh,
          shuffle: settings.shuffle,
        }).queue
        : buildRound1(ids, review, { size: 0, shuffle: settings.shuffle });

    onSessionChange({
      deckId: deck.id,
      label: deck.label,
      round: 1,
      queue,
      roundIds: queue,
      reinserted: [],
      done: 0,
      total: queue.length,
      date: todayKey(),
    });
    history.current = [];
    /* 완주 화면을 내린다. 판이 끝난 자리에서 「다음」을 눌러 새 판으로 넘어가면
       이 화면은 그대로 남는다 — 덱만 바뀌고 이 컴포넌트는 안 새로 만들어져서다.
       그러면 다음 판이 시작됐는데 앞 판의 결과가 계속 떠 있다. */
    setFinished(null);
    setIntroSeen(false);
    tally.current = { known: 0, vague: 0, unknown: 0, master: 0 };
    startedAt.current = Date.now();
    // deck이 바뀔 때만 새 세션을 만든다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck.id, deck.rev]);

  const currentId = session?.queue?.[0];
  const word = currentId ? byId.get(currentId) : null;

  /* 앱이 짜 준 판(오늘의 학습)에서만 단계를 올린다. 골라 들어간 판에서는
     사용자가 설정한 방향을 그대로 지킨다 — 「나는 한→일로만 볼래」를
     앱이 마음대로 바꾸면 안 된다. */
  /* 세 칸이 있는 낱말은 오늘 제일 약한 칸을 묻는다(뜻 · 읽기 · 떠올리기). 칸이 없는 카드(문장 · 문법)는 예전처럼 연속 정답 수로 */
  const wordSt = word ? stateOf(review, word.id) : null;
  const facetSt = word && isWordCard(word) ? withFacets(review[word.id], word) : null;
  const step = deck.stepped && word
    ? (facetSt?.fx && !facetsEven(facetSt)
      ? stepForFacet(weakestFacet(facetSt, todayKey(), { canListen: settings.autoTTS !== false }), { meanLevel: facetSt.fx.mean?.lv || 0, canListen: settings.autoTTS !== false })
      /* 세 칸이 고르면 예전처럼 돌아가며(읽기 → 읽는 법 → 듣기 → 한→일 → 소리 내어) — 듣기 연습이 사라지지 않게 */
      : stepFor(wordSt.streak, { canListen: settings.autoTTS !== false }))
    : null;
  const view = step ? settingsForStep(settings, step) : settings;
  const faces = word ? facesOf(word, view) : null;
  const covered = step ? hidesFront(step) : false;
  const showingIntro = Boolean(deck.intro && !introSeen && session?.deckId === deck.id && session.done === 0);
  const studyReady = Boolean(word && session?.deckId === deck.id && !showingIntro && !finished);

  // 같은 카드가 몰라요로 다시 나오면 done이 달라져 새 방문으로 친다
  const visitKey = `${currentId}:${session?.done ?? 0}`;
  const revealed = revealedFor === visitKey;
  const reveal = () => setRevealedFor(visitKey);

  /* ★ 자기평가는 답을 보고 나서 ★
   *
   * 여태 판정 버튼과 숫자 단축키가 답을 열기 전에도 그대로 동작했다. 「판정은
   * 언제든 누를 수 있다 — 아는 단어를 확인시키려고 한 번 더 두드리게 하면 그
   * 두드림이 전부 마찰이 된다」는 이유였는데, 그 마찰을 없앤 대가가 컸다.
   * 답을 안 보고 누르면 「떠올렸나」가 아니라 「떠올린 것 같나」를 적게 되고,
   * 그러면 회독 기록이 실력을 안 재게 된다 — 간격을 정하는 게 그 기록이다.
   *
   * 그래서 기본은 답을 보고 판정한다. 대신 옛 방식을 지운 건 아니다.
   * 익숙해진 사람은 설정에서 빠른 판정을 켜서 예전처럼 쓴다. */
  const canJudge = revealed || Boolean(settings.quickJudge);

  const speakCurrent = useCallback(() => {
    if (faces?.speak) speakJapanese(faces.speak, settings.speechRate);
  }, [faces, settings.speechRate]);

  /* 자동 음성은 앞면이 일본어일 때만 의미가 있다(뜻→한자 방향에서는 정답을 흘리게 된다).
   *
   * revealed가 의존성에 들어 있어야 "뜻→한자"에서 뒤집은 뒤에 읽어 줄 수 있는데,
   * 그대로 두면 카드를 뒤집었다가 판정할 때 두 번 읽는다 — 다음 카드로 넘어가며
   * currentId가 바뀌어 한 번, 곧이어 revealed가 false로 돌아가며 또 한 번.
   * 그래서 "이번에 넘긴 카드"마다 한 번만 읽도록 표시를 남긴다.
   * done을 함께 쓰는 이유는 몰라요로 같은 카드가 다시 나왔을 때는 또 읽어야 하기 때문이다. */
  const spokenFor = useRef(null);
  // 판정할 때 읽어 준 시각. 다음 카드의 자동 음성이 그 소리를 끊지 않게 잠깐 양보시킨다.
  const judgeSpokeAt = useRef(0);
  useEffect(() => {
    // 듣기 단계는 소리가 전부다 — 안 내면 화면에 아무것도 없다
    if (!studyReady || (!settings.autoTTS && !needsSound(step))) return;
    if (view.direction === 'mean-kanji' && !revealed) return;
    /* 「답 낸 뒤」(설정 → 읽어 주는 때)면 뒤집어 답을 볼 때 읽는다. 듣기 단계는 소리가 문제라 처음에 */
    if (settings.ttsWhen === 'end' && !revealed && !needsSound(step)) return;
    if (spokenFor.current === visitKey) return;   // 한 방문에 한 번만
    spokenFor.current = visitKey;

    // 방금 판정 음성이 나갔다면 그게 끝날 때까지 기다렸다가 읽는다.
    // 카드가 또 넘어가면 정리 함수가 예약을 지워서 뒤늦게 울리는 일이 없다.
    const wait = JUDGE_SPEAK_GAP - (Date.now() - judgeSpokeAt.current);
    if (wait > 0) {
      const timer = setTimeout(speakCurrent, wait);
      return () => clearTimeout(timer);
    }
    speakCurrent();
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visitKey, revealed, studyReady]);

  useEffect(() => {
    setPeekKana(false);
    setShowExample(false);
  }, [currentId]);

  const judge = (verdict) => {
    if (!word || locked) return;
    // 판정은 언제든 누를 수 있다. 아는 단어를 확인시키려고 한 번 더 두드리게 하면
    // 아는 것만 많은 회독에서 그 두드림이 전부 마찰이 된다. 내 기록은 내가 정한다.
    setLocked(true);

    // 답을 고른 순간의 발음 확인. 아는 줄 알았는데 소리가 다른 경우를 여기서 잡는다.
    /* 눈으로만 푸는 중(소리 끔)이면 이것도 안 읽는다 — 듣기 단추를 눌렀을 때만 소리가 난다 */
    if (settings.speakOnJudge && settings.autoTTS !== false) {
      speakCurrent();
      judgeSpokeAt.current = Date.now();
    }

    judgedIds.current.add(word.id);
    history.current.push({
      cardId: word.id,
      prevReview: review[word.id],
      prevSession: session,
      verdict,
      /* 어느 날 통계에 올렸는지 적어 둔다. 자정을 넘겨 되돌릴 때 오늘에서
         빼면 어제 올린 것이 오늘에서 사라진다. */
      day: todayKey(),
    });

    /* 낱말이면 세 칸을 붙인 기록 위에서, 지금 단계가 묻는 칸에 판정을 넣는다 */
    const base = facetSt ? { ...review, [word.id]: facetSt } : review;
    const result = advanceSession(session, base, word.id, verdict, todayKey(), facetSt ? facetForStep(step, view) : null);
    /* 카드 id를 같이 넘긴다 — 오늘 계획이 「무엇을」 끝냈는지 알아야
       같은 카드를 세 번 만나도 완료 수가 한 번만 오른다. */
    onReviewChange(result.progress, verdict, word.id);
    tally.current[verdict] = (tally.current[verdict] || 0) + 1;

    /* ★ 새로 배우기는 전부 「알아요」가 될 때까지 돈다 ★ 다른 판은 3회독까지만 돌고 남은 것을 내일로 넘기는데,
       처음 배우는 낱말은 「몰라요」인 채로 넘어가면 배운 것이 아니다. 끝까지 외운 뒤에 테스트로 이어진다(App의 배운 단어 테스트). */
    const next = nextRoundOf(result.session, result.progress, untilClear ? Infinity : undefined);
    if (next.kind === 'continue') {
      onSessionChange(result.session);
    } else if (next.kind === 'next') {
      onSessionChange(next.session);
      onToast(`${next.session.round}회독 시작 — 남은 ${next.session.queue.length}개`);
    } else {
      onSessionChange(null);
      /* 3회독 뒤에도 남은 카드 — 내일 복습으로 넘어간다. 오늘 계획에서는 「넘김」으로 적게 id를 같이 넘긴다 */
      const carriedIds = next.reason === 'carryover' ? buildNextRound(result.session.roundIds || [], result.progress) : [];
      onFinished?.(deck.id, { reason: next.reason, ids: [...judgedIds.current], carried: carriedIds });
      setFinished({
        done: result.session.done,
        reason: next.reason,
        carried: next.carried || 0,
        /* 「장」과 「번」을 갈라 둔다. done은 누른 횟수라 몰라요가 섞이면
           카드 수보다 커진다 — 그걸 「n장 학습」이라 부르면 거짓말이 된다. */
        total: session.total || 0,
        cleared: Math.max(0, (session.total || 0) - (next.carried || 0)),
        tally: { ...tally.current },
        minutes: Math.max(1, Math.round((Date.now() - startedAt.current) / 60000)),
      });
    }

    /* 「한 달 뒤」를 적어 두었는데 이 판정이 잡는 복습일은 180일 뒤였다.
       게다가 이건 자가 신고라 졸업이 아니다 — 실제 상태에서 문구를 만든다. */
    if (verdict === VERDICT.MASTER) {
      onToast(selfKnownLabel(stateOf(result.progress, word.id)));
    }
    setTimeout(() => setLocked(false), 220);
  };

  const undo = () => {
    const last = history.current.pop();
    if (!last) return;
    if (last.verdict && tally.current[last.verdict] > 0) tally.current[last.verdict] -= 1;
    const nextReview = { ...review };
    if (last.prevReview) nextReview[last.cardId] = last.prevReview;
    else delete nextReview[last.cardId];
    /* 되돌리면 완료도, 활동 수도 물러야 한다. 판정을 같이 넘기는 이유가
       뒤엣것이다 — 무엇을 물리는지 알아야 그 칸에서 뺄 수 있다. */
    onReviewChange(nextReview, last.verdict, last.cardId, { undo: true, day: last.day });
    onSessionChange(last.prevSession);
    setFinished(null);
    onToast('직전 판정을 되돌렸어요');
  };

  /* 판정만 키에 걸어 두면 카드마다 손이 마우스로 돌아간다.
   * 아래쪽 보조 동작까지 다 걸어야 키보드만으로 한 바퀴가 돈다.
   *
   * 물어보는 창이 열려 있으면 다 끈다. 창 안에서 버튼을 한 번 누르면 초점이
   * 글상자를 떠나는데, 그 상태로 3을 치면 「알아요」가 눌린다 — 물어보다가
   * 카드가 판정돼 버린다. Esc는 창만 닫는다. */
  /* 끝 화면에서도 Enter로 넘어간다 — 가장 큰 단추(다음 단계 · 10개 더 · 오늘로)와 같은 일을 한다.
     마지막 카드를 Enter로 판정한 손이 그대로 한 번 더 눌러 끝 화면을 못 보고 지나가지 않게, 뜨고 나서 잠깐은 안 받는다 */
  /* 이 판에서 판정한 카드들 — 끝나면 이것들로 테스트를 낸다(새로 배우기) */
  const judgedIds = useRef(new Set());
  const untilClear = stepOfDeck(deck?.id) === 'fresh';
  const finishShown = useRef(0);
  useEffect(() => { if (finished) finishShown.current = Date.now(); }, [finished]);
  const finishEnter = () => {
    if (Date.now() - finishShown.current < FINISH_ENTER_WAIT_MS) return;
    finishPrimary({ finished, deck, onNext, flowNext, onMore, onHome, onClose })?.();
  };
  useHotkeys(finished ? { Enter: finishEnter, ArrowLeft: () => { if (history.current.length) undo(); }, Backspace: () => { if (history.current.length) undo(); }, Escape: onClose }
    : showingIntro ? { Enter: () => setIntroSeen(true), Escape: onClose }
    : asking ? { Escape: () => setAsking(false) }
      : !studyReady ? { Escape: onClose } : {
    ' ': speakCurrent,
    Space: (e) => e.shiftKey && faces ? speakSlow(faces.speak) : speakCurrent(),
    Enter: () => (revealed ? judge(VERDICT.KNOWN) : reveal()),
    /* 답을 열기 전에 숫자를 치면 판정이 아니라 뒤집기다. 손이 1·2·3에 가 있는
       사람이 실수로 기록을 남기는 일을 막는다 — 빠른 판정을 켜면 예전대로다. */
    1: () => (canJudge ? judge(VERDICT.UNKNOWN) : reveal()),
    2: () => (canJudge ? judge(VERDICT.VAGUE) : reveal()),
    3: () => (canJudge ? judge(VERDICT.KNOWN) : reveal()),
    0: () => (canJudge ? judge(VERDICT.MASTER) : reveal()),
    ArrowLeft: undo,
    Backspace: undo,
    /* 뒤집기를 4에도 건다. 판정이 1·2·3이라 손이 거기 가 있는데, 뒤집으려고
       매번 Enter까지 건너가면 그 거리가 카드마다 쌓인다. */
    4: reveal,
    ArrowDown: reveal,
    Escape: onClose,
  });

  /* 완주 화면이 세션 검사보다 먼저다.
   * 마지막 장을 판정하면 session을 null로 지우는데, 그 검사를 먼저 하면
   * 완주 화면에 닿기도 전에 null을 반환해서 화면이 통째로 비어 버린다. */
  if (finished) {
    return (
      <FinishCard
        finished={finished}
        deck={deck}
        settings={settings}
        onClose={onClose}
        onHome={onHome}
        onNext={onNext}
        flowNext={flowNext}
        onMore={onMore}
        onUndo={history.current.length ? undo : null}
        hasKeyboard={hasKeyboard}
      />
    );
  }

  // 훅을 모두 부른 뒤에 그린다 — 세션 준비 전에 일찍 빠져나가면 훅 순서가 어긋난다.
  if (!session || session.deckId !== deck.id) return null;

  if (showingIntro) {
    const { total, review: rv, weak, fresh, minutes } = deck.intro;
    return (
      <div className="study intro">
        <div className="si-wrap">
          <HunterTutor guide="satotsu" scene="island" title="오늘의 수련 안내" line="아래 학습 구성을 확인한 뒤 시작하세요. 준비되면 첫 카드로 안내하겠습니다." compact />
          <div className="si-label">{deck.label}</div>
          <div className="si-total"><b>{total}</b>개</div>
          <div className="td-mix">
            <div className="td-cell"><b>{rv}</b><span>복습</span></div>
            <div className="td-cell"><b>{weak}</b><span>약점</span></div>
            <div className="td-cell"><b>{fresh}</b><span>신규</span></div>
          </div>
          <div className="si-time">약 {minutes}분</div>
          <button className="bigstart" onClick={() => setIntroSeen(true)}>
            <span className="bs-t">시작하기{hasKeyboard && <kbd className="inline-key">Enter</kbd>}</span>
          </button>
          <button className="ghost-btn si-back" onClick={onClose}>나중에</button>
        </div>
      </div>
    );
  }

  if (!word) {
    /* 여기는 막다른 길이 되면 안 된다. 무슨 이유로 카드를 못 찾았든
       정리하고 나갈 수 있어야 한다 — 예전엔 빈 화면에 갇혔다. */
    return (
      <div className="study">
        <StudyHeader session={session} deck={deck} onClose={onClose} onUndo={null} />
        <div className="finish">
          <div className="fin-badge">🎉</div>
          <h2>오늘은 여기까지</h2>
          <p className="fin-lines">
            <span>{deck.label} · {session?.done || 0}번 봤어요</span>
            <span>남은 건 내일 복습 큐에서 다시 만나요</span>
          </p>
          <button className="submit-btn" onClick={() => { onSessionChange(null); (onHome || onClose)(); }}>오늘로</button>
        </div>
      </div>
    );
  }

  const bookmarked = bookmarks.includes(word.id);
  const st = stateOf(review, word.id);
  const hangul = settings.hangulPron ? kanaToHangul(word.kana) : null;
  /* 취약 카드는 읽는 법을 첫 글자만. 눌러 열 수 있으니 막는 게 아니라 늦추는 것이다. */
  const hideTail = isWeak(st) && step === STEP.READ && !peekKana && word.kana.length > 1;

  return (
    <div className="study">
      <StudyHeader
        session={session}
        deck={deck}
        onClose={onClose}
        onUndo={history.current.length ? undo : null}
        hasKeyboard={hasKeyboard}
        sound={settings.autoTTS !== false}
        onSound={onSettingsChange}
        onToast={onToast}
      />

      {/* 단어인지 문장인지를 표시에 남긴다. 화면은 이미 글자 크기로 구별하는데
          그건 사람 눈에만 보인다 — 검사가 「새로 배우는 단어」를 짚으려면
          카드에 그 종류가 적혀 있어야 한다. */}
      <div className="studycard" data-kind={word.kind === 'sentence' ? 'sentence' : 'word'} onClick={() => !revealed && reveal()}>
        <div className="sc-top">
          {step && <span className="sc-step">{STEP_LABEL[step]}</span>}
          {isWeak(st) && <span className="sc-weak">취약</span>}
          <button
            className="sc-speak"
            onClick={(e) => { e.stopPropagation(); speakCurrent(); }}
            aria-label="발음 듣기"
          >
            <IconSpeaker />
            {hasKeyboard && <kbd className="corner-key">Space</kbd>}
          </button>
        </div>

        {covered && !revealed ? (
          /* 듣기 단계 — 글자를 보여 주면 듣기가 아니라 읽기가 된다.
             여기를 버튼으로 두면 카드 탭을 먹어서 안 뒤집힌다.
             다시 듣기는 위 모서리 버튼이 이미 맡고 있다. */
          <div className="sc-main sc-hear" aria-label="소리를 듣고 뜻을 떠올려 보세요">
            <IconSpeaker />
          </div>
        ) : (
          <div className={`sc-main${faces.front.isKo ? ' ko' : ''} ${sizeOf(faces.front.main)}`} lang={faces.front.isKo ? 'ko' : 'ja'}>
            {faces.front.main}
          </div>
        )}

        {/* 앞면에서 읽는 법만 살짝 확인 — 뜻을 보기 전 단계.
            앞면이 이미 가나면 확인할 게 없으므로 한글 발음만 붙인다. */}
        {!revealed && faces.front.isKana && hangul && (
          <div className="sc-kana"><span className="sc-hangul">{hangul}</span></div>
        )}
        {!revealed && !covered && !faces.front.isKana && view.direction !== 'mean-kanji' && !view.showKana && !peekKana && (
          <button className="sc-peek" onClick={(e) => { e.stopPropagation(); setPeekKana(true); }}>
            <IconEye /> 히라가나 보기
          </button>
        )}
        {!revealed && !covered && !faces.front.isKana && (peekKana || view.showKana) && (
          <div className="sc-kana">
            {/* 많이 틀린 카드는 첫 글자만 준다.
                취약 카드는 연속 정답이 0이라 늘 「읽기」로 나오는데, 그러면
                제일 못 외운 것에 답을 통째로 보여 주는 셈이 된다 — 시험이
                아니라 그냥 보여 주기다. 실마리는 주되 답은 안 준다. */}
            {hideTail ? (
              <button className="sc-peek sc-more" onClick={(e) => { e.stopPropagation(); setPeekKana(true); }}>
                {word.kana.slice(0, 1)}<span className="sc-dots">···</span>
                <span className="sc-morelabel">눌러서 다 보기</span>
              </button>
            ) : (
              <>
                {word.kana}
                {hangul && <span className="sc-hangul"> · {hangul}</span>}
              </>
            )}
          </div>
        )}

        {revealed ? (
          <div className="sc-back">
            <div className="sc-answer" lang={view.direction === 'mean-kanji' || view.direction === 'kanji-kana' ? 'ja' : 'ko'}>{faces.back.main}</div>
            {faces.back.sub && (
              <div className="sc-kana" lang={view.direction === 'kanji-kana' ? 'ko' : 'ja'}>
                {faces.back.sub}
                {hangul && <span className="sc-hangul"> · {hangul}</span>}
              </div>
            )}
            {/* 「얘는 왜 한자가 없지?」처럼 카드를 보면 반드시 나오는 물음이 있다.
                매번 밖에서 찾게 두느니 한 줄로 적어 둔다 — 있는 카드에만 나온다. */}
            {word.note && <div className="sc-note">{word.note}</div>}
            {/* 이 낱말의 네 칸 — 다 날짜를 두고 확인돼야 「외움」이다 */}
            {facetLevels(facetSt) && (
              <div className="sc-facets" aria-label="뜻 · 읽기 · 떠올리기 · 듣기 확인 단계">
                {facetLevels(facetSt).map((f) => (
                  <span key={f.key} className={`sc-facet${f.lv >= 4 ? ' ok' : ''}`} data-facet={f.key}>{f.label} <b>{Math.min(4, f.lv)}</b>/4</span>
                ))}
              </div>
            )}
            <MemoBox
              memo={memos?.[word.id]}
              placeholder={`예) ${word.kana} → 소리로 외우는 나만의 방법`}
              onSave={(text) => onSaveMemo(word.id, text)}
              onDelete={() => onSaveMemo(word.id, '')}
            />
            {settings.showExample && word.example && (
              <div className="sc-example">
                <div className="ex-jp" lang="ja">{settings.canReadKana === false && word.exampleKana ? word.exampleKana : word.example}</div>
                <div className="ex-ko">{word.exampleKo}</div>
                {/* 예문은 단어보다 길어서 발음 흐름을 익히기 좋다. 따로 들을 수 있게 둔다. */}
                <button
                  className="ex-play"
                  onClick={(e) => { e.stopPropagation(); speakJapanese(readingText(word.exampleKana, word.example), settings.speechRate); }}
                  aria-label="예문 듣기"
                >
                  <IconSpeaker />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="sc-hint">
            {/* 단계가 있으면 무엇을 하라는 판인지 먼저 적는다 —
                글자가 안 보이는데 안내가 없으면 고장으로 읽힌다 */}
            {step ? STEP_HINT[step] : '탭해서 뜻 확인하기'}
            {/* 모든 학습 화면에서 Enter를 기본 진행 키로 안내한다. */}
            {hasKeyboard && <kbd className="inline-key">Enter</kbd>}
          </div>
        )}
      </div>

      {/* 읽는 법이 입에서 나오는지 확인한다. 뜻→한자 방향은 정답을 소리로 흘리게 되므로 뺀다.
          무엇을 말해야 하는지 버튼에 그대로 적는다 — "읽어보기"만 있으면 단어인지 예문인지 모른다.
          짧은 단어는 인식이 잘 빗나가서, 예문으로도 해볼 수 있게 따로 둔다. */}
      {/* ★ 두 버튼은 한 줄에 나란히 ★ (2026-11-17 QA B14) 세로로 쌓으면 화면 아래에 붙는 판정 줄(1·2·3)이
          「예문으로 말해보기」를 덮어, 내려 보기 전에는 버튼이 있는 줄도 몰랐다. 한 줄이면 높이가 절반이다 */}
      {/* ★ 말해보기 · 답 보기 · 판정은 한 덩어리로 화면 아래에 붙인다 ★ (2026-12 아이패드 가로)
          판정 줄만 아래에 붙여 두니, 화면이 낮으면 그 줄이 바로 위의 말해보기 두 버튼을 덮었다.
          같이 붙이면 서로 겹칠 수가 없다 — 낮은 화면은 카드 쪽을 줄여 맞춘다(learning.css .sc-dock) */}
      <div className="sc-dock">
      {revealed && view.direction !== 'mean-kanji' && (
        <div className={`sc-mics${word.example ? ' two' : ''}`}>
          <MicButton
            label={`「${word.kana}」 말해보기`}
            target={`${word.kanji} (${word.kana})`}
            expected={[word.kanji, word.kana]}
            hints={[word.kanji, word.kana, word.example].filter(Boolean)}
            onToast={onToast}
            autoStart={settings.autoMic}
            triggerRef={micTrigger}
            hasKeyboard={hasKeyboard}
            hotkey="M"
          />
          {word.example && (
            <MicButton
              label="예문으로 말해보기"
              target={word.example}
              expected={[word.example, word.exampleKana].filter(Boolean)}
              hints={[word.example, word.exampleKana].filter(Boolean)}
              onToast={onToast}
            />
          )}
        </div>
      )}

      {/* ★ 답을 보기 전에는 판정이 아니라 「답 보기」 ★
       *
       * 자기평가의 기준은 「정답을 보고 이해했는지」가 아니라 「답을 보기 전에
       * 떠올렸는지」다. 그런데 판정 버튼이 앞면에서도 눌리면 그 기준이 흐려진다.
       *
       * 못 떠올린 사람에게도 답은 보여 준다. 「모르겠어요」를 누르면 바로 넘기지
       * 않고 답을 펼친다 — 답을 못 본 채로 다음 카드로 가면 그 카드는 그냥
       * 틀린 채로 지나간 것이다. 판정은 펼친 뒤에 누른다. */}
      {!canJudge && (
        <div className="revealrow">
          <button className="submit-btn sc-reveal" disabled={locked} onClick={reveal}>
            답 보기{hasKeyboard && <kbd className="inline-key">Enter</kbd>}
          </button>
          <button className="ghost-btn sc-miss" disabled={locked} onClick={reveal}>
            모르겠어요
          </button>
        </div>
      )}

      {/* hidden 속성으로는 안 숨는다 — .judgerow에 display: grid가 걸려 있어서
          작성자 스타일이 브라우저 기본 [hidden]을 이긴다. 실제로 두 줄이 같이
          떠서 앞면에서도 판정이 눌렸다. 아예 그리지 않는다. */}
      {canJudge && (
      <div className="judgerow">
        <button className="judge unknown" aria-keyshortcuts="1" disabled={locked} onClick={() => judge(VERDICT.UNKNOWN)}>
          {hasKeyboard && <kbd className="judge-key">1</kbd>}
          <IconX />
          <b>몰라요</b>
          {/* 이제 이번 바퀴가 아니라 다음 바퀴에 나온다. 애매해요와 때가 같아서
              같은 말을 쓴다 — 다르게 적으면 안 그런 것처럼 읽힌다. */}
          <span>다음 회독에</span>
        </button>
        <button className="judge vague" aria-keyshortcuts="2" disabled={locked} onClick={() => judge(VERDICT.VAGUE)}>
          {hasKeyboard && <kbd className="judge-key">2</kbd>}
          <IconTriangle />
          <b>애매해요</b>
          <span>다음 회독에</span>
        </button>
        <button className="judge known" aria-keyshortcuts="3" disabled={locked} onClick={() => judge(VERDICT.KNOWN)}>
          {hasKeyboard && <kbd className="judge-key">3</kbd>}
          <IconCheck />
          <b>알아요</b>
          <span>기억했어요</span>
        </button>
      </div>
      )}
      </div>
      <KeyboardHelp kind="study" />

      <div className="studyfoot">
        <button onClick={() => speakSlow(faces.speak)}>
          <IconRewind /> 천천히 듣기
        </button>
        <button className={bookmarked ? 'on' : ''} onClick={() => onBookmark(word.id)}>
          <IconPlus /> {bookmarked ? '단어장에 있음' : '단어장에 추가'}
          
        </button>
        <button
          className={showExample ? 'on' : ''}
          onClick={() => { setShowExample((v) => !v); reveal(); }}
        >
          <IconBulb /> 예문 보기
        </button>
        {/* 예문 보기와 같은 규칙으로 카드를 먼저 뒤집는다.
            답을 알아내는 통로가 되면 회독 기록이 실력을 안 재게 된다 —
            뒤집고 나서 곁가지를 묻는 건 그냥 공부다. */}
        <button className={asking ? 'on' : ''} onClick={() => { reveal(); setAsking(true); }}>
          <IconChat /> 궁금해요
        </button>
      </div>

      {showExample && word.example && !settings.showExample && (
        <div className="card sc-example" style={{ marginTop: 12 }}>
          <div className="ex-jp" lang="ja">{word.example}</div>
          <div className="ex-ko">{word.exampleKo}</div>
          <button
            className="ex-play"
            onClick={() => speakJapanese(readingText(word.exampleKana, word.example), settings.speechRate)}
            aria-label="예문 듣기"
          >
            <IconSpeaker />
          </button>
        </div>
      )}

      <AskSheet
        open={asking}
        card={word}
        settings={settings}
        history={asks}
        onHistory={onAsks}
        onAddWord={onAddWord}
        onClose={() => setAsking(false)}
        onToast={onToast}
        onSaveMemo={onSaveMemo}
        memoText={memos?.[word?.id]?.text || ''}
      />
    </div>
  );
}
