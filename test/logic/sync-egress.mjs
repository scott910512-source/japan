/* ★ 바뀌지 않았으면 내려받지 않는다 ★ (2026-12-15 Supabase Egress 6.3 GB / 무료 5 GB)
 * 동기화마다 계정 줄을 통째로 내려받던 것을 — 먼저 updated_at만 묻고, 이 기기가 마지막으로 올린 그대로면 안 받는다.
 * 오가는 요청을 가로채서 본다(lib/sync.js remoteRow). */
import { syncNow, forgetPushed } from '../../src/lib/sync.js';

let pass = 0, fail = 0;
const ok = (l, c, e) => { if (c) { pass++; console.log('  ✓', l, e !== undefined ? '— ' + e : ''); } else { fail++; console.log('  ✗', l, e !== undefined ? '— ' + e : ''); } };

const LOCAL = {
  review: { 'w-1': { box: 2, lastSeen: '2026-12-15' } }, progress: { bookmarks: ['w-1'] }, settings: { levels: ['N5'] },
  stats: {}, streak: { count: 3, lastDate: '2026-12-15' }, customWords: [], memos: {}, videos: { list: [] },
};
const SERVER = { review: { 'w-2': { box: 3, lastSeen: '2026-12-14' } }, progress: {}, settings: {}, stats: {}, custom_words: [], streak: {}, memos: {}, videos: { list: [] }, updated_at: 'T0' };

let server = { ...SERVER };
let calls = [];
let stampSeq = 0;
globalThis.fetch = async (url, opt = {}) => {
  const u = decodeURIComponent(String(url));
  const method = opt.method || 'GET';
  const select = (u.split('select=')[1] || '').split('&')[0];
  calls.push({ method, select });
  let body;
  if (method === 'GET') body = select === 'updated_at' ? [{ updated_at: server.updated_at }] : [server];
  else {
    const sent = JSON.parse(opt.body);
    stampSeq += 1;
    server = { ...server, ...sent, updated_at: `T${stampSeq}` };
    body = [{ updated_at: server.updated_at }];
  }
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
};
const full = () => calls.filter((c) => c.method === 'GET' && c.select !== 'updated_at').length;
const probes = () => calls.filter((c) => c.method === 'GET' && c.select === 'updated_at').length;

forgetPushed();
calls = [];
const m1 = await syncNow('user-1', LOCAL);
ok('처음 동기화는 통째로 받는다', full() === 1, `받기 ${full()}`);
ok('합친 결과에 서버 것도 들어 있다', Boolean(m1.review['w-2'] && m1.review['w-1']));
ok('올린 뒤 시각만 돌려받는다(줄 전체가 아니라)', calls.find((c) => c.method === 'POST')?.select === 'updated_at');

calls = [];
const local2 = { ...LOCAL, ...m1, review: { ...m1.review, 'w-3': { box: 1, lastSeen: '2026-12-15' } } };
const m2 = await syncNow('user-1', local2);
ok('★ 아무도 안 바꿨으면 통째로 안 받는다 — 시각만 묻는다 ★', full() === 0 && probes() === 1, `받기 ${full()} · 시각 ${probes()}`);
ok('그래도 합친 결과는 같다(서버 것 + 새로 한 것)', Boolean(m2.review['w-1'] && m2.review['w-2'] && m2.review['w-3']));
ok('새로 한 것은 올라간다', Boolean(server.review['w-3']));

for (let i = 0; i < 20; i += 1) await syncNow('user-1', { ...local2, ...m2 });
calls = [];
await syncNow('user-1', { ...local2, ...m2 });
ok('공부하는 동안 몇십 번 동기화해도 통째로 받는 일은 없다', full() === 0);

/* 다른 기기가 올렸다 */
server = { ...server, review: { ...server.review, 'w-9': { box: 4, lastSeen: '2026-12-15' } }, updated_at: 'OTHER' };
calls = [];
const m3 = await syncNow('user-1', { ...local2, ...m2 });
ok('★ 다른 기기가 바꿨으면 통째로 받아 합친다 ★', full() === 1 && Boolean(m3.review['w-9']), `받기 ${full()}`);

calls = [];
await syncNow('user-2', LOCAL);
ok('다른 계정은 기억해 둔 걸 안 쓴다', full() === 1);

console.log(`\n통과 ${pass} / 실패 ${fail}`);
process.exit(fail ? 1 : 0);
