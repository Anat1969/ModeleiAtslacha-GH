// שכבת הידע המוזיאלית (סעיף 7 בסקיל העיצוב): כל כתבה עומדת בתקן, וכל קישור בה מוביל למקום קיים.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const DATA = JSON.parse(readFileSync(new URL('../data/models.json', import.meta.url), 'utf8'));
const ART = JSON.parse(readFileSync(new URL('../data/articles.json', import.meta.url), 'utf8'));
const ids = new Set(DATA.models.map((m) => m.id));
const plain = (t) => t.replace(/\*\*|==/g, '').replace(/\s*\[\d+\]/g, '');
const words = (arr) => arr.join(' ').split(/\s+/).filter(Boolean).length;
const validTo = (to) => to.startsWith('#/') || ids.has(to.replace(/^model:/, ''));

const textOf = (f) => (f.body || (f.blocks || []).map((b) => b.text));
function checkItem(name, f, { min, max }) {
  assert.ok(f.title && f.deck && f.kicker, `${name}: כותרת, כותרת משנה ושורת נושא`);
  assert.ok(f.title.split(/\s+/).length <= 9, `${name}: כותרת עד 8 מילים בערך`);
  const w = words(textOf(f).map(plain));
  assert.ok(w >= min && w <= max, `${name}: ${w} מילים, צריך ${min} עד ${max}`);
  if (f.pull) assert.ok(textOf(f).map(plain).join(' ').includes(plain(f.pull)), `${name}: משפט ההגדלה לקוח מגוף הכתבה`);
  assert.ok(f.insight && f.insight.split(/\s+/).length <= 13, `${name}: תובנה של משפט קצר`);
  if (f.haiku || !f.kind || f.kind !== 'יצירה') {
    assert.equal(f.haiku?.lines?.length, 3, `${name}: הייקו של שלוש שורות`);
    assert.ok(f.haiku.note, `${name}: שורה מה ההייקו מאיר`);
  }
  if (f.quote) {
    assert.ok(f.quote.orig && f.quote.he && f.quote.by && f.quote.work && f.quote.url, `${name}: ציטוט מילה במילה עם דובר, יצירה וקישור`);
    assert.match(f.quote.url, /^https?:\/\//, `${name}: קישור תקין לציטוט`);
  }
  for (const l of f.links || (f.link ? [f.link] : [])) {
    assert.ok(validTo(l.to), `${name}: החיבור "${l.to}" מוביל למקום קיים`);
    assert.ok(l.rule && l.insight && l.action, `${name}: חיבור עם כלל, תובנה ויישום`);
  }
  assert.ok(!/לא ידוע בוודאות/.test(JSON.stringify(f)), `${name}: בלי "לא ידוע בוודאות"`);
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(JSON.stringify(f)), `${name}: בלי אמוג'י`);
}

test('הכריכה (תקן cover-standard): שם, הייקו של שלוש שורות, חזון ומטרה במשפט אחד, פתיחה ושיתוף', () => {
  const C = JSON.parse(readFileSync(new URL('../cover.json', import.meta.url), 'utf8'));
  assert.ok(C.name && C.haiku.length === 3 && C.vision && C.goal && C.share?.text);
  assert.equal(C.open.href, '#/open');
  for (const k of ['vision', 'goal']) assert.equal(C[k].split(/[.?!]\s/).length, 1, `${k}: משפט אחד`);
});

test('creations.json נגזר מהנתונים: חדר לכל תוצר, 4 עד 6 יצירות, בלי עיצוב שחוזר בחדר', () => {
  const CR = JSON.parse(readFileSync(new URL('../creations.json', import.meta.url), 'utf8'));
  assert.equal(CR.app.article.layout, 'herbarium');
  assert.equal(CR.topics.length, ART.essays.length + Object.keys(ART.features).length, 'הקובץ עדכני: npm run creations');
  for (const z of ['ידע', 'הבנה', 'יישום']) assert.ok(CR.topics.some((t) => t.zone === z), `חדר בשלב ${z}`);
  for (const t of CR.topics) {
    assert.ok(t.creations.length >= 4 && t.creations.length <= 6, `${t.id}: ${t.creations.length} יצירות`);
    const styles = t.creations.map((c) => c.style);
    assert.equal(new Set(styles).size, styles.length, `${t.id}: עיצוב חוזר`);
    for (const c of t.creations) if (c.image) assert.ok(readFileSync(new URL('../' + c.image, import.meta.url)).length > 500, `${c.image} קיים`);
  }
});

test('ארבעה תוצרים: 3 מכל סוג, ושרשרת אחת מכתבה עד יצירה', () => {
  const byKind = (k) => ART.essays.filter((e) => e.kind === k);
  assert.ok(Object.keys(ART.features).length >= 3, 'כתבות');
  for (const k of ['מאמר', 'מסה', 'יצירה']) assert.ok(byKind(k).length >= 3, `לפחות 3 מסוג ${k}`);
  const known = new Set([...ART.essays.map((e) => e.id), ...Object.keys(ART.features)]);
  for (const e of ART.essays) if (e.derivedFrom) assert.ok(known.has(e.derivedFrom), `${e.id}: "התפתח מ" מצביע על תוצר קיים`);
  const kindOf = (id) => (ART.features[id] ? 'כתבה' : ART.essays.find((e) => e.id === id)?.kind);
  const chain = ART.essays.filter((e) => e.kind === 'יצירה').some((c) => {
    const s = ART.essays.find((e) => e.id === c.derivedFrom), m = s && ART.essays.find((e) => e.id === s.derivedFrom);
    return s?.kind === 'מסה' && m?.kind === 'מאמר' && kindOf(m.derivedFrom) === 'כתבה';
  });
  assert.ok(chain, 'שרשרת אחת: כתבה, מאמר, מסה, יצירה');
});

test('מאמרים, מסות ויצירות: תקן, ציטוט במאמר, ועובדה רק עם מקור', () => {
  for (const e of ART.essays) {
    checkItem(e.id, e, e.kind === 'יצירה' ? { min: 60, max: 260 } : { min: 200, max: 520 });
    const refs = textOf(e).join(' ').match(/\[(\d+)\]/g)?.map((x) => Number(x.slice(1, -1))) || [];
    assert.ok(Math.max(0, ...refs) <= e.sources.length, `${e.id}: כל הערת שוליים מובילה למקור`);
    if (e.kind === 'מאמר') assert.ok(e.quote && e.question && e.certainty && e.limits, `${e.id}: מאמר עם שאלה, ציטוט, מד ודאות וגבולות`);
    if (e.kind === 'יצירה') assert.ok(e.base && e.whatIf, `${e.id}: יצירה עם בסיס ו"מה אם"`);
    for (const b of e.blocks || []) {
      assert.ok(['fact', 'interpretation', 'hypothesis', 'imagination'].includes(b.level), `${e.id}: רמת ידע מוגדרת`);
      if (b.level === 'fact') assert.match(b.text, /\[\d+\]/, `${e.id}: עובדה בלי מקור: ${b.text.slice(0, 40)}`);
    }
  }
});

test('כתבה לכל מודל, בתקן המוזיאלי', () => {
  const feats = ART.features;
  for (const id of Object.keys(feats)) assert.ok(ids.has(id), `כתבה למודל לא קיים: ${id}`);
  for (const m of DATA.models) {
    const f = feats[m.id];
    assert.ok(f, `חסרה כתבה: ${m.id}`);
    checkItem(m.id, f, { min: 240, max: 480 });
    assert.ok(/[א-ת]+ \([A-Z]/.test(f.body.join(' ')), `${m.id}: שם בעברית ובלועזית`);
  }
});
