import { useMemo, useState } from 'react';
import { askedCards, asksToJson, asksToMarkdown, filterAsks, FULL_ASKS, KEEP_ASKS } from '../lib/asklog.js';
import { todayKey } from '../lib/review.js';
import '../styles/asklog.css';

/* ★ 코토에게 물어본 것 ★ (2026-12-05)
 * 물어본 질문과 답을 모아 본다 — 어디서 헷갈렸는지가 한눈에 보인다. 많이 물어본 낱말은 약점에도 올라간다(lib/weak.js ASKED).
 * 파일로 내보내 AI에게 붙여 넣으면 자주 헷갈리는 것을 분석할 수 있다. 기록은 이 기기와(로그인했으면) 계정에 있다. */
const PAGE = 50;

function save(name, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}
const when = (at) => {
  try { const d = new Date(at); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; } catch { return ''; }
};

export default function AskLog({ asks = [], onToast, signedIn = false }) {
  const [text, setText] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState(null);
  const shown = useMemo(() => filterAsks(asks, text), [asks, text]);
  const top = useMemo(() => askedCards(asks, 10), [asks]);

  const exportMd = () => { save(`gon-asks-${todayKey()}.md`, asksToMarkdown(asks), 'text/markdown'); onToast?.('물어본 것을 글 파일로 내려받았어요'); };
  const exportJson = () => { save(`gon-asks-${todayKey()}.json`, asksToJson(asks), 'application/json'); onToast?.('물어본 것을 JSON 파일로 내려받았어요'); };

  return (
    <div className="asklog">
      <div className="card al-sum">
        <div className="al-count"><b>{asks.length}</b> / {KEEP_ASKS}개 모음</div>
        <p className="set-note">
          이 기기{signedIn ? '와 내 계정' : ''}에 저장돼요{signedIn ? ' — 다른 기기에서도 보여요' : ' — 로그인하면 계정에도 실려요'}.
          최근 {FULL_ASKS}개는 답 전체, 그 앞은 질문과 답 한 줄만 남겨요. 물어본 낱말은 약점 복습에 더 자주 나와요.
        </p>
        <div className="al-export">
          <button type="button" className="submit-btn al-md" onClick={exportMd} disabled={!asks.length}>글 파일로 내보내기 (.md)</button>
          <button type="button" className="ghost-btn al-json" onClick={exportJson} disabled={!asks.length}>JSON으로</button>
        </div>
        <p className="set-note al-tip">내보낸 글 파일을 AI(코토 · Claude)에게 올리면 자주 헷갈리는 문법 · 낱말을 같이 분석할 수 있어요.</p>
      </div>

      {top.length > 0 && (
        <>
          <div className="section-label">많이 물어본 낱말</div>
          <div className="al-top">
            {top.map((c) => (
              <button key={c.cardId} type="button" className="chip al-topchip" onClick={() => { setText(c.label); setLimit(PAGE); }}>
                <span lang="ja">{c.label}</span> <b>{c.n}</b>
              </button>
            ))}
          </div>
        </>
      )}

      <div className="section-label">질문과 답</div>
      <input className="search-input al-search" type="search" placeholder="찾기 — 질문 · 답 · 낱말" value={text}
        onChange={(e) => { setText(e.target.value); setLimit(PAGE); }} />
      {!asks.length && <p className="set-note">아직 물어본 게 없어요. 카드 화면의 코토 단추(오른쪽 위)로 물어보면 여기 모여요.</p>}
      {asks.length > 0 && !shown.length && <p className="set-note">찾는 말이 든 질문이 없어요.</p>}
      <div className="al-list">
        {shown.slice(0, limit).map((h) => {
          const key = `${h.key}|${h.at}`;
          const isOpen = open === key;
          return (
            <button key={key} type="button" className={`card al-row${isOpen ? ' open' : ''}`} data-key={h.key} onClick={() => setOpen(isOpen ? null : key)}>
              <span className="al-meta">{when(h.at)}{h.cardLabel && <> · <span lang="ja">{h.cardLabel}</span></>}</span>
              <span className="al-q">{h.q}</span>
              {h.answer && <span className={`al-a${isOpen ? '' : ' clip'}`}>{h.answer}</span>}
              {isOpen && (h.items || []).length > 0 && (
                <span className="al-items">
                  {h.items.map((it) => (
                    <span key={it.jp} className="al-item"><b lang="ja">{it.jp}</b>{it.kana && it.kana !== it.jp && <small lang="ja"> {it.kana}</small>}{it.ko && <> — {it.ko}</>}</span>
                  ))}
                </span>
              )}
              {isOpen && h.compact && <small className="al-compact">오래된 기록이라 답 한 줄만 남아 있어요</small>}
            </button>
          );
        })}
      </div>
      {shown.length > limit && (
        <button type="button" className="ghost-btn al-more" onClick={() => setLimit((n) => n + PAGE)}>더 보기 ({shown.length - limit}개 남음)</button>
      )}
    </div>
  );
}
