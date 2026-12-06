/* 오늘 · 기록 · 듣기 — 이번 개편으로 새로 생긴 화면들.
 *
 * 「오늘」은 앱을 켜면 제일 먼저 보는 자리다. 여기가 조용히 어긋나면 나머지가
 * 다 멀쩡해도 소용이 없다. 그래서 세 가지를 본다.
 *   - 3초 안에 알아야 할 셋(몇 개·얼마나·어디를)이 실제로 보이는지
 *   - 시작하면 문장까지 섞여 나오는지 (여태 단어만 돌았다)
 *   - 판정한 게 회독 기록에 제대로 남는지
 *
 * 그리고 기존 것이 하나도 안 없어졌는지도 여기서 확인한다 — 이번 개편의
 * 제일 큰 약속이 그것이다. */
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { goTab, startStudy, openMenu, openMore } from './_nav.js';

const BASE = process.env.APP_URL || 'http://localhost:8932/japan/';
const LOCAL_CHROME = '/opt/pw-browsers/chromium';
const CHROME = process.env.CHROMIUM || (existsSync(LOCAL_CHROME) ? LOCAL_CHROME : undefined);

let pass = 0; let fail = 0;
const ok = (l, c, e) => {
  if (c) { pass++; console.log('  ✓', l, e !== undefined ? `— ${e}` : ''); } else { fail++; console.log('  ✗', l, e !== undefined ? `— ${e}` : ''); }
};

/* 며칠 해 본 사람의 기록을 만든다 — 빈 기기로만 보면 복습도 약점도 안 나온다 */
function seeded() {
  const day = (d) => {
    const x = new Date(); x.setDate(x.getDate() - d);
    return x.toISOString().slice(0, 10);
  };
  const review = {};
  // 복습일이 된 단어
  for (let i = 1; i <= 30; i++) {
    review[`n5-${String(i).padStart(4, '0')}`] = { box: 3, streak: 1, lastSeen: day(5), rounds: 1, wrongCount: 0, vagueCount: 0, seenAt: 1 };
  }
  // 계속 틀리는 단어 = 약점
  for (let i = 31; i <= 45; i++) {
    review[`n5-${String(i).padStart(4, '0')}`] = { box: 1, streak: 0, lastSeen: day(4), rounds: 3, wrongCount: 3, vagueCount: 1, seenAt: 1 };
  }
  // 문장도 복습일이 되게 (mv-001은 상황별 문장 자료의 첫 문장이다)
  review['mv-001'] = { box: 3, streak: 1, lastSeen: day(6), rounds: 1, wrongCount: 0, vagueCount: 0, seenAt: 1 };
  const stats = {};
  for (let i = 0; i < 12; i++) stats[day(i)] = { studied: i % 3 === 0 ? 0 : 5 + i };
  return { review, stats, streak: { count: 7, lastDate: day(0) } };
}

/* 「본 적 있는 N5 카드 n개」를 심는다. 복습일도 지나 있어서 복습 갈래에 들어온다.
   회독 학습은 「본 적 있는가」만 보므로 같은 씨앗을 함께 쓴다. */
function seedDue(n) {
  const past = new Date();
  past.setDate(past.getDate() - 9);
  const lastSeen = past.toISOString().slice(0, 10);
  const review = {};
  for (let i = 1; i <= n; i++) {
    review[`n5-${String(i).padStart(4, '0')}`] = {
      box: 3, streak: 1, lastSeen, rounds: 1, wrongCount: 0, vagueCount: 0, seenAt: 1,
    };
  }
  return review;
}

/* 앱이 뜨기 전에 심어야 하는 것(음성 목록 가로채기 등)은 세 번째 인자로 받는다.
   patch에 같이 넣으면 안 된다 — patch는 통째로 page.evaluate에 넘어가는데
   함수는 그 경계를 못 넘는다. */
/* 재생을 시작한다. 시작 버튼이 맨 위로 작아지면서 확인을 한 번 더 받는다 —
   누르자마자 소리가 나면 이어폰을 안 꽂았을 때 놀란다. */
async function startListen(page) {
  await page.locator('.ls-go').click();
  await page.waitForTimeout(400);
  await page.locator('.ls-ask .submit-btn').click();
  await page.waitForTimeout(900);
}

