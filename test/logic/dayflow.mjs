/* 하루 흐름 — 복습 → 약점 퀴즈 → 쭉 퀴즈 → 새로 배우기 → 랜덤 테스트 */
import { FLOW, nextStep, stepOfDeck, randomTestIds, RANDOM_TEST_SIZE, RANDOM_TEST_MIN, n3Open, n3Progress, avoidToday } from '../../src/lib/dayflow.js';

let pass = 0; let fail = 0;
const ok = (l, c, e) => { if (c) { pass++; console.log('  ✓', l, e !== undefined ? `— ${e}` : ''); } else { fail++; console.log('  ✗', l, e !== undefined ? `— ${e}` : ''); } };

console.log('\n[ 순서 ]');
{
  ok('★ 순서는 퀘스트 줄과 같다: 복습 · 문법 강의 · 약점 퀴즈 · 쭉 퀴즈 · 새로 배우기 · 문법 활용 · 문장 · 랜덤 테스트, 그 뒤에 오늘의 N3 ★', FLOW.join() === 'review,lecture,weakquiz,stream,fresh,grammar,sentence,random,n3');
  /* 차례대로 하는 사람 — 지나온 단계는 마쳤고(false) 뒤 단계는 남았다(true) */
  const from = (step) => Object.fromEntries(FLOW.map((s, i) => [s, i > FLOW.indexOf(step)]));
  ok('★ 복습 다음은 오늘의 문법 강의 ★', nextStep('review', from('review')).to === 'lecture' && nextStep('review', from('review')).label === '오늘의 문법 강의');
  ok('문법 강의 다음은 약점 퀴즈', nextStep('lecture', from('lecture')).to === 'weakquiz');
  ok('약점 퀴즈 다음은 쭉 퀴즈', nextStep('weakquiz', from('weakquiz')).to === 'stream');
  ok('쭉 퀴즈 다음은 새로 배우기', nextStep('stream', from('stream')).to === 'fresh');
  ok('★ 새로 배우기 다음은 외운 단어로 문법 활용 ★', nextStep('fresh', from('fresh')).to === 'grammar' && nextStep('fresh', from('fresh')).label === '외운 단어로 문법 활용');
  ok('★ 문법 활용 다음은 문장 퀘스트 ★', nextStep('grammar', from('grammar')).to === 'sentence' && nextStep('grammar', from('grammar')).label === '문장 퀘스트');
  ok('문법 활용을 마쳤거나 건너뛰었으면 새로 배우기 다음은 문장 퀘스트', nextStep('fresh', { ...from('fresh'), grammar: false }).to === 'sentence');
  ok('★ 문장 퀘스트 다음은 오늘 랜덤 테스트(N3 코스로 새지 않는다) ★', nextStep('sentence', from('sentence')).to === 'random');
  ok('★ 문장 퀘스트를 건너뛰었거나 마쳤으면(false) 새로 배우기 다음이 랜덤 테스트로 넘어간다 ★', nextStep('fresh', { ...from('fresh'), grammar: false, sentence: false }).to === 'random');
  ok('랜덤 테스트 다음은 오늘의 N3', nextStep('random', from('random')).to === 'n3');
  ok('N3를 안 켰거나 다 했으면 랜덤 테스트가 마지막', nextStep('random', { ...from('random'), n3: false }) === null);
  ok('오늘의 N3 다음은 없다', nextStep('n3', from('n3')) === null);
  ok('이름표가 붙어 있다', nextStep('lecture', from('lecture')).label === '약점 퀴즈' && nextStep('sentence', from('sentence')).label === '오늘 랜덤 테스트');
}

