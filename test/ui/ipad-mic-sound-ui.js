/* 아이패드 — 「말해보기」 녹음이 끝나면 마이크를 바로 끈다(2026-12).
 *
 * 마이크를 다음 카드에서 다시 쓰려고 열어 두었더니, iOS는 마이크가 열려 있는 동안 소리를 녹음용으로 돌려서
 * 읽어 주기 · 🔊 · 천천히 듣기가 그 회독 내내 조용했다. 아이폰 · 아이패드는 녹음이 끝나면 바로 끄고,
 * 다른 기기는 그대로 열어 둔다(매번 여닫으면 권한을 다시 묻는 기기가 있다). */
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { startStudy } from './_nav.js';

const BASE = process.env.APP_URL || 'http://localhost:8932/japan/';
const LOCAL_CHROME = '/opt/pw-browsers/chromium';
const CHROME = process.env.CHROMIUM || (existsSync(LOCAL_CHROME) ? LOCAL_CHROME : undefined);
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

let pass = 0; let fail = 0;
const ok = (l, c, e) => {
  if (c) { pass++; console.log('  ✓', l, e !== undefined ? `— ${e}` : ''); } else { fail++; console.log('  ✗', l, e !== undefined ? `— ${e}` : ''); }
};

/* 가짜 마이크 — 진짜 MediaStream(소리 없는 오디오 길)을 주고, 끈 횟수를 센다. */
const FAKE_MIC = `
  window.__micStops = 0; window.__micOpens = 0;
  navigator.mediaDevices.getUserMedia = async () => {
    window.__micOpens += 1;
    const ac = new AudioContext();
    const stream = ac.createMediaStreamDestination().stream;
    for (const t of stream.getTracks()) { const stop = t.stop.bind(t); t.stop = () => { window.__micStops += 1; stop(); }; }
    return stream;
  };
`;

async function run(browser, ua, label) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 695 }, hasTouch: true, ...(ua ? { userAgent: ua } : {}) });
  await ctx.addInitScript(FAKE_MIC);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    localStorage.setItem('jp_manabu_signed_in_v1', '1');
    const cur = JSON.parse(localStorage.getItem('jp_manabu_settings_v1') || '{}');
    Object.assign(cur, { onboarded: true, canReadKana: true, autoTTS: false, gttsKey: 'AIza-test-not-a-real-key', useCloudTTS: true });
    localStorage.setItem('jp_manabu_settings_v1', JSON.stringify(cur));
  });
  await page.waitForTimeout(900);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => Promise.race([navigator.serviceWorker?.ready, new Promise((r) => setTimeout(r, 20000))])).catch(() => {});
  await ctx.setOffline(true);   // 로그인 대신 오프라인으로 들어간다(다른 검사와 같다) — 인식 요청은 실패해도 된다, 마이크를 껐는지만 본다
  const off = page.locator('.gate-offline');
  await off.waitFor({ timeout: 8000 }).catch(() => {});
  if (await off.count()) { await off.click(); await page.waitForTimeout(800); }
  await page.locator('.tabbar').waitFor({ state: 'attached', timeout: 20000 }).catch(() => {});
  await startStudy(page);
  await page.locator('.sc-reveal').click();
  const mic = page.locator('.sc-mics .micbtn').first();
  await mic.waitFor({ timeout: 10000 });
  await mic.click();
  await page.locator('.sc-mics .micbtn.listening').first().waitFor({ timeout: 5000 }).catch(() => {});
  const listening = await page.locator('.sc-mics .micbtn.listening').count();
  await page.waitForTimeout(300);
  await mic.click();   // 녹음 끝 → 알아듣기
  await page.waitForFunction(() => !document.querySelector('.sc-mics .micbtn.listening, .sc-mics .micbtn.working'), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ opens: window.__micOpens, stops: window.__micStops }));
  await ctx.close();
  console.log(`\n[ ${label} ]`);
  return { ...r, listening, errors };
}

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ipad = await run(browser, IPAD, '아이패드');
  ok('마이크가 켜졌다(녹음 중)', ipad.opens === 1 && ipad.listening === 1, `열림 ${ipad.opens}`);
  ok('★ 녹음이 끝나자 마이크를 바로 껐다 — 소리가 다시 난다 ★', ipad.stops >= 1, `끈 횟수 ${ipad.stops}`);
  ok('JS 오류 없음', ipad.errors.length === 0, ipad.errors[0]);
  const pc = await run(browser, null, 'PC (크롬)');
  ok('PC는 다음 카드에서 다시 쓰게 열어 둔다(권한을 또 묻지 않게)', pc.opens === 1 && pc.stops === 0, `열림 ${pc.opens} · 끈 횟수 ${pc.stops}`);
  ok('JS 오류 없음', pc.errors.length === 0, pc.errors[0]);
  await browser.close();
  console.log(`\n통과 ${pass} / 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('CRASH:', e.message); process.exit(2); });
