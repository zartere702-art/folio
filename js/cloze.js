// Fill in the blanks: what the "hide words" marker covered is typed again from memory.
import { clozeView } from './ink.js';
import { readPage, } from './text.js';
import { wordsUnder } from './words.js';

const css = `#cz-go,#cz{position:fixed;left:50%;transform:translateX(-50%);z-index:60;font:15px/1.4 system-ui,sans-serif;color:#2b2925}
#cz-go{white-space:nowrap;top:calc(64px + env(safe-area-inset-top));padding:10px 18px;border-radius:22px;border:1px solid #0002;background:#f3f1ea;box-shadow:0 3px 12px #0003}
#cz{top:calc(8px + env(safe-area-inset-top));width:min(440px,calc(100vw - 16px));box-sizing:border-box;padding:12px;border-radius:12px;background:#f3f1ea;box-shadow:0 6px 24px #0005}
#cz p{margin:0 0 8px}#cz .r{display:flex;gap:6px;margin-top:6px}#cz input,#cz button{font:inherit;font-size:16px;min-height:42px;border-radius:8px;border:1px solid #0003;background:#fff;color:inherit}
#cz input{flex:1;min-width:0;padding:0 10px}#cz button{padding:0 12px}#cz .r.n button{flex:1}#cz[hidden],#cz-go[hidden]{display:none}`;
document.head.append(Object.assign(document.createElement('style'), { textContent: css }));
document.body.insertAdjacentHTML('beforeend', `<button type="button" id="cz-go" hidden>Practise hidden words</button>
<div id="cz" role="dialog" aria-label="Practice" hidden><p id="cz-n"></p><p id="cz-line"></p>
<div class="r"><input id="cz-in" aria-label="Your answer" autocomplete="off" autocapitalize="off" spellcheck="false"><button type="button" id="cz-ok">Check</button></div>
<div class="r n"><button type="button" id="cz-prev">Back</button><button type="button" id="cz-see">Show</button><button type="button" id="cz-next">Next</button><button type="button" id="cz-x">Close</button></div></div>`);

const $ = (id) => document.getElementById(id);
const norm = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^\p{L}\p{N}]/gu, '');
let list = [];
let at = 0;
let good = new Set();
const reader = () => window.folio?.reader;

function redraw(...pages) {
  const r = reader();
  for (const p of new Set(pages)) r.ink?.invalidate(p);
  window.folio.invalidate();
}

async function collect() {
  const r = reader();
  const out = [];
  for (const [page, strokes] of [...r.ink.marks].sort((a, b) => a[0] - b[0])) {
    const hidden = strokes.filter((s) => s.tool === 'cache');
    if (!hidden.length) continue;
    const t = await readPage(r.doc, page, r.d.Wp / r.d.Hp);
    const mid = (s) => s.pts.reduce((a, v, i) => (i % 2 ? a + v : a), 0) / (s.pts.length / 2);
    const words = hidden.map((s) => ({ s, page, y: mid(s), x: s.pts[0], a: (s.t || wordsUnder(t, s) || '').trim() })).sort((a, b) => a.y - b.y || a.x - b.x);
    for (const w of words) {
      let line = wordsUnder(t, { pts: [0, w.y, 1, w.y] });
      for (const o of words) if (o.a) line = line.split(o.a).join('_____');
      out.push({ ...w, line });
    }
  }
  return out;
}

function show(i) {
  const before = clozeView.current && list[at]?.page;
  at = (i + list.length) % list.length;
  const c = list[at];
  clozeView.current = c.s;
  $('cz-n').textContent = `Blank ${at + 1} of ${list.length}, page ${c.page}. ${good.size} right.`;
  $('cz-line').textContent = c.line;
  $('cz-in').value = '';
  const r = reader();
  const spread = r.spreadWith(c.page);
  if (spread !== r.s || r.sideWith(c.page) !== r.side) r.jumpTo(spread, r.sideWith(c.page));
  redraw(c.page, ...(before ? [before] : []));
}

const say = (text) => ($('cz-n').textContent = text);
function reveal() {
  const c = list[at];
  clozeView.shown.add(c.s);
  redraw(c.page);
}
function check() {
  const c = list[at];
  if (!c.a) return say('No text to compare with here: press Show.');
  if (norm($('cz-in').value) !== norm(c.a)) return say('Not quite. Try again, or press Show.');
  good.add(c.s);
  reveal();
  say(`Right! ${good.size} of ${list.length}.`);
}
function close() {
  const pages = list.map((c) => c.page);
  clozeView.shown.clear();
  clozeView.current = null;
  $('cz').hidden = true;
  if (reader()?.ink) redraw(...pages);
  list = [];
  sync();
}

$('cz-go').onclick = async () => {
  list = await collect();
  if (!list.length) {
    $('cz-go').textContent = 'Hide some words first';
    return setTimeout(() => ($('cz-go').textContent = 'Practise hidden words'), 2000);
  }
  if (reader().tool) reader().setTool(reader().tool);
  good = new Set();
  $('cz').hidden = false;
  sync();
  show(0);
};
$('cz-ok').onclick = check;
$('cz-see').onclick = () => {
  reveal();
  say(list[at].a ? `Answer: ${list[at].a}` : 'Shown.');
};
$('cz-prev').onclick = () => show(at - 1);
$('cz-next').onclick = () => show(at + 1);
$('cz-x').onclick = close;
$('cz').addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter') check();
  if (e.key === 'Escape') close();
});

// the button is there while reading with the marker in hand, or in a book that has blanks
function sync() {
  const r = reader();
  const reading = document.body.dataset.mode === 'reading';
  if (!reading && !$('cz').hidden) return close();
  const has = reading && r?.ink && (r.tool === 'cache' || [...r.ink.marks.values()].some((l) => l.some((s) => s.tool === 'cache')));
  $('cz-go').hidden = !has || !$('cz').hidden;
}
setInterval(sync, 600);
