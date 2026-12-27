/* 앱 아이콘 — 코토(여우) 로고를 설치용 크기로 그린다. 로고 그림은 src/data/characters.js의 logoSvg 하나다.
   실행: npx vite-node tools/render-icons.mjs  (CHROMIUM 으로 브라우저를 고를 수 있다) */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { logoSvg } from '../src/data/characters.js';

const root = new URL('../', import.meta.url);
const BG = '#FAF8F2';
/* 일반 아이콘은 여백을 조금, 마스커블(안드로이드가 동그랗게 자른다)은 넉넉히 둔다 */
const framed = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${BG}"/><g transform="translate(${pad} ${pad}) scale(${(120 - pad * 2) / 120})">${logoSvg().replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g></svg>`;
const url = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
const executablePath = process.env.CHROMIUM || undefined;
const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage();
  const shot = async (svg, size) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>html,body{margin:0}img{display:block}</style><img id="icon" width="${size}" height="${size}" src="${url(svg)}">`);
    await page.locator('#icon').evaluate((img) => img.decode());
    return page.locator('#icon').screenshot({ type: 'png' });
  };
  for (const size of [32, 180, 192, 512]) writeFileSync(new URL(`public/icons/kototabi-${size}.png`, root), await shot(framed(8), size));
  writeFileSync(new URL('public/icons/kototabi-maskable-512.png', root), await shot(framed(22), 512));
  const standalone = framed(8).replace('<svg ', '<svg ').replace('>', '><title>ことたび</title>') + '\n';
  writeFileSync(new URL('public/icons/kototabi.svg', root), standalone);
  writeFileSync(new URL('public/icons/icon.svg', root), standalone);
  console.log('Saved ことたび icons:', fileURLToPath(new URL('public/icons/', root)));
} finally { await browser.close(); }
