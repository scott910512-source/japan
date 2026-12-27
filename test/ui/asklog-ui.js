/* 코토에게 물어본 것 — 내 학습 탭의 줄 · 모아 보기 · 찾기 · 많이 물어본 낱말 · 글 파일 내보내기 (screens/AskLog.jsx) */
import { existsSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { goTab } from './_nav.js';

const BASE = process.env.APP_URL || 'http://localhost:8932/japan/';
const LOCAL_CHROME = '/opt/pw-browsers/chromium';
const CHROME = process.env.CHROMIUM || (existsSync(LOCAL_CHROME) ? LOCAL_CHROME : undefined);
let pass = 0; let fail = 0;
const ok = (l, c, e) => { if (c) { pass++; console.log('  ✓', l, e !== undefined ? `— ${e}` : ''); } else { fail++; console.log('  ✗', l, e !== undefined ? `— ${e}` : ''); } };

const now = Date.now();
const ASKS = Array.from({ length: 180 }, (_, i) => ({
  key: `c${i % 3}|q${i}`, q: i === 0 ? '食べている는 뭐야?' : `질문 ${i}`, cardId: `n5-00${i % 3}`, cardLabel: ['食べる', '飲む', '見る'][i % 3],
  at: now - i * 60000, answer: i === 0 ? '食べる의 진행형이에요.' : `답 ${i}`, items: i < 150 ? [{ jp: '食べている', kana: 'たべている', ko: '먹고 있다', note: '' }] : undefined,
  ...(i >= 150 ? { compact: 1 } : {}),
}));

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await ctx.addInitScript(([a]) => {
    if (localStorage.getItem('qa_seeded')) return;
    localStorage.setItem('qa_seeded', '1');
    localStorage.setItem('jp_manabu_guest_v1', '1');
    localStorage.setItem('jp_manabu_settings_v1', JSON.stringify({ onboarded: true, canReadKana: true, autoTTS: false, levels: ['N5'], goalsV: 4 }));
    localStorage.setItem('jp_manabu_asks_v1', JSON.stringify(a));
  }, [ASKS]);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.locator('.tabbar').waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForTimeout(1000);

  console.log('\n[ 내 학습 탭의 줄 ]');
  await goTab(page, '내 학습');
  const row = page.locator('.me-row[data-row="asks"]');
  ok('★ 「코토에게 물어본 것」 줄 · 모은 수 ★', await row.count() === 1 && (await row.innerText()).includes('180'), (await row.innerText().catch(() => '')).replace(/\s+/g, ' '));
  await row.click();
  await page.locator('.asklog').waitFor({ timeout: 10000 });

  console.log('\n[ 모아 보기 ]');
  ok('★ 「180 / 1000개 모음」 ★', (await page.locator('.al-count').innerText()).replace(/\s+/g, ' ').includes('180 / 1000'));
  ok('처음엔 50개만 그리고 「더 보기」', await page.locator('.al-row').count() === 50 && await page.locator('.al-more').count() === 1);
  ok('새것부터', (await page.locator('.al-row .al-q').first().innerText()).includes('食べている'));
  await page.locator('.al-row').first().click();
  ok('누르면 펼쳐서 답 · 표현까지', (await page.locator('.al-row.open').innerText()).includes('먹고 있다'));
  ok('많이 물어본 낱말 칩', await page.locator('.al-topchip').count() === 3);
  await page.locator('.al-search').fill('食べている');
  await page.waitForTimeout(200);
  ok('★ 찾기 — 질문 · 답에서 ★', await page.locator('.al-row').count() >= 1 && await page.locator('.al-row').count() < 50);
  await page.locator('.al-search').fill('');
  await page.locator('.al-topchip').first().click();
  ok('칩을 누르면 그 낱말로 찾는다', (await page.locator('.al-search').inputValue()).length > 0);

  console.log('\n[ 내보내기 ]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.al-md').click()]);
  const text = readFileSync(await dl.path(), 'utf8');
  ok('★ 글 파일(.md)로 내려받는다 — 질문 · 답 · 많이 물어본 낱말 ★', /\.md$/.test(dl.suggestedFilename()) && text.includes('# 코토에게 물어본 것 — 180개') && text.includes('질문: 食べている는 뭐야?') && text.includes('많이 물어본 낱말'), dl.suggestedFilename());
  const [dj] = await Promise.all([page.waitForEvent('download'), page.locator('.al-json').click()]);
  ok('JSON으로도', JSON.parse(readFileSync(await dj.path(), 'utf8')).asks.length === 180);
  ok('가로로 넘치지 않는다', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  ok('JS 오류 없음', errors.length === 0, errors[0]);

  await browser.close();
  console.log(`\n통과 ${pass} / 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('CRASH:', e.message); process.exit(2); });
