// בונה את creations.json (תקן "יצירות" של AppOfApp) ואת השרטוטים art/<id>.svg מתוך קבצי הנתונים.
// מקור האמת נשאר data/models.json ו-data/articles.json. אין כאן טקסט חדש: כל מילה מגיעה מהם.
// הרצה: node tools/build-creations.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { glyph } from '../src/graphics.js';

const R = new URL('..', import.meta.url);
const D = JSON.parse(readFileSync(new URL('data/models.json', R), 'utf8'));
const A = JSON.parse(readFileSync(new URL('data/articles.json', R), 'utf8'));
const css = readFileSync(new URL('src/styles.css', R), 'utf8');

// השרטוט כקובץ עצמאי: האסימונים והמחלקות של .g-* מוטמעים, ובלי אנימציה (תמונה סטטית להדפסה)
const root = css.match(/:root \{[\s\S]*?\n\}/)[0].replace(':root', 'svg');
const gRules = css.split('\n').filter((l) => /^\.(g-|glyph)/.test(l)).join('\n');
const style = `<style>${root}\n${gRules}\n.draw,.pop{animation:none!important;opacity:1!important;stroke-dashoffset:0!important;transform:none!important}</style>`;
mkdirSync(new URL('art', R), { recursive: true });
for (const m of D.models) {
  const s = glyph(m).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1100" ').replace(/(<svg[^>]*>)/, `$1${style}<rect width="160" height="110" fill="#f3eee1"/>`);
  writeFileSync(new URL(`art/${m.id}.svg`, R), s);
}

const plain = (t) => String(t || '').replace(/\s*\[\d+\]/g, '').replace(/\{(\w+)\}/g, (_, k) => ({ models: D.models.length, wrong: D.models.filter((m) => m.attributedTo).length, states: D.states.length, conflicts: (D.contradictions || []).length, cats: D.categories.length }[k] ?? ''));
const byId = Object.fromEntries(D.models.map((m) => [m.id, m]));
const cat = Object.fromEntries(D.categories.map((c) => [c.id, c.name]));
const quoteOf = (q) => q && { style: 'quote', quote: q.he, who: q.by, cite: `${q.work}${q.year ? `, ${q.year}` : ''}` };
const KIND = { 'כתבה': 'כתבה · תחקיר', 'מאמר': 'מאמר · ניתוח', 'מסה': 'מסה · חקירה רעיונית', 'יצירה': 'יצירה · דמיון מבוסס' };

// כתבה לכל מודל: חדר בתחום שלו. השלב לפי מה שהכתבה עושה: סיפור מקור (ידע), מנגנון (הבנה), שימוש (יישום).
const zoneOf = (m) => (m.attributedTo ? 'ידע' : ['priority', 'goals', 'forecast'].includes(m.category) ? 'יישום' : 'הבנה');
const featureTopic = (m) => {
  const f = A.features[m.id], k = `${KIND['כתבה']} · ${cat[m.category]}`;
  const cs = [
    { id: 'poster', style: 'poster', title: f.title, text: f.deck, image: `art/${m.id}.svg`, credit: `שרטוט מוסבר, נבנה מהנתונים: ${m.author}${m.year ? `, ${m.year}` : ''}`, kicker: k },
    quoteOf(f.quote),
    { style: 'insight', title: f.insight, text: f.pull },
    m.attributedTo ? { style: 'fromto', title: 'הייחוס והמקור', fromLabel: 'מה מקובל לחשוב', from: m.attributedTo, toLabel: 'מה המקור מראה', to: m.correction } : { style: 'fromto', title: 'שימוש שגוי ושאלת בקרה', fromLabel: 'השימוש השגוי', from: m.misuse, toLabel: 'שאלת הבקרה', to: m.control },
    { style: 'essay', title: f.title, text: f.deck, body: f.body.slice(0, 5).map(plain) },
    { style: 'haiku', lines: f.haiku.lines, text: f.haiku.note },
  ].filter(Boolean).map((c, i) => ({ id: String(i + 1), kicker: k, ...c }));
  return { id: m.id, zone: zoneOf(m), title: f.title, sub: f.deck, room: `modelei-${m.id}`, creations: cs };
};
// מאמרים, מסות ויצירות: חדר לכל אחד, עם פס הסוגה
const outputTopic = (e, zone) => {
  const k = KIND[e.kind];
  const body = (e.body || (e.blocks || []).map((b) => b.text)).map(plain);
  const cs = [
    { style: 'gradient', title: e.title, text: e.deck },
    quoteOf(e.quote),
    { style: 'insight', title: e.insight, text: e.question || e.pull || '' },
    e.whatIf ? { style: 'fromto', title: 'המהלך', fromLabel: 'הבסיס', from: plain(e.base), toLabel: 'מה אם', to: e.whatIf } : null,
    { style: 'essay', title: e.title, text: e.deck, body: body.slice(0, 5) },
    e.haiku ? { style: 'haiku', lines: e.haiku.lines, text: e.haiku.note } : null,
  ].filter(Boolean).map((c, i) => ({ id: String(i + 1), kicker: k, ...c }));
  return { id: e.id, zone, title: e.title, sub: e.deck, room: `modelei-${e.id}`, creations: cs };
};
const ZONE = { 'מאמר': 'הבנה', 'מסה': 'הבנה', 'יצירה': 'יישום' };

const out = {
  app: {
    id: 'modelei', name: 'מתאם מודלים', url: 'https://modeleiatslacha-gh.vercel.app', repo: 'Anat1969/ModeleiAtslacha-GH',
    description: 'מפתח זיהוי לכלי חשיבה: לכל מודל המקור האמיתי, הראיות והרגע שבו הוא מטעה. גיליונות הרבריום של רעיונות.',
    article: { layout: 'herbarium' },
    palette: { a: '#1F2A44', b: '#B03030', c: '#A8730F', s: '#17694F', accent: '#1F2A44', marker: '#FFE45C', paper: '#FFFFFF', ink: '#17191C', 'b-wash': '#FCEEEE', 's-wash': '#E8F5EF' },
  },
  topics: [
    ...A.essays.map((e) => outputTopic(e, ZONE[e.kind] || 'הבנה')),
    ...D.models.filter((m) => A.features[m.id]).map(featureTopic),
  ],
};
// תמונת הכתבה (tools/render-articles.cjs), כשהיא קיימת: לפי התקן, בשדה article של הנושא
for (const t of out.topics) if (existsSync(new URL(`creations/articles/${t.id}.jpg`, R))) t.article = `creations/articles/${t.id}.jpg`;
writeFileSync(new URL('creations.json', R), JSON.stringify(out, null, 1));
console.log(`creations.json: ${out.topics.length} חדרים, ${out.topics.reduce((a, t) => a + t.creations.length, 0)} יצירות. art/: ${D.models.length} שרטוטים.`);