console.log('\n[ 앞에서 건너뛴 단계로 돌아간다 ]');
{
  /* 첫날 — 외운 것이 없어 쭉 퀴즈가 닫혀 있다가, 새로 배우기를 마치면 열린다 */
  const firstDay = { review: false, weakquiz: false, stream: true, fresh: false, sentence: true, random: false, n3: false };
  ok('새로 배우기 다음은 그대로 문장 퀘스트(뒤쪽이 먼저)', nextStep('fresh', firstDay).to === 'sentence');
  ok('★ 문장 퀘스트를 마치면 방금 열린 쭉 퀴즈로 이어진다(「홈으로」만 남지 않는다) ★', nextStep('sentence', { ...firstDay, sentence: false }).to === 'stream');
  ok('★ 랜덤 테스트는 앞에서 건너뛴 단계보다 뒤다 ★', nextStep('sentence', { ...firstDay, sentence: false, random: true }).to === 'stream' && nextStep('stream', { ...firstDay, stream: false, sentence: false, random: true }).to === 'random');
  ok('복습을 미뤄 두고 새로 배우기부터 한 사람은 뒤 단계를 마친 뒤 복습으로 돌아간다', nextStep('fresh', { review: true, random: true }).to === 'review' && nextStep('review', { random: true }).to === 'random');
  ok('★ 방금 마친 단계 자신으로는 돌아가지 않는다 ★', nextStep('stream', { stream: true }) === null && nextStep('random', { random: true }) === null);
  ok('랜덤 테스트를 먼저 본 사람도 남은 앞 단계로 이어진다', nextStep('random', { stream: true, n3: true }).to === 'n3' && nextStep('random', { stream: true }).to === 'stream' && nextStep('n3', { fresh: true }).to === 'fresh');
}

console.log('\n[ 할 게 없는 단계는 건너뛴다 ]');
{
  ok('★ 약점이 없으면 복습 다음에 쭉 퀴즈 ★', nextStep('review', { stream: true, fresh: true, random: true }).to === 'stream');
  ok('쭉 퀴즈를 이미 마쳤으면 새로 배우기로', nextStep('weakquiz', { stream: false, fresh: true }).to === 'fresh');
  ok('새로 배울 게 없으면 랜덤 테스트로, 그것도 마쳤으면 오늘의 N3로', nextStep('stream', { fresh: false, n3: true, random: true }).to === 'random' && nextStep('stream', { fresh: false, n3: true, random: false }).to === 'n3');
  ok('★ 아무것도 안 남았으면 null ★', nextStep('review', {}) === null);
  ok('모르는 단계는 처음부터가 아니라 null', nextStep('nope', { review: false }) === null || nextStep('nope', {}) === null);
}

console.log('\n[ 오늘의 N3 ]');
{
  const T = '2026-11-06';
  ok('N3를 안 켰으면 단계가 없다', n3Open(false, {}, T) === false);
  ok('★ 코스를 아직 안 열었으면(오늘 계획이 없으면) 남았다고 본다 ★', n3Open(true, {}, T) === true && n3Open(true, null, T) === true);
  ok('계획이 있고 덜 했으면 남음', n3Open(true, { days: { [T]: { steps: [{ done: true }, { done: false }], built: 1 } } }, T) === true);
  ok('★ 다 했으면 없다 ★', n3Open(true, { days: { [T]: { steps: [{ done: true }, { done: true }], built: 1 } } }, T) === false);
  ok('계획을 짰는데 오늘 할 게 없는 날도 없다', n3Open(true, { days: { [T]: { steps: [], built: 1 } } }, T) === false);
  ok('어제 계획은 오늘과 무관하다', n3Open(true, { days: { '2026-11-05': { steps: [{ done: true }], built: 1 } } }, T) === true);
  ok('코스를 다 돌았으면 없다', n3Open(true, { summary: { done: 100, total: 100 } }, T) === false);
  ok('진행: 계획이 없으면 null', n3Progress({}, T) === null);
  const p = n3Progress({ days: { [T]: { steps: [{ done: true }, { done: false }, { done: false }] } } }, T);
  ok('진행: 3단계 중 1', p.done === 1 && p.total === 3);
}

console.log('\n[ 오늘 이미 본 것은 뒤 단계에서 뺀다 ]');
{
  const pool = Array.from({ length: 10 }, (_, i) => ({ id: `w${i}` }));
  ok('★ 본 것을 뺀다 ★', avoidToday(pool, new Set(['w0', 'w1', 'w2']), 4).map((x) => x.id).join() === 'w3,w4,w5,w6,w7,w8,w9');
  ok('배열로 줘도 된다', avoidToday(pool, ['w0'], 4).length === 9);
  ok('★ 빼고 나서 너무 적게 남으면 그대로 쓴다(퀴즈가 안 열리면 안 된다) ★', avoidToday(pool, pool.map((x) => x.id).slice(0, 8), 4).length === 10);
  ok('본 게 없으면 그대로', avoidToday(pool, new Set(), 4) === pool && avoidToday(pool, null, 4) === pool);
}

