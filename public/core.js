/* ==========================================================
   Calenday — núcleo: utilitários, estado, API e regras de dados
   ========================================================== */
const API = '/api';
const $ = id => document.getElementById(id);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* ---------- datas ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const c = new Date(d); c.setDate(c.getDate() + n); return c; };
const todayStr = () => ymd(new Date());
const shift = (ds, n) => ymd(addDays(parse(ds), n));
/* semana começa na segunda */
const weekStart = d => addDays(d, -((d.getDay() + 6) % 7));

const MONTHS = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const MON = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const DOW = ['dom','seg','ter','qua','qui','sex','sáb'];
const DOW_LONG = ['domingo','segunda','terça','quarta','quinta','sexta','sábado'];

function dayName(ds) {
  const t = todayStr();
  if (ds === t) return 'Hoje';
  if (ds === shift(t, 1)) return 'Amanhã';
  if (ds === shift(t, -1)) return 'Ontem';
  const d = parse(ds);
  return DOW_LONG[d.getDay()][0].toUpperCase() + DOW_LONG[d.getDay()].slice(1);
}
const dayLong = ds => { const d = parse(ds); return `${DOW_LONG[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`; };
const dayShort = ds => { const d = parse(ds); return `${DOW[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}`; };
const relDay = ds => {
  const t = todayStr();
  if (ds === shift(t, -1)) return 'ontem';
  const diff = Math.round((parse(t) - parse(ds)) / 864e5);
  if (diff > 1 && diff < 7) return DOW_LONG[parse(ds).getDay()];
  return `${parse(ds).getDate()} ${MON[parse(ds).getMonth()]}`;
};
const toMin = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const fromMin = m => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
function fmtDur(min) {
  if (!min) return '';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h}h${pad(m)}` : `${h}h`;
}
function fmtIn(min) {
  if (min < 1) return 'agora';
  if (min < 60) return `em ${min} min`;
  return `em ${fmtDur(min)}`;
}

const esc = s => { const d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; };
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isDesktop = () => window.matchMedia('(min-width: 900px)').matches;
function store(key, val) {
  try {
    if (val === undefined) return JSON.parse(localStorage.getItem('cal.' + key));
    if (val === null) localStorage.removeItem('cal.' + key);
    else localStorage.setItem('cal.' + key, JSON.stringify(val));
  } catch { return null; }
}

/* ---------- categorias ---------- */
const CATS = {
  trabalho: { n: 'Trabalho', c: '#3F6FD8', t: '#EAF0FB' },
  casa:     { n: 'Casa',     c: '#E0773A', t: '#FCF0E8' },
  saude:    { n: 'Saúde',    c: '#2F8A57', t: '#E7F2EB' },
  estudos:  { n: 'Estudos',  c: '#B58B1E', t: '#F7F2E4' },
  eventos:  { n: 'Eventos',  c: '#CF5A86', t: '#FAECF2' },
};
const NO_CAT = { n: 'Sem categoria', c: '#9AA49D', t: '#EEF0EC' };
/* itens antigos não têm categoria: compromisso vira "Eventos", tarefa fica neutra */
const catKey = it => it.category || (it.kind === 'event' ? 'eventos' : null);
const catOf = it => CATS[catKey(it)] || NO_CAT;
function catIcon(key, size = 32) {
  const c = CATS[key] || NO_CAT;
  const inner = CATS[key]
    ? `<img src="/icons/categorias/${key}.png" alt="" width="${Math.round(size * .72)}" height="${Math.round(size * .72)}">`
    : `<i style="width:${Math.round(size * .25)}px;height:${Math.round(size * .25)}px;border-radius:50%;background:${c.c};opacity:.55"></i>`;
  return `<span class="cat-ic" style="width:${size}px;height:${size}px;background:${c.t}">${inner}</span>`;
}

/* ---------- estado ---------- */
const S = {
  user: null,
  items: [],
  view: store('view') || 'list',    // list | day | week | month | undated | done | settings
  day: todayStr(),                  // dia em foco (Dia / Mês)
  week: ymd(weekStart(new Date())),
  month: (() => { const d = new Date(); return ymd(new Date(d.getFullYear(), d.getMonth(), 1)); })(),
  filter: 'all',
  openItem: null,                   // { id, ds }
  expanded: new Set(),
  settings: null,
  pushOn: false,
};

/* ---------- API ---------- */
async function api(path, opts = {}) {
  if (opts.json !== undefined) {
    opts = { ...opts, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(opts.json) };
    delete opts.json;
  }
  const res = await fetch(API + path, opts);
  let data = {};
  try { data = await res.json(); } catch {}
  if (res.status === 401 && !path.startsWith('/auth')) { location.reload(); throw new Error('Sessão expirada'); }
  if (!res.ok) throw new Error(data.error || 'Erro na requisição');
  return data;
}

async function loadItems() {
  const { items } = await api('/items');
  S.items = items;
}
function putLocal(item) {
  const i = S.items.findIndex(x => x.id === item.id);
  if (i >= 0) S.items[i] = item; else S.items.push(item);
}
const byId = id => S.items.find(x => x.id === id);

/* ---------- regras ---------- */
const isRepeating = it => (it.repeat || 'none') !== 'none';
const isUndated = it => !it.start_date;
const isMulti = it => !isRepeating(it) && !isUndated(it) && it.start_date !== it.end_date;
const occursOn = (it, ds) => !isUndated(it) && Recurrence.occursOn(it, ds);

/* Concluído: quem repete é por ocorrência; o resto é concluído uma vez só */
function isDone(it, ds) {
  const c = it.completions || [];
  if (isRepeating(it)) return c.includes(ds);
  return c.length > 0;
}
const doneDate = it => (it.completions || []).slice().sort().pop();

/* Item sem repetição que passou do fim sem ser feito.
   Com horário marcado é prazo (venceu); sem horário ele só "veio" para hoje. */
function rolled(it) {
  const t = todayStr();
  if (it.kind !== 'task' || isRepeating(it) || isUndated(it)) return null;
  if (it.end_date >= t || isDone(it)) return null;
  return { from: it.end_date, deadline: !!it.time };
}

const sortItems = (a, b) =>
  (b.priority ?? 1) - (a.priority ?? 1) ||
  (a.time ? 0 : 1) - (b.time ? 0 : 1) ||
  (a.time || '').localeCompare(b.time || '') ||
  a.id - b.id;
const sortByTime = (a, b) => (a.time ? 0 : 1) - (b.time ? 0 : 1) || (a.time || '').localeCompare(b.time || '') || sortItems(a, b);

/* Tudo que pertence a um dia. Tarefa de vários dias aparece só no dia atual
   do intervalo (não repete em todos); evento de vários dias aparece em cada um. */
function itemsOn(ds, { withRolled = false } = {}) {
  const t = todayStr();
  const out = [];
  for (const it of S.items) {
    if (isUndated(it)) continue;
    if (!occursOn(it, ds)) {
      if (withRolled && ds === t && rolled(it)) out.push(it);
      continue;
    }
    if (it.kind === 'task' && isMulti(it)) {
      const anchor = it.start_date >= t ? it.start_date : (t <= it.end_date ? t : it.end_date);
      if (ds !== anchor && !(isDone(it) && ds === (doneDate(it) || anchor))) continue;
    }
    out.push(it);
  }
  return out.sort(sortItems);
}

function dayStats(ds) {
  const list = itemsOn(ds, { withRolled: ds === todayStr() });
  const done = list.filter(it => isDone(it, ds)).length;
  return { list, done, total: list.length };
}

/* duração estimada: o que foi digitado, ou o intervalo do horário */
function durationOf(it) {
  if (it.duration) return it.duration;
  if (it.time && it.end_time) return toMin(it.end_time) - toMin(it.time);
  return 0;
}

function checklist(it) {
  const todos = (it.content || []).filter(b => b.type === 'todo');
  return todos.length ? { done: todos.filter(b => b.done).length, total: todos.length } : null;
}
function notePreview(it) {
  const p = (it.content || []).find(b => b.type === 'p' && b.text);
  return p ? p.text : '';
}

const REPEAT_LABEL = { none: 'Não repete', daily: 'Todo dia', weekdays: 'Seg a sex', weekly: 'Toda semana', monthly: 'Todo mês' };
function repeatLabel(it) {
  const r = it.repeat || 'none';
  if (r === 'weekly' && it.start_date) return `Toda ${DOW_LONG[parse(it.start_date).getDay()]}`;
  if (r === 'monthly' && it.start_date) return `Todo dia ${parse(it.start_date).getDate()}`;
  return REPEAT_LABEL[r];
}

/* sequência de dias com pelo menos uma conclusão, terminando hoje ou ontem */
function streak() {
  const days = new Set();
  for (const it of S.items) for (const c of it.completions || []) days.add(c);
  let d = todayStr(), n = 0;
  if (!days.has(d)) d = shift(d, -1);
  while (days.has(d)) { n++; d = shift(d, -1); }
  return { n, days };
}
