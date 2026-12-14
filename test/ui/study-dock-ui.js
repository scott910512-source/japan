/* 회독 카드 — 말해보기 · 판정 버튼이 서로 안 겹친다(2026-12 아이패드 가로에서 판정 줄이 말해보기를 덮었다).
 *
 * 판정 줄만 화면 아래에 붙여 두니 화면이 낮으면 바로 위의 말해보기 두 버튼을 덮었다.
 * 이제 둘이 한 덩어리(.sc-dock)로 붙고, 낮은 화면은 카드를 줄여 덩어리 위에 다 들어오게 한다. */
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { startStudy } from './_nav.js';

const BASE = process.env.APP_URL || 'http://localhost:8932/japan/';
const LOCAL_CHROME = '/opt/pw-browsers/chromium';
const CHROME = process.env.CHROMIUM || (existsSync(LOCAL_CHROME) ? LOCAL_CHROME : undefined);

let pass = 0; let fail = 0;
const ok = (l, c, e) => {
  if (c) { pass++; console.log('  ✓', l, e !== undefined ? `— ${e}` : ''); } else { fail++; console.log('  ✗', l, e !== undefined ? `— ${e}` : ''); }
};

async function boot(browser, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    localStorage.setItem('jp_manabu_signed_in_v1', '1');
    const cur = JSON.parse(localStorage.getItem('jp_manabu_settings_v1') || '{}');
    cur.onboarded = true; cur.canReadKana = true; cur.autoTTS = false;
    localStorage.setItem('jp_manabu_settings_v1', JSON.stringify(cur));
  });
  await page.waitForTimeout(900);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => Promise.race([navigator.serviceWorker?.ready, new Promise((r) => setTimeout(r, 20000))])).catch(() => {});
  await page.context().setOffline(true);
  const off = page.locator('.gate-offline');
  await off.waitFor({ timeout: 8000 }).catch(() => {});
  if (await off.count()) { await off.click(); await page.waitForTimeout(800); }
  await page.locator('.tabbar').waitFor({ state: 'attached', timeout: 20000 }).catch(() => {});
  return page;
}

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const errors = [];
  for (const [w, h, name, fits] of [[1000, 695, '아이패드 가로', true], [1180, 760, '아이패드 Air 가로', true], [375, 812, '아이폰', false], [375, 667, '아이폰 SE', false], [768, 1024, '아이패드 세로', true]]) {
    console.log(`\n[ ${name} ${w}×${h} ]`);
    const page = await boot(browser, w, h);
    page.on('pageerror', (e) => errors.push(e.message));
    await startStudy(page);
    await page.locator('.sc-reveal').click();
    await page.locator('.sc-dock .judgerow').waitFor({ timeout: 10000 });
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const b = (s) => { const e = document.querySelector(s); if (!e) return null; const x = e.getBoundingClientRect(); return { top: Math.round(x.top), bottom: Math.round(x.bottom) }; };
      const btns = [...document.querySelectorAll('.sc-mics .micbtn, .judgerow .judge')].map((e) => e.getBoundingClientRect());
      let overlap = 0;
      for (let i = 0; i < btns.length; i += 1) for (let j = i + 1; j < btns.length; j += 1) {
        const a = btns[i]; const c = btns[j];
        if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) overlap += 1;
      }
      return { vh: innerHeight, card: b('.studycard'), mics: b('.sc-mics'), judge: b('.judgerow'), dock: b('.sc-dock'), overlap, word: document.querySelector('.sc-main')?.textContent };
    });
    ok('★ 말해보기 버튼과 판정 버튼이 하나도 안 겹친다 ★', r.mics && r.overlap === 0 && r.mics.bottom <= r.judge.top, `말해보기 ${r.mics?.top}~${r.mics?.bottom} · 판정 ${r.judge.top}~${r.judge.bottom}`);
    ok('판정 버튼이 화면 안에 다 보인다', r.judge.bottom <= r.vh, `${r.judge.bottom} ≤ ${r.vh}`);
    if (fits) ok('카드가 아래 덩어리 위에 다 들어온다(덮이지 않는다)', r.card.bottom <= r.dock.top + 8, `「${r.word}」 카드 끝 ${r.card.bottom} · 덩어리 시작 ${r.dock.top}`);
    await page.close();
  }
  ok('JS 오류 없음', errors.length === 0, errors[0]);
  await browser.close();
  console.log(`\n통과 ${pass} / 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('CRASH:', e.message); process.exit(2); });
