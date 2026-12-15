/* 오늘의 문법 강의 — 복습 다음 퀘스트 줄 · 복습 문법 문제 → 강의(설명 · 예문 · 비교 · 문제 · 정리) → 끝 · 진단 건너뛰기 ·
 * 문법 메뉴 「강의」 탭 · 문법 지도(강의 칸) (screens/GrammarLecture.jsx · lib/grammarCourse.js) */
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { ALL_WORDS } from '../../src/data/allWords.js';
import { todayKey, addDays } from '../../src/lib/review.js';
import { COURSE, lectureQuestions, drillPool } from '../../src/lib/grammarCourse.js';
import { goTab, openMenu } from './_nav.js';
import { allFacets } from './_seed.js';

const BASE = process.env.APP_URL || 'http://localhost:8932/japan/';
const LOCAL_CHROME = '/opt/pw-browsers/chromium';
const CHROME = process.env.CHROMIUM || (existsSync(LOCAL_CHROME) ? LOCAL_CHROME : undefined);
let pass = 0; let fail = 0;
const ok = (l, c, e) => { if (c) { pass++; console.log('  ✓', l, e !== undefined ? `— ${e}` : ''); } else { fail++; console.log('  ✗', l, e !== undefined ? `— ${e}` : ''); } };

const today = todayKey();
const ANSWER = new Map([...COURSE.flatMap((id) => lectureQuestions(id).map((q) => [q.id, q.answer])), ...drillPool('adverb').map((q) => [q.id, q.answer])]);
const known = allFacets({ lastSeen: addDays(today, -9), seenAt: 1, level: 2, box: 3, rounds: 3, streak: 1, wrongCount: 0, vagueCount: 0, due: addDays(today, 30) });
const N5 = ALL_WORDS.filter((w) => !w.grammar && w.level === 'N5');
const BASE_REVIEW = Object.fromEntries(N5.slice(0, 200).map((w) => [w.id, known]));
/* 문법 활용 진단에서 です · は를 맞힌 사람 — 기초 1 · 2강은 「진단으로 확인」, 첫 강의는 ます */
const GU = { place: { day: addDays(today, -3), res: { desu: 1, wa: 1, masu: 0 } }, g: {}, days: [addDays(today, -3)] };

