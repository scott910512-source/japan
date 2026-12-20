/* 현지 표현 — 진짜 화면에서.
 *
 *   · 문장 · 상황별 회화 화면에 「현지 표현」 칩이 맨 뒤에 있다
 *   · 누르면 열 파트(아쉬움 · 기대 …)가 보이고, 파트마다 10문장이다
 *   · 첫 파트를 「일본어 → 뜻」으로 열면 사진 속 표현(なんか惜しいね。)이 카드로 나온다
 *   · 문장 만들기도 열린다(조각이 붙어 있다) */
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { openMenu } from './_nav.js';

const BASE = process.env.APP_URL || 'http://localhost:8932/japan/';
const LOCAL_CHROME = '/opt/pw-browsers/chromium';
const CHROME = process.env.CHROMIUM || (existsSync(LOCAL_CHROME) ? LOCAL_CHROME : undefined);
let pass = 0; let fail = 0;
const ok = (l, c, e) => { if (c) { pass++; console.log('  ✓', l, e !== undefined ? `— ${e}` : ''); } else { fail++; console.log('  ✗', l, e !== undefined ? `— ${e}` : ''); } };

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      localStorage.setItem('jp_manabu_signed_in_v1', '1');
      localStorage.setItem('jp_optrev_open', '0');
      localStorage.setItem('jp_manabu_settings_v1', JSON.stringify({ onboarded: true, canReadKana: true, autoTTS: false }));
    });
    await page.waitForTimeout(900);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);
    /* 계정 없이 여는 길 — 서비스워커가 자료를 받아 둔 뒤 오프라인으로 들어간다(sentence-quest-ui와 같은 길) */
    await page.evaluate(() => Promise.race([navigator.serviceWorker?.ready, new Promise((r) => setTimeout(r, 20000))])).catch(() => {});
    await page.context().setOffline(true);
    const off = page.locator('.gate-offline');
    await off.waitFor({ timeout: 8000 }).catch(() => {});
    if (await off.count()) { await off.click(); await page.waitForTimeout(800); }
    await page.locator('.tabbar').waitFor({ state: 'attached', timeout: 20000 });

    console.log('\n[ 현지 표현 칩 ]');
    await openMenu(page, '문장');
    const chips = await page.locator('.chiprow .chip').allInnerTexts();
    ok('★ 「현지 표현」 칩이 맨 뒤에 있다 ★', chips.at(-1)?.trim() === '현지 표현', chips.join(' · '));
    ok('앞 묶음 차례는 그대로(이동이 맨 앞)', chips[0]?.trim() === '이동');

    await page.locator('.chiprow .chip', { hasText: '현지 표현' }).click();
    await page.waitForTimeout(400);
    const parts = page.locator('.stack .menucard');
    ok('파트 열 개', await parts.count() === 10, `${await parts.count()}개`);
    const first = (await parts.first().innerText()).replace(/\s+/g, ' ');
    ok('첫 파트는 아쉬움 · 기대, 10문장', first.includes('아쉬움') && first.includes('/ 10'), first);

    console.log('\n[ 첫 파트를 연다 ]');
    await parts.first().click();
    await page.waitForTimeout(400);
    const build = (await page.locator('.menucard', { hasText: '문장 만들기' }).innerText()).replace(/\s+/g, ' ');
    ok('문장 만들기가 열려 있다(조각이 붙었다)', !(await page.locator('.menucard', { hasText: '문장 만들기' }).isDisabled()) && /\d+문장/.test(build), build);

    await page.locator('.menucard', { hasText: '일본어 → 뜻' }).click();
    await page.waitForTimeout(800);
    const intro = page.locator('.study.intro .bigstart');
    if (await intro.count()) { await intro.click(); await page.waitForTimeout(500); }
    const seen = new Set();
    for (let i = 0; i < 25 && !(await page.locator('.finish').count()); i++) {
      const card = page.locator('.studycard');
      if (!(await card.count())) { await page.waitForTimeout(300); continue; }
      seen.add((await card.innerText()).replace(/\s+/g, ''));
      await card.click().catch(() => {}); await page.waitForTimeout(150);
      const j = page.locator('.judgerow button', { hasText: '알아요' }).first();
      if (await j.count()) { await j.click().catch(() => {}); await page.waitForTimeout(250); }
    }
    const all = [...seen].join('|');
    ok('★ 사진 속 표현이 카드로 나온다(なんか惜しいね) ★', all.includes('なんか惜しいね'), `${seen.size}장 봄`);
  } catch (e) {
    ok('검사가 끝까지 돈다', false, e.message.split('\n')[0]);
  } finally {
    ok('화면 오류 없음', errors.length === 0, errors.slice(0, 2).join(' / ') || undefined);
    await browser.close();
    console.log(`\n통과 ${pass} / 실패 ${fail}`);
    process.exit(fail ? 1 : 0);
  }
})().catch((e) => { console.log('CRASH', e.message); process.exit(1); });
