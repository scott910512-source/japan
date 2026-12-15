/* 설정 → 기록 백업 → 「계정 저장 용량 보기」 — 계정에 올라가는 기록이 칸마다 얼마나 큰지, 큰 순서로(2026-12-15 Egress 초과).
 * 어느 칸이 큰지 알아야 줄일 데를 고른다. */
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { openMore } from './_nav.js';

const BASE = process.env.APP_URL || 'http://localhost:8932/japan/';
const LOCAL_CHROME = '/opt/pw-browsers/chromium';
const CHROME = process.env.CHROMIUM || (existsSync(LOCAL_CHROME) ? LOCAL_CHROME : undefined);

let pass = 0; let fail = 0;
const ok = (l, c, e) => {
  if (c) { pass++; console.log('  ✓', l, e !== undefined ? `— ${e}` : ''); } else { fail++; console.log('  ✗', l, e !== undefined ? `— ${e}` : ''); }
};

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    localStorage.setItem('jp_manabu_signed_in_v1', '1');
    const cur = JSON.parse(localStorage.getItem('jp_manabu_settings_v1') || '{}');
    Object.assign(cur, { onboarded: true, canReadKana: true, autoTTS: false });
    localStorage.setItem('jp_manabu_settings_v1', JSON.stringify(cur));
    /* 물어본 것이 가장 크게(약 200 KB) · 자막이 그다음 */
    const asks = Array.from({ length: 150 }, (_, i) => ({ key: `k${i}`, q: '質問'.repeat(20), answer: '答え'.repeat(300), at: i }));
    localStorage.setItem('jp_manabu_asks_v1', JSON.stringify(asks));
    localStorage.setItem('jp_manabu_video_scripts_v1', JSON.stringify({ v1: 'あ'.repeat(20000) }));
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

  await openMore(page, 'backup');
  await page.locator('.bk-sizebtn').click();
  await page.locator('.bk-sizes').waitFor({ timeout: 5000 });
  const rows = await page.locator('.bk-sizes li').evaluateAll((ls) => ls.map((l) => [l.dataset.key, l.innerText.replace(/\s+/g, ' ')]));
  ok('★ 칸마다 크기가 큰 순서로 ★', rows[0]?.[0] === 'jp_manabu_asks_v1' && rows[1]?.[0] === 'jp_manabu_video_scripts_v1', rows.slice(0, 3).map((r) => r[1]).join(' | '));
  ok('KB · 비율로 적는다', /KB · \d+%/.test(rows[0]?.[1] || ''));
  ok('모두 얼마인지 맨 위에', /모두 \d/.test(await page.locator('.bk-sizes .bk-head').innerText()));
  ok('가로로 넘치지 않는다', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  ok('JS 오류 없음', errors.length === 0, errors[0]);
  await browser.close();
  console.log(`\n통과 ${pass} / 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('CRASH:', e.message); process.exit(2); });