async function boot(browser, { review = BASE_REVIEW, progress = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route('https://ifjgngkkozsiyoafhlkb.supabase.co/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await ctx.addInitScript(([r, p, d]) => {
    window.speechSynthesis.speak = () => {};
    if (localStorage.getItem('qa_seeded')) return;
    localStorage.setItem('qa_seeded', '1');
    localStorage.setItem('jp_manabu_guest_v1', '1');
    localStorage.setItem('jp_manabu_settings_v1', JSON.stringify({ onboarded: true, canReadKana: true, autoTTS: false, levels: ['N5'], goalsV: 4 }));
    localStorage.setItem('jp_manabu_review_v1', JSON.stringify(r));
    localStorage.setItem('jp_manabu_progress_v1', JSON.stringify({ grammarUse: p.gu, n3: p.n3 || null, quests: { day: d, sentenceSkip: true, grammarSkip: true } }));
  }, [review, { gu: GU, ...progress }, today]);
  const page = await ctx.newPage();
  page.errors = []; page.on('pageerror', (e) => page.errors.push(e.message));
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.locator('.tabbar').waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForTimeout(1500);
  return { page, ctx };
}
/* 문제 하나씩 — 정답(또는 틀린 답)을 골라 다음으로. 마지막엔 결과 */
async function solve(page, { wrong = false } = {}) {
  const seen = [];
  for (let i = 0; i < 20; i += 1) {
    const runner = page.locator('.n3-quiz');
    if (!(await runner.count())) break;
    const qid = await runner.getAttribute('data-qid');
    if (seen.at(-1) === qid) { await page.waitForTimeout(150); continue; }
    seen.push(qid);
    const ans = ANSWER.get(qid);
    const opts = await runner.locator('.qopt').evaluateAll((bs) => bs.map((b) => b.dataset.opt));
    const pick = wrong ? opts.find((o) => o !== ans) : ans;
    await runner.locator(`.qopt[data-opt="${pick}"]`).click();
    await page.waitForTimeout(200);
    const nx = page.locator('.n3-next');
    if (await nx.count()) { await nx.click(); await page.waitForTimeout(200); }
  }
  return seen;
}
const lessonStep = async (page) => page.locator('.n3-grammar').getAttribute('data-step');
async function nextLessonStep(page) {
  const cur = await lessonStep(page);
  await page.locator('.n3-grammar .submit-btn').last().click();
  await page.waitForFunction((c) => document.querySelector('.n3-grammar')?.dataset.step !== c, cur, { timeout: 10000 });
}

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });

  console.log('\n[ 오늘 퀘스트 — 복습 바로 다음 · 진단으로 건너뛰기 ]');
  {
    const due = { ...known, due: addDays(today, -1) };
    const rv = { ...BASE_REVIEW, ...Object.fromEntries(N5.slice(0, 5).map((w) => [w.id, due])) };
    const { page, ctx } = await boot(browser, { review: rv });
    const rows = await page.locator('.tdq-row').allInnerTexts();
    const iRev = rows.findIndex((t) => t.includes('복습 미션'));
    const iLec = rows.findIndex((t) => t.includes('오늘의 문법 강의'));
    ok('★ 「오늘의 문법 강의」 줄이 복습 미션 바로 다음 ★', iRev >= 0 && iLec === iRev + 1, rows.map((t) => t.split('\n')[1] || t).join(' | '));
    ok('★ 진단에서 맞힌 です · は는 건너뛰고 새 강의는 「ます」 ★', rows[iLec].includes('～ます'), rows[iLec].replace(/\s+/g, ' '));
    ok('JS 오류 없음', page.errors.length === 0, page.errors[0]);
    await ctx.close();
  }

  console.log('\n[ 강의 하나 — 설명 → 예문 → 비교 → 문제 → 정리 → 끝 ]');
  {
    const { page, ctx } = await boot(browser);
    await page.locator('.tdq-row', { hasText: '오늘의 문법 강의' }).click();
    await page.locator('.lecture').waitFor({ timeout: 15000 });
    ok('복습할 강의가 없으면 바로 강의', (await page.locator('.lecture').getAttribute('data-phase')) === 'lesson' && (await page.locator('.lecture').getAttribute('data-lesson')) === 'g:b-masu');
    ok('설명: 의미 · 구조 · 왜', await page.locator('.n3-gmeaning').count() === 1 && await page.locator('.n3-gstruct').count() === 1 && await page.locator('.n3-gwhy').count() === 1);
    ok('기초 강의는 회화 단계가 없다(빈 단계는 건너뜀)', await page.locator('.n3-stepdot').count() === 5);
    await nextLessonStep(page);
    ok('예문', await page.locator('.n3-ex').count() >= 1);
    await nextLessonStep(page);
    ok('비교(헷갈리는 곳)', await page.locator('.n3-cmp').count() >= 1);
    await nextLessonStep(page);
    await page.locator('.n3-quiz').waitFor();
    const qs = await solve(page);
    ok('★ 문제 4개 — 이 강의의 문제 ★', qs.length === 4 && qs.every((id) => id.startsWith('q:b-masu')), qs.join(','));
    await page.locator('.n3-done').click();
    await page.locator('.n3-recap').waitFor();
    await page.locator('.n3-finish-btn').click();
    await page.waitForTimeout(500);
    ok('★ 끝 화면 · 다음 강의 안내 ★', (await page.locator('.lecture').getAttribute('data-phase')) === 'done' && (await page.locator('.lec-done').innerText()).includes('다음 강의'));
    const st = await page.evaluate(() => ({ rv: JSON.parse(localStorage.getItem('jp_manabu_review_v1')), p: JSON.parse(localStorage.getItem('jp_manabu_progress_v1')) }));
    ok('★ 기록: 강의 완료 · 회독 판정(알아요) · 오늘 퀘스트 ★', st.p.n3?.lessons?.['g:b-masu']?.done && st.rv['g:b-masu']?.box === 3 && st.p.quests.lectureIds?.includes('g:b-masu'));
    await page.locator('.lec-home').click(); await page.waitForTimeout(600);
    const row = await page.locator('.tdq-row', { hasText: '오늘의 문법 강의' }).innerText().catch(() => '');
    ok('홈 줄이 1 / 1 · 「오늘 강의를 마쳤어요」', row.includes('마쳤어요'), row.replace(/\s+/g, ' '));
    ok('JS 오류 없음', page.errors.length === 0, page.errors[0]);
    await ctx.close();
  }

  console.log('\n[ 다음 날 — 복습 문법 문제 먼저 · 맞힌 문법도 가끔 · 틀리면 다른 문제로 한 번 더 · 약점 ]');
  {
    /* ます는 복습일 · です는 맞혀서 복습일이 멀다(가끔 확인으로 한 문제) */
    const rv = { ...BASE_REVIEW, 'g:b-masu': { lastSeen: addDays(today, -2), level: 1, box: 3, due: addDays(today, -1), rounds: 1, streak: 1 },
      'g:b-desu': { lastSeen: addDays(today, -9), level: 2, box: 4, due: addDays(today, 10), rounds: 2, streak: 2 } };
    const n3 = { lessons: { 'g:b-masu': { done: true, at: 1 }, 'g:b-desu': { done: true, at: 1 } } };
    const { page, ctx } = await boot(browser, { review: rv, progress: { n3 } });
    await page.locator('.tdq-row', { hasText: '오늘의 문법 강의' }).click();
    await page.locator('.lecture').waitFor({ timeout: 15000 });
    ok('★ 복습일이 된 강의 → 복습 문제부터 ★', (await page.locator('.lecture').getAttribute('data-phase')) === 'review');
    ok('★ 맞힌 문법(です)도 「가끔 확인」으로 끼어 있다 ★', (await page.locator('.lec-tags .lec-check').innerText()).includes('가끔 확인'));
    const qs = await solve(page, { wrong: true });
    ok('복습일 강의는 두 문제 · 가끔 확인은 한 문제', qs.length === 3 && qs.filter((id) => id.startsWith('q:b-masu')).length === 2 && qs.filter((id) => id.startsWith('q:b-desu')).length === 1, qs.join(','));
    ok('★ 틀리면 「틀린 문법 다시 풀기」 ★', (await page.locator('.lec-retry').innerText()).includes('3문제'));
    await page.locator('.lec-retry').click(); await page.waitForTimeout(300);
    const again = await solve(page);
    ok('★ 같은 문법의 다른 문제로 다시 ★', again.length === 3 && again.every((id) => !qs.includes(id)) && again.filter((id) => id.startsWith('q:b-masu')).length === 2, again.join(','));
    ok('다 맞히면 더 다시 풀 것 없음', await page.locator('.lec-retry').count() === 0 && await page.locator('.n3-score').getAttribute('data-right') === '3');
    await page.locator('.n3-done').click(); await page.waitForTimeout(400);
    ok('★ 다음은 새 강의(を) ★', (await page.locator('.lecture').getAttribute('data-phase')) === 'lesson' && (await page.locator('.lecture').getAttribute('data-lesson')) === 'g:b-o');
    const rv2 = await page.evaluate(() => JSON.parse(localStorage.getItem('jp_manabu_review_v1')));
    ok('복습에서 다 틀리면 그 강의는 몰라요(약점) — 다시 풀어 맞힌 건 판정에 안 들어간다', rv2['g:b-masu'].box === 1 && rv2['g:b-desu'].box === 1, `${rv2['g:b-masu'].box} · ${rv2['g:b-desu'].box}`);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('.tabbar').waitFor({ state: 'visible', timeout: 30000 }); await page.waitForTimeout(900);
    if (!(await page.locator('.lecture').count())) await page.locator('.tdq-row', { hasText: '오늘의 문법 강의' }).click();
    await page.locator('.lecture').waitFor({ timeout: 15000 });
    ok('★ 새로고침해도 그 자리(새 강의)부터 ★', (await page.locator('.lecture').getAttribute('data-phase')) === 'lesson' && (await page.locator('.lecture').getAttribute('data-lesson')) === 'g:b-o');
    ok('JS 오류 없음', page.errors.length === 0, page.errors[0]);
    await ctx.close();
  }

  console.log('\n[ 문법 메뉴 「강의」 탭 · 문법 지도 ]');
  {
    const rv = { ...BASE_REVIEW, 'g:b-masu': { lastSeen: today, level: 0, box: 1, due: today, rounds: 1 } };
    const { page, ctx } = await boot(browser, { review: rv, progress: { n3: { lessons: { 'g:b-masu': { done: true } } } } });
    await openMenu(page, '문법');
    ok('★ 문법 메뉴의 첫 탭이 「강의」 ★', (await page.locator('.gm-tabs button').first().getAttribute('data-tab')) === 'lecture' && await page.locator('.gm-tabs [data-tab="lecture"].active').count() === 1);
    await page.locator('.gmap-lec .lmap-cell').first().waitFor({ timeout: 10000 });
    ok('★ 강의 지도: 147칸 ★', await page.locator('.gmap-lec .lmap-cell').count() === 147);
    const cls = async (id) => page.locator(`.gmap-lec .lmap-cell[data-id="${id}"]`).getAttribute('class');
    ok('진단으로 확인한 강의는 옅은 색', (await cls('g:b-desu')).includes('s-skip'));
    ok('★ 몰라요인 강의는 약점(빨강) ★', (await cls('g:b-masu')).includes('weak'));
    ok('다음 강의는 점선', (await cls('g:b-o')).includes('next'));
    ok('묶음별 줄(기초 · N4 핵심 · N3 기본 · N3 뜻 묶음 16)', await page.locator('.lecsec').count() === 19);
    await page.locator('.gmap-lec .lmap-cell[data-id="g:ni-de"]').click();
    await page.locator('.lmap-go').click();
    await page.locator('.lecture').waitFor({ timeout: 10000 });
    ok('★ 지도에서 누른 강의(に / で)를 바로 듣는다 · 회화까지 6단계 ★', (await page.locator('.lecture').getAttribute('data-lesson')) === 'g:ni-de' && await page.locator('.n3-stepdot').count() === 6);
    await goTab(page, '내 학습');
    const m = page.locator('.gmap').first();
    await m.locator('.gmap-tabs [data-tab="lecture"]').waitFor({ timeout: 10000 });
    ok('★ 내 학습의 문법 지도도 「강의」 탭이 먼저 ★', (await m.locator('.gmap-tabs .chip.active').getAttribute('data-tab')) === 'lecture' && await m.locator('.lmap-cell').count() === 147);
    ok('가로로 넘치지 않는다', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    ok('JS 오류 없음', page.errors.length === 0, page.errors[0]);
    await ctx.close();
  }

  console.log('\n[ 문법 문제 풀이 — 들은 문법만 · 안 들은 건 강의부터 듣고 돌아오기 ]');
  {
    /* 문제로만 만나고 틀린 의지형(강의는 안 들음) · 기초는 です · は 진단 확인 + ます 들음 */
    const rv = { ...BASE_REVIEW, 'g:volitional': { lastSeen: addDays(today, -2), level: 0, box: 1, due: addDays(today, -1), rounds: 1 } };
    const { page, ctx } = await boot(browser, { review: rv, progress: { n3: { lessons: { 'g:b-masu': { done: true } } } } });
    await openMenu(page, '문법');
    await page.locator('.lec-drill').click();
    await page.locator('.gdrill[data-phase="pick"]').waitFor({ timeout: 10000 });
    ok('범위 다섯 · 기초는 「풀 수 있는 문제 12 / 96」(들은 ます + 진단 확인 です · は)', await page.locator('.gdrill-scope').count() === 5 && (await page.locator('.gdrill-scope[data-scope="basic"]').innerText()).includes('12 / 96'), (await page.locator('.gdrill-scope[data-scope="basic"]').innerText()).replace(/\s+/g, ' '));
    ok('★ 틀렸는데 안 배운 문법(의지형) 강의부터 하자고 맨 위에 ★', (await page.locator('.gdrill-first').innerText()).includes('의지형'));
    ok('N3는 들은 강의가 없어 「강의부터」', (await page.locator('.gdrill-scope[data-scope="n3"]').innerText()).includes('강의부터'));
    await page.locator('.gdrill-scope[data-scope="basic"]').click();
    await page.locator('.n3-quiz').waitFor();
    const r1 = await solve(page, { wrong: true });
    ok('★ 들은 문법 문제만(12문제 · 안 들은 기초는 안 나옴) ★', r1.length === 12 && r1.every((id) => /^q:b-(masu|desu|wa)-/.test(id)), r1.join(','));
    ok('적다는 안내', await page.locator('.gdrill-short').count() === 1);
    ok('끝 화면: 틀린 강의 다시 듣기 · 다음 강의 듣고 문제 늘리기', await page.locator('.gdrill-lec').count() >= 1 && (await page.locator('.gdrill-morelec').innerText()).includes('を'));
    ok('★ 틀린 문법 다시 풀기(12문제) ★', (await page.locator('.gdrill-retry').innerText()).includes('12문제'));
    await page.locator('.gdrill-retry').click(); await page.waitForTimeout(300);
    ok('다시 푸는 판이라는 안내', await page.locator('.gdrill-retrynote').count() === 1);
    const rr = await solve(page);
    ok('★ 틀린 문법만 다시 나온다 ★', rr.length === 12 && rr.every((id) => /^q:b-(masu|desu|wa)-/.test(id)), rr.join(','));
    ok('다 맞히면 더 다시 풀 것 없음', await page.locator('.gdrill-retry').count() === 0 && await page.locator('.gdrill-morelec').count() === 1);
    await page.locator('.gdrill-morelec').click();
    await page.locator('.gdrill[data-phase="lecture"]').waitFor({ timeout: 10000 });
    ok('★ 문제 풀이 안에서 그 강의(を)를 듣는다 ★', (await page.locator('.gdrill').getAttribute('data-lesson')) === 'g:b-o' && await page.locator('.n3-gmeaning').count() === 1);
    for (let i = 0; i < 3; i += 1) await nextLessonStep(page);
    await page.locator('.n3-quiz').waitFor();
    await solve(page);
    await page.locator('.n3-done').click();
    await page.locator('.n3-finish-btn').click(); await page.waitForTimeout(400);
    await page.locator('.lec-next').click(); await page.waitForTimeout(500);
    await page.locator('.gdrill[data-phase="quiz"] .n3-quiz').waitFor({ timeout: 10000 });
    const r2 = await solve(page);
    ok('★ 「문제 풀이로 돌아가기」 → 방금 들은 を 문제까지 들어온 새 판 ★', r2.some((id) => id.startsWith('q:b-o-')), r2.join(','));
    const st = await page.evaluate(() => ({ rv: JSON.parse(localStorage.getItem('jp_manabu_review_v1')), p: JSON.parse(localStorage.getItem('jp_manabu_progress_v1')) }));
    ok('안 들은 강의는 「들음」으로 안 바뀐다', !st.p.n3?.lessons?.['g:b-tai']?.done && !st.rv['g:b-tai']?.lastSeen);
    ok('오늘의 강의 자리는 그대로(문제 풀이 안의 강의와 따로 적는다)', await page.evaluate(() => localStorage.getItem('jp_lecture_run_v1:g:b-o') === null));
    await page.locator('.gdrill-scope-back').click(); await page.waitForTimeout(200);
    await page.locator('.gdrill-scope[data-scope="adverb"]').click();
    await page.locator('.n3-quiz').waitFor();
    const r3 = await solve(page, { wrong: true });
    ok('★ 부사 범위 — 부사 연습 문제 20 ★', r3.length === 20 && r3.every((id) => id.startsWith('adv:')));
    ok('JS 오류 없음', page.errors.length === 0, page.errors[0]);
    await ctx.close();
  }
  console.log('\n[ 오늘의 강의 — 문제로만 만난 문법은 복습 대신 강의부터 ]');
  {
    const rv = { ...BASE_REVIEW, 'g:volitional': { lastSeen: addDays(today, -2), level: 0, box: 1, due: addDays(today, -1), rounds: 1 } };
    const { page, ctx } = await boot(browser, { review: rv });
    await page.locator('.tdq-row', { hasText: '오늘의 문법 강의' }).click();
    await page.locator('.lecture').waitFor({ timeout: 15000 });
    ok('★ 복습 문제 없이 바로 그 문법(의지형) 강의 ★', (await page.locator('.lecture').getAttribute('data-phase')) === 'lesson' && (await page.locator('.lecture').getAttribute('data-lesson')) === 'g:volitional');
    ok('JS 오류 없음', page.errors.length === 0, page.errors[0]);
    await ctx.close();
  }
  {
    const { page, ctx } = await boot(browser);
    await goTab(page, '내 학습');
    await page.locator('.me-row[data-row="quiz"]').click(); await page.waitForTimeout(500);
    ok('★ 복습&내기록 › 퀴즈에도 「문법 문제 풀이」 ★', await page.locator('.drillhub .pr-row[data-menu="grammardrill"]').count() === 1);
    await page.locator('.drillhub .pr-row[data-menu="grammardrill"]').click();
    await page.locator('.gdrill').waitFor({ timeout: 10000 });
    ok('누르면 범위 고르기', await page.locator('.gdrill-scope').count() === 5);
    ok('JS 오류 없음', page.errors.length === 0, page.errors[0]);
    await ctx.close();
  }

  await browser.close();
  console.log(`\n통과 ${pass} / 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('CRASH:', e.message); process.exit(2); });
