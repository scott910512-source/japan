/* 코토에게 물어본 것 — 모아 두기 · 줄여 두기 · 내보내기 (2026-12-05)
 *
 * ★ 왜 ★
 *   전에는 최근 40개만 남아서 물어본 게 쌓이지 않았다. 물어본 것은 「어디서 헷갈렸나」의 가장 솔직한 기록이라
 *   천 개까지 모은다 — 기기(브라우저)에 두고, 로그인해 있으면 계정에도 실린다(lib/devicesync.js).
 *
 * ★ 용량 ★
 *   한 건은 답 · 뜻 풀이 · 한자 설명까지 1~2KB다. 천 개를 다 그대로 두면 브라우저 저장 공간(출처당 5MB쯤)을
 *   크게 먹는다. 그래서 최근 FULL_ASKS개는 그대로, 그 앞의 것은 질문 · 낱말 · 답 한 줄만 남긴다(compact).
 *   줄인 것은 같은 질문을 다시 해도 저장된 답을 꺼내지 않는다 — 자세한 답을 새로 받는다(lib/ask.js findAsk). */
export const KEEP_ASKS = 1000;
export const FULL_ASKS = 150;
const SHORT_ANSWER = 400;

export function compactAsk(h) {
  if (!h || typeof h !== 'object' || h.compact) return h;
  const { items: _i, kanji: _k, tips: _t, word: _w, ...rest } = h;
  return { ...rest, answer: String(h.answer || '').slice(0, SHORT_ANSWER), compact: 1 };
}

/* 새것부터 KEEP_ASKS개 · 앞의 FULL_ASKS개 말고는 줄인다 */
export function trimAsks(list = []) {
  return (Array.isArray(list) ? list : []).slice(0, KEEP_ASKS).map((h, i) => (i < FULL_ASKS ? h : compactAsk(h)));
}

/* 많이 물어본 낱말 — [{ cardId, label, n, last }] */
export function askedCards(list = [], top = 10) {
  const by = new Map();
  for (const h of list) {
    if (!h?.cardId) continue;
    const cur = by.get(h.cardId) || { cardId: h.cardId, label: h.cardLabel || h.cardId, n: 0, last: 0 };
    cur.n += 1; cur.last = Math.max(cur.last, Number(h.at) || 0);
    by.set(h.cardId, cur);
  }
  return [...by.values()].sort((a, b) => b.n - a.n || b.last - a.last).slice(0, top);
}

const day = (at) => { try { return new Date(at).toISOString().slice(0, 10); } catch { return ''; } };

/* 검색 — 질문 · 답 · 낱말에서 */
export function filterAsks(list = [], text = '') {
  const t = String(text || '').trim().toLowerCase();
  if (!t) return list;
  return list.filter((h) => [h.q, h.answer, h.cardLabel].some((v) => String(v || '').toLowerCase().includes(t)));
}

/* ★ 내보내기 ★ 사람이 읽고(또는 AI에게 그대로 붙여 넣고) 분석할 수 있는 글 — 날짜 · 낱말 · 질문 · 답 */
export function asksToMarkdown(list = [], now = Date.now()) {
  const lines = [`# 코토에게 물어본 것 — ${list.length}개 (${day(now)} 내보냄)`, ''];
  const top = askedCards(list, 20);
  if (top.length) {
    lines.push('## 많이 물어본 낱말', '');
    top.forEach((c) => lines.push(`- ${c.label} — ${c.n}번`));
    lines.push('');
  }
  lines.push('## 질문과 답 (새것부터)', '');
  for (const h of list) {
    lines.push(`### ${day(h.at)}${h.cardLabel ? ` · ${h.cardLabel}` : ''}`);
    lines.push(`- 질문: ${String(h.q || '').replace(/\s+/g, ' ')}`);
    if (h.answer) lines.push(`- 답: ${String(h.answer).replace(/\s+/g, ' ')}`);
    for (const it of h.items || []) {
      const head = [it.jp, it.kana && it.kana !== it.jp ? `(${it.kana})` : '', it.ko ? `— ${it.ko}` : ''].filter(Boolean).join(' ');
      if (head) lines.push(`  - ${head}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

export function asksToJson(list = [], now = Date.now()) {
  return JSON.stringify({ format: 'jp-hunter-asks', v: 1, exportedAt: new Date(now).toISOString(), count: list.length, asks: list }, null, 2);
}
