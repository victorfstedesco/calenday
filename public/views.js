/* ==========================================================
   Calenday — telas: sidebar e visualizações
   ========================================================== */
const ic = (id, cls = '') => `<svg class="i ${cls}"><use href="#i-${id}"/></svg>`;
const SLOTH = '/logo.svg';

/* ---------- linha de tarefa (usada em todas as listas) ---------- */
function rowSub(it, ds, opts = {}) {
  const bits = [];
  const t = todayStr();
  const r = ds === t ? rolled(it) : null;
  const done = isDone(it, ds);
  if (done) bits.push(`<span class="ok">Feita</span>`);
  else if (r && r.deadline) bits.push(`<span class="red">Prazo venceu ${relDay(r.from)}</span>`);
  else if (r) bits.push(`<span class="soft">${ic('repeat', 'xs')}veio de ${relDay(r.from)}</span>`);
  else if (it.time && ds === t && it.kind === 'event') {
    const diff = toMin(it.time) - nowMin();
    const endM = it.end_time ? toMin(it.end_time) : toMin(it.time) + 60;
    if (diff > 0 && diff <= 180) bits.push(`<span class="blue">${fmtIn(diff)}</span>`);
    else if (diff <= 0 && nowMin() < endM) bits.push(`<span class="blue">agora</span>`);
  } else if (it.time && !it.end_time && it.kind === 'task' && !opts.noTime) {
    bits.push(`<span style="color:${catOf(it).c}">até ${it.time}</span>`);
  }
  if (it.kind === 'task' && isMulti(it) && !done) bits.push(`até ${dayShort(it.end_date)}`);
  if (isRepeating(it) && !opts.compact) bits.push(repeatLabel(it));
  const cl = checklist(it);
  if (cl) bits.push(`${cl.done}/${cl.total}`);
  const note = notePreview(it);
  if (note && !opts.compact) bits.push(`<span class="note">${esc(note)}</span>`);
  if (opts.showDay && it.start_date) bits.push(dayShort(it.start_date));
  return bits.join('<i class="dot">·</i>');
}
function rowRight(it, ds) {
  const r = ds === todayStr() ? rolled(it) : null;
  if (r && r.deadline && !isDone(it, ds)) return `<button class="link-btn" data-act="today">Remarcar ${ic('arrow', 'xs')}</button>`;
  if (it.time && it.kind === 'event') return `<b>${it.time}</b>${it.end_time ? `<span>– ${it.end_time}</span>` : ''}`;
  if (it.time && it.end_time) return `<b>${it.time}</b><span>– ${it.end_time}</span>`;
  const d = durationOf(it);
  if (d) return `<span>~${fmtDur(d)}</span>`;
  if (it.time) return `<span>${it.time}</span>`;
  return '';
}
function rowHtml(it, ds, opts = {}) {
  const done = isDone(it, ds || todayStr());
  const sel = S.openItem && S.openItem.id === it.id;
  const drag = !isRepeating(it) && opts.drag !== false;
  return `<div class="row${done ? ' done' : ''}${sel ? ' sel' : ''}${it.priority === 2 ? ' prio' : ''}" data-id="${it.id}" data-ds="${ds || ''}" ${drag ? 'draggable="true"' : ''}>
    <button class="ck${done ? ' on' : ''}" data-act="check" aria-label="${done ? 'Desmarcar' : 'Concluir'}"><svg><use href="#i-check"/></svg></button>
    ${opts.noIcon ? '' : catIcon(catKey(it), 30)}
    <div class="rt"><span class="ttl">${esc(it.title)}${it.priority === 2 ? ic('flag', 'xs prio-f') : ''}<i class="strike"></i></span><small>${rowSub(it, ds, opts)}</small></div>
    <div class="rr">${rowRight(it, ds)}</div>
    ${opts.actions ? `<div class="ra">${opts.actions}</div>` : `<div class="ra"><button class="mini" data-act="move" title="Mudar dia">${ic('cal')}</button></div>`}
  </div>`;
}

