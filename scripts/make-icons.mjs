/** Draws the PNG icons from public/icons/icon.svg: node scripts/make-icons.mjs */
import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const folder = new URL('../public/icons/', import.meta.url);
const svg = await readFile(new URL('icon.svg', folder), 'utf8');

/** Phones cut maskable icons to a shape and may lose everything outside the middle 80 %. */
const ICONS = [
  { name: 'icon-192x192.png', size: 192, part: 1, background: 'transparent' },
  { name: 'icon-512x512.png', size: 512, part: 1, background: 'transparent' },
  { name: 'maskable-512x512.png', size: 512, part: 0.76, background: '#fff' },
  { name: 'apple-touch-icon.png', size: 180, part: 0.84, background: '#fff' },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const { name, size, part, background } of ICONS) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>body{margin:0;height:100vh;display:grid;place-items:center;background:${background}}
     svg{width:${part * 100}%}</style>${svg}`,
  );
  await page.screenshot({
    path: new URL(name, folder).pathname,
    omitBackground: background === 'transparent',
  });
}
await browser.close();
