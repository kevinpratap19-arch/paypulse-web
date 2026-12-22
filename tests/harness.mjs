import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const pw = (() => { try { return require('playwright'); } catch { return require('/opt/npm-tools/node_modules/playwright'); } })();
export const DIR = path.dirname(fileURLToPath(import.meta.url));
const PAGE = process.env.PAYPULSE_PAGE || path.join(DIR, '..', 'index.html');
// The tests look inside the app through window.PayPulse; the published page doesn't have this
const html = () => fs.readFileSync(PAGE, 'utf8').replace('const PayPulse = {', 'const PayPulse = window.PayPulse = {');
const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html()); });
await new Promise(r => server.listen(8770, r));
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME_PATH || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined), args: ['--no-sandbox'] });
export const errors = [];
// today: pretend date for the app (its clock stays real)
export async function phone({ init, today, colorScheme = 'dark' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme, timezoneId: 'Asia/Kolkata', acceptDownloads: true });
  if (today) await ctx.addInitScript(d => { window._paypulseTestTodayIso = d; }, today);
  if (init) await ctx.addInitScript(init);
  const open = async () => {
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.dismiss());
    await page.goto('http://localhost:8770/'); await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
    return page;
  };
  return { ctx, open, page: await open(), close: () => ctx.close() };
}
const res = [];
export async function test(name, fn) {
  try { await fn(); res.push(true); console.log('  ✔ ' + name); }
  catch (e) { res.push(false); console.log(`  ✘ ${name}\n      ${String(e.message).split('\n').slice(0, 5).join('\n      ')}`); }
}
export const eq = (a, b, what = '') => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`${what} got ${x}\nexpected ${y}`); };
export const ok = (c, what) => { if (!c) throw new Error(what); };
export async function done(title) {
  await test('No script errors', async () => eq(errors, []));
  await browser.close(); server.close();
  console.log(`\n${title}: ${res.filter(Boolean).length}/${res.length} passed`); process.exit(res.every(Boolean) ? 0 : 1);
}
export const settle = p => p.evaluate(() => window.PayPulse.db.chain);
