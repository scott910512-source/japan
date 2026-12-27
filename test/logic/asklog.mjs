/* 코토에게 물어본 것 — 천 개까지 모으기 · 오래된 것 줄이기 · 기기 합치기 · 약점 신호 · 내보내기 (lib/asklog.js) */
import assert from 'node:assert/strict';
import { KEEP_ASKS, FULL_ASKS, trimAsks, compactAsk, askedCards, filterAsks, asksToMarkdown, asksToJson } from '../../src/lib/asklog.js';
import { rememberAsk, findAsk, askKey } from '../../src/lib/ask.js';
import { mergeExtra } from '../../src/lib/devicesync.js';
import { noteWeak, mergeWeak, errorSignals, weakEntry, WEAK_KIND, ASKED_CAP } from '../../src/lib/weak.js';

let pass = 0;
const check = (l, f) => { f(); pass++; console.log('✓', l); };
const full = (i, card = '') => ({ key: `k${i}`, q: `질문${i}`, cardId: card, cardLabel: card ? `語${card}` : '', at: 1000 + i, answer: `답${i}`, items: [{ jp: 'は', kana: 'は', ko: '은/는', note: '' }], kanji: [], tips: [{ kind: '소리', text: 't' }] });

check('★ 천 개까지 모은다 ★', () => {
  assert.equal(KEEP_ASKS, 1000);
  const many = Array.from({ length: 1200 }, (_, i) => full(1200 - i));
  assert.equal(trimAsks(many).length, 1000);
});
check('★ 최근 150개는 답 전체, 그 앞은 질문 · 답 한 줄만(용량) ★', () => {
  const t = trimAsks(Array.from({ length: 300 }, (_, i) => full(300 - i)));
  assert.ok(t.slice(0, FULL_ASKS).every((h) => !h.compact && h.items));
  assert.ok(t.slice(FULL_ASKS).every((h) => h.compact && !h.items && !h.tips && h.q && h.answer));
  const size = JSON.stringify(trimAsks(Array.from({ length: 1000 }, (_, i) => ({ ...full(i), answer: '가'.repeat(300) })))).length;
  assert.ok(size < 1_500_000, `천 개가 ${size}자`);
});
check('rememberAsk도 천 개 · 줄이기를 따른다', () => {
  const kept = rememberAsk(Array.from({ length: 1005 }, (_, i) => full(i)), full(9999));
  assert.equal(kept.length, 1000); assert.equal(kept[0].key, 'k9999'); assert.ok(kept[FULL_ASKS].compact);
});
check('줄여 둔 옛 답은 다시 꺼내지 않는다(자세한 답을 새로)', () => {
  const h = { ...compactAsk(full(1, 'c1')), key: askKey('c1', '뭐야') };
  assert.equal(findAsk([h], 'c1', '뭐야'), null);
  assert.ok(findAsk([{ ...full(2, 'c1'), key: askKey('c1', '뭐야') }], 'c1', '뭐야'));
});
check('★ 두 기기 합치기: 합집합 · 천 개 · 줄이기 ★', () => {
  const a = Array.from({ length: 700 }, (_, i) => full(i));
  const b = Array.from({ length: 700 }, (_, i) => full(i + 500));
  const m = mergeExtra({ v: 1, lists: { asks: { items: a, gone: {} } } }, { v: 1, lists: { asks: { items: b, gone: {} } } });
  const items = m.lists.asks.items;
  assert.equal(items.length, 1000);
  assert.equal(items[0].key, 'k1199');
  assert.ok(items[FULL_ASKS].compact && !items[0].compact);
});
check('★ 물어본 낱말은 약점 신호 — 두 번까지 ★', () => {
  let led = {};
  led = noteWeak(led, [{ id: 'w1', kind: WEAK_KIND.ASKED }]);
  assert.equal(weakEntry(led, 'w1').asked, 1);
  assert.equal(errorSignals({}, weakEntry(led, 'w1')), 1);
  for (let i = 0; i < 5; i += 1) led = noteWeak(led, [{ id: 'w1', kind: WEAK_KIND.ASKED }]);
  assert.equal(errorSignals({}, weakEntry(led, 'w1')), ASKED_CAP);
  assert.equal(mergeWeak(led, { w1: { asked: 9 } }).w1.asked, 9);
  assert.equal(weakEntry({ w2: { quizWrong: 1 } }, 'w2').asked, undefined, '안 물어본 낱말은 칸 자체가 없다(옛 모양 그대로)');
});
check('많이 물어본 낱말 · 찾기', () => {
  const list = [full(1, 'a'), full(2, 'a'), full(3, 'b')];
  assert.deepEqual(askedCards(list).map((c) => [c.cardId, c.n]), [['a', 2], ['b', 1]]);
  assert.equal(filterAsks(list, '질문3').length, 1);
  assert.equal(filterAsks(list, '語a').length, 2);
});
check('★ 내보내기: 글 파일에 날짜 · 낱말 · 질문 · 답 ★', () => {
  const md = asksToMarkdown([full(1, 'a')], Date.parse('2026-12-05T00:00:00Z'));
  assert.ok(md.includes('# 코토에게 물어본 것 — 1개') && md.includes('질문: 질문1') && md.includes('답: 답1') && md.includes('語a — 1번') && md.includes('は'));
  const js = JSON.parse(asksToJson([full(1)]));
  assert.equal(js.format, 'jp-hunter-asks'); assert.equal(js.asks.length, 1);
});
console.log(`통과 ${pass} / 실패 0`);