/* ---------- anel de progresso ---------- */
function ringSvg(done, total, size = 18) {
  const r = (size - 3) / 2, c = 2 * Math.PI * r, p = total ? done / total : 0;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(29,42,34,.1)" stroke-width="2.5"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#2F8A57" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`;
}

/* ==========================================================
   SIDEBAR VIVA
   ========================================================== */
function galhoHtml(done, total) {
  const n = Math.min(total, 10);
  const x0 = 22, x1 = 214;
  let leaves = '';
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? (x0 + x1) / 2 : x0 + i * (x1 - x0) / (n - 1);
    const y = 9 + 3 * Math.sin(Math.PI * x / 236) - 1.5;
    const on = i < Math.round(done * n / (total || 1));
    leaves += `<path class="lf${on ? ' on' : ''}" d="M${x.toFixed(1)} ${y.toFixed(1)} c-2 -8 4 -12 10 -11 c0 6 -4 11 -10 11z"/>`;
  }
  const p = total ? done / total : 0;
  const all = total > 0 && done === total;
  const hand = 16 + p * (x1 - 8);
  return `<div class="galho${all ? ' sleep' : ''}" id="galho" title="${done} de ${total}">
    <svg class="br" viewBox="0 -14 236 44"><path d="M4 9 C 60 13, 150 13, 232 7" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/><path d="M170 11 c 6 -6 12 -8 18 -8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>${leaves}</svg>
    <img class="sl" id="sloth" src="${SLOTH}" alt="" style="left:${(hand - 36.2).toFixed(1)}px">
    <span class="zz"><i>z</i><i>z</i></span>
    <div class="cap">${total ? `${done} de ${total} folha${total === 1 ? '' : 's'}${all ? ' · dia fechado' : ' · sem pressa'}` : 'Nenhuma folha hoje'}</div>
  </div>`;
}

function renderSidebar() {
  const t = todayStr();
  const st = dayStats(t);
  const now = nowMin();
  const d = new Date();
  // próximo compromisso com horário
  const next = st.list.filter(it => it.time && !isDone(it, t) && toMin(it.time) >= now - 5)
    .sort((a, b) => a.time.localeCompare(b.time))[0];
  const ahead = st.list.filter(it => !isDone(it, t)).reduce((s, it) => s + durationOf(it), 0);
  const segs = st.list.map(it => {
    const on = it.time && toMin(it.time) <= now && now < (it.end_time ? toMin(it.end_time) : toMin(it.time) + 60);
    return `<i class="${isDone(it, t) ? 'ok' : on ? 'pr' : ''}"></i>`;
  }).join('') || '<i></i>';

  // micro visualizações
  const timed = st.list.filter(it => it.time);
  const tline = timed.map(it => `<i style="left:${Math.max(0, Math.min(100, (toMin(it.time) - 420) / 960 * 100))}%;background:${catOf(it).c}"></i>`).join('')
    + `<b style="left:${Math.max(0, Math.min(100, (now - 420) / 960 * 100))}%"></b>`;
  const ws = weekStart(new Date());
  const counts = [...Array(7)].map((_, i) => itemsOn(ymd(addDays(ws, i))).length);
  const mx = Math.max(1, ...counts);
  const spark = counts.map((c, i) => `<i class="${ymd(addDays(ws, i)) === t ? 'td' : ''}" style="height:${3 + c / mx * 11}px"></i>`).join('');
  let mdots = '';
  for (let i = 0; i < 28; i++) {
    const ds = ymd(addDays(ws, i));
    const c = itemsOn(ds).length;
    mdots += `<i class="${ds === t ? 'td' : ''}" style="opacity:${c ? Math.min(1, .3 + c * .15) : .15}"></i>`;
  }
  const { days } = streak();
  const strk = [...Array(7)].map((_, i) => `<i class="${days.has(shift(t, i - 6)) ? 'on' : ''}"></i>`).join('');
  const undated = S.items.filter(it => isUndated(it) && !isDone(it)).length;
  const pending = st.total - st.done;

  const nav = (v, icon, label, extra) => `<button class="nav${S.view === v ? ' on' : ''}" data-go="${v}">${ic(icon)}<span class="nl">${label}</span>${extra || ''}</button>`;

  const cats = Object.entries(CATS).map(([k, c]) => {
    const list = st.list.filter(it => catKey(it) === k);
    const dn = list.filter(it => isDone(it, t)).length;
    const pct = list.length ? dn / list.length * 100 : 0;
    const allCount = S.items.filter(it => catKey(it) === k && !isDone(it, t)).length;
    return `<button class="nav cat${S.cat === k ? ' on' : ''}" data-cat="${k}">
      <span class="cat-mini" style="background:${c.t}"><img src="/icons/categorias/${k}.png" alt=""></span><span class="nl">${c.n}</span>
      <span class="rg">${list.length ? `${dn}/${list.length}` : (allCount || '')}</span>
      ${list.length ? `<i class="donut" style="background:conic-gradient(${c.c} ${pct}%, ${c.t} 0)"></i>` : ''}
    </button>`;
  }).join('');

  const name = (S.user && S.user.username) || 'Você';
  $('sb').innerHTML = `
    <div class="ws"><img src="${SLOTH}" alt="" width="34"><b>Calenday</b></div>
    <div class="nowc" data-go="day" data-day="${t}">
      <div class="t1"><b>${pad(d.getHours())}:${pad(d.getMinutes())}</b><span>${DOW_LONG[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}</span></div>
      <div class="nx">${next
        ? `<i class="pulse" style="background:${catOf(next).c}"></i><span class="nt-t">${esc(next.title)}</span><em>${toMin(next.time) - now <= 0 ? 'agora' : fmtIn(toMin(next.time) - now)}</em>`
        : `<i class="pulse idle"></i><span class="nt-t muted">Nada marcado pela frente</span>`}</div>
      <div class="segs">${segs}</div>
      <div class="t3">${st.total ? `${st.done} de ${st.total}` : 'Dia livre'}${ahead ? ` · ~${fmtDur(ahead)} pela frente` : ''}</div>
    </div>
    ${nav('list', 'list', 'Lista', `<span class="ct">${pending || ''}</span>`)}
    ${nav('day', 'day', 'Dia', `<span class="tline">${tline}</span>`)}
    ${nav('week', 'week', 'Semana', `<span class="spark">${spark}</span>`)}
    ${nav('month', 'month', 'Mês', `<span class="mdots">${mdots}</span>`)}
    ${nav('undated', 'inbox', 'Sem data', `<span class="ct">${undated || ''}</span>`)}
    ${nav('done', 'done', 'Concluídas', `<span class="strk">${strk}</span>`)}
    <div class="sbh">Categorias <span>hoje</span></div>
    ${cats}
    <div class="sp"></div>
    ${galhoHtml(st.done, st.total)}
    <button class="cmd" data-search>${ic('search')}<span>Ações rápidas</span><kbd>⌘K</kbd></button>
    <button class="me${S.view === 'settings' ? ' on' : ''}" data-go="settings"><span class="av">${esc(name[0].toUpperCase())}</span><span>${esc(name)}</span>${ic('gear')}</button>`;
}

/* ==========================================================
   CABEÇALHO DAS TELAS
   ========================================================== */
function viewHead(title, sub, right = '') {
  return `<header class="vh">
    <div class="vh-l"><h1>${title}</h1>${sub ? `<div class="vh-sub">${sub}</div>` : ''}</div>
    <div class="vh-r">${right}<button class="search-btn" data-search>${ic('search')}<span>Buscar</span><kbd>/</kbd></button><button class="btn btn-dark new-btn" data-new>${ic('plus')}<span>Nova tarefa</span><kbd>N</kbd></button></div>
  </header>`;
}
const navArrows = (prev, next, todayLabel = 'Hoje') => `<div class="arrows"><button class="sq" data-nav="${prev}">${ic('left')}</button><button class="sq" data-nav="${next}">${ic('right')}</button><button class="pill-btn" data-nav="today">${todayLabel}</button></div>`;

function pushCard() {
  if (S.pushOn || store('pushDismiss') === todayStr() || !('PushManager' in window)) return '';
  if (typeof Notification !== 'undefined' && Notification.permission === 'denied') return '';
  return `<div class="push-card">${ic('bell')}<div><b>Avisos neste aparelho</b><small>Lembretes chegam na hora certa, mesmo com o app fechado.</small></div><button class="btn btn-dark btn-sm" data-act="push">Ativar</button><button class="sq" data-act="push-x" aria-label="Agora não">${ic('x')}</button></div>`;
}

/* ==========================================================
   LISTA
   ========================================================== */
function applyFilter(list) {
  let out = list;
  if (S.cat) out = out.filter(it => catKey(it) === S.cat);
  if (S.filter === 'prio') out = out.filter(it => it.priority === 2);
  if (S.filter === 'time') out = out.filter(it => it.time);
  if (S.filter === 'repeat') out = out.filter(isRepeating);
  return out;
}

function stripHtml(selected) {
  const t = todayStr();
  let h = '';
  for (let i = 0; i < 14; i++) {
    const ds = shift(t, i);
    const d = parse(ds);
    const list = itemsOn(ds, { withRolled: i === 0 });
    const bars = list.slice(0, 6).map(it => `<i style="background:${catOf(it).c};opacity:${isDone(it, ds) ? .35 : 1}"></i>`).join('');
    const prazos = list.filter(it => it.kind === 'task' && it.time).length;
    const wk = d.getDay() === 0 || d.getDay() === 6;
    h += `<button class="sd${i === 0 ? ' td' : ''}${ds === selected ? ' on' : ''}${wk ? ' wk' : ''}" data-strip="${ds}" title="${dayShort(ds)} · ${list.length} tarefa${list.length === 1 ? '' : 's'}">
      <span class="bars">${bars || '<i class="none"></i>'}</span>
      <span class="dw">${i === 0 ? 'hoje' : DOW[d.getDay()]}</span><b>${d.getDate()}</b>
      <span class="pz">${prazos ? '•'.repeat(Math.min(prazos, 3)) : ''}</span>
    </button>`;
  }
  return `<div class="strip">${h}</div>`;
}

function renderList(root) {
  const t = todayStr();
  const st = dayStats(t);
  const todayAll = applyFilter(st.list);
  const pend = todayAll.filter(it => !isDone(it, t)).sort(sortByTime);
  const feitas = todayAll.filter(it => isDone(it, t));

  const allCount = S.items.filter(it => !isUndated(it)).length;
  const fl = (k, label, n) => `<button class="${S.filter === k ? 'on' : ''}" data-filter="${k}">${label}${n != null ? ` <span>${n}</span>` : ''}</button>`;
  const upcoming = [];
  for (let i = 0; i < 14; i++) upcoming.push(...itemsOn(shift(t, i), { withRolled: i === 0 }));
  const uniq = [...new Map(upcoming.map(it => [it.id, it])).values()];

  let h = viewHead(`Lista`, `${ringSvg(st.done, st.total)}<span>${st.done} de ${st.total} hoje</span>`);
  h += stripHtml(null);
  h += `<div class="filters"><div class="seg">${fl('all', 'Todas', uniq.length)}${fl('prio', 'Principais', uniq.filter(i => i.priority === 2).length)}${fl('time', 'Com horário', uniq.filter(i => i.time).length)}${fl('repeat', 'Repetem', uniq.filter(isRepeating).length)}</div>
    <span class="grow"></span>${S.cat ? `<button class="chip-x" data-cat="${S.cat}">${CATS[S.cat].n} ${ic('x', 'xs')}</button>` : ''}</div>`;
  h += pushCard();

  // Hoje
  const next = pend.find(it => it.time && it.kind === 'event' && toMin(it.time) > nowMin());
  h += `<section class="grp open">
    <div class="gh"><b>Hoje</b><span>${dayLong(t).replace(/^\w+, /, m => m)}</span><span class="n">${pend.length || ''}</span><span class="grow"></span>${next ? `<span class="next-pill"><i></i>${esc(next.title)} <em>${fmtIn(toMin(next.time) - nowMin())}</em></span>` : ''}</div>
    <div class="rows" data-day="${t}">${pend.map(it => rowHtml(it, t)).join('')}</div>
    ${!pend.length ? (st.total ? '' : emptyDay()) : ''}
    <button class="add-row" data-new data-day="${t}">${ic('plus')}<span>Adicionar em Hoje…</span></button>
    ${feitas.length ? `<div class="sub-grp${S.expanded.has('feitas') ? ' open' : ''}">
      <button class="gh sm" data-toggle="feitas">${ic('right', 'chev')}<b>Feitas hoje</b><span class="n">${feitas.length}</span></button>
      <div class="rows">${feitas.map(it => rowHtml(it, t)).join('')}</div></div>` : ''}
  </section>`;

  // próximos dias, recolhidos com resumo
  for (let i = 1; i < 14; i++) {
    const ds = shift(t, i);
    const list = applyFilter(itemsOn(ds)).sort(sortByTime);
    if (!list.length) continue;
    const open = S.expanded.has(ds) || (i === 1 && !S.expanded.has('x' + ds) && pend.length === 0);
    const timedFirst = list.find(it => it.time);
    const summary = [timedFirst ? `${esc(timedFirst.title)} ${timedFirst.time}` : '', `${list.length} tarefa${list.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
    const dots = [...new Set(list.map(it => catOf(it).c))].slice(0, 4).map(c => `<i style="background:${c}"></i>`).join('');
    h += `<section class="grp${open ? ' open' : ''}">
      <button class="gh" data-toggle="${ds}">${ic('right', 'chev')}<b>${dayName(ds)}</b><span>${dayShort(ds).replace(/^\S+ /, '')}</span><span class="grow"></span><span class="sum">${summary}</span><span class="cdots">${dots}</span></button>
      <div class="rows" data-day="${ds}">${list.map(it => rowHtml(it, ds)).join('')}</div>
    </section>`;
  }
  root.innerHTML = `<div class="view list-view">${h}</div>`;
}

function emptyDay() {
  return `<div class="empty-day"><img src="${SLOTH}" alt="" width="84"><b>Dia livre</b><span>Nada marcado para hoje.</span></div>`;
}

/* ==========================================================
   DIA (régua de horas)
   ========================================================== */
function assignLanes(blocks) {
  const lanes = [];
  for (const b of blocks.sort((a, b) => a.s - b.s)) {
    let l = lanes.findIndex(end => end <= b.s);
    if (l < 0) { l = lanes.length; lanes.push(0); }
    lanes[l] = b.e; b.lane = l;
  }
  return Math.max(1, lanes.length);
}

function timelineHtml(ds, vertical) {
  const list = itemsOn(ds, { withRolled: ds === todayStr() });
  const timed = list.filter(it => it.time && !(it.kind === 'task' && !it.end_time && !it.duration));
  const flags = list.filter(it => it.time && it.kind === 'task' && !it.end_time && !it.duration);
  const blocks = timed.map(it => {
    const s = toMin(it.time);
    const e = it.end_time ? toMin(it.end_time) : s + (it.duration || 60);
    return { it, s, e: Math.max(e, s + 15) };
  });
  const isToday = ds === todayStr();
  let h0 = 7, h1 = 23;
  for (const b of blocks) { h0 = Math.min(h0, Math.floor(b.s / 60)); h1 = Math.max(h1, Math.ceil(b.e / 60)); }
  for (const f of flags) { h0 = Math.min(h0, Math.floor(toMin(f.time) / 60)); }
  if (isToday) { h0 = Math.min(h0, Math.floor(nowMin() / 60)); h1 = Math.max(h1, Math.ceil(nowMin() / 60)); }
  h1 = Math.min(24, h1);
  const span = (h1 - h0) * 60;
  const pos = m => ((m - h0 * 60) / span * 100).toFixed(3) + '%';
  const lanes = assignLanes(blocks);

  let hours = '';
  for (let h = h0; h <= h1; h++) hours += `<span class="hr" style="${vertical ? 'top' : 'left'}:${pos(h * 60)}"><em>${pad(h % 24)}</em></span>`;

  // lacunas livres a partir de agora (ou do começo do dia)
  let gaps = '';
  const from = isToday ? Math.max(nowMin(), h0 * 60) : h0 * 60;
  const busy = blocks.map(b => [b.s, b.e]).sort((a, b) => a[0] - b[0]);
  let cur = from;
  const pushGap = (a, b) => {
    if (b - a >= 60) gaps += `<div class="gap" style="${vertical ? `top:${pos(a)};height:calc(${pos(b)} - ${pos(a)})` : `left:${pos(a)};width:calc(${pos(b)} - ${pos(a)})`}"><span>livre · ${fmtDur(b - a)}</span></div>`;
  };
  for (const [s, e] of busy) { if (e <= cur) continue; if (s > cur) pushGap(cur, s); cur = Math.max(cur, e); }
  pushGap(cur, h1 * 60);

  const laneSize = 100 / lanes;
  const blk = blocks.map(b => {
    const c = catOf(b.it);
    const done = isDone(b.it, ds);
    const geo = vertical
      ? `top:${pos(b.s)};height:calc(${pos(b.e)} - ${pos(b.s)});left:calc(${b.lane * laneSize}% + 2px);width:calc(${laneSize}% - 4px)`
      : `left:${pos(b.s)};width:calc(${pos(b.e)} - ${pos(b.s)});top:calc(${b.lane * laneSize}% + 3px);height:calc(${laneSize}% - 6px)`;
    return `<div class="blk${done ? ' done' : ''}" data-id="${b.it.id}" data-ds="${ds}" style="${geo};--c:${c.c};--t:${c.t}"><b>${esc(b.it.title)}</b><span>${b.it.time}${b.it.end_time ? ' – ' + b.it.end_time : ''}${done ? ' · feito' : ''}</span></div>`;
  }).join('');
  // bandeiras de prazo em até 2 linhas para não se sobreporem
  const rowsEnd = [-1e9, -1e9];
  const flg = flags.sort((a, b) => a.time.localeCompare(b.time)).map(it => {
    const p = (toMin(it.time) - h0 * 60) / span * 100;
    const w = (String(it.title).length + 10) * .62 + 4;
    let row = 0;
    if (!vertical) { row = rowsEnd[0] <= p ? 0 : rowsEnd[1] <= p ? 1 : 0; rowsEnd[row] = p + w; }
    const flip = !vertical && p + w > 100;
    return `<div class="flagm${isDone(it, ds) ? ' done' : ''}${flip ? ' flip' : ''}" data-id="${it.id}" data-ds="${ds}" style="${vertical ? 'top' : 'left'}:${pos(toMin(it.time))};${vertical ? '' : `top:${2 + row * 26}px;`}--c:${catOf(it).c}">${ic('flag', 'xs')}<span>${esc(it.title)} · até ${it.time}</span></div>`;
  }).join('');
  const nowM = isToday ? `<div class="now" style="${vertical ? 'top' : 'left'}:${pos(nowMin())}"><em>${fromMin(nowMin())}</em></div>` : '';

  return `<div class="tl ${vertical ? 'tl-v' : 'tl-h'}" data-tl="${ds}" data-h0="${h0}" data-h1="${h1}">
    <div class="tl-hours">${hours}</div>
    <div class="tl-track">${gaps}${blk}</div>
    <div class="tl-flags">${flg}</div>
    ${nowM}
  </div>`;
}

function renderDay(root) {
  const ds = S.day;
  const t = todayStr();
  const st = dayStats(ds);
  const list = applyFilter(st.list);
  const untimed = list.filter(it => !it.time && !isDone(it, ds));
  const feitas = list.filter(it => isDone(it, ds));
  const prazos = list.filter(it => it.kind === 'task' && it.time).length;
  const timedN = list.filter(it => it.time).length;
  const title = ds === t ? 'Hoje' : dayName(ds);

  // cabe no dia?
  const fixed = list.filter(it => it.time && it.end_time && !isDone(it, ds)).reduce((s, it) => s + toMin(it.end_time) - toMin(it.time), 0);
  const tasks = list.filter(it => !(it.time && it.end_time) && !isDone(it, ds)).reduce((s, it) => s + (it.duration || 0), 0);
  const startM = ds === t ? Math.max(nowMin(), 7 * 60) : 8 * 60;
  const free = Math.max(0, 23 * 60 - startM);
  const left = Math.max(0, free - fixed - tasks);
  const pf = free ? Math.min(100, fixed / free * 100) : 0, pt = free ? Math.min(100 - pf, tasks / free * 100) : 0;
  const nextEv = list.filter(it => it.time && !isDone(it, ds) && (ds !== t || toMin(it.time) > nowMin())).sort((a, b) => a.time.localeCompare(b.time))[0];
  const tomorrow = itemsOn(shift(ds, 1)).sort(sortByTime);

  let h = viewHead(`${title} <span class="h-sub">${dayLong(ds)}</span>`,
    `<b>${st.done} de ${st.total}</b> feitas ${prazos ? `<i class="dot">·</i>${ic('flag', 'xs')} ${prazos} prazo${prazos === 1 ? '' : 's'}` : ''} ${timedN ? `<i class="dot">·</i>${timedN} com horário` : ''}`,
    `${navArrows('day-prev', 'day-next')}<div class="seg sm"><button class="on">Dia</button><button data-go="week">Semana</button></div>`);
  h += `<div class="tl-wrap">${timelineHtml(ds, !isDesktop())}</div>`;
  h += `<div class="day-cols"><div>
    <section class="grp open"><div class="gh"><b>Sem hora marcada</b><span class="n">${untimed.length || ''}</span></div>
      <div class="rows" data-day="${ds}">${untimed.map(it => rowHtml(it, ds)).join('')}</div>
      <button class="add-row" data-new data-day="${ds}">${ic('plus')}<span>Adicionar em ${title}…</span></button>
    </section>
    ${feitas.length ? `<section class="grp${S.expanded.has('dfeitas') ? ' open' : ''}"><button class="gh sm" data-toggle="dfeitas">${ic('right', 'chev')}<b>Feitas</b><span class="n">${feitas.length}</span></button><div class="rows">${feitas.map(it => rowHtml(it, ds)).join('')}</div></section>` : ''}
  </div>
  <aside class="day-side">
    <div class="ds-card"><h4>Cabe no dia?</h4>
      <div class="fitbar"><i style="width:${pf}%;background:#1D2A22"></i><i style="width:${pt}%;background:#2F8A57"></i></div>
      <div class="fit-leg"><span><i style="background:#1D2A22"></i>Horários ${fmtDur(fixed) || '0'}</span><span><i style="background:#2F8A57"></i>Tarefas ~${fmtDur(tasks) || '0'}</span><span class="grow"></span><span>sobra ${fmtDur(left) || '0'}</span></div>
    </div>
    ${nextEv ? `<div class="ds-card"><h4>A seguir</h4><div class="next-card" data-open="${nextEv.id}" data-ds="${ds}">${catIcon(catKey(nextEv), 32)}<div><b>${esc(nextEv.title)}</b><small>${nextEv.time}${nextEv.end_time ? ' – ' + nextEv.end_time : ''}</small></div>${ds === t ? `<em>${fmtIn(toMin(nextEv.time) - nowMin())}</em>` : ''}</div></div>` : ''}
    <div class="ds-card"><h4>${dayName(shift(ds, 1))}</h4>
      ${tomorrow.length ? tomorrow.slice(0, 5).map(it => `<button class="mini-row" data-open="${it.id}" data-ds="${shift(ds, 1)}"><i style="background:${catOf(it).c}"></i><span>${esc(it.title)}</span><em>${it.time || (durationOf(it) ? '~' + fmtDur(durationOf(it)) : '')}</em></button>`).join('') : '<p class="muted">Nada ainda.</p>'}
    </div>
  </aside></div>`;
  root.innerHTML = `<div class="view day-view">${h}</div>`;
  // rola a régua até agora
  const tl = root.querySelector('.tl-v');
  if (tl && ds === t) { const n = tl.querySelector('.now'); if (n) setTimeout(() => n.scrollIntoView({ block: 'center' }), 0); }
}

/* ==========================================================
   SEMANA
   ========================================================== */
function weekCard(it, ds) {
  const done = isDone(it, ds);
  const c = catOf(it);
  if (it.time && it.kind === 'event') {
    return `<div class="wk-ev${done ? ' done' : ''}" data-id="${it.id}" data-ds="${ds}" style="--c:${c.c};--t:${c.t}" ${isRepeating(it) ? '' : 'draggable="true"'}>
      <span class="tm">${it.time}</span><div><b>${esc(it.title)}</b>${notePreview(it) ? `<small>${esc(notePreview(it))}</small>` : ''}</div></div>`;
  }
  const r = ds === todayStr() ? rolled(it) : null;
  const sub = done ? '' : r && r.deadline ? `<small class="red">Prazo venceu ${relDay(r.from)}</small>`
    : it.time ? `<small style="color:${c.c}">até ${it.time}</small>`
    : durationOf(it) ? `<small>~${fmtDur(durationOf(it))}</small>` : isRepeating(it) ? `<small>${repeatLabel(it)}</small>` : '';
  const gone = !done && ds < todayStr() && rolled(it);
  return `<div class="wk-t${done ? ' done' : ''}${gone ? ' gone' : ''}" data-id="${it.id}" data-ds="${ds}" ${isRepeating(it) ? '' : 'draggable="true"'}>
    <button class="ck${done ? ' on' : ''}" data-act="check"><svg><use href="#i-check"/></svg></button>
    <div><b>${esc(it.title)}<i class="strike"></i></b>${sub}</div>
    ${catIcon(catKey(it), 22)}
  </div>`;
}

function renderWeek(root) {
  const ws = parse(S.week);
  const t = todayStr();
  const days = [...Array(7)].map((_, i) => ymd(addDays(ws, i)));
  let total = 0, done = 0, prazos = 0, timed = 0;
  const cols = days.map(ds => {
    const list = applyFilter(itemsOn(ds, { withRolled: ds === t })).sort(sortByTime);
    const dn = list.filter(it => isDone(it, ds)).length;
    total += list.length; done += dn;
    prazos += list.filter(it => it.kind === 'task' && it.time).length;
    timed += list.filter(it => it.time).length;
    const d = parse(ds);
    const past = ds < t;
    const bars = list.map(it => `<i style="background:${catOf(it).c};opacity:${isDone(it, ds) ? .35 : 1}"></i>`).join('');
    const pend = list.filter(it => !isDone(it, ds));
    const fe = list.filter(it => isDone(it, ds));
    const right = !list.length ? 'livre' : dn === list.length ? `${dn}/${list.length}` : past ? `${dn}/${list.length}` : list.length;
    return `<div class="wcol${ds === t ? ' td' : ''}${past ? ' past' : ''}" data-drop="${ds}">
      <button class="wh" data-strip="${ds}"><span class="dw">${ds === t ? 'hoje' : DOW[d.getDay()]}</span><b>${d.getDate()}</b><span class="grow"></span><span class="n">${right}</span></button>
      <div class="wbars">${bars}</div>
      <div class="wbody">
        ${(past ? fe.length && !pend.length ? fe.map(it => weekCard(it, ds)).join('') : list.map(it => weekCard(it, ds)).join('') : pend.map(it => weekCard(it, ds)).join('') + fe.map(it => weekCard(it, ds)).join(''))}
        <button class="add-row sm" data-new data-day="${ds}">${ic('plus')}<span>Adicionar</span></button>
      </div>
    </div>`;
  }).join('');
  const a = parse(days[0]), b = parse(days[6]);
  const range = a.getMonth() === b.getMonth() ? `${a.getDate()} – ${b.getDate()} ${MON[b.getMonth()]}` : `${a.getDate()} ${MON[a.getMonth()]} – ${b.getDate()} ${MON[b.getMonth()]}`;
  const undated = S.items.filter(it => isUndated(it) && !isDone(it)).sort(sortItems);

  let h = viewHead(`Semana <span class="h-sub">${range}</span>`,
    `<b>${done} de ${total}</b> feitas ${prazos ? `<i class="dot">·</i>${ic('flag', 'xs')} ${prazos} prazo${prazos === 1 ? '' : 's'}` : ''} ${timed ? `<i class="dot">·</i>${timed} com horário` : ''}`,
    `${navArrows('week-prev', 'week-next')}<div class="seg sm"><button data-go="day">Dia</button><button class="on">Semana</button></div>`);
  h += `<div class="week-wrap"><div class="wgrid">${cols}</div>
    <aside class="wk-side" data-drop="">
      <div class="gh"><b>${ic('inbox', 'xs')} Sem data</b><span class="n">${undated.length || ''}</span></div>
      <div class="rows">${undated.map(it => rowHtml(it, '', { compact: true })).join('') || '<p class="muted pad">Nada sem data.</p>'}</div>
    </aside></div>`;
  root.innerHTML = `<div class="view week-view">${h}</div>`;
  if (!isDesktop() && !renderWeek.scrolled) {
    renderWeek.scrolled = true;
    const td = root.querySelector('.wcol.td');
    if (td) setTimeout(() => td.scrollIntoView({ block: 'start' }), 0);
  }
}

/* ==========================================================
   MÊS
   ========================================================== */
function renderMonth(root) {
  const m0 = parse(S.month);
  const t = todayStr();
  const gridStart = weekStart(m0);
  const lastDay = new Date(m0.getFullYear(), m0.getMonth() + 1, 0);
  const weeks = Math.ceil(((lastDay - gridStart) / 864e5 + 1) / 7);
  let cells = '', doneM = 0, totM = 0, prazoM = 0;
  for (let i = 0; i < weeks * 7; i++) {
    const ds = ymd(addDays(gridStart, i));
    const d = parse(ds);
    const inM = d.getMonth() === m0.getMonth();
    const list = applyFilter(itemsOn(ds, { withRolled: ds === t })).sort(sortByTime);
    const dn = list.filter(it => isDone(it, ds)).length;
    if (inM) { doneM += dn; totM += list.length; prazoM += list.filter(it => it.kind === 'task' && it.time).length; }
    const bars = list.slice(0, 8).map(it => `<i style="background:${catOf(it).c};opacity:${isDone(it, ds) ? .35 : 1}"></i>`).join('');
    const past = ds < t;
    let body;
    if (past && list.length && dn === list.length) body = `<span class="all-done">${ic('done', 'xs')}tudo feito</span>`;
    else body = list.slice(0, 3).map(it => `<span class="ml${isDone(it, ds) ? ' done' : ''}">${it.time ? `<em>${it.time}</em>` : `<i style="background:${catOf(it).c}"></i>`}${esc(it.title)}</span>`).join('')
      + (list.length > 3 ? `<span class="more">+${list.length - 3} tarefa${list.length - 3 === 1 ? '' : 's'}</span>` : '');
    cells += `<button class="mc${inM ? '' : ' out'}${ds === t ? ' td' : ''}${ds === S.day ? ' on' : ''}${past ? ' past' : ''}" data-mday="${ds}" data-drop="${ds}">
      <span class="mh"><b>${d.getDate()}</b><span class="n">${list.length ? (past ? `${dn}/${list.length}` : list.length) : ''}</span></span>
      <span class="mbars">${bars}</span>${body}</button>`;
  }
  const sel = S.day;
  const sst = dayStats(sel);
  const pend = sst.list.filter(it => !isDone(it, sel)).sort(sortByTime);
  const fe = sst.list.filter(it => isDone(it, sel));
  let h = viewHead(`${MONTHS[m0.getMonth()][0].toUpperCase() + MONTHS[m0.getMonth()].slice(1)} <span class="h-sub">${m0.getFullYear()}</span>`,
    `<b>${doneM} de ${totM}</b> feitas no mês ${prazoM ? `<i class="dot">·</i>${ic('flag', 'xs')} ${prazoM} prazo${prazoM === 1 ? '' : 's'}` : ''}`,
    navArrows('month-prev', 'month-next'));
  h += `<div class="month-wrap"><div class="mgrid"><div class="mdow">${['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map(x => `<span>${x}</span>`).join('')}</div><div class="mcells" style="grid-template-rows:repeat(${weeks},1fr)">${cells}</div></div>
    <aside class="m-side">
      <div class="ms-h"><div><b>${dayName(sel)}</b><span>${dayLong(sel)}</span></div><button class="sq" data-strip="${sel}" title="Abrir dia">${ic('arrow')}</button></div>
      <div class="ms-p">${ringSvg(sst.done, sst.total, 16)}<span>${sst.done} de ${sst.total}</span></div>
      <div class="rows" data-day="${sel}">${pend.map(it => rowHtml(it, sel, { compact: true })).join('')}${fe.map(it => rowHtml(it, sel, { compact: true })).join('')}</div>
      <button class="add-row" data-new data-day="${sel}">${ic('plus')}<span>Adicionar em ${dayShort(sel)}…</span></button>
    </aside></div>`;
  root.innerHTML = `<div class="view month-view">${h}</div>`;
}

/* ==========================================================
   SEM DATA
   ========================================================== */
function renderUndated(root) {
  const list = applyFilter(S.items.filter(it => isUndated(it) && !isDone(it))).sort(sortItems);
  const groups = {};
  for (const it of list) (groups[catKey(it) || 'none'] ||= []).push(it);
  const acts = `<button class="mini txt" data-act="today">Hoje</button><button class="mini txt" data-act="tomorrow">Amanhã</button>`;
  let h = viewHead(`Sem data <span class="h-sub">${list.length || ''}</span>`, `nada aqui vence`);
  if (!list.length) h += `<div class="empty-day big"><img src="${SLOTH}" alt="" width="96"><b>Tudo com dia</b><span>Nada esperando por uma data.</span></div>`;
  for (const [k, items] of Object.entries(groups)) {
    const c = CATS[k] || NO_CAT;
    h += `<section class="grp open"><div class="gh"><b>${c.n}</b><span class="n">${items.length}</span></div>
      <div class="rows swipe" data-day="">${items.map(it => rowHtml(it, '', { actions: acts })).join('')}</div></section>`;
  }
  h += `<button class="add-row" data-new data-day="none">${ic('plus')}<span>Adicionar sem data…</span></button>`;
  root.innerHTML = `<div class="view undated-view">${h}</div>`;
}

/* ==========================================================
   CONCLUÍDAS
   ========================================================== */
function renderDone(root) {
  const t = todayStr();
  const byDay = {};
  for (const it of S.items) for (const c of it.completions || []) if (c >= shift(t, -90)) (byDay[c] ||= []).push(it);
  const { n } = streak();
  const days = Object.keys(byDay).sort().reverse();
  const total30 = days.filter(d => d >= shift(t, -29)).reduce((s, d) => s + byDay[d].length, 0);
  let chart = '';
  const counts = [...Array(14)].map((_, i) => (byDay[shift(t, i - 13)] || []).length);
  const mx = Math.max(1, ...counts);
  counts.forEach((c, i) => { chart += `<span class="cb${i === 13 ? ' td' : ''}" title="${dayShort(shift(t, i - 13))}: ${c}"><i style="height:${c ? 8 + c / mx * 52 : 3}px"></i><em>${DOW[parse(shift(t, i - 13)).getDay()][0]}</em></span>`; });
  let h = viewHead('Concluídas', `${total30} nos últimos 30 dias`);
  h += `<div class="done-top"><div class="stat"><b>${n}</b><span>dia${n === 1 ? '' : 's'} seguido${n === 1 ? '' : 's'}</span></div><div class="stat"><b>${(byDay[t] || []).length}</b><span>hoje</span></div><div class="chart">${chart}</div></div>`;
  if (!days.length) h += `<div class="empty-day big"><img src="${SLOTH}" alt="" width="96"><b>Nada concluído ainda</b><span>O que você terminar aparece aqui.</span></div>`;
  for (const ds of days) {
    h += `<section class="grp open"><div class="gh"><b>${dayName(ds)}</b><span>${dayShort(ds).replace(/^\S+ /, '')}</span><span class="n">${byDay[ds].length}</span></div>
      <div class="rows">${byDay[ds].map(it => rowHtml(it, isRepeating(it) ? ds : ds, { compact: true, drag: false })).join('')}</div></section>`;
  }
  root.innerHTML = `<div class="view done-view">${h}</div>`;
}

/* ==========================================================
   AJUSTES
   ========================================================== */
function renderSettings(root) {
  const s = S.settings || { digestEnabled: true, digestMorningTime: '07:00', digestSplitTime: '14:00' };
  const u = S.user || {};
  const perm = typeof Notification !== 'undefined' ? Notification.permission : 'default';
  const pushState = S.pushOn ? '<span class="on-pill"><i></i>Ativados</span>'
    : perm === 'denied' ? '<span class="muted">Bloqueados no navegador</span>'
    : `<button class="btn btn-sm btn-dark" data-act="push">Ativar</button>`;
  const counts = Object.fromEntries(Object.keys(CATS).map(k => [k, S.items.filter(it => catKey(it) === k).length]));
  const h = viewHead('Ajustes', '') + `
  <div class="settings">
    <section class="set-card">
      <div class="set-me"><span class="av lg">${esc((u.username || 'V')[0].toUpperCase())}</span><div><b>${esc(u.username || '')}</b><small>${esc(u.email || 'sem email')}</small></div></div>
    </section>
    <h3>Avisos</h3>
    <section class="set-card">
      <div class="set-row"><div><b>Notificações neste aparelho</b><small>Push no horário de cada tarefa.</small></div>${pushState}</div>
      <div class="set-row"><div><b>Resumo diário por email</b><small>Só chega quando há algo pendente.</small></div><button class="sw${s.digestEnabled ? ' on' : ''}" data-set="digestEnabled" aria-label="Resumo diário"><i></i></button></div>
      <div class="set-row${s.digestEnabled ? '' : ' off'}"><div><b>Manhã</b></div><input type="time" class="time-in" data-set="digestMorningTime" value="${s.digestMorningTime}"></div>
      <div class="set-row${s.digestEnabled ? '' : ' off'}"><div><b>Tarde</b></div><input type="time" class="time-in" data-set="digestSplitTime" value="${s.digestSplitTime}"></div>
    </section>
    <h3>Categorias</h3>
    <section class="set-card">${Object.entries(CATS).map(([k, c]) => `<div class="set-row">${catIcon(k, 32)}<div><b>${c.n}</b></div><span class="muted">${counts[k] || 0}</span><i class="swatch" style="background:${c.c}"></i></div>`).join('')}</section>
    <h3>Conta</h3>
    <section class="set-card"><button class="set-row danger" data-act="logout"><div><b>Sair</b></div>${ic('out')}</button></section>
  </div>`;
  root.innerHTML = `<div class="view settings-view">${h}</div>`;
}
