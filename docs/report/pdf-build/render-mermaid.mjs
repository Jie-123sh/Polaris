import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname;
const root = path.resolve(here, '..', '..', '..');
const reportDir = path.join(root, 'docs', 'report');
const design = fs.readFileSync(path.join(reportDir, '03-design.md'), 'utf8');
const match = design.match(/```mermaid\r?\n([\s\S]*?)```/);
if (!match) throw new Error('mermaid block not found');
const code = match[1].trim();
const mermaidJs = fs.readFileSync(path.join(here, 'node_modules', 'mermaid', 'dist', 'mermaid.min.js'), 'utf8');
const defaultChrome =
  process.platform === 'win32'
    ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
    : process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : '/usr/bin/google-chrome';

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || defaultChrome,
  args: ['--no-sandbox', '--disable-gpu'],
});
const page = await browser.newPage({ viewport: { width: 1800, height: 1400 }, deviceScaleFactor: 2 });
await page.setContent(
  '<html><body style="margin:0;background:#ffffff"><div id="container" style="display:inline-block;padding:24px;background:#ffffff"></div></body></html>',
);
await page.addScriptTag({ content: mermaidJs });
await page.evaluate(async (definition) => {
  mermaid.initialize({ startOnLoad: false, securityLevel: 'loose', theme: 'base', fontFamily: 'Segoe UI, Arial, sans-serif' });
  const { svg } = await mermaid.render('polaris-er', definition);
  document.getElementById('container').innerHTML = svg;
}, code);
await page.waitForTimeout(500);
const out = path.join(here, 'assets', 'er-diagram.png');
fs.mkdirSync(path.dirname(out), { recursive: true });
await page.locator('#container svg').screenshot({ path: out });
console.log('saved', out);
await browser.close();
