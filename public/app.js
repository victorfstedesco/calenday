/* ==========================================================
   Calenday — interação: render, concluir, detalhe, nova tarefa
   ========================================================== */

/* ---------- render ---------- */
const VIEWS = { list: renderList, day: renderDay, week: renderWeek, month: renderMonth, undated: renderUndated, done: renderDone, settings: renderSettings };

function render() {
  const main = $('main');
  const scroll = main.scrollTop;
  renderSidebar();
  (VIEWS[S.view] || renderList)(main);
  main.scrollTop = scroll;
  $$('#tabbar [data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === S.view || (S.view === 'day' && b.dataset.go === 'week') || (S.view === 'month' && b.dataset.go === 'week')));
  renderDetail();
}

function go(view, opts = {}) {
  if (view === 'day' && opts.day) S.day = opts.day;
  if (view === 'week' && opts.day) S.week = ymd(weekStart(parse(opts.day)));
  if (S.view !== view) { $('main').scrollTop = 0; renderWeek.scrolled = false; }
  S.view = view;
  store('view', ['settings'].includes(view) ? 'list' : view);
  if (view === 'settings') loadSettings();
  render();
}

let toastTimer;
function toast(msg, action) {
  const t = $('toast');
  t.innerHTML = `<span class="tk">${ic('done', 'xs')}</span><span>${esc(msg)}</span>${action ? `<button>${action.label}${action.label === 'Desfazer' ? '<kbd>⌘Z</kbd>' : ''}</button>` : ''}`;
  t.classList.add('show');
  toast.undo = action ? action.fn : null;
  if (action) t.querySelector('button').onclick = () => { hideToast(); action.fn(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 5000 : 2400);
}
function hideToast() { $('toast').classList.remove('show'); toast.undo = null; }

/* ==========================================================
   CONCLUIR — folhas, risco e a preguiça andando no galho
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

/* move a preguiça para o novo ponto do galho com mola */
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
  setTimeout(() => {
    leafRain();
    toast('Dia fechado. A preguiça foi dormir.');
  }, 300);
}

async function setDone(it, ds, done) {
  const date = ds || todayStr();
  if (done) {
    await api(`/items/${it.id}/done`, { method: 'PUT', json: { date, done: true } });
    it.completions = [...new Set([...(it.completions || []), date])];
  } else {
    // item sem repetição: desfaz qualquer data em que foi marcado
    const dates = isRepeating(it) ? [date] : (it.completions || []);
    for (const d of dates.length ? dates : [date]) await api(`/items/${it.id}/done`, { method: 'PUT', json: { date: d, done: false } });
    it.completions = isRepeating(it) ? (it.completions || []).filter(c => c !== date) : [];
  }
}

async function toggleCheck(btn) {
  const row = btn.closest('[data-id]');
  const it = byId(Number(row.dataset.id));
  if (!it) return;
  const ds = row.dataset.ds || todayStr();
  const was = isDone(it, ds);
  if (was) {
    try { await setDone(it, ds, false); } catch (e) { return toast(e.message); }
    updateGalho(); render();
    return;
  }
  // 1-2 · preenche o círculo e solta folhas
  btn.classList.add('on');
  row.classList.add('done', 'just');
  const r = btn.getBoundingClientRect();
  const now = Date.now();
  if (now - lastBurst > 1000) leafBurst(r.left + r.width / 2, r.top + r.height / 2, [catOf(it).c, '#2F8A57', catOf(it).c, '#7DB894', '#2F8A57', '#F0A574']);
  lastBurst = now;
  try { await setDone(it, ds, true); }
  catch (e) { btn.classList.remove('on'); row.classList.remove('done', 'just'); return toast(e.message); }
  // 5 · a preguiça anda
  setTimeout(updateGalho, 200);
  toast(`${it.title} concluída`, { label: 'Desfazer', fn: async () => { await setDone(it, ds, false); updateGalho(); render(); } });
  // 4 · espera e a linha vai para Feitas
  setTimeout(() => {
    if (!row.isConnected) return render();
    if (reduceMotion() || !row.classList.contains('row')) { render(); maybeCloseDay(); return; }
    const h = row.offsetHeight;
    row.animate([{ height: h + 'px', opacity: 1 }, { height: '0px', opacity: 0, paddingTop: 0, paddingBottom: 0 }], { duration: 220, easing: 'cubic-bezier(.23,1,.32,1)' })
      .onfinish = () => { render(); maybeCloseDay(); };
  }, 900);
}

/* ==========================================================
   MUDAR DIA / AÇÕES
   ========================================================== */
async function patchItem(id, body, msg) {
  const before = byId(id);
  const snapshot = before && { start_date: before.start_date, end_date: before.end_date, time: before.time || '', end_time: before.end_time || '' };
  try {
    const { item } = await api(`/items/${id}`, { method: 'PATCH', json: body });
    putLocal(item);
    render();
    if (msg) toast(msg, snapshot && 'start_date' in body ? { label: 'Desfazer', fn: async () => { const r = await api(`/items/${id}`, { method: 'PATCH', json: snapshot }); putLocal(r.item); render(); } } : null);
    return item;
  } catch (e) { toast(e.message); }
}
const moveTo = (id, ds) => patchItem(id, { start_date: ds || '' }, ds ? `Movida para ${dayName(ds).toLowerCase() === 'hoje' ? 'hoje' : dayShort(ds)}` : 'Movida para Sem data');

function nextWeekend() { const d = new Date(); const add = (6 - d.getDay() + 7) % 7 || 7; return ymd(addDays(d, d.getDay() === 6 ? 0 : add)); }
function nextMonday() { const d = new Date(); return ymd(addDays(d, ((8 - d.getDay()) % 7) || 7)); }

function loadLabel(ds) {
  const n = itemsOn(ds).length;
  return n === 0 ? 'livre' : n <= 2 ? 'quase livre' : n <= 4 ? 'normal' : 'dia cheio';
}
function loadBars(ds) {
  const n = Math.min(5, itemsOn(ds).length);
  return `<span class="lb">${[...Array(5)].map((_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
}

/* popover genérico ancorado num elemento */
function openPop(anchor, html, onPick, opts = {}) {
  closePop();
  const layer = $('pop-layer');
  layer.innerHTML = `<div class="pop-scrim"></div><div class="pop${opts.cls ? ' ' + opts.cls : ''}">${html}</div>`;
  const pop = layer.querySelector('.pop');
  const r = anchor.getBoundingClientRect();
  const w = pop.offsetWidth, h = pop.offsetHeight;
  let left = opts.alignRight ? r.right - w : r.left;
  left = Math.max(8, Math.min(left, innerWidth - w - 8));
  let top = r.bottom + 6;
  if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 6);
  pop.style.left = left + 'px'; pop.style.top = top + 'px';
  pop.style.transformOrigin = `${r.left + r.width / 2 - left}px ${top > r.top ? 0 : h}px`;
  layer.querySelector('.pop-scrim').onclick = closePop;
  pop.addEventListener('click', e => {
    const b = e.target.closest('[data-pick]');
    if (b) { e.stopPropagation(); onPick(b.dataset.pick, b); }
  });
  const di = pop.querySelector('input[type=date]');
  if (di) di.addEventListener('change', () => di.value && onPick('date:' + di.value));
  const first = pop.querySelector('[data-pick]');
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
  if (first && opts.focus !== false) first.focus({ preventScroll: true });
  return pop;
}
function closePop() { $('pop-layer').innerHTML = ''; }
const popOpen = () => !!$('pop-layer').querySelector('.pop');

function dayMenuHtml(title = 'Mudar para', withNone = true) {
  const t = todayStr();
  const opt = (pick, label, sub, key, extra = '') => `<button class="pi" data-pick="${pick}" data-key="${key}"><span><b>${label}</b><small>${sub}</small></span>${extra}<kbd>${key.toUpperCase()}</kbd></button>`;
  const tm = shift(t, 1), we = nextWeekend(), nw = nextMonday();
  return `<div class="pop-h"><span>${title}</span><span>carga do dia</span></div>
    ${opt(t, 'Hoje', dayShort(t), 'h', loadBars(t))}
    ${opt(tm, 'Amanhã', `${DOW_LONG[parse(tm).getDay()]}, ${parse(tm).getDate()}`, 't', loadBars(tm))}
    ${opt(we, 'Fim de semana', `${dayShort(we)} · ${loadLabel(we)}`, 'w', loadBars(we))}
    ${opt(nw, 'Próxima semana', `${dayShort(nw)} · ${loadLabel(nw)}`, 'n', loadBars(nw))}
    ${withNone ? opt('none', 'Sem data', 'volta quando der', 'd') : ''}
    <label class="pi pick-date"><span><b>Escolher dia…</b></span><input type="date"></label>`;
}

function openMoveMenu(anchor, it) {
  openPop(anchor, dayMenuHtml(), pick => {
    closePop();
    const ds = pick === 'none' ? '' : pick.startsWith('date:') ? pick.slice(5) : pick;
    moveTo(it.id, ds);
  }, { alignRight: true });
}

/* ==========================================================
   DETALHE
   ========================================================== */
let detailEditor = null, detailSaveTimer = null;

function openItem(id, ds) {
  const it = byId(id);
  if (!it) return;
  S.openItem = { id, ds: ds || (isUndated(it) ? '' : (occursOn(it, todayStr()) ? todayStr() : it.start_date)) };
  render();
}
function closeItem() { flushDetail(); S.openItem = null; render(); }

function flushDetail() {
  if (detailSaveTimer) { clearTimeout(detailSaveTimer); detailSaveTimer = null; saveContent(); }
}

async function saveContent() {
  if (!S.openItem || !detailEditor) return;
  const id = S.openItem.id;
  const { blocks, files } = detailEditor.serialize();
  const fd = new FormData();
  fd.append('content', JSON.stringify(blocks));
  for (const f of files) fd.append('photos', f);
  try {
    const { item } = await api(`/items/${id}`, { method: 'PUT', body: fd });
    putLocal(item);
    if (files.length && S.openItem && S.openItem.id === id) detailEditor.load(item.content);
    renderSidebar();
    const row = document.querySelector(`.row[data-id="${id}"] small`);
    if (row) row.innerHTML = rowSub(item, row.closest('.row').dataset.ds);
    const cl = checklist(item);
    const clEl = document.querySelector('.dt-cl');
    if (clEl) clEl.innerHTML = cl ? `${cl.done} de ${cl.total}<i class="clbar"><i style="width:${cl.done / cl.total * 100}%"></i></i>` : '';
  } catch (e) { toast(e.message); }
}

function field(icon, label, value, act, extra = '') {
  return `<button class="df" data-dact="${act}">${ic(icon)}<span class="k">${label}</span><span class="v">${value}</span>${extra}</button>`;
}

function renderDetail() {
  const box = $('detail');
  const app = $('app');
  if (!S.openItem || !byId(S.openItem.id)) {
    if (box.dataset.id) { box.innerHTML = ''; box.dataset.id = ''; detailEditor = null; }
    app.classList.remove('has-detail');
    return;
  }
  const it = byId(S.openItem.id);
  const ds = S.openItem.ds;
  app.classList.add('has-detail');
  const same = box.dataset.id === String(it.id);
  const done = isDone(it, ds || todayStr());
  const c = catOf(it);
  const r = ds === todayStr() ? rolled(it) : null;
  const dia = isUndated(it) ? '<span class="muted">Sem data</span>'
    : `<b>${dayName(it.start_date)}</b> <span class="muted">${dayShort(it.start_date)}${isMulti(it) ? ` – ${dayShort(it.end_date)}` : ''}</span>`;
  const hora = it.time ? `<b>${it.time}</b>${it.end_time ? ` <span class="muted">→ ${it.end_time}</span>` : ''}` : '<span class="muted">sem hora marcada</span>';
  const dur = durationOf(it) ? `<b>~${fmtDur(durationOf(it))}</b> <span class="muted">estimativa, pode esticar</span>` : '<span class="muted">vazia</span>';
  const cat = catKey(it) ? `<span class="tagc" style="background:${c.t};color:${c.c}"><i style="background:${c.c}"></i>${c.n}</span>` : '<span class="muted">nenhuma</span>';
  const cl = checklist(it);
  const fields = `
    ${field('cal', 'Dia', dia + (r ? ` <span class="red-t">${r.deadline ? 'venceu' : 'veio'} ${relDay(r.from)}</span>` : ''), 'day')}
    ${field('clock', 'Horário', hora, 'time')}
    ${field('hourglass', 'Duração', dur, 'dur')}
    ${field('repeat', 'Repete', isRepeating(it) ? `<b>${repeatLabel(it)}</b>` : '<span class="muted">não</span>', 'repeat')}
    ${field('tag', 'Categoria', cat, 'cat')}
    ${field('star', 'Principal', it.priority === 2 ? '<b>sim</b>' : '<span class="muted">não</span>', 'prio')}
    ${field('bell', 'Insistir', it.nag ? '<b>a cada 30 min até concluir</b>' : '<span class="muted">não</span>', 'nag')}`;

  if (same) {
    box.querySelector('.dt-fields').innerHTML = fields;
    box.querySelector('.dt-ic').outerHTML = catIcon(catKey(it), 44).replace('class="cat-ic"', 'class="cat-ic dt-ic"');
    const ti = box.querySelector('.dt-title');
    if (document.activeElement !== ti) ti.value = it.title;
    const done2 = box.querySelector('[data-dact="done"]');
    done2.innerHTML = done ? `${ic('repeat', 'xs')} Reabrir` : `${ic('check', 'xs')} Concluir <kbd>X</kbd>`;
    done2.classList.toggle('btn-dark', !done);
    return;
  }
  flushDetail();
  box.dataset.id = it.id;
  const crumb = { list: 'Lista', day: 'Dia', week: 'Semana', month: 'Mês', undated: 'Sem data', done: 'Concluídas', settings: 'Ajustes' }[S.view];
  box.innerHTML = `<div class="dt">
    <div class="dt-top"><button class="sq mob-only" data-dact="close">${ic('left')}</button><span class="crumb">${crumb}<i>›</i>${ds ? dayName(ds) : 'Sem data'}<i>›</i><b>${esc(it.title)}</b></span><span class="grow"></span>
      <button class="sq" data-dact="more" title="Mais">${ic('more')}</button><button class="sq desk-only" data-dact="close" title="Fechar (Esc)">${ic('x')}</button></div>
    <div class="dt-scroll">
      <div class="dt-head">${catIcon(catKey(it), 44).replace('class="cat-ic"', 'class="cat-ic dt-ic"')}<textarea class="dt-title" rows="1" maxlength="200">${esc(it.title)}</textarea></div>
      <div class="dt-fields">${fields}</div>
      <div class="dt-sec"><div class="dt-sh"><b>Nota</b><span class="dt-cl">${cl ? `${cl.done} de ${cl.total}<i class="clbar"><i style="width:${cl.done / cl.total * 100}%"></i></i>` : ''}</span></div>
        <div class="ed" id="dt-editor"></div><input type="file" id="dt-photo" accept="image/*" multiple class="hidden"></div>
      <div class="dt-sec small muted">Criada ${it.created_at ? relCreated(it.created_at) : ''}</div>
    </div>
    <div class="dt-foot">
      ${isUndated(it) ? `<button class="ghost-btn" data-dact="today">${ic('arrow', 'xs')} Para hoje</button>` : `<button class="ghost-btn" data-dact="tomorrow">${ic('arrow', 'xs')} Para amanhã <kbd>T</kbd></button><button class="ghost-btn" data-dact="undate">Sem data <kbd>D</kbd></button>`}
      <span class="grow"></span>
      <button class="btn ${done ? '' : 'btn-dark'}" data-dact="done">${done ? `${ic('repeat', 'xs')} Reabrir` : `${ic('check', 'xs')} Concluir <kbd>X</kbd>`}</button>
    </div></div>`;
  detailEditor = createEditor();
  detailEditor.init($('dt-editor'), $('dt-photo'), () => {
    clearTimeout(detailSaveTimer);
    detailSaveTimer = setTimeout(() => { detailSaveTimer = null; saveContent(); }, 700);
  });
  detailEditor.load(it.content || []);
  const ti = box.querySelector('.dt-title');
  const fit = () => { ti.style.height = 'auto'; ti.style.height = ti.scrollHeight + 'px'; };
  requestAnimationFrame(fit);
  ti.addEventListener('input', fit);
  ti.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ti.blur(); } });
  ti.addEventListener('blur', () => { const v = ti.value.trim(); if (v && v !== it.title) patchItem(it.id, { title: v }); else ti.value = it.title; });
}
function relCreated(s) {
  const d = new Date(s.replace(' ', 'T') + 'Z');
  if (isNaN(d)) return '';
  const ds = ymd(d);
  return ds === todayStr() ? `hoje, ${pad(d.getHours())}:${pad(d.getMinutes())}` : `em ${dayShort(ds)}`;
}

function detailAction(act, el) {
  const it = byId(S.openItem.id);
  if (!it) return;
  const ds = S.openItem.ds;
  if (act === 'close') return closeItem();
  if (act === 'done') {
    const was = isDone(it, ds || todayStr());
    setDone(it, ds, !was).then(() => {
      if (!was) { const r = el.getBoundingClientRect(); leafBurst(r.left + 20, r.top + r.height / 2, [catOf(it).c, '#2F8A57', '#7DB894']); toast(`${it.title} concluída`, { label: 'Desfazer', fn: async () => { await setDone(it, ds, false); updateGalho(); render(); } }); }
      updateGalho(); render(); if (!was) maybeCloseDay();
    }).catch(e => toast(e.message));
    return;
  }
  if (act === 'tomorrow') return moveTo(it.id, shift(todayStr(), 1)).then(() => { S.openItem && (S.openItem.ds = shift(todayStr(), 1)); render(); });
  if (act === 'today') return moveTo(it.id, todayStr()).then(() => { S.openItem && (S.openItem.ds = todayStr()); render(); });
  if (act === 'undate') return moveTo(it.id, '').then(() => { S.openItem && (S.openItem.ds = ''); render(); });
  if (act === 'day') return openPop(el, dayMenuHtml('Dia'), pick => {
    closePop();
    const nd = pick === 'none' ? '' : pick.startsWith('date:') ? pick.slice(5) : pick;
    patchItem(it.id, { start_date: nd }).then(() => { if (S.openItem) S.openItem.ds = nd; render(); });
  });
  if (act === 'time') return openTimePop(el, it);
  if (act === 'dur') {
    const opts = [[0, 'Sem duração'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1h'], [90, '1h30'], [120, '2h'], [180, '3h']];
    return openPop(el, `<div class="pop-h"><span>Duração</span></div><div class="grid-picks">${opts.map(([v, l]) => `<button class="gp${(it.duration || 0) === v ? ' on' : ''}" data-pick="${v}">${l}</button>`).join('')}</div>`, v => { closePop(); patchItem(it.id, { duration: Number(v) || '' }); });
  }
  if (act === 'repeat') {
    if (isUndated(it)) return toast('Dê um dia antes de repetir');
    return openPop(el, `<div class="pop-h"><span>Repete</span></div>${Object.entries(REPEAT_LABEL).map(([k, l]) => `<button class="pi${(it.repeat || 'none') === k ? ' on' : ''}" data-pick="${k}"><span><b>${k === 'weekly' ? `Toda ${DOW_LONG[parse(it.start_date).getDay()]}` : k === 'monthly' ? `Todo dia ${parse(it.start_date).getDate()}` : l}</b></span></button>`).join('')}`, v => { closePop(); patchItem(it.id, { repeat: v }); });
  }
  if (act === 'cat') return openPop(el, catMenuHtml(catKey(it)), v => { closePop(); patchItem(it.id, { category: v === 'none' ? '' : v }); });
  if (act === 'prio') return patchItem(it.id, { priority: it.priority === 2 ? 1 : 2 });
  if (act === 'nag') return patchItem(it.id, { nag: !it.nag });
  if (act === 'more') return openPop(el, `<button class="pi danger" data-pick="del"><span><b>${ic('trash', 'xs')} Excluir tarefa</b></span></button>`, v => { closePop(); if (v === 'del') deleteItem(it); }, { alignRight: true });
}

function catMenuHtml(cur) {
  return `<div class="pop-h"><span>Categoria</span></div>${Object.entries(CATS).map(([k, c], i) => `<button class="pi${cur === k ? ' on' : ''}" data-pick="${k}" data-key="${i + 1}"><span class="pi-l">${catIcon(k, 24)}<b>${c.n}</b></span><kbd>${i + 1}</kbd></button>`).join('')}<button class="pi" data-pick="none" data-key="0"><span class="pi-l">${catIcon(null, 24)}<b>Nenhuma</b></span><kbd>0</kbd></button>`;
}

function openTimePop(anchor, it) {
  const pop = openPop(anchor, `<div class="pop-h"><span>Horário</span></div>
    <div class="time-pair pad"><label><span>Começa</span><input type="time" id="tp-s" value="${it.time || ''}"></label>${ic('arrow', 'arr')}<label><span>Termina</span><input type="time" id="tp-e" value="${it.end_time || ''}"></label></div>
    <div class="pop-foot"><button class="ghost-btn" data-pick="clear">Sem horário</button><span class="grow"></span><button class="btn btn-dark btn-sm" data-pick="ok">Salvar</button></div>`, v => {
    const s = $('tp-s').value, e = $('tp-e').value;
    closePop();
    if (v === 'clear') return patchItem(it.id, { time: '', end_time: '' });
    if (isUndated(it) && s) return patchItem(it.id, { start_date: todayStr(), time: s, end_time: e });
    patchItem(it.id, { time: s, end_time: e });
  }, { focus: false });
  setTimeout(() => $('tp-s') && $('tp-s').focus(), 30);
  pop.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pop.querySelector('[data-pick="ok"]').click(); } });
}

/* excluir com uma janela para desfazer antes de apagar de verdade */
function deleteItem(it) {
  const idx = S.items.indexOf(it);
  S.items.splice(idx, 1);
  if (S.openItem && S.openItem.id === it.id) S.openItem = null;
  render();
  let undone = false;
  const timer = setTimeout(() => { if (!undone) api(`/items/${it.id}`, { method: 'DELETE' }).catch(e => toast(e.message)); }, 5200);
  toast(`${it.title} excluída`, { label: 'Desfazer', fn: () => { undone = true; clearTimeout(timer); S.items.splice(idx, 0, it); render(); } });
}

/* ==========================================================
   NOVA TAREFA — título + etiquetas, gaveta com Nota e Horário
   ========================================================== */
const NT = { day: null, cat: null, due: null, repeat: 'none', open: false, drawer: false, sec: null };
let ntEditor = null;

function openNew(preset = {}) {
  closePop();
  const draft = !preset.fresh && store('draft');
  Object.assign(NT, { day: todayStr(), cat: S.cat || null, due: null, repeat: 'none', drawer: false, sec: null });
  if (preset.day !== undefined) NT.day = preset.day === 'none' ? '' : preset.day;
  $('nt-title').value = '';
  $('nt-start').value = preset.time || ''; $('nt-end').value = preset.endTime || '';
  ntEditor.load([]);
  if (draft && draft.title && preset.day === undefined) {
    Object.assign(NT, { day: draft.day ?? NT.day, cat: draft.cat, due: draft.due, repeat: draft.repeat || 'none' });
    $('nt-title').value = draft.title;
    $('nt-start').value = draft.start || ''; $('nt-end').value = draft.end || '';
    if (draft.content && draft.content.length) ntEditor.load(draft.content);
    if (draft.content && draft.content.length || draft.start) NT.drawer = true;
    store('draft', null);
    toast('Rascunho retomado');
  }
  if (preset.time) { NT.drawer = true; NT.sec = 'time'; }
  paintNT();
  $('nt-scrim').classList.remove('hidden'); $('nt').classList.remove('hidden');
  requestAnimationFrame(() => { $('nt-scrim').classList.add('show'); $('nt').classList.add('show'); });
  NT.open = true;
  setTimeout(() => $('nt-title').focus(), 30);
}

function closeNew(saveDraft) {
  const title = $('nt-title').value.trim();
  if (saveDraft && title) {
    store('draft', { title, day: NT.day, cat: NT.cat, due: NT.due, repeat: NT.repeat, start: $('nt-start').value, end: $('nt-end').value, content: ntEditor.serialize().blocks });
    toast('Rascunho salvo', { label: 'Abrir', fn: () => openNew() });
  }
  NT.open = false;
  closePop();
  $('nt-scrim').classList.remove('show'); $('nt').classList.remove('show');
  setTimeout(() => { if (!NT.open) { $('nt-scrim').classList.add('hidden'); $('nt').classList.add('hidden'); } }, 200);
}

function chip(key, label, value, k) {
  const empty = value == null;
  return `<button class="chip${empty ? ' empty' : ''}" data-chip="${key}"><span class="cl">${label}<kbd>${k}</kbd></span><span class="cv">${empty ? 'vazio' : value}</span></button>`;
}
function paintNT() {
  const dayV = NT.day === '' ? 'Sem data' : NT.day === todayStr() ? 'Hoje' : NT.day === shift(todayStr(), 1) ? 'Amanhã' : dayShort(NT.day);
  const catV = NT.cat ? `<i class="cdot" style="background:${CATS[NT.cat].c}"></i>${CATS[NT.cat].n}` : null;
  const dueV = NT.due ? (NT.due === todayStr() ? 'Hoje' : dayShort(NT.due)) : null;
  const repV = NT.repeat !== 'none' ? (NT.repeat === 'weekly' && NT.day ? `Toda ${DOW[parse(NT.day).getDay()]}` : REPEAT_LABEL[NT.repeat]) : null;
  $('nt-chips').innerHTML = chip('day', 'Dia', dayV, 'D') + chip('cat', 'Categoria', catV, 'C') + chip('due', 'Prazo', dueV, 'P') + chip('repeat', 'Repete', repV, 'R');
  $('nt').classList.toggle('drawer-open', NT.drawer);
  $('nt-more').innerHTML = NT.drawer ? 'Ver menos <b>−</b>' : 'Mais <b>+</b>';
  $('nt-sec-note').classList.toggle('open', NT.sec === 'note');
  $('nt-sec-time').classList.toggle('open', NT.sec === 'time');
  const s = $('nt-start').value, e = $('nt-end').value;
  $('nt-time-v').textContent = s ? (e ? `${s} → ${e}` : s) : 'sem';
  const nb = ntEditor.serialize().blocks;
  const todos = nb.filter(b => b.type === 'todo').length;
  $('nt-note-v').textContent = nb.length ? `${(nb.find(b => b.type === 'p') || nb[0]).text || ''}`.slice(0, 26) + (todos ? ` · ${todos} ite${todos === 1 ? 'm' : 'ns'}` : '') : 'vazia';
  $('nt-end').disabled = !s;
  $('nt-dur').textContent = s && e && e > s ? fmtDur(toMin(e) - toMin(s)) : '';
}

function ntChip(key) {
  const el = document.querySelector(`[data-chip="${key}"]`);
  if (!el) return;
  if (key === 'day') return openPop(el, dayMenuHtml('Dia'), v => { closePop(); NT.day = v === 'none' ? '' : v.startsWith('date:') ? v.slice(5) : v; if (!NT.day) NT.repeat = 'none'; paintNT(); $('nt-title').focus(); });
  if (key === 'cat') return openPop(el, catMenuHtml(NT.cat), v => { closePop(); NT.cat = v === 'none' ? null : v; paintNT(); $('nt-title').focus(); });
  if (key === 'due') return openPop(el, dayMenuHtml('Prazo', false) + `<button class="pi" data-pick="nodue" data-key="0"><span><b>Sem prazo</b></span><kbd>0</kbd></button>`, v => { closePop(); NT.due = v === 'nodue' ? null : v.startsWith('date:') ? v.slice(5) : v; if (NT.due && (!NT.day || NT.day > NT.due)) NT.day = NT.due > todayStr() ? todayStr() : NT.due; paintNT(); $('nt-title').focus(); });
  if (key === 'repeat') return openPop(el, `<div class="pop-h"><span>Repete</span></div>${Object.entries(REPEAT_LABEL).map(([k, l], i) => `<button class="pi${NT.repeat === k ? ' on' : ''}" data-pick="${k}" data-key="${i}"><span><b>${k === 'none' ? 'Não repete' : l}</b></span><kbd>${i}</kbd></button>`).join('')}`, v => { closePop(); NT.repeat = v; if (v !== 'none' && !NT.day) NT.day = todayStr(); if (v !== 'none') NT.due = null; paintNT(); $('nt-title').focus(); });
}

async function createNew() {
  const title = $('nt-title').value.trim();
  if (!title) { $('nt-title').focus(); $('nt').animate([{ transform: 'translate(-50%,0) translateX(0)' }, { transform: 'translate(-50%,0) translateX(-6px)' }, { transform: 'translate(-50%,0) translateX(5px)' }, { transform: 'translate(-50%,0) translateX(0)' }], { duration: 260 }); return; }
  const { blocks, files } = ntEditor.serialize();
  const s = $('nt-start').value, e = $('nt-end').value;
  const fd = new FormData();
  fd.append('title', title);
  fd.append('kind', NT.cat === 'eventos' && s ? 'event' : 'task');
  fd.append('start_date', NT.day || (s ? todayStr() : ''));
  fd.append('end_date', NT.due && NT.day && NT.due > NT.day ? NT.due : (NT.day || ''));
  fd.append('time', s); fd.append('end_time', e && e > s ? e : '');
  fd.append('repeat', NT.repeat);
  fd.append('category', NT.cat || '');
  fd.append('content', JSON.stringify(blocks));
  for (const f of files) fd.append('photos', f);
  const btn = $('nt-create'); btn.disabled = true;
  try {
    const { item } = await api('/items', { method: 'POST', body: fd });
    putLocal(item);
    closeNew(false);
    render();
    const row = document.querySelector(`.row[data-id="${item.id}"], [data-id="${item.id}"]`);
    if (row) { row.classList.add('fresh'); row.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' }); }
    toast(item.start_date ? `Criada em ${dayName(item.start_date).toLowerCase() === 'hoje' ? 'hoje' : dayShort(item.start_date)}` : 'Criada em Sem data', { label: 'Abrir', fn: () => openItem(item.id) });
  } catch (err) { toast(err.message); }
  finally { btn.disabled = false; }
}

/* ==========================================================
   BUSCA E AÇÕES RÁPIDAS (⌘K)
   ========================================================== */
function openSearch() {
  closePop();
  const layer = $('pop-layer');
  layer.innerHTML = `<div class="pop-scrim dark"></div><div class="palette"><div class="pal-in">${ic('search')}<input id="pal-q" placeholder="Buscar tarefas ou ir para…" autocomplete="off"><kbd>Esc</kbd></div><div class="pal-list" id="pal-list"></div></div>`;
  layer.querySelector('.pop-scrim').onclick = closePop;
  const q = $('pal-q');
  let sel = 0, results = [];
  const cmds = [
    { t: 'Nova tarefa', k: 'N', run: () => openNew(), icon: 'plus' },
    { t: 'Ir para Lista', run: () => go('list'), icon: 'list' },
    { t: 'Ir para Dia', run: () => go('day', { day: todayStr() }), icon: 'day' },
    { t: 'Ir para Semana', run: () => go('week'), icon: 'week' },
    { t: 'Ir para Mês', run: () => go('month'), icon: 'month' },
    { t: 'Ir para Sem data', run: () => go('undated'), icon: 'inbox' },
    { t: 'Ir para Concluídas', run: () => go('done'), icon: 'done' },
    { t: 'Ajustes', run: () => go('settings'), icon: 'gear' },
  ];
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function paint() {
    const v = norm(q.value.trim());
    const items = v ? S.items.filter(it => norm(it.title).includes(v) || norm(it.description || '').includes(v)).slice(0, 8) : [];
    const cs = cmds.filter(c => !v || norm(c.t).includes(v));
    results = [...items.map(it => ({ t: it.title, it, run: () => { go(isUndated(it) ? 'undated' : S.view === 'settings' ? 'list' : S.view); openItem(it.id); } })), ...cs];
    sel = Math.min(sel, results.length - 1);
    $('pal-list').innerHTML = (items.length ? '<div class="pal-h">Tarefas</div>' : '') + results.map((r, i) => {
      if (i === items.length && cs.length) return `<div class="pal-h">Ações</div>` + palRow(r, i);
      return palRow(r, i);
    }).join('') || '<div class="pal-empty">Nada encontrado</div>';
  }
  function palRow(r, i) {
    return `<button class="pal-r${i === sel ? ' sel' : ''}" data-i="${i}">${r.it ? catIcon(catKey(r.it), 24) : `<span class="pal-ic">${ic(r.icon)}</span>`}<span>${esc(r.t)}</span>${r.it ? `<em>${r.it.start_date ? dayShort(r.it.start_date) : 'sem data'}</em>` : r.k ? `<kbd>${r.k}</kbd>` : ''}</button>`;
  }
  q.addEventListener('input', () => { sel = 0; paint(); });
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : results.length - 1)) % Math.max(1, results.length); paint(); }
    if (e.key === 'Enter' && results[sel]) { e.preventDefault(); const r = results[sel]; closePop(); r.run(); }
    if (e.key === 'Escape') { e.preventDefault(); closePop(); }
  });
  $('pal-list').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { const r = results[Number(b.dataset.i)]; closePop(); r.run(); } });
  paint();
  q.focus();
}

/* ==========================================================
   AJUSTES / PUSH
   ========================================================== */
async function loadSettings() {
  try { S.settings = await api('/settings'); if (S.view === 'settings') render(); } catch {}
}
async function saveSetting(key, val) {
  try { S.settings = { ...S.settings, ...(await api('/settings', { method: 'PUT', json: { [key]: val } })) }; render(); toast('Salvo'); }
  catch (e) { toast(e.message); }
}

function b64ToUint8(base64) {
  const padding = '='.repeat((4 - base64.length % 4) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}
let swReg = null;
async function setupPush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
  try { swReg = await navigator.serviceWorker.register('/sw.js'); } catch { return; }
  const existing = await swReg.pushManager.getSubscription();
  if (existing) {
    S.pushOn = true;
    fetch(API + '/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(existing) }).catch(() => {});
  }
  render();
}
async function enablePush() {
  try {
    if (!swReg) return toast('Este navegador não suporta avisos');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast('Permissão negada'); return render(); }
    const { key } = await api('/push/vapid-public-key');
    if (!key) return toast('Servidor sem chave de push configurada');
    const sub = await swReg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(key) });
    await api('/push/subscribe', { method: 'POST', json: sub });
    S.pushOn = true; render(); toast('Avisos ativados');
  } catch (e) { toast(e.message); }
}

/* ==========================================================
   EVENTOS
   ========================================================== */
document.addEventListener('click', e => {
  const t = e.target;
  if (t.closest('#pop-layer')) return;
  const el = sel => t.closest(sel);
  let b;
  if ((b = el('[data-act="check"]'))) { e.stopPropagation(); return toggleCheck(b); }
  if ((b = el('[data-act]')) && b.closest('[data-id]') && !b.closest('#detail')) {
    const it = byId(Number(b.closest('[data-id]').dataset.id));
    const a = b.dataset.act;
    if (a === 'move') return openMoveMenu(b, it);
    if (a === 'today') return moveTo(it.id, todayStr());
    if (a === 'tomorrow') return moveTo(it.id, shift(todayStr(), 1));
  }
  if ((b = el('[data-act]'))) {
    const a = b.dataset.act;
    if (a === 'push') return enablePush();
    if (a === 'push-x') { store('pushDismiss', todayStr()); return render(); }
    if (a === 'logout') return logout();
  }
  if ((b = el('[data-dact]'))) return detailAction(b.dataset.dact, b);
  if ((b = el('[data-new]'))) { const d = b.dataset.day; return openNew(d ? { day: d } : {}); }
  if ((b = el('[data-search]'))) return openSearch();
  if ((b = el('[data-strip]'))) return go('day', { day: b.dataset.strip });
  if ((b = el('[data-go]'))) { if (b.dataset.go === 'day' && !b.dataset.day) S.day = S.view === 'week' ? (S.week <= todayStr() && todayStr() <= shift(S.week, 6) ? todayStr() : S.week) : S.day; return go(b.dataset.go, b.dataset.day ? { day: b.dataset.day } : {}); }
  if ((b = el('[data-cat]'))) { S.cat = S.cat === b.dataset.cat ? null : b.dataset.cat; if (!['list', 'day', 'week', 'month', 'undated'].includes(S.view)) S.view = 'list'; return render(); }
  if ((b = el('[data-filter]'))) { S.filter = b.dataset.filter; return render(); }
  if ((b = el('[data-toggle]'))) {
    const k = b.dataset.toggle;
    const grp = b.closest('.grp, .sub-grp');
    const open = grp.classList.contains('open');
    if (open) { S.expanded.delete(k); S.expanded.add('x' + k); } else { S.expanded.add(k); S.expanded.delete('x' + k); }
    grp.classList.toggle('open', !open);
    return;
  }
  if ((b = el('[data-nav]'))) return navigate(b.dataset.nav);
  if ((b = el('[data-mday]'))) { S.day = b.dataset.mday; return render(); }
  if ((b = el('[data-open]'))) return openItem(Number(b.dataset.open), b.dataset.ds);
  if ((b = el('[data-set]')) && b.classList.contains('sw')) return saveSetting(b.dataset.set, !b.classList.contains('on'));
  if ((b = el('.tl-track')) && !el('.blk') && isDesktop() !== null) return timelineClick(e, b);
  if ((b = el('[data-id]')) && !el('#detail') && !el('button,a,input,textarea')) {
    const id = Number(b.dataset.id);
    if (S.openItem && S.openItem.id === id && isDesktop()) return closeItem();
    return openItem(id, b.dataset.ds);
  }
});

document.addEventListener('change', e => {
  const t = e.target;
  if (t.matches('input[data-set]')) saveSetting(t.dataset.set, t.value);
});

function navigate(n) {
  const t = todayStr();
  if (n === 'today') { S.day = t; S.week = ymd(weekStart(new Date())); S.month = ymd(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); }
  if (n === 'day-prev') S.day = shift(S.day, -1);
  if (n === 'day-next') S.day = shift(S.day, 1);
  if (n === 'week-prev') S.week = shift(S.week, -7);
  if (n === 'week-next') S.week = shift(S.week, 7);
  if (n === 'month-prev' || n === 'month-next') {
    const d = parse(S.month);
    S.month = ymd(new Date(d.getFullYear(), d.getMonth() + (n === 'month-next' ? 1 : -1), 1));
    S.day = S.month <= t && t < ymd(new Date(d.getFullYear(), d.getMonth() + (n === 'month-next' ? 2 : 0), 1)) ? t : S.month;
  }
  render();
}

function timelineClick(e, track) {
  const tl = track.closest('.tl');
  const r = track.getBoundingClientRect();
  const h0 = Number(tl.dataset.h0), h1 = Number(tl.dataset.h1);
  const p = tl.classList.contains('tl-v') ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;
  const m = Math.round((h0 * 60 + p * (h1 - h0) * 60) / 15) * 15;
  openNew({ day: tl.dataset.tl, time: fromMin(m), endTime: fromMin(Math.min(m + 60, 23 * 60 + 45)) });
}

/* teclado */
document.addEventListener('keydown', e => {
  const typing = e.target.closest('input, textarea, [contenteditable="true"]');
  if (popOpen()) {
    const pop = $('pop-layer').querySelector('.pop');
    if (e.key === 'Escape') { e.preventDefault(); closePop(); if (NT.open) $('nt-title').focus(); return; }
    if (pop && pop._keys && !e.target.matches('input[type=time], input[type=date]') && pop._keys(e)) return;
    return;
  }
  if (NT.open) {
    if (e.key === 'Escape') { e.preventDefault(); return closeNew(true); }
    if (e.key === 'Enter' && (e.target === $('nt-title') || e.target.matches('#nt input[type=time]') || e.metaKey || e.ctrlKey) && !e.shiftKey) { e.preventDefault(); return createNew(); }
    if (e.target === $('nt-title') && e.altKey) {
      const map = { KeyD: 'day', KeyC: 'cat', KeyP: 'due', KeyR: 'repeat' };
      if (map[e.code]) { e.preventDefault(); return ntChip(map[e.code]); }
    }
    if (!typing) { const k = { d: 'day', c: 'cat', p: 'due', r: 'repeat' }[e.key.toLowerCase()]; if (k) { e.preventDefault(); return ntChip(k); } }
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return openSearch(); }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && toast.undo && !typing) { e.preventDefault(); const f = toast.undo; hideToast(); return f(); }
  if (typing) { if (e.key === 'Escape') e.target.blur(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'n') { e.preventDefault(); return openNew(); }
  if (k === '/') { e.preventDefault(); return openSearch(); }
  if (e.key === 'Escape' && S.openItem) return closeItem();
  if (S.openItem) {
    const it = byId(S.openItem.id);
    if (k === 'x') { const btn = document.querySelector(`.row[data-id="${it.id}"] .ck`); if (btn) return toggleCheck(btn); return detailAction('done', document.querySelector('[data-dact="done"]')); }
    if (k === 't') return detailAction('tomorrow');
    if (k === 'd') return detailAction('undate');
  }
  const views = { 1: 'list', 2: 'day', 3: 'week', 4: 'month', 5: 'undated', 6: 'done' };
  if (views[e.key]) return go(views[e.key]);
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const dir = e.key === 'ArrowLeft' ? 'prev' : 'next';
    if (S.view === 'day') return navigate('day-' + dir);
    if (S.view === 'week') return navigate('week-' + dir);
    if (S.view === 'month') return navigate('month-' + dir);
  }
});

/* arrastar entre dias (Semana e Mês) */
let dragId = null;
document.addEventListener('dragstart', e => {
  const el = e.target.closest && e.target.closest('[data-id][draggable="true"]');
  if (!el) return;
  dragId = Number(el.dataset.id);
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', String(dragId));
  requestAnimationFrame(() => el.classList.add('dragging'));
});
document.addEventListener('dragend', e => { $$('.dragging').forEach(x => x.classList.remove('dragging')); $$('.drop-on').forEach(x => x.classList.remove('drop-on')); dragId = null; });
document.addEventListener('dragover', e => {
  const z = e.target.closest && e.target.closest('[data-drop]');
  if (!z || dragId == null) return;
  e.preventDefault();
  $$('.drop-on').forEach(x => x !== z && x.classList.remove('drop-on'));
  z.classList.add('drop-on');
});
document.addEventListener('drop', e => {
  const z = e.target.closest && e.target.closest('[data-drop]');
  if (!z || dragId == null) return;
  e.preventDefault();
  const it = byId(dragId);
  const ds = z.dataset.drop;
  z.classList.remove('drop-on');
  if (it && it.start_date !== ds) moveTo(it.id, ds);
});

/* deslizar no celular (Sem data): esquerda → hoje, direita → concluir */
let sw = null;
document.addEventListener('pointerdown', e => {
  const row = e.target.closest('.swipe .row');
  if (!row || e.pointerType === 'mouse' || e.target.closest('button')) return;
  sw = { row, x: e.clientX, y: e.clientY, dx: 0, on: false };
});
document.addEventListener('pointermove', e => {
  if (!sw) return;
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
  if (!sw.on && Math.abs(dy) > Math.abs(dx)) { sw = null; return; }
  if (Math.abs(dx) > 8) sw.on = true;
  if (!sw.on) return;
  sw.dx = dx;
  sw.row.style.transform = `translateX(${dx}px)`;
  sw.row.classList.toggle('sw-l', dx < -70); sw.row.classList.toggle('sw-r', dx > 70);
});
document.addEventListener('pointerup', () => {
  if (!sw) return;
  const { row, dx, on } = sw; sw = null;
  row.style.transition = 'transform .22s cubic-bezier(.23,1,.32,1)'; row.style.transform = '';
  setTimeout(() => { row.style.transition = ''; row.classList.remove('sw-l', 'sw-r'); }, 230);
  if (!on) return;
  const it = byId(Number(row.dataset.id));
  if (dx < -70) moveTo(it.id, todayStr());
  else if (dx > 70) toggleCheck(row.querySelector('.ck'));
});

/* ==========================================================
   ENTRAR
   ========================================================== */
let authMode = 'login';
function showAuth() {
  $('auth').classList.remove('hidden'); $('app').classList.add('hidden');
  const d = new Date();
  $('sc-date').textContent = `${DOW_LONG[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}`;
  setTimeout(() => $('a-user').focus(), 50);
}
function setAuthMode(m) {
  authMode = m;
  const reg = m === 'register';
  $('auth-title').textContent = reg ? 'Criar conta' : 'Entrar no Calenday';
  $('auth-sub').textContent = reg ? 'Leva meio minuto.' : 'Seu dia, sem pressa.';
  $('a-submit').textContent = reg ? 'Criar conta' : 'Entrar';
  $('a-email-f').classList.toggle('hidden', !reg);
  $('a-switch-txt').textContent = reg ? 'Já tem conta?' : 'Ainda não tem conta?';
  $('a-switch').textContent = reg ? 'Entrar' : 'Criar conta';
  $('a-pass').autocomplete = reg ? 'new-password' : 'current-password';
  $('a-err').textContent = '';
}
$('a-switch').onclick = () => setAuthMode(authMode === 'login' ? 'register' : 'login');
async function submitAuth() {
  const username = $('a-user').value.trim(), password = $('a-pass').value, email = $('a-email').value.trim();
  $('a-err').textContent = '';
  $$('.fld').forEach(f => f.classList.remove('err'));
  if (!username || !password) { $('a-err').textContent = 'Preencha usuário e senha.'; return; }
  const btn = $('a-submit'); btn.disabled = true;
  try {
    await api(authMode === 'login' ? '/auth/login' : '/auth/register', { method: 'POST', json: { username, password, email } });
    await start();
  } catch (e) {
    $('a-err').textContent = e.message;
    $('a-pass').closest('.fld').classList.add('err');
    $('a-pass').select();
  } finally { btn.disabled = false; }
}
$('a-submit').onclick = submitAuth;
['a-user', 'a-pass', 'a-email'].forEach(id => $(id).addEventListener('keydown', e => { if (e.key === 'Enter') submitAuth(); }));

async function logout() {
  await fetch(API + '/auth/logout', { method: 'POST' });
  location.reload();
}

/* ==========================================================
   INÍCIO
   ========================================================== */
async function start() {
  const { user } = await api('/auth/me');
  if (!user) return showAuth();
  S.user = user;
  $('auth').classList.add('hidden'); $('app').classList.remove('hidden');
  await loadItems();
  render();
  setupPush();
  loadSettings();
}

/* nova tarefa: listeners fixos */
$('nt-scrim').onclick = () => closeNew(true);
$('nt-close').onclick = () => closeNew(true);
$('nt-create').onclick = createNew;
$('nt-more').onclick = () => { NT.drawer = !NT.drawer; if (NT.drawer && !NT.sec) NT.sec = 'note'; paintNT(); if (NT.drawer && NT.sec === 'note') setTimeout(() => $('nt-editor').querySelector('.ed-text') && $('nt-editor').querySelector('.ed-text').focus(), 60); };
$('nt-chips').addEventListener('click', e => { const c = e.target.closest('[data-chip]'); if (c) ntChip(c.dataset.chip); });
$('nt-drawer').addEventListener('click', e => {
  const h = e.target.closest('[data-sec]');
  if (!h) return;
  NT.sec = NT.sec === h.dataset.sec ? null : h.dataset.sec;
  paintNT();
  if (NT.sec === 'time') setTimeout(() => $('nt-start').focus(), 60);
  if (NT.sec === 'note') setTimeout(() => { const t = $('nt-editor').querySelector('.ed-text'); t && t.focus(); }, 60);
});
['nt-start', 'nt-end'].forEach(id => $(id).addEventListener('input', paintNT));
$('nt-start').addEventListener('keydown', e => { if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); $('nt-end').focus(); } });

ntEditor = createEditor();
ntEditor.init($('nt-editor'), $('nt-photo'), () => paintNT());

/* atualiza horários relativos e o card "Agora" a cada minuto */
setInterval(() => { if (!$('app').classList.contains('hidden') && !NT.open && !popOpen() && !document.activeElement.closest('#detail')) render(); else renderSidebar(); }, 60000);
let wasDesk = isDesktop();
addEventListener('resize', () => { if (isDesktop() !== wasDesk) { wasDesk = isDesktop(); render(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.user) loadItems().then(render).catch(() => {}); });

start().catch(() => showAuth());
