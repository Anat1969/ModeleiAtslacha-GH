// מייצא כל כתבת A4 מדף היצירות לתמונה: creations/articles/<id>.jpg, ברוחב 1240 פיקסלים.
// משמש להדפסה, למוזיאון (TAARUCHA מציג תמונות, דרך jsDelivr ובלי מכסת Vercel) ולשיתוף.
// הרצה: python3 -m http.server 4173 ברקע, ואז node tools/render-articles.cjs [baseUrl]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const BASE = process.argv[2] || 'http://localhost:4173/';
const CR = JSON.parse(fs.readFileSync(path.join(ROOT, 'creations.json'), 'utf8'));
const FIX = path.join(ROOT, 'tests/fixtures');
const SHARED = { 'cover.js': fs.readFileSync(path.join(FIX, 'cover.js'), 'utf8'), 'creations.js': fs.readFileSync(path.join(FIX, 'creations.js'), 'utf8'), 'ai-menu.js': fs.readFileSync(path.join(FIX, 'ai-menu.js'), 'utf8') };
const serve = (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: SHARED[r.request().url().split('/').pop()] || SHARED['ai-menu.js'] });
(async () => {
  const out = path.join(ROOT, 'creations/articles');
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1240, height: 1800 }, deviceScaleFactor: 1 });
  await p.route('**/appofapp-gh.vercel.app/**', serve);
  await p.route('**/anat1969.github.io/**', serve);
  let n = 0;
  for (const t of CR.topics) {
    await p.goto(`${BASE}?cr-article=${t.id}#/creations`, { waitUntil: 'networkidle' });
    const sheet = p.locator('.cr-shot-stage .ar-sheet');
    await sheet.waitFor({ timeout: 15000 });
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(500);
    const fit = await sheet.getAttribute('data-fit');
    await sheet.screenshot({ path: path.join(out, `${t.id}.jpg`), type: 'jpeg', quality: 80 });
    console.log(`${fit === 'over' ? 'OVER' : 'ok  '} ${t.id}`);
    n++;
  }
  await b.close();
  console.log(`${n} כתבות יוצאו ל-creations/articles/`);
})();
