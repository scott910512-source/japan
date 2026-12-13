import { shuffle } from '../lib/n3.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { IconSpeaker, IconCheck, IconX, IconArrowLeft } from './Icons.jsx';
import { speakJapanese } from '../lib/tts.js';
import { OptWrap, useReviewOpen } from './OptionReview.jsx';
import { reviewRows, rowOf, textInfo, speakText } from '../lib/optionInfo.js';
import { kanaToHangul } from '../lib/hangul.js';
import { useQuizHotkeys, useHasKeyboard } from '../lib/useHotkeys.js';
import KeyboardHelp from './KeyboardHelp.jsx';
import { useFreshGuard } from '../hooks/useFreshGuard.js';
import {
  BLANK, filled, filledKana, retryOf, scoreOf, splitBlank,
} from '../lib/blank.js';

/* 빈칸 채우기 한 판 — 부사 연습과 일상문법이 같이 쓴다.
 *
 * ★ 이 화면의 값은 「왜 틀렸는지」에 있다 ★
 * 정답만 알려 주면 다음에 또 틀린다. 그래서 틀렸을 때는 자동으로 안 넘어간다 —
 * 0.9초 만에 설명을 치우면 안 읽고, 그럴 거면 안 적은 것과 같다.
 *
 * 화면 이름(class)은 부사 연습 때 쓰던 것을 그대로 둔다. 자료만 다른 같은
 * 화면이라 이름까지 갈라 두면 손질할 때 두 곳을 봐야 한다. */

const FEEDBACK_MS = 1100;

function Say({ text, kana, rate }) {
  return (
    <button className="av-say" onClick={() => speakJapanese(kana || text, rate)} aria-label="발음 듣기">
      <IconSpeaker />
    </button>
  );
}

const mixOne = (it) => (it && Array.isArray(it.options) ? { ...it, options: shuffle(it.options) } : it);
const mixAll = (list) => (list || []).map(mixOne);