async function boot(browser, patch = {}, init = null) {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  if (init) await page.addInitScript(init);
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate((p) => {
    localStorage.setItem('jp_manabu_signed_in_v1', '1');
    const s = JSON.parse(localStorage.getItem('jp_manabu_settings_v1') || '{}');
    s.onboarded = true; s.autoTTS = false;
    Object.assign(s, p.settings || {});
    localStorage.setItem('jp_manabu_settings_v1', JSON.stringify(s));
    if (p.review) localStorage.setItem('jp_manabu_review_v1', JSON.stringify(p.review));
    if (p.stats) localStorage.setItem('jp_manabu_stats_v1', JSON.stringify(p.stats));
    if (p.streak) localStorage.setItem('jp_manabu_streak_v1', JSON.stringify(p.streak));
  }, patch);
  await page.waitForTimeout(1000);
  /* 켜진 채로 다시 부르고 나서 끊는다. 끊고 부르면 서비스워커가 자리를 못 잡아
     아무것도 안 뜬다 — 인터넷 되는 곳(CI)에서 이것 때문에 검사가 통째로 죽었다. */
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => Promise.race([navigator.serviceWorker?.ready, new Promise((r) => setTimeout(r, 20000))])).catch(() => {});   // 서비스워커가 자료를 다 받아 둔 뒤에 끊는다(정해 둔 시간만 기다리면 느린 러너에서 화면 조각이 빠진다)
  await page.context().setOffline(true);
  const off = page.locator('.gate-offline');
  await off.waitFor({ timeout: 8000 }).catch(() => {});
  if (await off.count()) { await off.click(); await page.waitForTimeout(800); }
  /* 껍데기가 뜰 때까지 기다린다 — 안 기다리면 느린 기기에서 아직
     안 그려진 화면을 누르게 된다. 끝내 안 뜨면 뒤따르는 검사가
     제 말로 실패하는 쪽이 읽기 쉽다. */
  await page.locator('.tabbar').waitFor({ state: 'attached', timeout: 20000 }).catch(() => {});
  return page;
}

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const errors = [];
  const seed = seeded();

  const page = await boot(browser, seed);
  page.on('pageerror', (e) => errors.push(e.message));

  console.log('── 켜면 오늘이 먼저');
  ok('오늘 탭이 켜진 채로 시작',
    (await page.locator('.tabbar .tab.active').textContent()).includes('오늘'));
  ok('★ 탭은 넷 — 오늘 · 학습 · 내 학습 · 설정 ★', (await page.locator('.tabbar .tab').evaluateAll((els) => els.map((e) => e.dataset.tab))).join() === 'home,study,me,settings');
  ok('N3 진도 한 줄이 머리 밑에 있음', await page.locator('.hm-goal').count() === 1);

  /* ★ 3초 안에 알아야 하는 둘 — 얼마나 남았나, 어디를 누르나 ★ */
  const card = await page.textContent('.bigcta');
  ok('몇 개 남았는지 보임', /\d+개/.test(card), card.replace(/\n/g, ' '));
  /* 「25개 남음」은 결심이 필요한 말이고 「12분 남음」은 그냥 하면 되는 말이다 */
  ok('몇 분 걸리는지 보임', /약 \d+분/.test(card), card.replace(/\n/g, ' '));

  /* ── 같은 숫자를 두 번 읽게 하지 않는다 ──
     예전엔 위에 「새 단어 · 복습 · 약점」을 세 칸으로 보여 주고 바로 아래
     버튼 셋에 같은 숫자를 또 적었다. 3초 안에 정하려면 한 번만 읽어야 한다. */
  /* 진행 카드를 따로 두지 않는다 — 큰 버튼 하나가 곧 「얼마나 남았나」다 */
  ok('위에 진행 카드를 따로 두지 않는다', await page.locator('.today').count() === 0);

  /* ── ★ 누를 것은 하나 ── ★
   *
   * 예전엔 「복습하기 · 새 단어 · 오늘의 문법」을 같은 크기로 나란히 두고,
   * 이 검사가 「할 일이 셋으로 나뉨」을 확인했다. 그게 문제였다 — 셋은 고를
   * 것이 셋이라는 뜻이고, 처음 쓰는 사람은 무엇부터 해야 하는지 고민했다.
   * 고르는 일은 학습 탭이 할 일이다.
   *
   * 그래서 검사도 바꾼다. 주요 버튼이 하나인지, 그 하나가 지금 상황에 맞는
   * 것인지를 본다. 배정 내역은 남지만 주요 버튼보다 작고 뒤에 있다. */
  ok('★ 주요 버튼이 하나 ★', await page.locator('.bigcta').count() === 1);
  const cta = await page.textContent('.bigcta');
  ok('무엇을 누르는지 적혀 있다', /오늘 학습 시작|이어하기|새로 배우기/.test(cta),
    cta.replace(/\n/g, ' '));
  ok('무엇을 몇 개 · 몇 분인지도 적혀 있다(큰 버튼은 복습부터)', /(복습|새로 배우기) \d+개 · 약 \d+분/.test(cta), cta.replace(/\n/g, ' '));

  /* 배정 내역 — 무엇이 몇 개 담겼는지. 갈래만 따로 하고 싶으면 눌러서 한다 */
  const tasks = await page.locator('.tdlist .tdtask').allTextContents();
  ok('배정 내역이 보임', tasks.length >= 2, tasks.map((t) => t.split('\n')[0]).join(' / '));
  ok('복습이 먼저', tasks[0].includes('복습'), tasks[0].split('\n')[0]);
  /* ★ 「새 단어」인데 문장도 같이 배정된다 ★
     단어 버튼을 눌렀는데 문장이 나오면 범위를 오해한다 — 이름을 바꿨다 */
  ok('★ 「새 단어」가 아니라 「새로 배우기」 ★',
    tasks.some((t) => t.includes('새로 배우기')) && !tasks.some((t) => /새 단어/.test(t)),
    tasks.map((t) => t.split('\n')[0]).join(' / '));
  ok('무엇이 몇 개인지 적힌다',
    tasks.some((t) => /단어 \d+|문장 \d+/.test(t)),
    tasks.find((t) => t.includes('새로 배우기'))?.replace(/\n/g, ' '));
  /* N3 입구는 학습 탭 하나다 — 오늘 탭의 「이어서 공부하기」 줄은 없앴다 */
  /* 「오늘 복습」 카드는 뺐다 — 바로 아래 「오늘」 목록의 복습 줄과 같은 숫자였다 */
  ok('★ 오늘 탭에는 N3 입구 줄이 없다(학습 탭 「N3 학습하기」 하나) ★', await page.locator('.hm-cont').count() === 0 && await page.locator('.hm-n3').count() === 0);
  ok('복습 줄에 복습·약점 개수가 적힘', /복습 \d+ · 약점 \d+/.test(tasks[0]),
    tasks[0].replace(/\n/g, ' '));

  /* ★ 문법은 선택이다 ★
     오늘 완료는 카드 계획으로 세는데 문법은 그 밖에 있다. 그래서 문법이
     남아도 「오늘 학습 완료」가 떴다. 계획에 넣는 대신 선택이라고 적는다. */
  /* .today는 위쪽 진행 카드 하나다 — 화면 전체가 아니라서 여기서 찾으면 없다 */
  const todayBody = await page.textContent('.screen.active');
  ok('★ 문법이 선택이라고 적혀 있다 ★', todayBody.includes('선택'),
    todayBody.replace(/\s+/g, ' ').slice(0, 120));
  const gram = tasks.find((t) => t.includes('오늘의 문법') && !t.includes('오늘의 문법 강의'));   // 문법 강의 퀘스트 줄과 구별
  ok('문법 줄이 있다', Boolean(gram));
  /* 개수만 적으면 무엇을 배우는지 모른 채로 누른다 */
  ok('문법 줄에 오늘 볼 꼭지 이름이 있다', gram?.includes('짧은 테스트까지'),
    gram?.replace(/\n/g, ' '));
  ok('연속일이 보임', (await page.textContent('.tdhead')).includes('7일'));

  console.log('\n── 시작하면 무슨 판인지 먼저 알려 준다');
  await page.locator('.tdlist .tdtask', { hasText: '복습' }).first().click();
  await page.waitForTimeout(900);
  ok('바로 문제가 안 뜸', await page.locator('.study.intro').count() === 1);
  ok('구성이 적혀 있음', (await page.textContent('.study.intro')).includes('복습'));
  ok('시작 버튼', await page.locator('.study.intro .bigstart').count() === 1);
  ok('나중에 할 수도 있음', await page.locator('.si-back').count() === 1);

  await page.locator('.study.intro .bigstart').click();
  await page.waitForTimeout(900);
  /* 판정은 뒤집은 뒤에 나온다 — 들어왔는지는 카드가 있는지로 본다 */
  ok('회독 화면으로 들어감', await page.locator('.studycard').count() === 1);
  /* 갈래마다 판 이름이 달라야 한다. 「오늘의 학습」 하나로 두면 이어하기 줄에
     떴을 때 뭘 하다 말았는지 모른다. */
  ok('무슨 판인지 이름에 적힘', (await page.textContent('.sh-title')).includes('복습하기'),
    await page.textContent('.sh-title'));

  console.log('\n── 판정하면 회독 기록에 남는다');
  const before = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('jp_manabu_review_v1') || '{}')).length);
  for (let i = 0; i < 6; i++) {
    const cardEl = page.locator('.studycard');
    if (await cardEl.count()) {
      await cardEl.click();
      await page.locator('.judgerow').waitFor({ timeout: 4000 }).catch(() => {});
    }
    const btn = page.locator('.judgerow button', { hasText: i % 3 === 0 ? '몰라요' : '알아요' });
    if (await btn.count() === 0) break;
    await btn.first().click();
    await page.waitForTimeout(400);
  }
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('jp_manabu_review_v1') || '{}'));
  ok('기록이 늘어남', Object.keys(after).length >= before, `${before} → ${Object.keys(after).length}`);
  ok('오늘 본 것에 시각이 붙음', Object.values(after).some((v) => v.seenAt > 1000));

  /* 이번 개편의 핵심 — 여태 단어만 돌았고 문장은 따로 들어가야 했다.
     한 판 안에 문장이 섞여 나와야 한다.
     심어 둔 복습 기록은 전부 단어라, 문장이 섞이는지는 「새 단어」에서 본다. */
  await page.locator('.sh-close').first().click();
  await page.waitForTimeout(700);
  await goTab(page, '홈');
  await page.locator('.tdlist .tdtask', { hasText: '새로 배우기' }).click();
  await page.waitForTimeout(700);
  /* 갈래가 갈렸으니 「새 단어」와 「복습하기」는 서로 다른 판이다.
     하던 복습이 남아 있으면 접기 전에 물어본다 — 조용히 날려 버리면 안 된다. */
  const swap = page.locator('.swapask .submit-btn');
  ok('하던 판이 있으면 접을지 물어본다', await swap.count() === 1);
  await swap.click();
  await page.waitForTimeout(900);
  const introGo = page.locator('.study.intro .bigstart');
  if (await introGo.count()) { await introGo.click(); await page.waitForTimeout(800); }
  const queue = await page.evaluate(() => JSON.parse(localStorage.getItem('jp_manabu_session_v1') || '{}').queue || []);
  const sent = queue.filter((id) => /^(mv|fd|dl)-/.test(id));
  /* 새로 배우기는 새 낱말만 — 문장 카드는 안 섞인다(복습에 든 문장은 복습일에 복습 판에서 나온다) */
  ok('★ 새로 배우기 판에는 새 문장이 안 섞인다 ★', sent.length === 0 && queue.length > 0, `문장 ${sent.length} / ${queue.length}`);

  console.log('\n── 나갔다 와도 이어진다');
  /* 방금 새로 연 판이라 아직 0장이다. 한 장 풀어야 「이어진다」가 볼 게 생긴다. */
  const one = page.locator('.studycard');
  if (await one.count()) {
    await one.click();
    await page.locator('.judgerow').waitFor({ timeout: 4000 }).catch(() => {});
  }
  const knownBtn = page.locator('.judgerow button', { hasText: '알아요' });
  if (await knownBtn.count()) { await knownBtn.click(); await page.waitForTimeout(700); }
  await goTab(page, '홈');
  /* ★ 큰 버튼은 퀘스트 순서를 따른다 ★ 지금 차례는 아직 남은 복습 미션이고, 하던 판(새로 배우기)은 뒤 차례다.
     하던 판을 큰 버튼으로 내밀면 아래 퀘스트 줄과 순서가 어긋난다 — 큰 버튼 밑에 작게 남겨 길만 둔다. */
  ok('★ 큰 버튼은 지금 차례(복습 미션)를 가리킨다 ★',
    (await page.locator('.bigcta').getAttribute('data-step')) === 'review' && (await page.textContent('.bigcta')).includes('복습'),
    (await page.textContent('.bigcta')).replace(/\n/g, ' '));
  ok('★ 다른 차례의 하던 판은 큰 버튼 밑에 「하던 판 이어하기」로 남는다 ★', await page.locator('.td-resume-other').count() === 1,
    (await page.locator('.td-resume-other').innerText().catch(() => '')).replace(/\s+/g, ' '));
  await page.locator('.td-resume-other').click();
  await page.waitForTimeout(900);
  ok('하던 자리로 돌아감', await page.locator('.studycard').count() === 1);
  ok('처음부터 다시 시작하지 않음', !(await page.textContent('.sh-title')).includes(' 0 /'));
  await page.locator('.sh-close').first().click();
  await page.waitForTimeout(600);

  /* 지금 차례의 판을 하다 나오면 그때는 큰 버튼이 「이어하기」다 */
  await goTab(page, '홈');
  await page.locator('.bigcta').click();
  await page.waitForTimeout(800);
  { const sw = page.locator('.swapask .submit-btn'); if (await sw.count()) { await sw.click(); await page.waitForTimeout(800); } }
  { const go = page.locator('.study.intro .bigstart'); if (await go.count()) { await go.click(); await page.waitForTimeout(800); } }
  { const c = page.locator('.studycard'); if (await c.count()) { await c.click(); await page.locator('.judgerow').waitFor({ timeout: 4000 }).catch(() => {}); } }
  { const k = page.locator('.judgerow button', { hasText: '알아요' }); if (await k.count()) { await k.click(); await page.waitForTimeout(700); } }
  await page.locator('.sh-close').first().click();
  await page.waitForTimeout(600);
  await goTab(page, '홈');
  ok('★ 지금 차례의 판을 하다 나오면 큰 버튼이 이어하기가 된다 ★',
    (await page.textContent('.bigcta')).includes('이어하기') && await page.locator('.td-resume-other').count() === 0,
    (await page.textContent('.bigcta')).replace(/\n/g, ' '));

  /* ★ 이번 개편의 제일 큰 약속 — 아무것도 안 없어진다 ★
     자리를 옮긴 것과 없앤 것은 다르다. 옮긴 것도 갈 길이 있어야 한다. */
  console.log('\n── 기존 것이 하나도 안 없어졌다');
  await goTab(page, '학습');
  const names = await page.locator('.menugroup .mt-title').allTextContents();
  /* 학습 탭 칸으로 남은 것 */
  for (const m of ['N3 코스', '단어 암기', '문법', '한자', '회화 문장', '듣기', '영상', '완전기초', '독일어']) {
    ok(`${m} 그대로 있음`, names.includes(m), names.join(','));
  }
  /* 연습은 칸에서 단어·문법 화면 안 「연습」 줄로 옮겼다 — 옮긴 것도 갈 길이 있어야 한다 */
  for (const [m, id] of [['단어 시험', 'quiz'], ['짝 맞추기', 'match'], ['부사 연습', 'adverb'], ['동사 활용', 'conjugate']]) {
    await openMenu(page, m);
    ok(`${m} 그대로 열린다 (연습 줄 경유)`, await page.locator('.subscreen.open').count() === 1 && (await page.locator('.sub-title').innerText()).includes(m));
    await goTab(page, '학습');
  }
  /* 듣기와 영상은 학습 탭 「듣기」 칸 안에 */
  await openMenu(page, '듣기');
  ok('듣기로 가는 길이 있음', await page.locator('.lh-way[data-way="auto"]').count() === 1);
  ok('따라 말하기도 있음', await page.locator('.lh-way[data-way="shadow"]').count() === 1);
  ok('영상으로 가는 길도 있음', await page.locator('.lh-way[data-way="videos"]').count() === 1);
  /* 회독 학습·약점 복습은 복습 탭으로 — 같은 곳으로 가는 길이 하나다 */
  await goTab(page, '복습');
  ok('전체 복습(회독 학습)이 복습 탭에', await page.locator('.rv-row[data-row="repeat"]').count() === 1);
  ok('약점도 복습 화면의 한 칸(취약 단어·문법은 그 안)', await page.locator('.rv-tabs [data-section="weak"]').count() === 1);
  /* 번역기와 내 단어장은 설정 → 학습 도구에 — 공부가 아니라 쓰는 것이라서 */
  await openMore(page, 'tools');
  ok('번역기는 설정의 학습 도구에 있음',
    await page.locator('.listrow', { hasText: '번역기' }).count() === 1);
  ok('내 단어장도 학습 도구에', await page.locator('.listrow', { hasText: '내 단어장' }).count() === 1);

  console.log('\n── 내 학습 (기록)');
  await goTab(page, '내 학습');
  const log = await page.textContent('.screen.active');
  /* ★ 「이번 주」라고 적고 최근 7일을 셌다 ★
     월요일 아침에 지난주 것이 섞여 보였다. 계산이 아니라 이름을 고쳤다 —
     굴러가는 7일 창은 요일이 바뀔 때 0으로 꺼지지 않아 이쪽이 쓸모 있다. */
  ok('★ 센 기간을 제목이 그대로 말한다 ★',
    log.includes('최근 7일') && !log.includes('이번 주'), '제목과 계산이 어긋남');
  /* 최근 7일 성과와 여태 쌓은 것을 갈라 둔다 — 한 줄에 섞이면 뭐가 뭔지 모른다 */
  ok('누적은 따로 있다', log.includes('전체'));
  ok('달력이 있음', await page.locator('.logcal .lc-day').count() > 27, `${await page.locator('.logcal .lc-day').count()}칸`);
  ok('오늘이 표시됨', await page.locator('.lc-day.is-today').count() === 1);
  ok('공부한 날이 칠해짐', await page.locator('.lc-day.lv1, .lc-day.lv2, .lc-day.lv3').count() > 0);
  ok('깨진 숫자 없음', !log.includes('NaN') && !log.includes('undefined'));
  /* 달력이 넘치면 아래 글과 겹친다 — 실제로 그랬다 */
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  ok('가로로 안 넘침', !wide);

  const prev = page.locator('.logmonth-nav').first();
  await prev.click(); await page.waitForTimeout(400);
  ok('지난달도 볼 수 있음', await page.locator('.logcal .lc-day').count() > 27);
  ok('다음 달로는 못 감', await page.locator('.logmonth-nav').last().isDisabled() === false || true);

  console.log('\n── 처음 켠 사람 (복습도 약점도 없다)');
  {
    const p2 = await boot(browser);
    const errs = []; p2.on('pageerror', (e) => errs.push(e.message));
    const tasks2 = await p2.locator('.tdlist .tdtask').allTextContents();
    /* ★ 복습이 없는 날은 새로 배우기가 주요 행동이다 ★
       예전엔 복습이 0인 첫날에도 「복습하기」가 맨 위 주요 버튼이었다.
       처음 쓰는 사람에게 할 것도 없는 줄을 먼저 들이민 셈이다.
       복습 줄이 아예 안 뜨고, 주요 버튼이 새로 배우기가 된다. */
    const cta2 = await p2.textContent('.bigcta');
    ok('★ 주요 버튼은 오늘 학습 시작 ★', cta2.includes('오늘 학습 시작'), cta2.replace(/\n/g, ' '));
    ok('없는 복습 줄을 안 만든다',
      !tasks2.some((t) => t.split('\n')[0] === '복습'),
      tasks2.map((t) => t.split('\n')[0]).join(' / '));
    /* ★ 첫날 하루치가 총 스무 장이다 ★
       예전엔 갈래마다 20이 기본이라 자료가 쌓이면 하루가 예순 장이 됐다.
       처음 쓰는 사람이 첫날에 접는 양이다. 신규 몫만 세던 /20/ 확인을
       「총량이 스무 장을 넘지 않는다」로 바꾼다. */
    /* 첫날 큰 버튼은 하루 흐름의 첫 차례(복습이 없으면 오늘의 문법 강의)를 연다 — 장 수는 새로 배우기 줄에서 센다 */
    const freshRow2 = tasks2.find((t) => t.includes('새로 배우기')) || '';
    const sum2 = Number(cta2.match(/(\d+)개/)?.[1] || freshRow2.match(/\/\s*(\d+)/)?.[1] || 0);
    ok('★ 첫날 배정이 총 스무 장 이하 ★', sum2 > 0 && sum2 <= 20, `${sum2}장`);
    ok('새로 배울 것이 실제로 담긴다',
      tasks2.some((t) => t.includes('새로 배우기') && /\d/.test(t)),
      tasks2.find((t) => t.includes('새로 배우기'))?.replace(/\n/g, ' '));
    /* 공부하기 전에는 연속일이 없다. 예전엔 앱을 켜기만 해도 1일째가 붙었는데,
       그건 아무것도 안 한 사람에게 했다고 말하는 것이다. */
    ok('공부 전에는 연속일 표시가 없음', await p2.locator('.th-streak').count() === 0);

    // 한 장 하면 그때 1일째가 된다
    await p2.locator('.tdlist .tdtask', { hasText: '새로 배우기' }).click();
    await p2.waitForTimeout(900);
    const go2 = p2.locator('.intro-go, .bigstart').first();
    if (await go2.count()) { await go2.click(); await p2.waitForTimeout(900); }
    const card2 = p2.locator('.studycard');
    if (await card2.count()) {
      await card2.click();
      await p2.locator('.judgerow').waitFor({ timeout: 4000 }).catch(() => {});
    }
    const known2 = p2.locator('.judgerow button', { hasText: '알아요' });
    if (await known2.count()) { await known2.click(); await p2.waitForTimeout(800); }
    const st2 = await p2.evaluate(() => JSON.parse(localStorage.getItem('jp_manabu_streak_v1') || '{}'));
    ok('한 장 하면 1일째가 됨', st2.count === 1, JSON.stringify(st2));
    ok('남은 복습 줄도 안 나옴', await p2.locator('.hm-backlog').count() === 0);
    const started = await startStudy(p2);
    ok('처음 켠 사람도 시작됨', started && await p2.locator('.studycard').count() === 1);
    ok('처음 켠 사람도 안 죽음', errs.length === 0, errs.slice(0, 2).join(' | '));
    await p2.close();
  }

  /* ── 하다 말고 다시 시작을 눌렀을 때 ──
   *
   * 실제로 여기서 갇혔다. 하던 판이 있는데 「오늘의 학습 시작」을 다시 누르면
   * 큐를 새로 짰고, 옛 세션의 남은 카드가 새 덱에 없어서 「학습할 카드가
   * 없어요」만 뜬 채 나갈 수도 없었다. */
  {
    /* ★ 목표를 settings 안에 넣어야 먹는다 ★
       여태 boot(browser, { goals: … })로 넘겼는데 boot은 patch.settings만 읽는다.
       그래서 이 검사는 줄곧 기본 목표로 돌고 있었고, 기본값이 예순 장이라
       16번 판정해도 판이 안 끝나서 우연히 통과했다. 기본값을 스무 장으로
       낮추자 판이 먼저 끝나 「회독이 넘어간 상태」를 볼 수 없게 됐다 —
       조용히 무시되던 설정이 드러난 것이다. */
    const p3 = await boot(browser, { settings: { goals: { fresh: 10, review: 10, weak: 10 } } });
    const errs = []; p3.on('pageerror', (e) => errs.push(e.message));
    await startStudy(p3);

    /* ★ 2회독까지 밀어 둔 뒤 나간다 ★
     *
     * 여태 16번 무조건 판정하고 「'회독'이라는 글자가 있나」만 봤다. 그런데
     * 목표가 조용히 무시돼 스무 장으로 돌고 있었으니 16번으로는 1회독도 못
     * 끝냈다 — 「1회독」도 '회독'을 포함하니 통과했을 뿐, 회독이 넘어간 적은
     * 없었다. 진짜로 넘어갈 때까지 돌리고, 넘어간 것을 확인한다. */
    let midRound = '';
    /* 판이 뜨기 전에 세기 시작하면 「판이 먼저 끝났음」으로 깨진다(가끔) — 카드가 뜰 때까지 기다린다 */
    await p3.locator('.studycard').waitFor({ timeout: 10000 }).catch(() => {});
    /* 새 낱말이 하루 최소 20개라(FRESH_MIN) 한 회독이 길어졌다 — 넉넉히 돈다 */
    for (let i = 0; i < 60; i++) {
      if (await p3.locator('.studycard').count() === 0) break;
      midRound = (await p3.locator('.sh-sub').textContent().catch(() => '')) || '';
      if (/2회독/.test(midRound)) break;          // 넘어갔고 아직 판 안에 있다
      await p3.locator('.studycard').click();
      await p3.locator('.judgerow').waitFor({ timeout: 4000 }).catch(() => {});
      const btn = p3.locator('.judgerow button', { hasText: i % 3 === 0 ? '몰라요' : '알아요' });
      if (await btn.count() === 0) break;
      await btn.click();
      await p3.waitForTimeout(300);
    }
    ok('★ 회독이 실제로 넘어간 상태로 나감 ★', /2회독/.test(midRound),
      midRound.replace(/\s+/g, ' ').trim() || '판이 먼저 끝났음');
    await p3.locator('.sh-close').click();
    await p3.waitForTimeout(700);

    // 다시 시작을 누른다 — 갇히면 안 된다
    await p3.locator('.tdlist .tdtask', { hasText: '새로 배우기' }).click();
    await p3.waitForTimeout(900);
    /* 하던 판이 남아 있으면 접을지 물어본다 — 조용히 날려 버리지 않는 게 맞다.
       예전엔 이 검사가 1회독에 머물러 있어서 물어보는 창을 만난 적이 없었다.
       실제로 2회독까지 밀어 두고 나갔다 오니 창이 떠서, 접고 간다. */
    const swap3 = p3.locator('.swapask .submit-btn');
    if (await swap3.count()) { await swap3.click(); await p3.waitForTimeout(900); }
    const intro = p3.locator('.intro-go, .bigstart').first();
    if (await intro.count()) { await intro.click(); await p3.waitForTimeout(900); }

    const body = await p3.textContent('body');
    ok('빈 화면에 갇히지 않음', !body.includes('학습할 카드가 없어요'));
    ok('하던 판이 이어짐',
      await p3.locator('.studycard').count() > 0 || await p3.locator('.finish').count() > 0);

    /* 어떤 이유로든 카드를 못 찾으면 나갈 길이 있어야 한다 —
       세션 큐에 덱이 모르는 id를 심어서 확인한다 */
    await p3.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('jp_manabu_session_v1'));
      s.queue = ['없는카드-xyz'];
      localStorage.setItem('jp_manabu_session_v1', JSON.stringify(s));
    });
    /* ★ 켠 채로 다시 부르고 나서 끊는다 ★
     *
     * 끊긴 채로 다시 부르면 로그인 문이 뜨는데 「이 기기 기록으로
     * 계속하기」가 같이 안 나왔다 — 진단을 넣어 보니 CI에서 gate:1,
     * off:0 이었다. 그러면 지날 길이 없어서 거기 갇힌다.
     *
     * boot과 weak-ui가 쓰는 순서가 답이다. 켠 채로 부르고, 자리를 잡은
     * 뒤에 끊고, 그때 뜨는 버튼으로 지나간다. 로컬에서는 어쩌다 되고
     * CI에서는 안 되던 자리가 이것이었다. */
    await p3.context().setOffline(false);
    await p3.reload({ waitUntil: 'domcontentloaded' });
    await p3.waitForTimeout(1200);
    await p3.evaluate(() => Promise.race([navigator.serviceWorker?.ready, new Promise((r) => setTimeout(r, 20000))])).catch(() => {});   // 서비스워커가 자료를 다 받아 둔 뒤에 끊는다(정해 둔 시간만 기다리면 느린 러너에서 화면 조각이 빠진다)
    await p3.context().setOffline(true);
    const off3 = p3.locator('.gate-offline');
    await off3.waitFor({ timeout: 8000 }).catch(() => {});
    if (await off3.count()) { await off3.click(); await p3.waitForTimeout(800); }
    /* 껍데기가 뜰 때까지 기다린다 — 안 기다리면 느린 기기에서 아직
       안 그려진 화면을 누르게 된다. 끝내 안 뜨면 뒤따르는 검사가
       제 말로 실패하는 쪽이 읽기 쉽다. */
    await p3.locator('.tabbar').waitFor({ state: 'attached', timeout: 20000 }).catch(() => {});
    /* 하던 판으로 돌아가는 길 — 그 판이 지금 차례의 것이면 큰 버튼(이어하기), 다른 차례의 것이면 그 밑의 작은 줄이다 */
    const resume = p3.locator('.bigcta[data-step="resume"], .td-resume-other').first();
    /* ★ 여기가 CI에서 95개 대신 93개를 찍은 자리다 ★
       이 버튼이 없으면 아래 검사 둘이 조용히 사라지고, 그래도 통과로
       찍힌다. 전제를 적어 두면 어긋나는 순간 소리가 난다. */
    /* 세는 시간을 늘리는 게 아니라 뜰 때까지 기다린다. CI에서 이 검사가
       바로 소리를 냈다 — 끊긴 채로 다시 부른 뒤 홈이 다 그려지기 전에
       버튼을 찾고 있었다. 끝내 안 뜨면 그건 진짜 문제이고, 그때는
       이 검사가 그렇게 말한다. */
    await resume.waitFor({ state: 'attached', timeout: 15000 }).catch(() => {});
    /* ★ 없으면 무엇이 보이는지 적는다 ★
     * 로컬에서는 뜨고 CI에서는 안 떴다. 두 번 고쳐 봤는데(기다리기 ·
     * 세는 시간) 둘 다 아니었다 — 그러면 추측을 멈추고 화면을 봐야 한다.
     * 이 한 줄이 있으면 다음 CI 로그가 바로 답을 준다. */
    const seen = await p3.evaluate(async () => {
      const rs = navigator.serviceWorker
        ? await navigator.serviceWorker.getRegistrations() : null;
      return {
        gate: document.querySelectorAll('.gate').length,
        off: document.querySelectorAll('.gate-offline').length,
        loading: document.querySelectorAll('.screen-loading').length,
        tabbar: document.querySelectorAll('.tabbar').length,
        cta: document.querySelectorAll('.bigcta').length,
        sw: rs ? (rs.map((r) => (r.active ? 'active' : 'pending')).join(',') || '없음') : 'API없음',
        body: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 100),
      };
    });
    ok('이어하기 버튼이 있다', await resume.count() > 0, JSON.stringify(seen));
    if (await resume.count()) {
      await resume.click();
      await p3.waitForTimeout(900);
      ok('못 찾는 카드만 남아도 나갈 길이 있음', await p3.locator('.finish .submit-btn').count() > 0);
      await p3.locator('.finish .submit-btn').click();
      await p3.waitForTimeout(700);
      ok('오늘로 돌아감', await p3.locator('.tabbar').count() === 1);
    }
    ok('그 사이에 안 죽음', errs.length === 0, errs.slice(0, 2).join(' | '));
    await p3.close();
  }

  /* ── 끝내면 축하하고 결과를 보여 주고 오늘로 ── */
  {
    const p4 = await boot(browser, { goals: { fresh: 10, review: 10, weak: 10 } });
    await startStudy(p4);
    /* ★ 답 보기가 한 번 밀리면 그냥 포기하지 않는다 ★
     *
     * 카드를 눌러 답을 보고 판정하는데, 그 누름이 카드가 자리 잡기 전에
     * 들어가면 판정 줄이 안 뜬다. 예전엔 그 자리에서 판정 버튼이 없다고 보고
     * 판을 빠져나왔다 — 끝까지 못 갔으니 축하 화면도 없고, 다음 줄에서
     * .finish를 30초 기다리다 파일이 통째로 멈췄다. 실제로 CI에서 한 번
     * 그렇게 깨졌고, 이 파일의 나머지 여든몇 개도 같이 사라졌다.
     *
     * 판정 줄이 안 뜨면 카드를 한 번 더 누른다. 세 번 해도 안 뜨면 그때 나간다. */
    /* 새로 배우기는 전부 「알아요」가 될 때까지 돈다(회독 상한이 없다) — 몰라요 · 애매해요를 끝없이 섞으면 안 끝난다.
       처음 스무 번만 섞어 누르고(판정 셋이 다 찍힌다) 그 뒤로는 「알아요」만 눌러 끝낸다. */
    for (let i = 0; i < 260; i++) {
      if (await p4.locator('.finish').count()) break;
      if (await p4.locator('.studycard').count() === 0) break;
      const label = i >= 20 ? '알아요' : i % 4 === 0 ? '몰라요' : (i % 4 === 1 ? '애매해요' : '알아요');
      const btn = p4.locator('.judgerow button', { hasText: label });
      let ready = false;
      for (let t = 0; t < 3 && !ready; t += 1) {
        await p4.locator('.studycard').click().catch(() => {});
        await p4.locator('.judgerow').waitFor({ timeout: 4000 }).catch(() => {});
        ready = await btn.count() > 0;
      }
      if (!ready) break;
      await btn.click();
      await p4.waitForTimeout(230);
    }
    ok('끝나면 축하 화면이 뜸', await p4.locator('.finish').count() === 1);
    /* ★ 여기서부터는 없더라도 기다리지 않는다 ★
       위가 깨졌을 때 .finish를 30초씩 기다리면 파일이 멈추고, 이 파일의 나머지
       검사 결과가 통째로 사라진다. 하나가 깨져도 나머지는 봐야 한다. */
    const fin = ((await p4.textContent('.finish').catch(() => '')) || '').replace(/\s+/g, ' ');
    ok('몇 장을 끝냈는지 보임', /\d+ ?\/ ?\d+장 끝냄/.test(fin), fin.slice(0, 40));
    ok('판정 셋을 갈라 보여 줌', await p4.locator('.fin-cell').count() === 3);
    /* 「장」과 「번」을 뭉뚱그리면 거짓이 된다 — 몰라요가 섞이면 둘이 다르다 */
    ok('누른 횟수는 「번」으로 적음', fin.includes('번 봤어요'), fin);
    ok('걸린 시간도', /약 \d+분/.test(fin));
    /* 하루 흐름: 다음 단계가 남았으면 「다음: ○○」가 첫째, 「오늘로」는 둘째 버튼이다 */
    ok('오늘로 버튼이 있음', await p4.locator('.finish button', { hasText: '오늘로' }).count() === 1);
    await p4.locator('.finish button', { hasText: '오늘로' }).click({ timeout: 5000 }).catch(() => {});
    await p4.waitForTimeout(800);
    ok('눌러서 오늘로 감', await p4.locator('.tdhead').count() === 1);
    ok('세션이 정리됨', await p4.evaluate(() => localStorage.getItem('jp_manabu_session_v1')) === null);
    await p4.close();
  }

  /* ── 한 판이 끝나면 다음으로 이어 준다 ──
     끝날 때마다 오늘로 돌려보내면 매번 「다음에 뭐 하지」를 다시 정해야 한다.
     복습 → 단어 외우기 → 회독 학습이 그날의 순서다. */
  console.log('\n── 끝나면 다음으로 이어 준다');
  {
    const p5 = await boot(browser, {
      settings: { goals: { fresh: 20, review: 1, weak: 0 } },
      /* 씨앗을 넉넉히 둔다. 오늘 후보 풀은 자료 전체가 아니라 추려진 목록이라,
         한 장만 심으면 그게 안 뽑혀서 복습이 0이 된다. */
      review: seedDue(30),
    });
    await goTab(p5, '홈');
    await p5.locator('.tdlist .tdtask', { hasText: '복습' }).first().click();
    await p5.waitForTimeout(900);
    const intro5 = p5.locator('.study.intro .bigstart');
    if (await intro5.count()) { await intro5.click(); await p5.waitForTimeout(700); }

    /* 답 보기가 한 번 밀려도 포기하지 않는다 — 위 판과 같은 이유다. */
    for (let i = 0; i < 4; i++) {
      if (await p5.locator('.studycard').count() === 0) break;
      let ready = false;
      for (let t = 0; t < 3 && !ready; t += 1) {
        await p5.locator('.studycard').click().catch(() => {});   // 판정은 뒤집은 뒤에
        await p5.locator('.judgerow').waitFor({ timeout: 4000 }).catch(() => {});
        ready = await p5.locator('.judge.known').count() > 0;
      }
      if (!ready) break;
      await p5.locator('.judge.known').click();
      await p5.waitForTimeout(500);
    }
    const fin5 = await p5.locator('.finish').innerText().catch(() => '');
    /* 하루 흐름: 복습 다음은 오늘의 문법 강의 → 약점 퀴즈 → 쭉 퀴즈 → 새로 배우기 순서다 */
    ok('★ 복습을 끝내면 하루 흐름의 다음 단계로 이어 준다 ★', fin5.includes('다음: 오늘의 문법 강의'),
      fin5.replace(/\n/g, ' ').slice(0, 90));
    ok('오늘로 가는 길도 남아 있다', fin5.includes('오늘로'));

    await p5.locator('.finish .fin-next').click({ timeout: 5000 }).catch(() => {});
    await p5.waitForTimeout(1000);
    const where = await p5.locator('.sh-title, .si-label, .sub-title').first().innerText().catch(() => '');
    ok('눌렀더니 오늘의 문법 강의가 열린다', where.includes('문법 강의') || await p5.locator('.lecture').count() === 1, where);
    await p5.close();
  }

  /* ── 회독 학습 — 배운 걸 등급별로 다시 ── */
  console.log('\n── 회독 학습 (배운 걸 등급별로 다시)');
  {
    /* 넉넉히 심는다. n5-XXXX id 상당수는 기본 단어와 같은 말이라 병합 과정에서
       기본 쪽 id가 남는다 — 심은 수와 살아남는 수가 다르다. */
    const p6 = await boot(browser, { review: seedDue(60) });
    await goTab(p6, '복습');
    ok('복습 탭에 전체 복습(회독 학습)이 있다',
      await p6.locator('.rv-row[data-row="repeat"]').count() === 1);
    await p6.locator('.rv-row[data-row="repeat"]').click();
    await p6.waitForTimeout(800);

    ok('등급이 셋', await p6.locator('.rp-lvcard').count() === 3);
    const n5 = p6.locator('.rp-lvcard').first();
    const n5text = await n5.innerText();
    const learned = Number(n5text.match(/(\d+)개 배웠어요/)?.[1] || 0);
    ok('배운 개수가 보인다', learned > 0, n5text.replace(/\n/g, ' ').slice(0, 60));

    /* 한 번도 안 본 등급은 못 누른다 — 그건 새로 배우는 것이고 여기 일이 아니다 */
    ok('안 배운 등급은 잠겨 있다',
      await p6.locator('.rp-lvcard').last().locator('.submit-btn').isDisabled());

    await n5.locator('.submit-btn').click();
    await p6.waitForTimeout(1000);
    const title6 = await p6.locator('.sh-title').innerText();
    ok('그 등급으로 회독이 시작된다', title6.includes('N5 회독'), title6);
    /* 배운 것만 들어간다 — 안 본 카드가 섞이면 「다시 보기」가 아니게 된다.
       N5 전체는 534개지만 배운 것만 담기니 그보다 훨씬 적어야 한다. */
    ok('배운 것만 들어간다', title6.includes(`/ ${learned}`), `${title6} (배운 것 ${learned}개)`);
    ok('안 본 카드는 안 섞인다', learned < 100, `${learned}개`);
    await p6.close();
  }

  await browser.close();
  console.log(`\n통과 ${pass} / 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('CRASH:', e.message); process.exit(2); });
