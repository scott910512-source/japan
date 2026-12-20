/* 현지 표현(친구끼리 반말) — 자료가 화면에서 깨지지 않는지.
 *
 * 문장 자료는 화면이 그대로 믿는다. 빈칸(blanks)이 문장에 없으면 빈칸 채우기가
 * 정답 없는 문제를 내고, 조각을 이어도 문장이 안 되면 문장 만들기가 영영 못 푸는
 * 문제가 된다. 읽기(kana)에 한자가 섞이면 음성이 틀린 소리를 낸다. */
import { LOCAL_SITUATION, LOCAL_CHUNKS } from '../../src/data/situations-local.js';
import { ALL_SITUATIONS } from '../../src/data/allSituations.js';
import { chunksOf } from '../../src/data/allChunks.js';
import { allSentenceCards } from '../../src/lib/content.js';

let pass = 0; let fail = 0;
const ok = (l, c, e) => {
  if (c) { pass++; console.log('  ✓', l, e !== undefined ? `— ${e}` : ''); } else { fail++; console.log('  ✗', l, e !== undefined ? `— ${e}` : ''); }
};

const items = LOCAL_SITUATION.parts.flatMap((p) => p.items);
ok('파트 10개 · 파트마다 10문장', LOCAL_SITUATION.parts.length === 10 && LOCAL_SITUATION.parts.every((p) => p.items.length === 10));
ok('문장 100개', items.length === 100, `${items.length}개`);
ok('상황 목록 맨 뒤에 붙었다(앞 묶음 차례가 안 밀린다)', ALL_SITUATIONS.at(-1).id === 'local' && ALL_SITUATIONS[0].id === 'move');

const allIds = ALL_SITUATIONS.flatMap((s) => s.parts.flatMap((p) => p.items.map((i) => i.id)));
ok('id가 다른 문장과 겹치지 않는다', new Set(allIds).size === allIds.length);
ok('문장에 조각 필드가 새지 않는다', items.every((i) => !('chunks' in i)));

const empty = items.filter((i) => !i.jp || !i.kana || !i.ko || !i.star || !i.blanks?.length);
ok('빈 칸 없음(jp · kana · ko · star · blanks)', empty.length === 0, empty.map((i) => i.id).join(',') || undefined);

const KANJI = /[一-鿿]/;
const badKana = items.flatMap((i) => [i.kana, i.reply?.kana].filter(Boolean).filter((k) => KANJI.test(k)).map(() => i.id));
ok('읽기에 한자가 없다', badKana.length === 0, badKana.join(',') || undefined);

const badBlank = items.filter((i) => i.blanks.some((b) => !i.jp.includes(b)));
ok('빈칸은 모두 문장 안에 있다', badBlank.length === 0, badBlank.map((i) => i.id).join(',') || undefined);

const strip = (s) => s.replace(/[。、？！?!]/g, '');
const badChunk = Object.entries(LOCAL_CHUNKS).filter(([id, cs]) => {
  const it = items.find((i) => i.id === id);
  return !it || cs.join('') !== strip(it.jp) || cs.length < 3;
});
ok('조각을 이으면 문장이 된다', badChunk.length === 0, badChunk.map(([id]) => id).join(',') || undefined);
ok('문장 만들기로 낼 문장이 넉넉하다', items.filter((i) => chunksOf(i.id)).length >= 70, `${items.filter((i) => chunksOf(i.id)).length}개`);

const punct = items.filter((i) => !/[。？]$/.test(i.jp) || !/[。？]$/.test(i.kana));
ok('문장 끝에 문장부호가 있다', punct.length === 0, punct.map((i) => i.id).join(',') || undefined);

const cards = allSentenceCards();
const lc = cards.filter((c) => c.id.startsWith('lc-'));
ok('문장 카드로 100장 만들어진다', lc.length === 100, `${lc.length}장`);
ok('사진 속 표현이 들어 있다', ['なんか惜しいね。', 'それは反則でしょ。', '逆に気になる。', 'それは納得いかない。'].every((jp) => items.some((i) => i.jp === jp)));

console.log(`\n통과 ${pass} / 실패 ${fail}`);
process.exit(fail ? 1 : 0);