console.log('\n[ 판이 어느 단계인가 ]');
{
  ok('복습+약점 판은 복습 단계', stepOfDeck('today:review+weak') === 'review');
  ok('새 단어 판은 새로 배우기 단계', stepOfDeck('today:fresh') === 'fresh');
  ok('★ 오늘의 학습 한 판(today)도 복습 단계로 이어진다 ★', stepOfDeck('today') === 'review');
  ok('다른 판은 흐름 밖', stepOfDeck('words') === null && stepOfDeck('kiju') === null && stepOfDeck(undefined) === null);
}

console.log('\n[ 랜덤 테스트 문제 ]');
{
  const ids = Array.from({ length: 200 }, (_, i) => `w${i}`);
  const wordIds = new Set(ids);
  const fixed = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  ok('문제 수는 쉰', RANDOM_TEST_SIZE === 50 && RANDOM_TEST_MIN === 10);
  const today = ids.slice(0, 40);
  const seen = ids.slice(20, 120);
  const t = randomTestIds({ today, seen, wordIds, rng: fixed });
  ok('★ 쉰 문제를 만든다 ★', t.length === 50, `${t.length}`);
  ok('겹치지 않는다', new Set(t).size === t.length);
  ok('★ 오늘 만난 것이 다 들어간다(마흔 개 + 외운 것 열 개) ★', today.every((id) => t.includes(id)));
  ok('모자란 만큼만 외운 것으로 채운다', t.filter((id) => !today.includes(id)).length === 10);
  const few = randomTestIds({ today: ids.slice(0, 5), seen: [], wordIds, rng: fixed });
  ok('오늘 것뿐이고 모자라면 있는 만큼', few.length === 5);
  const many = randomTestIds({ today: ids.slice(0, 80), seen: [], wordIds, rng: fixed });
  ok('오늘 것이 많으면 쉰 개로 자른다', many.length === 50 && many.every((id) => ids.slice(0, 80).includes(id)));
  const stray = randomTestIds({ today: ['s1', 'x', null, 'w1'], seen: ['w2', 3], wordIds, rng: fixed });
  ok('★ 낱말이 아닌 것(문장 카드 등)은 빠진다 ★', stray.length === 2 && stray.every((id) => wordIds.has(id)));
  ok('순서가 섞인다', t.join() !== [...today, ...seen.filter((i) => !today.includes(i))].slice(0, 50).join());
}

console.log('\n[ ★ 끝까지 돈 카드 판으로는 「다음」이 돌려보내지 않는다 ★ ]');
{
  /* 「몰라요」가 섞이면 복습 미션과 새로 배우기가 둘 다 조금 남은 채 끝난다 — 전에는 다음이 서로를 가리켜 여러 번 오갔다 */
  const left = { review: true, fresh: true, random: true };
  ok('전에는: 복습 → 새로 배우기 → 복습 → …(서로를 가리킨다)', nextStep('review', left).to === 'fresh' && nextStep('fresh', left).to === 'review');
  ok('★ 새로 배우기를 끝까지 돌았으면 복습 뒤의 다음은 랜덤 테스트다 ★', nextStep('review', left, { review: true, fresh: true }).to === 'random');
  ok('★ 복습을 끝까지 돌았으면 새로 배우기 뒤에 복습으로 돌아가지 않는다 ★', nextStep('fresh', { ...left, sentence: true }, { review: true }).to === 'sentence' && nextStep('sentence', left, { review: true, fresh: true }).to === 'random');
  ok('★ 건너뛰어서 안 열어 본 복습으로는 그대로 돌아간다 ★', nextStep('sentence', left, { fresh: true }).to === 'review');
  ok('랜덤 테스트 뒤에도 끝까지 돈 판으로는 안 돌아간다', nextStep('random', { review: true, fresh: true, n3: true }, { review: true, fresh: true }).to === 'n3' && nextStep('random', { review: true }, { review: true }) === null);
  ok('안 적어 주면(예전 부르는 쪽) 그대로다', nextStep('fresh', { review: true }).to === 'review');
}

console.log(`\n통과 ${pass} / 실패 ${fail}`);
process.exit(fail ? 1 : 0);
