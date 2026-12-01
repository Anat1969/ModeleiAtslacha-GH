// בדיקת קצה לקצה: node tests/e2e.cjs [baseUrl]. ברירת מחדל: שרת מקומי על 4173 שהבדיקה מפעילה בעצמה.
// ai-menu נטען מעותק מקומי, כי הסביבה לא תמיד מגיעה ל-vercel.app.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/models.json'), 'utf8'));
const MENU = fs.readFileSync(path.join(__dirname, 'fixtures/ai-menu.js'), 'utf8');
// הרכיבים המשותפים מ-AppOfApp: עותק מקומי, כי הסביבה לא תמיד מגיעה ל-vercel.app ול-github.io
const SHARED = { 'cover.js': fs.readFileSync(path.join(__dirname, 'fixtures/cover.js'), 'utf8'), 'creations.js': fs.readFileSync(path.join(__dirname, 'fixtures/creations.js'), 'utf8') };
const serveShared = (r) => { const f = r.request().url().split('/').pop(); r.fulfill({ status: 200, contentType: 'application/javascript', body: SHARED[f] || MENU }); };
const SHOTS = process.env.SHOTS || path.join(ROOT, 'docs/shots');
const BASE = process.argv[2] || 'http://localhost:4173/';
let fails = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fails++; };

async function ready(url) {
  for (let i = 0; i < 40; i++) { try { const r = await fetch(url); if (r.ok) return; } catch {} await new Promise((r) => setTimeout(r, 150)); }
  throw new Error('server did not start');
}