export default function BlankRun({
  set, items: initial, settings, onDone, onQuit, backLabel = '묶음 목록', wrongNote = null, infoOf = null,
}) {
  /* ★ 보기 순서를 섞는다 ★ (2026-11-17 QA) 일상문법 · 부사 자료도 정답이 늘 첫 칸이라 1번만 눌러도 다 맞았다.
     다시 푸는 판(오답만)도 새로 섞는다. 정답은 자리가 아니라 값(answer)으로 본다 */
  const [items, setItems] = useState(() => mixAll(initial));
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState({});
  const [picked, setPicked] = useState(null);
  const [round, setRound] = useState(1);
  const [done, setDone] = useState(false);
  const timer = useRef(null);
  const hasKeyboard = useHasKeyboard();

  useEffect(() => () => clearTimeout(timer.current), []);

  const item = items[at];

  /* 답을 낸 뒤 보기마다 읽기 · 뜻 · 듣기. 펼쳐 두면 맞혀도 자동으로 넘기지 않는다.
     infoOf(보기)가 낱말 정보를 주면 그걸, 아니면 글자만 보고 나눈다. */
  const [reviewOpen] = useReviewOpen();
  const optRows = useMemo(() => (picked && item
    ? reviewRows(item.options, item.options.map((o) => infoOf?.(o) || textInfo(o)), {
      isCorrect: (i) => item.options[i] === item.answer,
      isMine: (i) => item.options[i] === picked.opt,
    })
    : []), [picked, item, infoOf]);
  const holdForReview = reviewOpen && optRows.length >= 2;

  /* 판이 끝나면 결과를 한 번만 넘긴다.
     그리는 중에 하지 않는다 — 같은 판이 두 번 계산되면 두 번 올라간다. */
  const sent = useRef(false);
  useEffect(() => {
    if (!done || sent.current) return;
    sent.current = true;
    onDone?.(answers, items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  const pick = (opt) => {
    if (picked || !item) return;
    const good = opt === item.answer;
    setPicked({ opt, good });
    setAnswers((prev) => ({ ...prev, [item.id]: { good, opt } }));

  };

  const tooFresh = useFreshGuard(at);
  const { keyboard } = useQuizHotkeys({
    options: !done ? item?.options : [],
    onChoose: (o) => { if (!picked) pick(o); else { const text = speakText(optRows[item.options.indexOf(o)]); if (text) speakJapanese(text, settings.speechRate); } },
    onNext: () => { if (picked && !done) next(); },
    onSpeak: () => { if (item && picked && !done) speakJapanese(item.kana.replace(BLANK, item.answer), settings.speechRate); },
    onQuit,
  });

  /* 맞히면 넘어가고, 틀리면 설명을 읽을 시간을 준다. 보기 상세를 펼쳐 둔 때는 직접 넘긴다. */
  useEffect(() => {
    if (!picked?.good || holdForReview || keyboard) return undefined;
    timer.current = setTimeout(() => {
      setPicked(null);
      if (at + 1 >= items.length) setDone(true); else setAt(at + 1);
    }, FEEDBACK_MS);
    return () => clearTimeout(timer.current);
  }, [picked, holdForReview, keyboard, at, items.length]);

  const next = () => {
    clearTimeout(timer.current);
    setPicked(null);
    if (at + 1 >= items.length) setDone(true); else setAt(at + 1);
  };



  const wrong = useMemo(
    () => items.filter((it) => answers[it.id] && !answers[it.id].good),
    [items, answers],
  );

  if (done) {
    const s = scoreOf(answers, items);
    return (
      <>
        <button className="inner-back" onClick={onQuit}><IconArrowLeft /> {backLabel}</button>
        <div className="finish">
          <div className="fin-badge">{s.rate >= 0.8 ? '🎉' : '💪'}</div>
          <h2>{s.rate >= 0.8 ? '잘했어요' : '조금만 더'}</h2>
          <div className="fin-big"><b>{s.right}</b><span>/ {s.total}개 맞힘</span></div>

          {wrong.length > 0 ? (
            <>
              <div className="section-label">틀린 것</div>
              {wrong.map((it) => (
                <div key={it.id} className="av-back">
                  <b>{it.answer}</b>
                  <span>{filled(it)}</span>
                  <i>{it.ko}</i>
                </div>
              ))}
              {wrongNote && <p className="set-note">{wrongNote}</p>}
              <button
                className="submit-btn"
                onClick={() => {
                  setItems(mixAll(retryOf(items, wrong.map((w) => w.id))));
                  setAt(0); setPicked(null); setDone(false); setRound(round + 1);
                  setAnswers({});
                  sent.current = false;
                }}
              >틀린 것만 다시</button>
            </>
          ) : (
            <p className="set-note">다 맞혔어요. 다른 묶음도 해 보세요.</p>
          )}
          <button className="ghost-btn" onClick={onQuit}>{backLabel}으로</button>
        </div>
      </>
    );
  }

  if (!item) return null;
  const { head, tail } = splitBlank(item.jp);
  const showAnswer = picked && !picked.good;

  return (
    <>
      <KeyboardHelp />
      <div className="quizhead">
        <div className="qh-row">
          <button className="sh-close" onClick={onQuit} aria-label="그만두기"><IconArrowLeft /></button>
          <div className="sh-title">
            {set.label}{round > 1 ? ' · 틀린 것만' : ''} {at + 1} / {items.length}
          </div>
        </div>
        <div className="sh-bar"><i style={{ width: `${(at / items.length) * 100}%` }} /></div>
      </div>

      {at === 0 && round === 1 && <p className="set-note av-intro">{set.intro}</p>}

      <div className="av-card">
        <div className="av-jp">
          {head}
          {/* 틀렸으면 빈칸에 정답을 넣어 바른 문장을 보여 주고, 고른 것은 줄을 그어 옆에(QA B18 — 전에는 고른 오답이 채워져
              「やすいから、おいしくない」처럼 틀린 문장이 남았다) */}
          {picked && !picked.good && <s className="av-blank no av-mine">{picked.opt}</s>}
          <span className={`av-blank${picked ? ' ok' : ''}`}>
            {picked ? item.answer : '？'}
          </span>
          {tail}
        </div>
        <div className="av-ko">{item.ko}</div>
        {/* 소리는 답을 맞힌 뒤에만. 먼저 들려주면 답을 불러 주는 셈이다 */}
        {picked?.good && <Say text={filled(item)} kana={filledKana(item)} rate={settings.speechRate} />}
        {picked?.good && settings.hangulPron && (
          <div className="av-hangul">{kanaToHangul(filledKana(item))}</div>
        )}
      </div>

      <div className="qoptions">
        {item.options.map((o, i) => {
          const isAnswer = o === item.answer;
          const mine = picked?.opt === o;
          let cls = 'qopt';
          if (picked) {
            if (mine) cls += picked.good ? ' correct' : ' wrong';
            else if (isAnswer) cls += ' correct';
            else cls += ' dim';
          }
          return (
            <OptWrap key={o} row={rowOf(optRows, i)} label={o} show={Boolean(picked)} rate={settings.speechRate} id={`blank:${item.id}:${i}`}>
            {(aside) => (
            <button className={cls} disabled={Boolean(picked)} onClick={() => { if (!tooFresh()) pick(o); }}>
              {hasKeyboard && <span className="qo-num"><kbd>{i + 1}</kbd></span>}
              <span className="qo-body"><b>{o}</b></span>
              {aside}
              {picked && mine && (picked.good
                ? <span className="qo-mark ok"><IconCheck /> 맞아요</span>
                : <span className="qo-mark no"><IconX /> 내가 고른 답</span>)}
              {picked && !mine && isAnswer && <span className="qo-mark ok"><IconCheck /> 정답</span>}
            </button>
            )}
            </OptWrap>
          );
        })}
      </div>

      {/* ★ 왜 틀렸는지가 이 화면의 전부다 ★ */}
            {showAnswer && (
        <div className="av-why">
          {item.why?.[picked.opt] && (
            <p className="av-wrong"><IconX /> {item.why[picked.opt]}</p>
          )}
          <p className="av-right">
            <IconCheck /> 답은 <b>{item.answer}</b> — {item.note}
          </p>
          <button className="submit-btn" onClick={next}>
            {at + 1 >= items.length ? '결과 보기' : '다음'}
            {hasKeyboard && <kbd className="inline-key">Enter</kbd>}
          </button>
        </div>
      )}

      {picked?.good && (holdForReview || keyboard) && (
        <div className="av-why">
          <button className="submit-btn" onClick={next}>
            {at + 1 >= items.length ? '결과 보기' : '다음'}
            {hasKeyboard && <kbd className="inline-key">Enter</kbd>}
          </button>
        </div>
      )}
    </>
  );
}
