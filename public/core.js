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
const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
/* semana começa na segunda (ou no domingo, em Ajustes) */
const weekStart = d => addDays(d, -((d.getDay() + 7 - (S.prefs.weekStart ?? 1)) % 7));

const MONTHS = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const MON = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const DOW = ['dom','seg','ter','qua','qui','sex','sáb'];
const DOW_LONG = ['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

function dayName(ds) {
  const t = todayStr();
  if (ds === t) return 'Hoje';
  if (ds === shift(t, 1)) return 'Amanhã';
  if (ds === shift(t, -1)) return 'Ontem';
  return cap(DOW_LONG[parse(ds).getDay()]);
}
/* quarta, 9 dez */
const dayMid = ds => { const d = parse(ds); return `${DOW_LONG[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}`; };
/* quarta, 9 de dezembro */
const dayLong = ds => { const d = parse(ds); return `${DOW_LONG[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`; };
/* qua, 9 dez */
const dayShort = ds => { const d = parse(ds); return `${DOW[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}`; };
/* sexta, 11 · hoje · amanhã — para toasts e etiquetas */
const dayChip = ds => {
  const t = todayStr();
  if (ds === t) return 'hoje';
  if (ds === shift(t, 1)) return 'amanhã';
  const d = parse(ds);
  return diffDays(t, ds) > 0 && diffDays(t, ds) < 7 ? `${DOW_LONG[d.getDay()]}, ${d.getDate()}` : `${d.getDate()} ${MON[d.getMonth()]}`;
};
const relDay = ds => {
  const t = todayStr();
  if (ds === t) return 'hoje';
  if (ds === shift(t, -1)) return 'ontem';
  const diff = diffDays(ds, t);
  if (diff > 1 && diff < 7) return DOW[parse(ds).getDay()];
  return `${parse(ds).getDate()} ${MON[parse(ds).getMonth()]}`;
};
const toMin = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const fromMin = m => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
/* Horário é sempre começo e fim; sem fim, vira um bloco da duração (ou 30 min) */
const blockEnd = (s, dur) => fromMin(Math.min(toMin(s) + (dur || 30), 23 * 60 + 59));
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
/* data/hora do servidor (UTC "YYYY-MM-DD HH:MM:SS") para Date local */
const fromSql = s => s ? new Date(s.replace(' ', 'T') + 'Z') : null;
const hhmm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/* feriados nacionais fixos, mostrados no Mês */
const HOLIDAYS = { '01-01': 'Ano-novo', '04-21': 'Tiradentes', '05-01': 'Trabalho', '09-07': 'Independência', '10-12': 'N. Sra. Aparecida', '11-02': 'Finados', '11-15': 'República', '11-20': 'Consciência Negra', '12-25': 'Natal' };
const holiday = ds => HOLIDAYS[ds.slice(5)] || '';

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
const DEFAULT_CATS = [
  { key: 'trabalho', n: 'Trabalho', c: '#3F6FD8', icon: 'trabalho' },
  { key: 'casa',     n: 'Casa',     c: '#E0773A', icon: 'casa' },
  { key: 'saude',    n: 'Saúde',    c: '#2F8A57', icon: 'saude' },
  { key: 'estudos',  n: 'Estudos',  c: '#B58B1E', icon: 'estudos' },
  { key: 'eventos',  n: 'Eventos',  c: '#CF5A86', icon: 'eventos' },
];
const CAT_COLORS = ['#3F6FD8', '#E0773A', '#2F8A57', '#B58B1E', '#CF5A86', '#7A5CD6', '#1F9BA6', '#5E6A62'];
const CAT_ICONS = ['trabalho', 'casa', 'saude', 'estudos', 'eventos', 'mercado', 'academia', 'viagem', 'financas', 'pet', 'comida'];
/* fundo claro a partir da cor da categoria */
function tint(hex, a = .11) {
  const n = parseInt(hex.slice(1), 16);
  const mix = c => Math.round(255 - (255 - c) * a);
  return `rgb(${mix(n >> 16)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
}
let CATS = {};
function setCats(list) {
  CATS = {};
  for (const c of list || DEFAULT_CATS) CATS[c.key] = { n: c.n, c: c.c, t: tint(c.c), icon: c.icon || c.key };
}
setCats(DEFAULT_CATS);
const catList = () => Object.keys(CATS);
const NO_CAT = { n: 'Sem categoria', c: '#9AA49D', t: '#F3F5F2', icon: null };
const ALERT = { c: '#D9453B', t: '#FBEAE8', icon: 'alerta' };
/* itens antigos não têm categoria: compromisso vira "Eventos", tarefa fica neutra */
const catKey = it => (it.category && CATS[it.category]) ? it.category : (!it.category && it.kind === 'event' && CATS.eventos ? 'eventos' : null);
const catOf = it => CATS[catKey(it)] || NO_CAT;
function catIcon(key, size = 36, opts = {}) {
  const c = opts.alert ? ALERT : (CATS[key] || NO_CAT);
  const img = Math.round(size * (size >= 40 ? .64 : .67));
  const inner = c.icon
    ? `<img src="/icons/categorias/${c.icon}.png" alt="" width="${img}" height="${img}">`
    : `<i style="width:${Math.max(5, Math.round(size * .2))}px;height:${Math.max(5, Math.round(size * .2))}px;border-radius:50%;background:${c.c};opacity:.55"></i>`;
  return `<span class="cat-ic${opts.cls ? ' ' + opts.cls : ''}" style="width:${size}px;height:${size}px;background:${c.t}">${inner}</span>`;
}

/* ---------- estado ---------- */
const PREF_DEFAULTS = { remindBefore: 10, nagDefault: false, rollover: 'tomorrow', showOrigin: true, defaultDay: 'today', weekStart: 1, showWeekend: true, tlStart: '07:00', tlEnd: '23:00', notifyMode: null, cats: null };
const S = {
  user: null,
  items: [],
  view: store('view') || 'list',    // list | day | week | month | undated | done | settings
  day: todayStr(),                  // dia em foco (Dia / Mês)
  week: null,
  weekMode: store('weekMode') || 'week',   // week | work | three
  month: (() => { const d = new Date(); return ymd(new Date(d.getFullYear(), d.getMonth(), 1)); })(),
  filter: 'all',
  order: store('order') || 'mine',  // mine | time | cat
  monthFilter: 'all',
  undatedFilter: 'all',
  doneRange: 'week',
  donePrio: false,
  cat: null,
  openItem: null,                   // { id, ds }
  expanded: new Set(),
  picked: new Set(),                // seleção múltipla em Sem data
  settings: null,
  prefs: { ...PREF_DEFAULTS },
  settingsTab: store('settingsTab') || 'avisos',
  sbCollapsed: !!store('sbCollapsed'),
  trayCollapsed: !!store('trayCollapsed'),
  recent: store('recent') || [],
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
  if (typeof replayOutbox === 'function') replayOutbox();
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
/* N× por dia (Beber água 8×) */
const perDay = it => it.repeat === 'daily' && it.target > 1 ? it.target : 0;
const countOn = (it, ds) => (it.counts && it.counts[ds]) || ((it.completions || []).includes(ds) ? 1 : 0);
/* N× por semana: quantas vezes já foi feito na semana de ds */
function weekCount(it, ds) {
  const ws = ymd(weekStart(parse(ds)));
  return (it.completions || []).filter(c => c >= ws && c <= shift(ws, 6)).length;
}

/* Concluído: quem repete é por ocorrência; o resto é concluído uma vez só */
function isDone(it, ds) {
  const c = it.completions || [];
  if (perDay(it)) return countOn(it, ds) >= perDay(it);
  if (isRepeating(it)) return c.includes(ds);
  return c.length > 0;
}
/* dias anteriores em que uma repetição ficou sem marcar (até 7 dias para trás, desde que começou).
   N× por dia e N× por semana ficam de fora: lá a conta é do dia ou da semana. */
function missedDays(it, back = 7) {
  if (!isRepeating(it) || perDay(it) || it.repeat === 'xweek' || isUndated(it)) return [];
  const t = todayStr(), out = [];
  for (let i = 1; i <= back; i++) {
    const d = shift(t, -i);
    if (d < it.start_date) break;
    if (occursOn(it, d) && !(it.completions || []).includes(d)) out.push(d);
  }
  return out;
}
/* ---------- Termina (fim da repetição) ---------- */
const repEnd = it => isRepeating(it) ? Recurrence.endOf(it) : null;
const lastOf = it => repEnd(it) ? Recurrence.lastDate(it) : null;
/* encerrada: já passou o dia da última vez */
const isEnded = it => { const l = lastOf(it); return l !== null && l < todayStr(); };
/* datas de todas as vezes (do Dia da tarefa até a última) */
function endDates(it) {
  const l = lastOf(it);
  if (!l) return [];
  return Recurrence.occurrencesBetween({ ...it, rep_end: null }, it.start_date, l, 2000);
}
/* quantas vezes faltam a partir de ds (inclusive) */
function endLeft(it, ds) {
  const l = lastOf(it);
  if (l === null) return Infinity;
  if (!l || ds > l) return 0;
  return Recurrence.countUntil(it, l) - Recurrence.countUntil(it, shift(ds, -1));
}
/* prévia de um fim ainda não salvo: { last, total } */
function endPreview(it, end) {
  const x = { ...it, rep_end: end };
  const last = Recurrence.lastDate(x);
  return { last, total: last ? Recurrence.countUntil(x, last) : 0 };
}
/* "10 vezes" · "Até 29 mar" · "Sempre" */
function endLabel(it) {
  const e = repEnd(it);
  if (!e) return 'Sempre';
  if (e.type === 'count') return `${e.value} ${e.value === 1 ? 'vez' : 'vezes'}`;
  const d = parse(e.value);
  return `Até ${d.getDate()} ${MON[d.getMonth()]}`;
}
/* medidor: um quadrado por vez (cheio = feita, contorno = a próxima, vazio = falta); acima de 30 vira barra */
function endMeter(it, opts = {}) {
  const ds = opts.dates || endDates(it);
  if (!ds.length) return '';
  const done = new Set(it.completions || []);
  const t = todayStr();
  const n = ds.filter(d => done.has(d)).length;
  const cls = `emeter${opts.gray ? ' gray' : ''}`;
  if (ds.length > 30) return `<span class="${cls} bar"><i style="width:${Math.round(n / ds.length * 100)}%"></i></span>`;
  const next = opts.gray ? null : ds.find(d => d >= t && !done.has(d));
  return `<span class="${cls}">${ds.map(d => `<i class="${opts.gray || done.has(d) ? 'mf' : d === next ? 'mn' : ''}"></i>`).join('')}</span>`;
}
/* texto curto nas linhas: "até 31 jan" · "últimas 2" · "última vez" */
function endTag(it, ds) {
  const l = lastOf(it);
  if (!l || isEnded(it)) return '';
  const left = endLeft(it, ds || todayStr());
  if (left === 1) return '<b class="endw">última vez</b>';
  if (left > 1 && left <= 3) return `<b class="endw">últimas ${left}</b>`;
  const d = parse(l);
  return `até ${d.getDate()} ${MON[d.getMonth()]}`;
}
const doneDate = it => (it.completions || []).slice().sort().pop();
/* hora em que foi dado como feito (Feita às 07:40) */
function doneAt(it, ds) {
  const d = ds && it.done_at && it.done_at[ds] ? ds : doneDate(it);
  const s = it.done_at && it.done_at[d];
  return s ? hhmm(fromSql(s)) : '';
}

/* Prazo: hora limite (tarefa com hora e sem fim) ou dia limite (fim depois do início) */
const hasTimeDue = it => it.kind === 'task' && !!it.time && !it.end_time;
const hasDateDue = it => it.kind === 'task' && isMulti(it);
const hasDue = it => !isRepeating(it) && (hasTimeDue(it) || hasDateDue(it));

/* Item sem repetição que passou do fim sem ser feito.
   Com prazo ele venceu; sem prazo ele só "veio" para hoje. */
function rolled(it) {
  const t = todayStr();
  if (it.kind !== 'task' || isRepeating(it) || isUndated(it)) return null;
  if (it.end_date >= t || isDone(it)) return null;
  return { from: it.end_date, deadline: !!it.time || it.start_date !== it.end_date };
}

const sortItems = (a, b) =>
  (b.priority ?? 1) - (a.priority ?? 1) ||
  (a.time ? 0 : 1) - (b.time ? 0 : 1) ||
  (a.time || '').localeCompare(b.time || '') ||
  a.id - b.id;
const sortByTime = (a, b) => (a.time ? 0 : 1) - (b.time ? 0 : 1) || (a.time || '').localeCompare(b.time || '') || sortItems(a, b);
const sortByCat = (a, b) => catList().indexOf(catKey(a)) - catList().indexOf(catKey(b)) || sortByTime(a, b);
const sorter = () => S.order === 'time' ? sortByTime : S.order === 'cat' ? sortByCat : sortItems;

/* Tudo que pertence a um dia. Tarefa de vários dias aparece só no dia atual
   do intervalo (não repete em todos); evento de vários dias aparece em cada um.
   N× por semana some depois que a meta da semana foi batida. */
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
      const anchor = dueAnchor(it);
      if (ds !== anchor && !(isDone(it) && ds === (doneDate(it) || anchor))) continue;
    }
    if (it.repeat === 'xweek' && !(it.completions || []).includes(ds) && weekCount(it, ds) >= (it.target || 1)) continue;
    out.push(it);
  }
  return out.sort(sortItems);
}

/* Prazo em vários dias (Cape 2d): a linha cheia fica no dia atual da tarefa
   (o Dia, ou hoje depois que o Dia passou); nos dias seguintes até o prazo ela
   "continua", apagada, sem contar no "X de Y" nem na carga. */
function dueAnchor(it) {
  const t = todayStr();
  return it.start_date >= t ? it.start_date : (t <= it.end_date ? t : it.end_date);
}
const spansDue = it => hasDateDue(it) && !isDone(it) && dueAnchor(it) < it.end_date;
const contOn = ds => S.items.filter(it => spansDue(it) && ds > dueAnchor(it) && ds <= it.end_date).sort(sortItems);
/* posição de uma tarefa com prazo num dia: início, meio ou fim (Cape 2e) */
function dueSeg(it, ds) {
  if (!spansDue(it)) return null;
  const a = dueAnchor(it), z = it.end_date;
  if (ds < a || ds > z) return null;
  const n = diffDays(a, z) + 1, i = diffDays(a, ds) + 1;
  return { pos: ds === a ? 's' : ds === z ? 'e' : 'm', i, n, cur: ds === a };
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

const todosOf = it => (it.content || []).filter(b => b.type === 'todo');
function checklist(it) {
  const todos = todosOf(it);
  return todos.length ? { done: todos.filter(b => b.done).length, total: todos.length } : null;
}
function notePreview(it) {
  const p = (it.content || []).find(b => b.type !== 'todo' && b.type !== 'img' && b.text);
  return p ? p.text : '';
}

const REPEAT_LABEL = { none: 'Não repete', daily: 'Todo dia', weekdays: 'Seg a sex', weekly: 'Toda semana', monthly: 'Todo mês', yearly: 'Todo ano', xweek: 'Por semana' };
const daysLabel = days => {
  const names = days.slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(d => DOW[d]);
  return names.length > 1 ? cap(names.slice(0, -1).join(', ') + ' e ' + names.slice(-1)) : cap(names[0] || '');
};
/* Repete escolhe o dia; o Dia da tarefa vira a primeira vez que cai nele (a partir de from) */
function nextMonthDay(n, from) {
  const f = parse(from);
  for (let i = 0; i < 14; i++) {
    const x = new Date(f.getFullYear(), f.getMonth() + i, n);
    if (x.getDate() === n && ymd(x) >= from) return ymd(x);
  }
  return from;
}
function repeatLabel(it) {
  const r = it.repeat || 'none';
  const days = Recurrence.daysOf(r);
  if (days) return daysLabel(days);
  if (perDay(it)) return `${it.target}× por dia`;
  if (r === 'xweek') return `${it.target || 1}× por semana`;
  if (r === 'weekly' && it.start_date) return `Toda ${DOW_LONG[parse(it.start_date).getDay()]}`;
  if (r === 'monthly' && it.start_date) return `Todo dia ${parse(it.start_date).getDate()}`;
  if (r === 'yearly' && it.start_date) return `Todo ${parse(it.start_date).getDate()} de ${MONTHS[parse(it.start_date).getMonth()]}`;
  return REPEAT_LABEL[r] || REPEAT_LABEL.none;
}
const repeatKind = it => {
  const r = it.repeat || 'none';
  if (Recurrence.daysOf(r)) return 'dias fixos';
  return { daily: perDay(it) ? 'meta do dia' : 'diário', weekdays: 'dias úteis', weekly: 'semanal', monthly: 'mensal', yearly: 'anual', xweek: 'meta da semana' }[r] || '';
};

/* sequência de dias com pelo menos uma conclusão, terminando hoje ou ontem */
function streak() {
  const days = new Set();
  for (const it of S.items) for (const c of it.completions || []) days.add(c);
  let d = todayStr(), n = 0;
  if (!days.has(d)) d = shift(d, -1);
  while (days.has(d)) { n++; d = shift(d, -1); }
  return { n, days };
}

/* horizonte de quem está sem data */
const HORIZON = { week: 'Esta semana', month: 'Este mês', someday: 'Algum dia' };
const horizonOf = it => it.horizon || 'week';

/* carga de um dia (para sugestões e anel) */
const loadOf = ds => itemsOn(ds).filter(it => !isDone(it, ds)).length;
function loadWord(ds) {
  const n = itemsOn(ds).length;
  return n === 0 ? 'livre' : n <= 2 ? 'quase livre' : n <= 4 ? 'normal' : 'dia cheio';
}

/* Texto rápido: "Pagar IPVA #casa !principal @sexta 14:00" */
function parseQuick(text, baseDay) {
  let title = text, cat = null, prio = false, day = baseDay, time = '';
  title = title.replace(/(^|\s)#(\S+)/g, (m, sp, w) => {
    const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const k = catList().find(k => norm(CATS[k].n).startsWith(norm(w)) || k.startsWith(norm(w)));
    if (k) { cat = k; return ''; }
    return m;
  });
  title = title.replace(/(^|\s)!(principal|!)?(?=\s|$)/gi, () => { prio = true; return ''; });
  title = title.replace(/(^|\s)@(\S+)(\s+\d{1,2}(:\d{2}|h\d{0,2})?)?/gi, (m, sp, w, tm) => {
    const norm = w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const t = todayStr();
    let ok = true;
    const hm = (s) => { const x = s.trim().replace('h', ':').replace(/:$/, ':00'); const [h, mm = '00'] = x.split(':'); return `${pad(+h)}:${pad(+mm || 0)}`; };
    if (/^\d{1,2}(:\d{2}|h\d{0,2})$/.test(norm)) { time = hm(norm); return ''; }
    if (norm === 'hoje') day = t;
    else if (norm === 'amanha') day = shift(t, 1);
    else if (/^\d{1,2}\/\d{1,2}$/.test(norm)) { const [d, mo] = norm.split('/').map(Number); let y = new Date().getFullYear(); let c = ymd(new Date(y, mo - 1, d)); if (c < t) c = ymd(new Date(y + 1, mo - 1, d)); day = c; }
    else {
      const i = DOW.map(x => x.normalize('NFD').replace(/[̀-ͯ]/g, '')).findIndex(x => norm.startsWith(x));
      if (i >= 0) { const add = (i - new Date().getDay() + 7) % 7 || 7; day = shift(t, add); } else ok = false;
    }
    if (!ok) return m;
    if (tm) time = hm(tm);
    return '';
  });
  return { title: title.replace(/\s+/g, ' ').trim(), cat, prio, day, time };
}