(async () => {
  let server = null;
  if (!process.argv[2]) {
    server = spawn('python3', ['-m', 'http.server', '4173', '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  }
  await ready(BASE);
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();

  for (const [name, viewport] of [['desk', { width: 1280, height: 900 }], ['mob', { width: 390, height: 844 }]]) {
    const ctx = await browser.newContext({ viewport, locale: 'he-IL' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/appofapp-gh.vercel.app/**', serveShared);
    await page.route('**/anat1969.github.io/**', serveShared);
    const go = async (hash) => { await page.goto(BASE + hash, { waitUntil: 'networkidle' }); await page.waitForTimeout(500); };
    const shot = (n) => page.screenshot({ path: path.join(SHOTS, `${name}-${n}.png`) });
    const mob = name === 'mob';
    const pane = async (id) => { if (mob) { await page.click(`[data-pane="${id}"]`); await page.waitForTimeout(250); } };
    const noHScroll = async (where) => ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name} ${where}: אין גלילה אופקית`);

    // הכריכה (תקן cover-standard): הרכיב המשותף, ועץ המפתח כאמנות
    await go('#/');
    await page.locator('app-cover [data-cover]').waitFor({ timeout: 8000 });
    ok(await page.locator('app-cover [data-haiku] span').count() === 3 && await page.locator('app-cover [data-vision]').count() === 1 && await page.locator('app-cover [data-goal]').count() === 1, `${name}: כריכה: הייקו, חזון ומטרה`);
    ok(await page.locator('app-cover .keytree .kt-leaf').count() === DATA.models.length, `${name}: אמנות הכריכה: עלה לכל מודל בעץ המפתח`);
    if (!mob) ok(await page.evaluate(() => { const w = document.querySelector('.cover-wrap'); return w.scrollHeight <= w.clientHeight + 2; }), `${name}: הכריכה במסך אחד, בלי גלילה`);
    await noHScroll('כריכה');
    await page.waitForTimeout(1600);
    await shot('cover');
    await page.locator('app-cover [data-open]').click();
    await page.waitForTimeout(400);
    ok(page.url().includes('#/open'), `${name}: "פתיחה" מוביל לדף הפתיחה`);
    // דף הפתיחה
    await go('#/open');
    ok(await page.locator('html[dir="rtl"][lang="he"]').count() === 1, `${name}: dir=rtl ו-lang=he`);
    ok(await page.locator('ai-menu .logo').isVisible().catch(() => false) || await page.evaluate(() => !!document.querySelector('ai-menu')?.shadowRoot?.querySelector('.logo')), `${name}: כפתור הלוגו A&I בסרגל`);
    ok(!(await page.locator('header >> text=העתקת קישור').first().isVisible().catch(() => false)), `${name}: אין כפתורי פיתוח חופשיים בסרגל`);
    ok((await page.locator('h1').first().textContent()).includes('לפי הבעיה'), `${name}: כותרת דף הבית`);
    await pane('stage');
    ok(await page.locator('.dom').count() === DATA.categories.length && await page.locator('.unit-sq').count() === DATA.models.length, `${name}: מפת התחומים: ${DATA.categories.length} תחומים, ${DATA.models.length} מודלים`);
    ok(await page.locator('.smap .sm-node').count() === 6 || mob, `${name}: מבנה האפליקציה מוסבר בדף הבית`);
    await page.click('[data-tab="space"]');
    await page.waitForTimeout(900);
    ok(await page.locator('#cube .c-pt').count() === 13, `${name}: מרחב האבחון מציג 13 מצבים`);
    await page.locator('#cube .c-pt').first().dispatchEvent('click');
    await page.waitForTimeout(200);
    ok((await page.locator('#pick').textContent()).includes('לתוצאה') || (await page.locator('#pick a').count()) === 1, `${name}: לחיצה על נקודה מציגה מצב ומודל`);
    await page.click('[data-tab="drift"]');
    ok(await page.locator('.drift-row').count() >= 7, `${name}: ציר סחף הייחוס`);
    await page.click('[data-tab="path"]');
    for (const c of ['תקציב פרויקט', 'שיתוף ציבור', 'תכנון שכונה']) {
      await page.click(`[data-case] >> text=${c}`);
      await page.waitForTimeout(200);
    }
    ok((await page.locator('#keymap svg').getAttribute('aria-label')).includes('בעיות מרושעות'), `${name}: מפת המפתח מציגה את תוצאת תכנון השכונה`);
    ok(page.url().includes('v=path') && page.url().includes('case=neighborhood'), `${name}: התצוגה נשמרת בכתובת`);
    await noHScroll('בית');
    await page.waitForTimeout(1200);
    await shot('home');

    // מקרה 1: תכנון שכונה, דרך הממשק, לחיצה אחרי לחיצה
    await go('#/diagnose?step=0');
    await page.fill('#desc', 'תכנון שכונה חדשה ברובע ט״ו');
    ok(await page.locator('.voice-btn').count() === 1, `${name}: כפתור הקלטה ותמלול ליד שדה התיאור`);
    await page.fill('#desc', 'תכנון שכונה חדשה: התושבים חלוקים, ויש התנגדות לבנייה על המגרש');
    await page.waitForTimeout(200);
    ok(await page.locator('.sg-row').count() >= 3 && (await page.locator('#sugg').textContent()).includes('התנגדות'), `${name}: הצעת אבחון מתוך התיאור, עם המילים שהובילו אליה`);
    ok((await page.locator('[data-apply]').getAttribute('href')).includes('agreement=no'), `${name}: החלת ההצעה ממלאת את התשובות`);
    await page.fill('#desc', 'תכנון שכונה חדשה ברובע ט״ו');
    await page.click('.opt >> text=צורכי משתמשים במרחב או בשירות');
    await page.click('.opt >> text=מורכבת');
    await page.click('.opt >> text=לא מסכימים');
    await page.waitForTimeout(300);
    await shot('layer');
    await page.click('.opt >> text=אתר');
    await page.click('.opt >> text=ציבור');
    await page.click('.opt >> text=חלקיים');
    await page.waitForFunction(() => location.hash.startsWith('#/result'));
    await page.waitForTimeout(400);
    const body1 = await page.locator('main').textContent();
    ok(body1.includes('אין כאן פתרון') && body1.includes('בעיות מרושעות') && body1.includes('סולם ההשתתפות'), `${name}: תכנון שכונה -> מסגור, ריטל-וובר וארנשטיין`);
    ok(body1.includes('תווית אזהרה') && body1.includes('שלושה צעדי יישום') && body1.includes('האם המודל שינה החלטה'), `${name}: אזהרה, צעדים ושאלת בקרה`);
    ok(await page.locator('.mview .glyph').first().isVisible().catch(() => false) || mob, `${name}: שרטוט מוסבר למודל`);
    await noHScroll('תוצאה');
    await pane('models');
    await page.click('[data-tab="rel"]');
    await page.waitForTimeout(300);
    ok(await page.locator('.rel-dot').count() === 3 && await page.locator('.rel-bar.counter').count() > 0, `${name}: מיקום יחסי: הבעיה שלך מול הראשי והנגדי בשלושה צירים`);
    await page.click('[data-tab="calc"]');
    ok((await page.locator('.checks tbody tr td.num').first().textContent()).trim() === '0', `${name}: "איך חושב" ממוספר לפי סדר השאלות`);
    await pane('act');
    await page.click('[data-changed="yes"]');
    ok(await page.locator('#note + .voice .voice-btn').count() === 1, `${name}: הקלטה ותמלול גם בשדה ההערה`);
    await page.fill('#note', 'עברנו מתוכנית אחת לשלושה סבבי שיתוף');
    await page.waitForTimeout(300);
    ok(await page.locator('.saved.show').count() > 0, `${name}: חיווי "נשמר"`);
    await shot('result-wicked');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(300);
    ok(await page.locator('[data-changed="yes"][aria-pressed="true"]').count() === 1 && (await page.inputValue('#note')).includes('שלושה סבבי'), `${name}: התשובה נשמרה אחרי רענון`);

    // מקרה 2: תקציב פרויקט
    await go('#/result?intent=budget&cynefin=complicated&agreement=yes&layer=structure&unit=org&data=yes');
    ok((await page.locator('main').textContent()).includes('תחזית לפי מחלקת ייחוס'), `${name}: תקציב פרויקט -> מחלקת ייחוס`);
    ok((await page.locator('[data-tab="counter"]').textContent()).includes('פרה-מורטם'), `${name}: המודל הנגדי לתקציב: פרה-מורטם`);
    ok((await page.locator('.fit-n').textContent()).includes('100'), `${name}: אחוז התאמה מוצג`);
    ok(await page.locator('[data-print]').count() === 1, `${name}: כפתור דוח A4 בדף התוצאה`);
    if (!mob) {
      await page.emulateMedia({ media: 'print' });
      const pdf = await page.pdf({ format: 'A4', printBackground: true });
      const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
      ok(pages === 1, `${name}: דוח A4 בעמוד אחד (${pages})`);
      ok(await page.locator('.print-report').isVisible(), `${name}: בהדפסה מוצג הדוח, לא המסך`);
      await page.emulateMedia({ media: 'screen' });
    }
    await shot('result-budget');

    // מקרה 3: שיתוף ציבור
    await go('#/result?intent=users&cynefin=complex&agreement=partial&layer=space&unit=public&data=partial');
    const body3 = await page.locator('main').textContent();
    ok(body3.includes('עבודות שצריך לעשות') && body3.includes('מודל קאנו') && body3.includes('סולם ההשתתפות'), `${name}: שיתוף ציבור -> JTBD, קאנו, ומודל נגדי ארנשטיין`);

    // ההצעה מול הבחירה: המנוע מודד את עצמו, והפספוסים מגיעים ליומן
    await go('#/diagnose?step=0');
    await page.fill('#desc', 'תכנון שכונה חדשה: התושבים חלוקים, ויש התנגדות לבנייה על המגרש');
    await page.waitForTimeout(200);
    await page.click('[data-apply]');
    await page.waitForTimeout(200);
    await go('#/result?intent=users&cynefin=complex&agreement=partial&layer=space&unit=public&data=partial');
    const agreeTxt = await page.locator('.sug-agree').textContent().catch(() => '');
    ok(agreeTxt.includes('צדקה') && agreeTxt.includes('לא מסכימים'), `${name}: התוצאה מראה איפה ההצעה צדקה ואיפה תוקנה`);
    await pane('act');
    await page.click('[data-changed="partial"]');
    await page.waitForTimeout(200);
    await go('#/log');
    const metric = await page.locator('.sug-metric').textContent().catch(() => '');
    ok(metric.includes('מדד מנוע ההצעה') && metric.includes('פספוסים') && await page.locator('[data-copy="misses"]').count() === 1, `${name}: ביומן: מדד מנוע ההצעה ופספוסים מוכנים להעתקה`);
    await noHScroll('יומן');
    await shot('log-metric');

    // יצירות: ארבעה תוצרים, שרשרת, וכתבת A4 בהרבריום לכל חדר (הרכיב המשותף)
    const ART = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/articles.json'), 'utf8'));
    await go('#/creations');
    ok(await page.locator('.k-col').count() === 4 && await page.locator('.chain-row .ch-step').count() === 4, `${name}: ארבעה תוצרים ושרשרת של ארבעה שלבים`);
    await page.locator('app-creations .ar-sheet').first().waitFor({ timeout: 10000 }).catch(() => {});
    const sheets = await page.locator('app-creations .ar-sheet').count();
    ok(sheets === ART.essays.length + Object.keys(ART.features).length, `${name}: כתבת A4 לכל חדר (${sheets})`);
    ok(await page.locator('app-creations .ar-sheet[data-layout="herbarium"]').count() === sheets, `${name}: פורמט הרבריום`);
    ok(await page.locator('app-creations .ar-sheet[data-fit="over"]').count() === 0, `${name}: אף כתבה לא גולשת מעמוד A4`);
    await noHScroll('יצירות');
    await shot('creations');
    await page.locator('app-creations .ar-sheet').first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await shot('herbarium');
    await go('#/articles/expiry');
    ok(await page.locator('.genre .g-kind').textContent() === 'יצירה' && await page.locator('.lv-imagination').count() >= 1 && await page.locator('.lv-fact').count() >= 1 && await page.locator('.ft-whatif').count() === 1, `${name}: יצירה: פס סוגה, בסיס עובדתי, "מה אם" ודמיון מסומן`);
    await go('#/articles/idea');
    ok(await page.locator('.ft-question').count() === 1 && await page.locator('.cert-bar .on').count() === 1 && await page.locator('.ft-grew .ft-link').count() >= 1, `${name}: מאמר: שאלת מחקר, מד ודאות, ומה התפתח ממנו`);
    await go('#/articles/method');
    ok(await page.locator('.ft-drop').count() === 1 && await page.locator('.ft-quote cite a').count() === 1 && await page.locator('.ft-haiku').count() === 1 && await page.locator('.ft-insight').count() === 1, `${name}: מאמר: אות פתיחה, ציטוט עם מקור, תובנה והייקו`);
    await page.click('sup.fn a >> nth=0');
    ok(page.url().includes('#/articles/method'), `${name}: הערת שוליים לא מחליפה דף`);
    await noHScroll('מאמר');
    await shot('essay');
    const fid = Object.keys(ART.features)[0];
    if (fid) {
      const fm = DATA.models.find((m) => m.id === fid);
      await go(`#/library/${fm.category}/${fm.id}`);
      await page.click('.art-cta');
      await page.waitForTimeout(400);
      ok(page.url().includes(`#/articles/${fid}`) && await page.locator('.ft-art svg').count() >= 1, `${name}: מכרטיס המודל לכתבה, עם שרטוט מוביל`);
      ok(await page.locator('.ft-sources li').count() === fm.sources.length, `${name}: מקורות הכתבה הם מקורות המודל`);
      await noHScroll('כתבה');
      await shot('feature');
    }

    // סתירה -> הבהרה
    await go('#/result?intent=tasks&cynefin=clear&agreement=no&layer=stuff&unit=person&data=yes');
    ok((await page.locator('h1').textContent()).includes('סותרות'), `${name}: סתירה מובילה לבקשת הבהרה`);
    await page.click('.tone-problem .press >> nth=0');
    await page.waitForFunction(() => location.hash.startsWith('#/diagnose'));
    ok(true, `${name}: כפתור "לשנות" מחזיר לשאלה`);
    await shot('clarify');

    // ספרייה ← תחום ← מודל
    await go('#/library');
    ok(await page.locator('.ccard').count() === 8, `${name}: הספרייה מציגה 8 תחומים`);
    await noHScroll('ספרייה');
    await shot('library');
    await page.locator('.ccard').first().click();
    await page.waitForFunction(() => location.hash.startsWith('#/library/priority'));
    await page.waitForTimeout(300);
    const cards = await page.locator('.mcard').count();
    ok(cards === 4 && await page.locator('.mcard .glyph').count() === cards, `${name}: תחום עם 4 מודלים, ושרטוט לכל אחד`);
    const tops = await page.evaluate(() => [...document.querySelectorAll('.mcard')].map((c) => Math.round(c.querySelector('.mc-ev').getBoundingClientRect().top - c.getBoundingClientRect().top)));
    ok(new Set(tops).size === 1, `${name}: רמת הראיות באותו מקום בכל כרטיס (${tops.join(',')})`);
    ok((await page.locator('.crumbs').first().textContent()).includes('ספרייה'), `${name}: פירורי לחם היררכיים`);
    await shot('category');
    await page.locator('.mcard').first().click();
    await page.waitForFunction(() => location.hash.split('/').length === 4);
    await page.waitForTimeout(400);
    ok(await page.locator('.factbar .fact').count() === 6, `${name}: פס עובדות קבוע בכרטיס המודל`);
    ok(await page.locator('.zone').count() === 3, `${name}: שלושה אזורים: היכרות, הבנה, יישום`);
    const order = await page.evaluate(() => [...document.querySelectorAll('.pane-know .sub')].map((h) => h.textContent));
    ok(order[0] === 'הגדרה' && order[1] === 'תובנה', `${name}: היכרות נפתחת בהגדרה ובתובנה`);
    await pane('understand');
    await page.click('[data-step="1"]');
    ok((await page.locator('.demo-pos').textContent()).startsWith('2/'), `${name}: הדגמה עוברת לשלב הבא`);
    await pane('apply');
    ok(await page.locator('.post [data-copy]').count() === 1 && (await page.locator('.post-t .line').count()) >= 5, `${name}: פוסט מוכן לשיתוף עם כפתור העתקה`);
    ok(await page.evaluate(() => { const p = document.querySelector('.pane-apply'); return p.lastElementChild.classList.contains('sources-d'); }), `${name}: המקורות אחרונים`);
    await shot('model');

    // ייחוס שגוי, וכתובת ישנה שמפנה למקום החדש
    await go('#/model/maslow');
    await page.waitForFunction(() => location.hash.startsWith('#/library/learning/maslow'));
    await page.waitForTimeout(300);
    const mt = await page.locator('main').textContent();
    ok(mt.includes('מקדרמיד') && mt.includes('1960') && mt.includes('הייחוס והתרשים'), `${name}: כרטיס מאסלו מציג את מקדרמיד, 1960`);

    // יומן
    await go('#/log');
    ok((await page.locator('h1').textContent()).includes('1'), `${name}: היומן מודד כמה החלטות השתנו`);
    await shot('log');

    // כל קישורי הסרגל
    for (const t of ['אבחון', 'ספרייה', 'יומן']) {
      await page.click(`.tab >> text=${t}`);
      await page.waitForTimeout(250);
      ok(await page.locator(`.tab[aria-current="page"] >> text=${t}`).count() === 1, `${name}: לשונית ${t} פעילה`);
    }
    await page.click('.brand');
    await page.waitForTimeout(400);
    ok(page.url().endsWith('#/') && await page.locator('app-cover').count() === 1, `${name}: הלוגו ושם האפליקציה מובילים לכריכה`);

    if (name === 'desk') {
      const cdp = await ctx.newCDPSession(page);
      const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
      ok(installabilityErrors.length === 0, `התקנה מ-Chrome: ${JSON.stringify(installabilityErrors)}`);
    }
    ok(errors.length === 0, `${name}: אין שגיאות JavaScript ${errors.join(' | ')}`);
    await ctx.close();
  }

  // הפחתת תנועה
  const rm = await browser.newPage({ reducedMotion: 'reduce' });
  await rm.route('**/appofapp-gh.vercel.app/**', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MENU }));
  await rm.goto(BASE + '#/open', { waitUntil: 'networkidle' });
  const anim = await rm.evaluate(() => getComputedStyle(document.querySelector('.rise')).animationName);
  ok(anim === 'none', 'הפחתת תנועה מבטלת אנימציות');

  await browser.close();
  if (server) server.kill();
  console.log(fails ? `\n${fails} בדיקות נכשלו` : '\nכל הבדיקות עברו');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
