/* ==========================================================
   Calenday — render, ações sobre tarefas e o detalhe
   ========================================================== */
const VIEWS = { list: renderList, day: renderDay, week: renderWeek, month: renderMonth, undated: renderUndated, done: renderDone, settings: renderSettings };
const scrollMem = {};

function render() {
  const app = $('app');
  if (S.openItem && !byId(S.openItem.id)) S.openItem = null;
  const v = S.view;
  renderSidebar();
  const main = $('main');
  const sc = main.querySelector('.scroll');
  if (sc && main.dataset.v) scrollMem[main.dataset.v] = sc.scrollTop;
  main.className = `main v-${v}`;
  main.dataset.v = v;
  VIEWS[v](main);
  const sc2 = main.querySelector('.scroll');
  if (sc2 && scrollMem[v]) sc2.scrollTop = scrollMem[v];

  let rc = '', panel = '';
  const off = S.trayCollapsed;
  if (S.openItem && v !== 'settings') rc = 'r-detail';
  else if (v === 'week') { rc = 'r-week'; panel = off ? '' : trayHtml(); }
  else if (v === 'month') { rc = 'r-month'; panel = off ? '' : monthPanelHtml(); }
  else if (v === 'undated') { rc = 'r-undated'; panel = undatedPanelHtml(); }
  else if (v === 'done') { rc = 'r-done'; panel = donePanelHtml(); }
  else if (v === 'list') { panel = listPanelHtml(); rc = panel ? 'r-list' : ''; }
  app.className = ['app', railOn() ? 'sb-rail' : '', rc, (v === 'week' || v === 'month') && off && rc !== 'r-detail' ? 'tray-off' : ''].filter(Boolean).join(' ');
  if (rc === 'r-detail') renderDetail();
  else {
    flushDetail();
    NOTES = null;
    const side = $('detail');
    side.dataset.id = '';
    side.innerHTML = panel;
  }
  const tabOf = { day: 'agenda', week: 'agenda', month: 'agenda', done: 'more', settings: 'more' };
  $$('#tabbar [data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === (tabOf[S.view] || S.view)));
}

function go(view, opts = {}) {
  if (opts.day) S.day = opts.day;
  if (view === 'week' && opts.day) S.week = ymd(weekStart(parse(opts.day)));
  if (view === 'month' && opts.day) { const d = parse(opts.day); S.month = ymd(new Date(d.getFullYear(), d.getMonth(), 1)); }
  if (view !== S.view) { S.picked.clear(); if (view === 'settings') S.openItem = null; }
  S.view = view;
  store('view', view);
  render();
  const sc = $('main').querySelector('.scroll');
  if (sc && !opts.keepScroll) sc.scrollTop = 0;
}

function navigate(n) {
  const t = todayStr();
  if (n === 'today') {
    S.day = t; S.week = ymd(weekStart(new Date())); S.threeFrom = t;
    S.month = ymd(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  }
  if (n === 'day-prev' || n === 'day-next') S.day = shift(S.day, n === 'day-next' ? 1 : -1);
  if (n === 'week-prev' || n === 'week-next') S.week = shift(S.week, n === 'week-next' ? 7 : -7);
  if (n === 'three-prev' || n === 'three-next') S.threeFrom = shift(S.threeFrom || t, n === 'three-next' ? 3 : -3);
  if (n === 'month-prev' || n === 'month-next') {
    const d = parse(S.month);
    S.month = ymd(new Date(d.getFullYear(), d.getMonth() + (n === 'month-next' ? 1 : -1), 1));
    const nd = parse(S.month);
    S.day = nd.getFullYear() === new Date().getFullYear() && nd.getMonth() === new Date().getMonth() ? t : S.month;
  }
  if (n === 'mday-prev' || n === 'mday-next') {
    S.day = shift(S.day, n === 'mday-next' ? 1 : -1);
    const d = parse(S.day);
    S.month = ymd(new Date(d.getFullYear(), d.getMonth(), 1));
  }
  render();
}

/* ---------- toast ---------- */
let toastTimer;
function toast(msg, action, opts = {}) {
  const t = $('toast');
  t.classList.remove('big');
  t.innerHTML = `<span class="l">${opts.err ? '' : `<span class="ok">${CHECK}</span>`}<span>${esc(msg)}</span>${opts.em ? `<em>${esc(opts.em)}</em>` : ''}</span>${action ? `<button>${action.label}${action.kbd ? `<kbd>${action.kbd}</kbd>` : action.label === 'Desfazer' ? '<kbd>⌘Z</kbd>' : ''}</button>` : ''}`;
  t.classList.add('show');
  toast.undo = action && action.label === 'Desfazer' ? action.fn : null;
  toast.action = action || null;
  if (action) t.querySelector('button').onclick = () => { hideToast(); action.fn(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 5500 : 2600);
}
function bigToast(title, sub, small) {
  const t = $('toast');
  t.classList.add('big', 'show');
  t.innerHTML = `<b>${esc(title)}</b><span>${esc(sub)}</span>${small ? `<small>${esc(small)}</small>` : ''}`;
  toast.undo = null; toast.action = null;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 3600);
}
function hideToast() { $('toast').classList.remove('show'); toast.undo = null; toast.action = null; }
const fail = e => toast(e.message || 'Algo deu errado', null, { err: true });

/* ==========================================================
   CONCLUIR — folhas e a preguiça andando no galho
   ========================================================== */
let lastBurst = 0;
function leafBurst(x, y, colors) {
  if (reduceMotion()) return;
  const layer = $('leaf-layer');
  const N = 6;
  for (let i = 0; i < N; i++) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    el.setAttribute('viewBox', '0 0 10 12');
    el.setAttribute('class', 'leaf');
    el.innerHTML = '<path d="M5 0C9 3 9 9 5 12C1 9 1 3 5 0Z"/>';
    el.style.fill = colors[i % colors.length];
    el.style.left = x + 'px'; el.style.top = y + 'px';
    layer.appendChild(el);
    const ang = (-160 + i * (140 / (N - 1)) + (Math.random() * 16 - 8)) * Math.PI / 180;
    const dist = 22 + Math.random() * 14;
    const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist;
    const rot = (Math.random() > .5 ? 1 : -1) * (60 + Math.random() * 60);
    el.animate([
      { transform: 'translate(-50%,-50%) scale(.4) rotate(0deg)', opacity: 0 },
      { transform: `translate(calc(-50% + ${dx * .7}px), calc(-50% + ${dy * .7}px)) scale(1) rotate(${rot * .4}deg)`, opacity: 1, offset: .25 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${rot}deg)`, opacity: 1, offset: .55 },
      { transform: `translate(calc(-50% + ${dx * 1.2}px), calc(-50% + ${dy + 26}px)) rotate(${rot * 1.8}deg)`, opacity: 0 },
    ], { duration: 560, easing: 'cubic-bezier(.23,1,.32,1)' }).onfinish = () => el.remove();
  }
}
function leafRain() {
  if (reduceMotion()) return;
  const layer = $('leaf-layer');
  const colors = Object.values(CATS).map(c => c.c).concat(['#7DB894', '#F0A574']);
  const main = $('main').getBoundingClientRect();
  for (let i = 0; i < 16; i++) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    el.setAttribute('viewBox', '0 0 10 12');
    el.setAttribute('class', 'leaf lg');
    el.innerHTML = '<path d="M5 0C9 3 9 9 5 12C1 9 1 3 5 0Z"/>';
    el.style.fill = colors[i % colors.length];
    el.style.left = (main.left + Math.random() * main.width) + 'px';
    el.style.top = (main.top - 20) + 'px';
    layer.appendChild(el);
    const drift = (Math.random() * 80 - 40);
    const rot = (Math.random() > .5 ? 1 : -1) * (160 + Math.random() * 120);
    el.animate([
      { transform: 'translate(0,0) rotate(0)', opacity: 0 },
      { opacity: 1, offset: .1 },
      { transform: `translate(${drift * .5}px, ${main.height * .5}px) rotate(${rot * .5}deg)`, opacity: 1, offset: .6 },
      { transform: `translate(${drift}px, ${main.height * .9}px) rotate(${rot}deg)`, opacity: 0 },
    ], { duration: 2000 + Math.random() * 600, delay: i * 70, easing: 'cubic-bezier(.33,0,.67,1)' }).onfinish = () => el.remove();
  }
}
function updateGalho() {
  const old = $('sloth');
  const oldLeft = old ? old.style.left : null;
  renderSidebar();
  const sl = $('sloth');
  if (!sl || !oldLeft || oldLeft === sl.style.left || reduceMotion()) return;
  const to = sl.style.left;
  sl.animate([{ left: oldLeft, transform: 'rotate(-10.7deg)' }, { left: to, transform: 'rotate(-18deg)', offset: .6 }, { left: to, transform: 'rotate(-6deg)', offset: .82 }, { left: to, transform: 'rotate(-10.7deg)' }],
    { duration: 620, easing: 'cubic-bezier(.34,1.3,.64,1)' });
}
function maybeCloseDay() {
  const t = todayStr();
  const st = dayStats(t);
  if (st.total < 3 || st.done !== st.total || store('closed') === t) return;
  store('closed', t);
  setTimeout(() => { leafRain(); bigToast('Dia fechado', 'A preguiça foi dormir.', `${plural(st.total, 'tarefa', 'tarefas')} hoje`); }, 350);
}

/* marca/desmarca. inc soma uma vez (N× por dia) */
async function setDone(it, ds, done, inc) {
  const date = ds || todayStr();
  if (done) {
    const body = { date, done: true, inc: !!inc };
    const r = it.id < 0 || !navigator.onLine
      ? (queueReq(`/items/${it.id}/done`, { method: 'PUT', json: body }), { count: countOn(it, date) + 1, done_at: hhmm(new Date()) })
      : await offlineSafe(() => api(`/items/${it.id}/done`, { method: 'PUT', json: body }), () => (queueReq(`/items/${it.id}/done`, { method: 'PUT', json: body }), { count: countOn(it, date) + 1, done_at: hhmm(new Date()) }));
    it.counts = { ...(it.counts || {}), [date]: r.count };
    it.done_at = { ...(it.done_at || {}), [date]: r.done_at };
    if (!perDay(it) || r.count >= perDay(it)) it.completions = [...new Set([...(it.completions || []), date])];
  } else {
    const dates = isRepeating(it) ? [date] : ((it.completions || []).length ? it.completions : [date]);
    for (const d of dates) {
      const o = { method: 'PUT', json: { date: d, done: false } };
      if (it.id < 0 || !navigator.onLine) queueReq(`/items/${it.id}/done`, o);
      else await offlineSafe(() => api(`/items/${it.id}/done`, o), () => queueReq(`/items/${it.id}/done`, o));
    }
    it.completions = isRepeating(it) ? (it.completions || []).filter(c => c !== date) : [];
    if (it.counts) { it.counts = { ...it.counts }; for (const d of dates) delete it.counts[d]; }
  }
}
async function incOnce(it, ds, el) {
  const before = countOn(it, ds);
  try { await setDone(it, ds, true, true); } catch (e) { return fail(e); }
  const r = el && el.getBoundingClientRect();
  if (r) leafBurst(r.left + r.width / 2, r.top + r.height / 2, [catOf(it).c, '#2F8A57', '#7DB894']);
  const n = countOn(it, ds), pd = perDay(it);
  toast(n >= pd ? `${it.title} · meta do dia` : `${it.title} · ${n} de ${pd}`, {
    label: 'Desfazer', fn: async () => {
      await setDone(it, ds, false);
      for (let i = 0; i < before; i++) await setDone(it, ds, true, true);
      updateGalho(); render();
    },
  });
  updateGalho(); render();
  if (n >= pd) maybeCloseDay();
}
async function toggleCheck(btn) {
  const row = btn.closest('[data-id]');
  const it = byId(Number(row.dataset.id));
  if (!it) return;
  const ds = row.dataset.ds || todayStr();
  if (isRepeating(it) && ds > todayStr() && !isDone(it, ds)) return toast(`É para ${dayWord(ds)}`);
  if (perDay(it) && !isDone(it, ds)) return incOnce(it, ds, btn);
  if (isDone(it, ds)) {
    try { await setDone(it, ds, false); } catch (e) { return fail(e); }
    updateGalho(); render();
    return;
  }
  btn.classList.add('done');
  row.classList.add('done');
  const r = btn.getBoundingClientRect();
  const now = Date.now();
  if (now - lastBurst > 900) leafBurst(r.left + r.width / 2, r.top + r.height / 2, [catOf(it).c, '#2F8A57', catOf(it).c, '#7DB894', '#2F8A57', '#F0A574']);
  lastBurst = now;
  try { await setDone(it, ds, true); }
  catch (e) { btn.classList.remove('done'); row.classList.remove('done'); return fail(e); }
  setTimeout(updateGalho, 200);
  toast(ds < todayStr() ? `${it.title} · feita ${dayShort(ds)}` : `${it.title} concluída`, { label: 'Desfazer', fn: async () => { await setDone(it, ds, false); updateGalho(); render(); } });
  setTimeout(() => {
    if (!row.isConnected || reduceMotion() || !row.classList.contains('row')) { render(); maybeCloseDay(); return; }
    const h = row.offsetHeight;
    row.animate([{ height: h + 'px', opacity: 1 }, { height: '0px', opacity: 0, paddingTop: 0, paddingBottom: 0 }], { duration: 220, easing: 'cubic-bezier(.23,1,.32,1)' })
      .onfinish = () => { render(); maybeCloseDay(); };
  }, 850);
}
async function doneFromDetail(it, ds, el) {
  const d = ds || todayStr();
  if (perDay(it) && !isDone(it, d)) return incOnce(it, d, el);
  const was = isDone(it, d);
  try { await setDone(it, d, !was); } catch (e) { return fail(e); }
  if (!was) {
    const r = el && el.getBoundingClientRect();
    if (r) leafBurst(r.left + 20, r.top + r.height / 2, [catOf(it).c, '#2F8A57', '#7DB894']);
    toast(d > todayStr() ? `${it.title} · adiantada` : `${it.title} concluída`, { label: 'Desfazer', fn: async () => { await setDone(it, d, false); updateGalho(); render(); } });
  }
  updateGalho(); render();
  if (!was) maybeCloseDay();
}

/* ==========================================================
   MUDAR / EDITAR
   ========================================================== */
async function patchItem(id, body, msg) {
  const before = byId(id);
  const snap = before && { start_date: before.start_date || '', end_date: before.end_date || '', time: before.time || '', end_time: before.end_time || '', repeat: before.repeat || 'none', kind: before.kind, horizon: before.horizon || null, category: before.category || '', priority: before.priority, duration: before.duration || '', target: before.target || null, nag: !!before.nag, rep_end: before.rep_end || '' };
  try {
    const { item } = await api(`/items/${id}`, { method: 'PATCH', json: body });
    putLocal(item);
    render();
    if (msg) toast(msg, snap ? { label: 'Desfazer', fn: async () => { const r = await api(`/items/${id}`, { method: 'PATCH', json: snap }); putLocal(r.item); render(); } } : null);
    return item;
  } catch (e) { fail(e); }
}
const dayWord = ds => ds === todayStr() ? 'hoje' : ds === shift(todayStr(), 1) ? 'amanhã' : dayShort(ds);
function moveTo(id, ds) {
  const it = byId(id);
  const body = { start_date: ds || '' };
  if (it && isUndated(it) && ds) body.end_date = ds;
  return patchItem(id, body, ds ? `Movida para ${dayWord(ds)}` : 'Movida para Sem data').then(item => {
    if (item && S.openItem && S.openItem.id === id) { S.openItem.ds = ds || ''; render(); }
    return item;
  });
}
function nextDow(dow, from = todayStr()) { const d = parse(from); return shift(from, ((dow - d.getDay()) + 7) % 7); }
function nextWeekend() { const t = todayStr(); const d = parse(t).getDay(); return d === 6 || d === 0 ? t : nextDow(6); }
function nextMonday() { return nextDow(1, shift(todayStr(), 1)); }
function monthEnd(off = 0) { const d = new Date(); return ymd(new Date(d.getFullYear(), d.getMonth() + 1 + off, 0)); }

/* ---------- popover ---------- */
function openPop(anchor, html, onPick, opts = {}) {
  closePop(true);
  const layer = $('pop-layer');
  layer.innerHTML = `<div class="pop-scrim"></div><div class="pop${opts.cls ? ' ' + opts.cls : ''}">${html}</div>`;
  const pop = layer.querySelector('.pop');
  const r = anchor && anchor.isConnected ? anchor.getBoundingClientRect() : { left: innerWidth / 2 - 150, right: innerWidth / 2 + 150, top: innerHeight / 3, bottom: innerHeight / 3 };
  const w = pop.offsetWidth, h = pop.offsetHeight;
  let left = opts.alignRight ? r.right - w : r.left;
  left = Math.max(8, Math.min(left, innerWidth - w - 8));
  let top = r.bottom + 6;
  if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 6);
  pop.style.left = left + 'px'; pop.style.top = top + 'px';
  /* movimento: cresce a partir do canto do gatilho; pelo teclado abre na hora; troca de passo é crossfade */
  pop.style.transformOrigin = `${opts.alignRight ? 'right' : 'left'} ${top < r.top ? 'bottom' : 'top'}`;
  if (opts.step) pop.classList.add('step');
  else if (lastInputKb) pop.classList.add('kb');
  else { pop.classList.add('pre'); requestAnimationFrame(() => requestAnimationFrame(() => pop.classList.remove('pre'))); }
  layer.querySelector('.pop-scrim').onclick = closePop;
  pop.addEventListener('click', e => {
    const b = e.target.closest('[data-pick]');
    if (b) { e.stopPropagation(); onPick(b.dataset.pick, b); }
  });
  const di = pop.querySelector('input[type=date]');
  if (di) di.addEventListener('change', () => di.value && onPick('date:' + di.value));
  pop._keys = e => {
    const items = $$('[data-pick]', pop);
    const k = e.key.toLowerCase();
    const hit = items.find(b => b.dataset.key === k);
    if (hit) { e.preventDefault(); onPick(hit.dataset.pick, hit); return true; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const i = items.indexOf(document.activeElement);
      const n = items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length] || items[0];
      n.focus(); return true;
    }
    return false;
  };
  const first = pop.querySelector('[data-pick]');
  if (first && opts.focus !== false) first.focus({ preventScroll: true });
  return pop;
}
let lastInputKb = false;
addEventListener('keydown', () => { lastInputKb = true; }, true);
addEventListener('pointerdown', () => { lastInputKb = false; }, true);
/* fecha em 120 ms só com opacidade (uma cópia some enquanto o resto segue) */
function closePop(silent) {
  const layer = $('pop-layer');
  const pop = layer.querySelector('.pop');
  if (pop && !silent && !lastInputKb && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const ghost = pop.cloneNode(true);
    ghost.classList.remove('pre', 'step', 'kb');
    ghost.style.pointerEvents = 'none';
    ghost.style.zIndex = getComputedStyle(layer).zIndex;
    document.body.appendChild(ghost);
    requestAnimationFrame(() => ghost.classList.add('out'));
    setTimeout(() => ghost.remove(), 160);
  }
  layer.innerHTML = '';
}
const popOpen = () => !!$('pop-layer').querySelector('.pop, .pal');

const loadBars = ds => {
  const n = loadOf(ds);
  return `<span class="load${n <= 1 ? ' light' : ''}">${[...Array(5)].map((_, i) => `<i style="height:${4 + i * 2.5}px;${i < Math.min(5, n) ? 'background:var(--ink-2)' : ''}"></i>`).join('')}</span>`;
};
const optRow = (pick, label, sub, key, extra = '', on = false) => `<button class="opt${on ? ' on' : ''}" data-pick="${pick}"${key ? ` data-key="${key.toLowerCase()}"` : ''}><span class="w"><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</span>${extra}${key ? `<kbd>${key}</kbd>` : ''}</button>`;
function dayMenuHtml(title = 'Mudar para', withNone = true, cur) {
  const t = todayStr(), tm = shift(t, 1), we = nextWeekend(), nw = nextMonday();
  return `<div class="h"><span>${title}</span><span>carga</span></div>
    ${optRow(t, 'Hoje', dayShort(t), 'H', loadBars(t), cur === t)}
    ${optRow(tm, 'Amanhã', cap(DOW_LONG[parse(tm).getDay()]), 'T', loadBars(tm), cur === tm)}
    ${optRow(we, 'Fim de semana', `${dayShort(we)} · ${loadWord(we)}`, 'W', loadBars(we), cur === we)}
    ${optRow(nw, 'Próxima semana', `${dayShort(nw)} · ${loadWord(nw)}`, 'N', loadBars(nw), cur === nw)}
    ${withNone ? optRow('none', 'Sem data', 'fica esperando, sem atrasar', 'D', '', cur === '') : ''}
    <hr>${calRow()}`;
}
/* "Escolher dia…" abre o calendário no mesmo popover (Cape · Componentes) */
const calRow = () => `<button class="opt go-cal" data-pick="cal" data-key="e"><span class="w"><span>Escolher dia…</span></span><span class="chev">›</span><kbd>E</kbd></button>`;
function openDayPop(anchor, title, withNone, cur, apply, popOpts = {}) {
  const pop = openPop(anchor, dayMenuHtml(title, withNone, cur), v => {
    if (v === 'cal') return openCalStep(pop, { title, mode: 'day', cur, btn: title === 'Dar um dia' ? 'Dar' : 'Mudar', onDone: ds => { closePop(); apply(ds); }, onBack: () => openDayPop(anchor, title, withNone, cur, apply, popOpts) });
    closePop(); apply(pickDay(v));
  }, popOpts);
  return pop;
}
const pickDay = v => v === 'none' ? '' : v.startsWith('date:') ? v.slice(5) : v;
function catMenuHtml(cur, withAll) {
  return `<div class="h"><span>${withAll ? 'Filtrar por categoria' : 'Categoria'}</span></div>
    ${withAll ? optRow('all', 'Todas', '', '0', '', !cur) : ''}
    ${catList().map((k, i) => `<button class="opt${cur === k ? ' on' : ''}" data-pick="${k}" data-key="${i + 1}">${catIcon(k, 24)}<span class="w"><span>${esc(CATS[k].n)}</span></span><kbd>${i + 1}</kbd></button>`).join('')}
    ${withAll ? '' : `<button class="opt${!cur ? ' on' : ''}" data-pick="none" data-key="0">${catIcon(null, 24)}<span class="w"><span>Nenhuma</span></span><kbd>0</kbd></button>`}`;
}
function openMoveMenu(anchor, it, ds) {
  openDayPop(anchor, 'Mudar para', true, isUndated(it) ? '' : ds, d => moveTo(it.id, d), { alignRight: true });
}
function openRowMenu(anchor, it, ds) {
  const html = `${optRow('open', 'Abrir', '', '↵')}
    ${optRow('prio', it.priority === 2 ? 'Tirar de principal' : 'Marcar como principal', '', 'P')}
    ${isUndated(it) ? optRow('today', 'Para hoje', '', 'H') : optRow('tomorrow', 'Para amanhã', '', 'T') + optRow('undate', 'Sem data', '', 'D')}
    <hr><button class="opt danger" data-pick="del" data-key="e">${ic('trash', 's14')}<span class="w"><span>Excluir</span></span><kbd>E</kbd></button>`;
  openPop(anchor, html, v => {
    closePop();
    if (v === 'open') openItem(it.id, ds);
    if (v === 'prio') patchItem(it.id, { priority: it.priority === 2 ? 1 : 2 });
    if (v === 'today') moveTo(it.id, todayStr());
    if (v === 'tomorrow') moveTo(it.id, shift(todayStr(), 1));
    if (v === 'undate') moveTo(it.id, '');
    if (v === 'del') deleteItem(it);
  }, { alignRight: true });
}
function openOrderMenu(anchor) {
  const o = S.order;
  openPop(anchor, `<div class="h"><span>Ordem</span></div>${optRow('mine', 'Minha', 'principais primeiro, depois horário', '1', '', o === 'mine')}${optRow('time', 'Horário', 'do mais cedo ao mais tarde', '2', '', o === 'time')}${optRow('cat', 'Categoria', 'agrupa pela ordem das categorias', '3', '', o === 'cat')}`,
    v => { closePop(); S.order = v; store('order', v); render(); }, { alignRight: true });
}
function openCatFilter(anchor) {
  openPop(anchor, catMenuHtml(S.cat, true), v => { closePop(); S.cat = v === 'all' ? null : v; render(); }, { alignRight: true });
}
function openTimePop(anchor, it, dueOnly) {
  const isTask = it.kind !== 'event';
  const pop = openPop(anchor, `<div class="h"><span>${dueOnly ? 'Prazo com hora' : 'Horário'}</span></div>
    <div class="tpair"><label>${dueOnly ? 'Até' : 'Começa'}<input type="time" id="tp-s" value="${(dueOnly ? hasTimeDue(it) : it.time && (!isTask || it.end_time)) ? it.time : ''}"></label>${dueOnly ? '' : `<label>Termina<input type="time" id="tp-e" value="${it.end_time || ''}"></label>`}</div>
    <div class="pfoot"><button class="ghost" data-pick="clear">Sem horário</button><button class="btn dark" data-pick="ok">Salvar</button></div>`, v => {
    const s = $('tp-s').value, e = $('tp-e') ? $('tp-e').value : '';
    closePop();
    if (v === 'clear') return patchItem(it.id, { time: '', end_time: '' });
    const body = { time: s, end_time: dueOnly ? '' : s && isTask ? (e && e > s ? e : blockEnd(s, it.duration)) : e };
    if (isUndated(it) && s) { body.start_date = todayStr(); body.end_date = todayStr(); }
    patchItem(it.id, body);
  }, { focus: false });
  setTimeout(() => $('tp-s') && $('tp-s').focus(), 30);
  pop.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pop.querySelector('[data-pick="ok"]').click(); } });
}
const DUR_OPTS = [[5, '5 min'], [10, '10 min'], [15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1h'], [90, '1h30'], [120, '2h'], [180, '3h']];
function openDurPop(anchor, cur, onPick) {
  openPop(anchor, `<div class="h"><span>Duração</span><span>estimativa</span></div><div class="gridp">${DUR_OPTS.map(([v, l]) => `<button class="${cur === v ? 'on' : ''}" data-pick="${v}">${l}</button>`).join('')}</div><hr>${optRow('0', 'Sem tempo', 'estica no que sobrar do dia', '0', '', !cur)}`,
    v => { closePop(); onPick(Number(v)); });
}
/* prazo relativo ao Dia da tarefa, igual à criação: cada clique soma, Mesmo dia zera */
const DUE_KEYS = [[null, 'Mesmo dia', '0'], [9, '+1 dia', '1'], [6, '+2 dias', '2'], [3, '+1 semana', '3'], [2, '+2 semanas', '4'], [1, '+1 mês', '5']];
const relDueLabel = (base, end) => { const n = diffDays(base, end); return n === 0 ? 'Mesmo dia' : n % 7 === 0 && n <= 28 ? `+${n / 7} semana${n === 7 ? '' : 's'}` : `+${n} dia${n === 1 ? '' : 's'}`; };
function openDuePop(anchor, it) {
  const t = todayStr();
  const base = it.start_date || t;
  const cur = hasDateDue(it) ? it.end_date : null;
  const canHour = it.kind !== 'event';
  /* Cape 6.5d: a hora é detalhe do Mesmo dia; com +N dias o prazo é só data */
  let steps = hasTimeDue(it) ? [] : null, tm = hasTimeDue(it) ? it.time : '';
  const same = () => !!steps && !steps.length;
  const tmv = () => canHour ? normTime(tm) : '';
  const val = () => same() ? `${dayName(base)}${tmv() ? ` · até ${tmv()}` : ''}` : steps ? `${stepsLabel(steps)} · ${dayShort(stepsDate(base, steps))}` : cur ? `${relDueLabel(base, cur)} · ${dayShort(cur)}` : 'Sem prazo';
  const grid = () => DUE_KEYS.map(([k, l, key]) => {
    const n = k == null ? 0 : (steps || []).filter(x => x === k).length;
    const on = k == null ? same() : n > 0;
    return `<button class="${on ? 'on' : ''}" data-pick="${k == null ? 'same' : 'step:' + k}" data-key="${key}">${l}${n > 1 ? `<b class="x">×${n}</b>` : ''}</button>`;
  }).join('');
  const save = d => {
    closePop();
    let start = it.start_date || t;
    if (start > d) start = d < t ? d : t;
    const body = { start_date: start, end_date: d, kind: 'task' };
    const hour = same() && tmv();
    if (hour) { body.time = hour; body.end_time = ''; }
    else if (hasTimeDue(it)) body.time = '';
    const stopRep = isRepeating(it) && !hour;
    if (stopRep) body.repeat = 'none';
    patchItem(it.id, body, `Prazo: ${dayWord(d)}${hour ? ` até ${hour}` : ''}${stopRep ? ' · não repete mais' : ''}`);
  };
  const pop = openPop(anchor, `<div class="h"><span>Prazo</span><span class="dv">${val()}</span></div>
    <div class="gridp due">${grid()}</div><div class="due-ate"></div><hr>
    ${calRow()}
    ${optRow('none', 'Sem prazo', 'passa adiante sem cobrança', 'S', '', !hasDue(it))}
    ${hasDue(it) ? `<hr>${optRow('nag', it.nag ? 'Parar de insistir' : 'Insistir até concluir', 'aviso a cada 30 min', 'I', '', !!it.nag)}` : ''}
    <div class="pfoot"><span></span><button class="btn dark" data-pick="ok" disabled>Salvar</button></div>`, v => {
    if (v === 'cal') return openCalStep(pop, { title: 'Prazo', mode: 'due', base, cur, btn: 'Salvar', onDone: ds => { steps = null; save(ds); }, onBack: () => openDuePop(anchor, it) });
    if (v === 'same') { const was = same(); steps = []; paint(); if (!was) focusHour(); return; }
    if (v.startsWith('step:')) { steps = [...(steps || []), Number(v.slice(5))]; return paint(); }
    if (v === 'ok') return steps && save(stepsDate(base, steps));
    closePop();
    if (v === 'nag') return patchItem(it.id, { nag: !it.nag }, it.nag ? 'Não vai mais insistir' : 'Vai insistir a cada 30 min');
    if (v === 'none') return patchItem(it.id, { end_date: it.start_date || '', time: hasTimeDue(it) ? '' : it.time || '' });
    save(pickDay(v));
  });
  function focusHour() { const i = pop.querySelector('#due-until'); if (i) setTimeout(() => i.focus(), 20); }
  function paint() {
    pop.querySelector('.dv').textContent = val();
    pop.querySelector('.gridp.due').innerHTML = grid();
    pop.querySelector('[data-pick="ok"]').disabled = !steps;
    const box = pop.querySelector('.due-ate');
    if (canHour && same() && !box.firstChild) {
      box.innerHTML = `<div class="ate"><b>Até</b><input id="due-until" type="text" inputmode="numeric" maxlength="5" placeholder="--:--" autocomplete="off" value="${tm}"><span class="cl"><kbd>⌫</kbd>o dia todo</span></div>`;
      const inp = box.querySelector('input');
      inp.addEventListener('input', () => { if (/^\d{4}$/.test(inp.value)) inp.value = normTime(inp.value) || inp.value; tm = inp.value; pop.querySelector('.dv').textContent = val(); });
      inp.addEventListener('blur', () => { const n = normTime(inp.value); inp.value = n; tm = n; pop.querySelector('.dv').textContent = val(); });
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); tm = inp.value; save(base); }
        else if (e.key === 'Backspace' && !inp.value) { e.preventDefault(); inp.blur(); pop.querySelector('[data-pick="same"]').focus(); }
      });
    } else if (!same()) box.innerHTML = '';
  }
  if (same()) paint();
  const keys = pop._keys;
  pop._keys = e => {
    if (e.key === 'Backspace' && steps) { e.preventDefault(); steps = steps.length ? steps.slice(0, -1) : null; paint(); return true; }
    if (e.key === 'Enter' && steps) { e.preventDefault(); save(stepsDate(base, steps)); return true; }
    return keys(e);
  };
}
function repeatMenuHtml(cur, target, day, endInfo) {
  const d = day ? parse(day) : new Date();
  const days = Recurrence.daysOf(cur);
  const rows = [['none', 'Não repete'], ['daily', 'Todo dia'], ['xday', 'N× por dia'], ['weekdays', 'Seg a sex'], ['weekly', `Toda ${DOW_LONG[d.getDay()]}`], ['xweek', 'N× por semana'], ['days', 'Escolher dias'], ['monthly', 'Todo mês'], ['yearly', 'Todo ano']];
  const isOn = k => k === 'xday' ? cur === 'daily' && target > 1 : k === 'daily' ? cur === 'daily' && !(target > 1) : k === 'days' ? !!days : cur === k;
  const sub = k => !isOn(k) ? (k === 'monthly' || k === 'yearly' ? 'escolher dia' : '')
    : k === 'xday' ? `${target}× por dia` : k === 'xweek' ? `${target || 1}× por semana` : k === 'days' ? daysLabel(days)
    : k === 'monthly' ? `dia ${d.getDate()}` : k === 'yearly' ? `${d.getDate()} ${MON[d.getMonth()]}` : '';
  return `<div class="h"><span>Repete</span></div>${rows.map(([k, l], i) => optRow(k, l, sub(k), String(i), '', isOn(k))).join('')}`
    + (cur !== 'none' && endInfo ? `<hr>${optRow('end', 'Termina', endInfo, 'F', `<span class="chev">${ic('right', 's14')}</span>`)}` : '');
}
function openNPop(anchor, title, from, to, cur, onPick) {
  const ns = []; for (let i = from; i <= to; i++) ns.push(i);
  openPop(anchor, `<div class="h"><span>${title}</span></div><div class="gridp">${ns.map(n => `<button class="${cur === n ? 'on' : ''}" data-pick="${n}" data-key="${n}">${n}×</button>`).join('')}</div>`, v => { closePop(); onPick(Number(v)); });
}
/* saindo de Todo mês/ano com o Dia lá na frente, as outras repetições voltam a contar de hoje */
const reanchor = it => (it.repeat === 'monthly' || it.repeat === 'yearly') && it.start_date > todayStr();
/* Todo mês: grade 1–31. O Dia da tarefa vira a próxima vez que cai nesse dia */
function openMonthDayPop(anchor, it) {
  const t = todayStr();
  const cur = it.repeat === 'monthly' && it.start_date ? parse(it.start_date).getDate() : 0;
  const ns = []; for (let i = 1; i <= 31; i++) ns.push(i);
  openPop(anchor, `<div class="h"><span>Todo mês</span><span>dia</span></div><div class="gridp mday">${ns.map(n => `<button class="${cur === n ? 'on' : ''}" data-pick="${n}">${n}</button>`).join('')}</div>`, v => {
    closePop();
    const from = it.start_date && it.start_date > t && !isRepeating(it) ? it.start_date : t;
    const ds = nextMonthDay(Number(v), from);
    patchItem(it.id, { start_date: ds, end_date: ds, repeat: 'monthly', target: null }, `Todo dia ${v} · começa ${dayWord(ds)}`);
  });
}
/* Escolher dias da semana (vale também para um dia só: "toda segunda") */
function openWeekDaysPop(anchor, it) {
  const sel = new Set(Recurrence.daysOf(it.repeat) || (it.repeat === 'weekly' && it.start_date ? [parse(it.start_date).getDay()] : []));
  const order = [1, 2, 3, 4, 5, 6, 0];
  const pop = openPop(anchor, `<div class="h"><span>Escolher dias</span><span class="dv"></span></div><div class="gridp wdays">${order.map(w => `<button class="${sel.has(w) ? 'on' : ''}" data-pick="d:${w}">${cap(DOW[w])}</button>`).join('')}</div>
    <div class="pfoot"><span></span><button class="btn dark" data-pick="ok">Salvar</button></div>`, (v, b) => {
    if (v.startsWith('d:')) {
      const w = Number(v.slice(2));
      sel.has(w) ? sel.delete(w) : sel.add(w);
      b.classList.toggle('on', sel.has(w));
      return paint();
    }
    closePop();
    const base = isUndated(it) || reanchor(it) ? { start_date: todayStr(), end_date: todayStr() } : {};
    const fix = hasDateDue(it) ? { end_date: it.start_date } : {};
    const rep = !sel.size ? 'none' : sel.size === 7 ? 'daily' : `days:${[...sel].sort().join(',')}`;
    patchItem(it.id, { ...(rep === 'none' ? {} : { ...base, ...fix }), repeat: rep, target: null });
  });
  const paint = () => { pop.querySelector('.dv').textContent = sel.size ? daysLabel([...sel]) : ''; };
  paint();
}
function openRepeatPop(anchor, it, opts = {}) {
  const pop = openPop(anchor, repeatMenuHtml(it.repeat || 'none', it.target, it.start_date, isRepeating(it) ? endLabel(it).toLowerCase() : ''), v => {
    if (v === 'end') return openEndPop(anchor, it, { step: true });
    if (v === 'yearly') {
      const t = todayStr();
      return openCalStep(pop, { title: 'Todo ano', mode: 'day', cur: it.repeat === 'yearly' && it.start_date >= t ? it.start_date : null, btn: 'Repetir',
        onDone: ds => { closePop(); patchItem(it.id, { start_date: ds, end_date: ds, repeat: 'yearly', target: null }, `Todo ano · ${dayWord(ds)}`); },
        onBack: () => openRepeatPop(anchor, it) });
    }
    closePop();
    if (v === 'monthly') return openMonthDayPop(anchor, it);
    if (v === 'days') return openWeekDaysPop(anchor, it);
    const base = isUndated(it) || reanchor(it) ? { start_date: todayStr(), end_date: todayStr() } : {};
    const fix = hasDateDue(it) ? { end_date: it.start_date } : {};
    if (v === 'xday') return openNPop(anchor, 'Quantas vezes por dia?', 2, 10, perDay(it), n => patchItem(it.id, { ...base, ...fix, repeat: 'daily', target: n }));
    if (v === 'xweek') return openNPop(anchor, 'Quantas vezes por semana?', 1, 6, it.target || 1, n => patchItem(it.id, { ...base, ...fix, repeat: 'xweek', target: n > 1 ? n : null }));
    patchItem(it.id, { ...(v === 'none' ? {} : base), ...(v === 'none' ? {} : fix), repeat: v, target: null });
  });
}
/* ---------- Termina (Cape · Repetição · até quando, R1–R6) ---------- */
const END_NS = [3, 4, 5, 6, 8, 10, 12, 15, 20, 24, 30];
function setRepEnd(it, end, msg) { return patchItem(it.id, { rep_end: end || '' }, msg); }
function openEndPop(anchor, it, o = {}) {
  const e = repEnd(it);
  const chev = `<span class="chev">${ic('right', 's14')}</span>`;
  const countOk = it.repeat !== 'xweek';
  const html = `<div class="h"><span>Termina</span></div>
    ${optRow('always', 'Sempre', 'não tem fim', 'S', '', !e)}
    ${countOk ? optRow('count', 'Depois de N vezes', e && e.type === 'count' ? endLabel(it) : 'sessões, aulas, tratamento', 'N', chev, !!e && e.type === 'count') : ''}
    ${optRow('date', 'Até uma data', e && e.type === 'date' ? endLabel(it).replace('Até ', '') : 'escolher dia', 'D', chev, !!e && e.type === 'date')}`;
  const pop = openPop(anchor, html, v => {
    if (v === 'always') { closePop(); return setRepEnd(it, '', 'Repete sempre'); }
    if (v === 'count') return openEndCountPop(anchor, it);
    if (v === 'date') return openEndDateStep(pop, anchor, it);
  }, { step: o.step, cls: 'endp' });
}
function openEndCountPop(anchor, it) {
  const e = repEnd(it);
  const cur = e && e.type === 'count' ? e.value : 0;
  const keys = '1234567890'.split('');
  const pop = openPop(anchor, `<div class="h"><button class="cbk" data-pick="back" aria-label="Voltar">‹</button><span>Depois de quantas vezes?</span></div>
    <div class="gridp endn">${END_NS.map((n, i) => `<button class="${cur === n ? 'on' : ''}" data-pick="${n}"${keys[i] ? ` data-key="${keys[i]}"` : ''}>${n}</button>`).join('')}<button class="other${cur && !END_NS.includes(cur) ? ' on' : ''}" data-pick="other">${cur && !END_NS.includes(cur) ? cur : 'Outro'}</button></div>
    <div class="endpv"></div>`, v => {
    if (v === 'back') return openEndPop(anchor, it, { step: true });
    if (v === 'other') return askOther();
    closePop();
    const n = Number(v);
    const { last } = endPreview(it, `count:${n}`);
    setRepEnd(it, `count:${n}`, last ? `Termina depois de ${n} vezes · ${dayShort(last)}` : `Termina depois de ${n} vezes`);
  }, { step: true, cls: 'endp' });
  const pv = pop.querySelector('.endpv');
  const show = n => {
    const x = { ...it, rep_end: `count:${n}` };
    const { last } = endPreview(it, `count:${n}`);
    const ds = last ? Recurrence.occurrencesBetween({ ...it, rep_end: null }, it.start_date, last, 2000) : [];
    const done = new Set(it.completions || []);
    pv.innerHTML = last ? `${endMeter(x, { dates: ds })}<small>${plural(ds.filter(d => done.has(d)).length, 'feita', 'feitas')} · até ${dayShort(last)}</small>` : '';
  };
  show(cur || 10);
  pop.addEventListener('pointerover', ev => { const b = ev.target.closest('[data-pick]'); if (b && /^\d+$/.test(b.dataset.pick)) show(Number(b.dataset.pick)); });
  pop.addEventListener('focusin', ev => { const b = ev.target.closest('[data-pick]'); if (b && /^\d+$/.test(b.dataset.pick)) show(Number(b.dataset.pick)); });
  function askOther() {
    const btn = pop.querySelector('.other');
    btn.outerHTML = `<input class="other inp" id="endn-in" type="text" inputmode="numeric" maxlength="3" placeholder="N" value="${cur && !END_NS.includes(cur) ? cur : ''}">`;
    const inp = pop.querySelector('#endn-in');
    inp.focus();
    inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, ''); const n = Number(inp.value); if (n >= 1) show(n); });
    inp.addEventListener('keydown', ev => {
      if (ev.key !== 'Enter') return;
      ev.preventDefault();
      const n = Number(inp.value);
      if (!(n >= 1 && n <= 999)) return;
      closePop();
      setRepEnd(it, `count:${n}`, `Termina depois de ${n} vezes`);
    });
  }
}
function openEndDateStep(pop, anchor, it) {
  const e = repEnd(it);
  openCalStep(pop, {
    title: 'Até uma data', mode: 'day', btn: 'Terminar aqui', cur: e && e.type === 'date' ? e.value : null,
    preview: ds => {
      const { last, total } = endPreview(it, `date:${ds}`);
      if (!last) return '<span class="no"><b>Nenhuma vez até esse dia</b></span>';
      return `<b>última vez ${dayShort(last)}</b><small>${plural(total, 'vez', 'vezes')} no total</small>`;
    },
    onDone: ds => { closePop(); const { last } = endPreview(it, `date:${ds}`); setRepEnd(it, `date:${ds}`, `Termina ${last ? dayShort(last) : dayShort(ds)}`); },
    onBack: () => openEndPop(anchor, it, { step: true }),
  });
}
/* encerrada: Mais N vezes a partir de hoje (o mesmo N) */
function endMore(it) {
  const e = repEnd(it);
  const n = e && e.type === 'count' ? e.value : Math.max(1, endDates(it).length);
  const before = Recurrence.countUntil(it, shift(todayStr(), -1));
  return { n, end: `count:${before + n}` };
}

function openHorizonPop(anchor, cur, onPick) {
  openPop(anchor, `<div class="h"><span>Horizonte</span></div>${optRow('week', 'Esta semana', '', '1', '', cur === 'week')}${optRow('month', 'Este mês', '', '2', '', cur === 'month')}${optRow('someday', 'Algum dia', 'ideias soltas', '3', '', cur === 'someday')}`,
    v => { closePop(); onPick(v); });
}

/* excluir com uma janela para desfazer */
function deleteItem(it) {
  const idx = S.items.indexOf(it);
  if (idx < 0) return;
  S.items.splice(idx, 1);
  if (S.openItem && S.openItem.id === it.id) S.openItem = null;
  render();
  let undone = false;
  const timer = setTimeout(() => { if (!undone) api(`/items/${it.id}`, { method: 'DELETE' }).catch(fail); }, 5600);
  toast(`${it.title} excluída`, { label: 'Desfazer', fn: () => { undone = true; clearTimeout(timer); S.items.splice(idx, 0, it); render(); } });
}

/* criar tarefa rápida (linha "Adicionar…", paleta, Repetir amanhã) */
async function quickCreate(fields) {
  const fd = new FormData();
  const f = { kind: 'task', repeat: 'none', priority: 1, nag: S.prefs.nagDefault ? 1 : 0, content: '[]', ...fields };
  if (!f.end_date) f.end_date = f.start_date || '';
  for (const [k, v] of Object.entries(f)) if (v != null) fd.append(k, v === true ? '1' : v === false ? '0' : v);
  if (!navigator.onLine) { toast('Guardado. Envia quando voltar.'); return offlineCreate(fd); }
  const { item } = await offlineSafe(() => api('/items', { method: 'POST', body: fd }), () => ({ item: offlineCreate(fd) }));
  putLocal(item);
  return item;
}

/* ==========================================================
   DETALHE
   ========================================================== */
let NOTES = null, detailSaveTimer = null;
function openItem(id, ds) {
  const it = byId(id);
  if (!it) return;
  flushDetail();
  if (!S.openItem) S.sbForceOpen = false;
  const t = todayStr();
  S.openItem = { id, ds: ds != null && ds !== '' ? ds : (isUndated(it) ? '' : (occursOn(it, t) || rolled(it) ? t : it.start_date)) };
  S.recent = [id, ...(S.recent || []).filter(x => x !== id)].slice(0, 6);
  store('recent', S.recent);
  if (S.view === 'settings') S.view = 'list';
  render();
}
function closeItem() { flushDetail(); S.openItem = null; S.sbForceOpen = false; render(); }
function flushDetail() {
  if (detailSaveTimer) { clearTimeout(detailSaveTimer); detailSaveTimer = null; saveNotes(); }
}
async function putContent(id, blocks, files = []) {
  const fd = new FormData();
  fd.append('content', JSON.stringify(blocks));
  for (const f of files) fd.append('photos', f);
  const { item } = await api(`/items/${id}`, { method: 'PUT', body: fd });
  putLocal(item);
  return item;
}
async function saveNotes() {
  if (!S.openItem || !NOTES || NOTES.id !== S.openItem.id) return;
  const id = NOTES.id;
  const it = byId(id);
  if (!it) return;
  const { blocks, files } = notesSerialize();
  try {
    const item = await putContent(id, [...blocks, ...todosOf(it)], files);
    if (files.length && NOTES && NOTES.id === id) notesTakePhotos(item);
    render();
  } catch (e) { fail(e); }
}

/* ==========================================================
   NOTAS (15 dez): várias notas por tarefa, cada uma abre e fecha.
   As fotos ficam numa faixa embaixo do texto da nota.
   No conteúdo, cada nota começa com um bloco { type:'note', text: título }.
   ========================================================== */
const nid = () => 'n' + Math.random().toString(36).slice(2, 9);
function splitNotes(content) {
  const out = [];
  let cur = null;
  for (const b of content || []) {
    if (b.type === 'todo') continue;
    if (b.type === 'note') { cur = { id: b.id || nid(), title: b.text || '', blocks: [], photos: [] }; out.push(cur); continue; }
    if (!cur) { cur = { id: nid(), title: '', blocks: [], photos: [] }; out.push(cur); }
    if (b.type === 'img') cur.photos.push({ id: b.id, src: b.src }); else cur.blocks.push(b);
  }
  return out;
}
const noteText = n => (n.ed ? n.ed.getBlocks() : n.blocks).filter(b => b.type !== 'img' && (b.text || '').trim());
function noteMeta(n) {
  const lines = noteText(n).length, ph = n.photos.length;
  return [lines ? plural(lines, 'linha', 'linhas') : '', ph ? plural(ph, 'foto', 'fotos') : ''].filter(Boolean).join(' · ') || 'vazia';
}
function noteFirst(n) { const b = noteText(n)[0]; return b ? b.text : ''; }
function notesSerialize() {
  const blocks = [], files = [];
  const list = NOTES.list.filter(n => n.title.trim() || noteText(n).length || n.photos.length);
  const bare = list.length === 1 && !list[0].title.trim();
  for (const n of list) {
    if (!bare) blocks.push({ id: n.id, type: 'note', text: n.title.trim() });
    const tx = n.ed ? n.ed.serialize().blocks.filter(b => b.type !== 'img') : n.blocks.filter(b => (b.text || '').trim());
    blocks.push(...tx);
    for (const p of n.photos) {
      if (p.file) { files.push(p.file); blocks.push({ id: p.id, type: 'img', ref: 'new:' + (files.length - 1) }); }
      else if (p.src) blocks.push({ id: p.id, type: 'img', src: p.src });
    }
  }
  return { blocks, files };
}
/* depois de subir fotos novas, troca a prévia local pelo arquivo salvo */
function notesTakePhotos(item) {
  const saved = new Map((item.content || []).filter(b => b.type === 'img').map(b => [b.id, b.src]));
  for (const n of NOTES.list) for (const p of n.photos) if (p.file && saved.has(p.id)) { URL.revokeObjectURL(p.url); delete p.file; delete p.url; p.src = saved.get(p.id); }
}
function saveNotesSoon() {
  clearTimeout(detailSaveTimer);
  detailSaveTimer = setTimeout(() => { detailSaveTimer = null; saveNotes(); }, 700);
}
function mountNotes(it) {
  const list = splitNotes(it.content);
  if (!list.length) list.push({ id: nid(), title: '', blocks: [], photos: [] });
  const keep = NOTES && NOTES.id === it.id ? NOTES.openIds : null;
  NOTES = { id: it.id, list, openIds: keep || new Set(list.length === 1 ? [list[0].id] : [list[list.length - 1].id]) };
  paintNotes();
}
function paintNotes(focusId) {
  const box = $('dt-notes');
  if (!box || !NOTES) return;
  for (const n of NOTES.list) if (n.ed && !NOTES.openIds.has(n.id)) { n.blocks = n.ed.getBlocks(); n.ed = null; }
  const many = NOTES.list.length > 1;
  box.innerHTML = `<div class="sech"><span class="l">${many ? 'Notas' : 'Nota'}${many ? `<em>${NOTES.list.length}</em>` : ''}</span><span class="nadds">${many ? '' : `<button class="nadd" data-note="photo">${ic('image', 's12')}Foto</button>`}<button class="nadd" data-note="add">${ic('plus', 's12')}Nova nota</button></span></div><div class="notes${many ? ' many' : ''}"></div>`;
  const wrap = box.querySelector('.notes');
  NOTES.list.forEach((n, i) => {
    const open = NOTES.openIds.has(n.id);
    const el = document.createElement('div');
    el.className = 'note' + (open ? ' open' : '') + (!many && !n.title ? ' bare' : '');
    el.dataset.nid = n.id;
    const label = n.title || (open ? '' : noteFirst(n)) || '';
    el.innerHTML = `<div class="nh" data-note="toggle">${ic('right', 'chev s14')}
      <input class="ntitle" value="${esc(open ? n.title : label)}" placeholder="${many ? `Nota ${i + 1}` : 'Título'}" maxlength="200" aria-label="Título da nota"${open ? '' : ' readonly tabindex="-1"'}>
      <span class="nmeta">${noteMeta(n)}</span>
      <span class="nact"><button class="ib2" data-note="copy" title="Copiar a nota" aria-label="Copiar a nota">${ic('copy', 's14')}</button>${many || noteText(n).length || n.photos.length ? `<button class="ib2" data-note="del" title="Apagar a nota" aria-label="Apagar a nota">${ic('trash', 's14')}</button>` : ''}</span></div>
      ${open ? `<div class="nbody"><div class="ed"></div><div class="nphotos"></div><input type="file" accept="image/*" multiple class="hidden"></div>` : ''}`;
    wrap.appendChild(el);
    if (!open) return;
    const ed = createEditor({ onImages: files => files ? addPhotos(n, files) : el.querySelector('input[type=file]').click() });
    ed.init(el.querySelector('.ed'), el.querySelector('input[type=file]'), () => { paintNoteMeta(n); saveNotesSoon(); });
    ed.load(n.ed ? n.ed.getBlocks() : n.blocks);
    n.ed = ed;
    const fi = el.querySelector('input[type=file]');
    fi.addEventListener('change', () => { const f = [...fi.files].filter(x => /^image\//.test(x.type)); fi.value = ''; addPhotos(n, f); });
    const ti = el.querySelector('.ntitle');
    ti.addEventListener('input', () => { n.title = ti.value; saveNotesSoon(); });
    ti.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const t = n.ed && n.ed.getBlocks(); n.ed && el.querySelector('.ed-text') && el.querySelector('.ed-text').focus(); } });
    const body = el.querySelector('.nbody');
    body.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); body.classList.add('drop'); } });
    body.addEventListener('dragleave', () => body.classList.remove('drop'));
    body.addEventListener('drop', e => { const f = [...e.dataTransfer.files].filter(x => /^image\//.test(x.type)); if (!f.length) return; e.preventDefault(); body.classList.remove('drop'); addPhotos(n, f); });
    paintPhotos(n);
    if (focusId === n.id) setTimeout(() => ti.focus(), 20);
  });
}
function paintNoteMeta(n) { const m = document.querySelector(`.note[data-nid="${n.id}"] .nmeta`); if (m) m.textContent = noteMeta(n); }
function paintPhotos(n) {
  const box = document.querySelector(`.note[data-nid="${n.id}"] .nphotos`);
  if (!box) return;
  box.innerHTML = n.photos.map((p, i) => `<span class="nph" data-i="${i}"><img src="${esc(p.url || p.src)}" alt="" data-note="zoom"><button class="nphx" data-note="rmphoto" title="Tirar a foto" aria-label="Tirar a foto">${ic('x', 's12')}</button></span>`).join('')
    + `<button class="nph add" data-note="photo">${ic('image', 's14')}<span>Foto</span></button>`;
}
function addPhotos(n, files) {
  if (!files || !files.length) return;
  for (const f of files) n.photos.push({ id: 'b' + Math.random().toString(36).slice(2, 9), file: f, url: URL.createObjectURL(f) });
  paintPhotos(n); paintNoteMeta(n);
  clearTimeout(detailSaveTimer); detailSaveTimer = null; saveNotes();
}
function noteAction(act, el) {
  if (!NOTES) return;
  if (act === 'add') {
    for (const n of NOTES.list) if (n.ed) n.blocks = n.ed.getBlocks();
    const n = { id: nid(), title: '', blocks: [], photos: [] };
    NOTES.list.push(n);
    NOTES.openIds = new Set([n.id]);
    paintNotes(n.id);
    return;
  }
  const noteEl = el.closest('.note') || document.querySelector('#dt-notes .note.open');
  const n = noteEl && NOTES.list.find(x => x.id === noteEl.dataset.nid);
  if (!n) return;
  if (act === 'toggle') {
    if (n.ed) n.blocks = n.ed.getBlocks();
    NOTES.openIds.has(n.id) ? NOTES.openIds.delete(n.id) : NOTES.openIds.add(n.id);
    paintNotes();
  } else if (act === 'copy') {
    const txt = [n.title.trim(), n.ed ? n.ed.plain() : noteText(n).map(b => (b.type === 'bullet' ? '- ' : '') + b.text).join('\n')].filter(Boolean).join('\n\n');
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('Nota copiada')).catch(() => toast('Não deu para copiar'));
  } else if (act === 'del') {
    const i = NOTES.list.indexOf(n);
    if (n.ed) n.blocks = n.ed.getBlocks();
    NOTES.list.splice(i, 1);
    if (!NOTES.list.length) NOTES.list.push({ id: nid(), title: '', blocks: [], photos: [] });
    paintNotes(); saveNotes();
    const back = { ...n, ed: null };
    toast(`Nota apagada`, { label: 'Desfazer', fn: () => { if (!NOTES) return; NOTES.list = NOTES.list.filter(x => x.title || noteText(x).length || x.photos.length); NOTES.list.splice(i, 0, back); NOTES.openIds.add(back.id); paintNotes(); saveNotes(); } });
  } else if (act === 'photo') {
    noteEl.querySelector('input[type=file]').click();
  } else if (act === 'rmphoto') {
    const i = Number(el.closest('.nph').dataset.i);
    n.photos.splice(i, 1);
    paintPhotos(n); paintNoteMeta(n); saveNotes();
  } else if (act === 'zoom') {
    const lb = document.createElement('div');
    lb.className = 'lightbox';
    lb.innerHTML = `<img src="${el.src}">`;
    lb.addEventListener('click', () => lb.remove());
    document.body.appendChild(lb);
  }
}
async function saveTodos(it, todos) {
  const notes = (it.content || []).filter(b => b.type !== 'todo');
  try {
    await putContent(it.id, [...notes, ...todos]);
    render();
    /* o painel não redesenha a checklist com o foco dentro dela (para não
       atrapalhar a digitação); aqui a mudança é nossa, então redesenha */
    const box = $('dt-cl'), cur = byId(it.id);
    const editing = document.activeElement && document.activeElement.matches && document.activeElement.matches('#dt-cl .ci .x');
    if (box && cur && S.openItem && S.openItem.id === it.id && !editing) {
      const wasNew = document.activeElement && document.activeElement.id === 'todo-new';
      box.innerHTML = checklistHtml(cur);
      if (wasNew) $('todo-new').focus();
    }
  } catch (e) { fail(e); }
}
function visibleIds() {
  const ids = [];
  for (const el of $$('#main [data-id]')) { const id = Number(el.dataset.id); if (!ids.includes(id)) ids.push(id); }
  return ids;
}
function detailParts(it, ds) {
  const done = isDone(it, ds || todayStr());
  const ids = visibleIds();
  const i = ids.indexOf(it.id);
  const where = isUndated(it) ? 'Sem data' : dayName(ds || it.start_date);
  return {
    head: `<div class="crumb"><button class="ib2 mob-only" data-dact="close" aria-label="Voltar" style="display:none">${ic('left', 's14')}</button><span>${VIEW_NAME[S.view] || 'Lista'}</span><i>›</i><span>${where}</span><i>›</i><b>${esc(it.title)}</b></div>
      <div class="dn"><button data-dact="prev" title="Anterior (↑)" aria-label="Anterior"${i <= 0 ? ' disabled' : ''}>${ic('up', 's14')}</button><button data-dact="next" title="Próxima (↓)" aria-label="Próxima"${i < 0 || i >= ids.length - 1 ? ' disabled' : ''}>${ic('down', 's14')}</button><button data-dact="more" title="Mais" aria-label="Mais">${ic('more', 's14')}</button><button data-dact="close" title="Fechar (Esc)" aria-label="Fechar">${ic('x', 's14')}</button></div>`,
    icon: catIcon(catKey(it), 48, { alert: isOverdue(it, ds) && !done }),
    props: detailProps(it, ds),
    cl: checklistHtml(it),
    hist: isRepeating(it) ? historyHtml(it) : '',
    act: activityHtml(it),
    bar: isEnded(it) ? `<div class="l"><button class="ghost" data-dact="reopen-end">${ic('undo', 's14')}Reabrir</button></div>
      <div class="r"><button class="ghost" data-dact="end">Estender…</button><button class="done-btn" data-dact="more-end">${ic('repeat', 's14')}Mais ${endMore(it).n} vezes</button></div>` : `<div class="l">${isUndated(it) ? `<button class="ghost" data-dact="today">${ic('arrow', 's14')}Para hoje <kbd>H</kbd></button>` : `<button class="ghost" data-dact="tomorrow">${ic('arrow', 's14')}Para amanhã <kbd>T</kbd></button><button class="ghost" data-dact="undate">${ic('inbox', 's14')}Sem data <kbd>D</kbd></button>`}</div>
      <div class="r"><button class="done-btn${done ? ' re' : ''}" data-dact="done">${done ? `${ic('undo', 's14')}Reabrir` : perDay(it) ? `${ic('plus', 's14')}Somar uma <kbd>X</kbd>` : isRepeating(it) && (ds || todayStr()) > todayStr() ? `${ic('check', 's14')}Concluir ${dayShort(ds)} <kbd>X</kbd>` : `${ic('check', 's14')}Concluir <kbd>X</kbd>`}</button></div>`,
  };
}
function renderDetail() {
  const box = $('detail');
  const it = byId(S.openItem.id);
  const ds = S.openItem.ds;
  const p = detailParts(it, ds);
  if (box.dataset.id === String(it.id) && box.querySelector('.dt')) {
    $('dt-head').innerHTML = p.head;
    $('dt-icon').innerHTML = p.icon;
    $('dt-props').innerHTML = p.props;
    if (!$('dt-cl').contains(document.activeElement)) $('dt-cl').innerHTML = p.cl;
    $('dt-hist').innerHTML = p.hist;
    $('dt-act').innerHTML = p.act;
    $('dt-bar').innerHTML = p.bar;
    const ti = box.querySelector('textarea');
    if (document.activeElement !== ti) ti.value = it.title;
    return;
  }
  flushDetail();
  box.dataset.id = it.id;
  box.innerHTML = `<div class="dt">
    <div class="dh" id="dt-head">${p.head}</div>
    <div class="db">
      <div class="dtitle"><span id="dt-icon">${p.icon}</span><textarea rows="1" maxlength="200" aria-label="Título">${esc(it.title)}</textarea></div>
      <div id="dt-props">${p.props}</div>
      <div class="sec" id="dt-cl">${p.cl}</div>
      <div class="sec" id="dt-notes"></div>
      <div id="dt-hist">${p.hist}</div>
      <div id="dt-act">${p.act}</div>
    </div>
    <div class="dbar" id="dt-bar">${p.bar}</div></div>`;
  mountNotes(it);
  const ti = box.querySelector('textarea');
  const fit = () => { ti.style.height = 'auto'; ti.style.height = ti.scrollHeight + 'px'; };
  requestAnimationFrame(fit);
  // a largura muda enquanto o painel abre (e a sidebar recolhe): medir de novo a cada mudança de largura
  let lastW = 0;
  if (window.ResizeObserver) new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w !== lastW) { lastW = w; fit(); } }).observe(ti);
  ti.addEventListener('input', fit);
  ti.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ti.blur(); } if (e.key === 'Escape') { ti.value = it.title; ti.blur(); } });
  ti.addEventListener('blur', () => { const cur = byId(it.id); if (!cur) return; const v = ti.value.trim(); if (v && v !== cur.title) patchItem(it.id, { title: v }); else ti.value = cur.title; });
}

function detailAction(act, el) {
  if (!S.openItem) return;
  const it = byId(S.openItem.id);
  if (!it) return;
  const ds = S.openItem.ds;
  const t = todayStr();
  switch (act) {
    case 'close': return closeItem();
    case 'prev': case 'next': {
      const ids = visibleIds();
      const i = ids.indexOf(it.id);
      const n = ids[i + (act === 'next' ? 1 : -1)];
      if (n == null) return;
      const row = document.querySelector(`#main [data-id="${n}"]`);
      openItem(n, row && row.dataset.ds);
      const r2 = document.querySelector(`#main [data-id="${n}"]`);
      if (r2) r2.scrollIntoView({ block: 'nearest' });
      return;
    }
    case 'done': return doneFromDetail(it, ds, el);
    case 'tomorrow': return moveTo(it.id, shift(t, 1));
    case 'today': return moveTo(it.id, t);
    case 'undate': return moveTo(it.id, '');
    case 'day': return openDayPop(el, 'Dia', true, isUndated(it) ? '' : it.start_date, d => moveTo(it.id, d));
    case 'time': return openTimePop(el, it);
    case 'due': return openDuePop(el, it);
    case 'dur': return openDurPop(el, it.duration || 0, v => patchItem(it.id, { duration: v || '' }));
    case 'repeat': return openRepeatPop(el, it);
    case 'end': return openEndPop(el, it);
    case 'reopen-end': return setRepEnd(it, '', 'Reaberta · repete sempre');
    case 'more-end': { const m = endMore(it); return setRepEnd(it, m.end, `Mais ${m.n} vezes`); }
    case 'cat': return openPop(el, catMenuHtml(catKey(it)), v => { closePop(); patchItem(it.id, { category: v === 'none' ? '' : v }); });
    case 'nag': return patchItem(it.id, { nag: !it.nag }, it.nag ? 'Não vai mais insistir' : 'Vai insistir a cada 30 min');
    case 'more': return openPop(el, `${optRow('prio', it.priority === 2 ? 'Tirar de principal' : 'Marcar como principal', 'aparece primeiro na lista', 'P', '', it.priority === 2)}
        ${optRow('nag', it.nag ? 'Parar de insistir' : 'Insistir até concluir', 'aviso a cada 30 min', 'I', '', !!it.nag)}
        ${optRow('dup', 'Duplicar', '', 'U')}
        <hr><button class="opt danger" data-pick="del" data-key="e">${ic('trash', 's14')}<span class="w"><span>Excluir tarefa</span></span><kbd>E</kbd></button>`, v => {
      closePop();
      if (v === 'prio') patchItem(it.id, { priority: it.priority === 2 ? 1 : 2 });
      if (v === 'nag') patchItem(it.id, { nag: !it.nag });
      if (v === 'dup') quickCreate({ title: it.title, kind: it.kind, start_date: it.start_date || '', end_date: it.end_date || '', time: it.time || '', end_time: it.end_time || '', repeat: it.repeat || 'none', category: it.category || '', duration: it.duration || '', priority: it.priority, horizon: it.horizon || '', target: it.target || '', rep_end: it.rep_end || '', content: JSON.stringify((it.content || []).filter(b => b.type !== 'img')) }).then(n => { render(); openItem(n.id); toast('Duplicada'); }).catch(fail);
      if (v === 'del') deleteItem(it);
    }, { alignRight: true });
  }
}
