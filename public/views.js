/* ==========================================================
   Calenday — telas (fiel ao Cape): sidebar, Lista, Dia, Semana,
   Mês, Sem data, Concluídas, Ajustes e o detalhe da tarefa
   ========================================================== */
const ic = (id, cls = '') => `<svg class="i ${cls}"><use href="#i-${id}"/></svg>`;
const CHECK = '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>';
const SLOTH = '/logo.svg';
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const tarefas = n => plural(n, 'tarefa', 'tarefas');

/* anel de progresso pequeno (cabeçalho) */
function ringSvg(done, total, size = 18) {
  const r = (size - 3) / 2, c = 2 * Math.PI * r, p = total ? done / total : 0;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(29,42,34,.1)" stroke-width="2.5"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#2F8A57" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`;
}

/* ---------- informações de uma tarefa ---------- */
const cc = it => catOf(it).c;
function isOverdue(it, ds) {
  const r = ds === todayStr() ? rolled(it) : null;
  if (r && r.deadline) return true;
  return ds === todayStr() && hasTimeDue(it) && !isRepeating(it) && !isDone(it, ds) && toMin(it.time) < nowMin();
}
const minsLeftLabel = min => min <= 0 ? 'venceu' : `faltam ${fmtDur(min)}`;
/* progressbar + texto da tarefa que se repete do Dia até o prazo */
function segBar(sg) {
  return `<span class="trk${sg.pos === 'e' ? ' end' : ''}"><i style="width:${Math.round(sg.i / sg.n * 100)}%"></i></span>`;
}
function segMeta(it, ds, sg, short) {
  const D = '<span class="dot">·</span>';
  /* Semana: textos curtos; sem espaço, fica só a barra (nunca reticências) */
  if (short) return `${segBar(sg)}<span class="lb${sg.pos === 'e' ? ' last' : ''}">${sg.pos === 'e' ? `${ic('flag', 's12')}Fim` : sg.pos === 'm' ? `${sg.i} de ${sg.n}` : 'Início'}</span>`;
  if (sg.pos === 'e') return `${segBar(sg)}<span class="s last">${ic('flag', 's12')}Último dia</span>`;
  if (sg.pos === 'm') return `${segBar(sg)}<span>Continua</span>${D}<span>${sg.i} de ${sg.n}</span>`;
  const left = diffDays(ds, it.end_date);
  return `${segBar(sg)}<span>Início</span>${D}<span>até ${dueDayWord(it.end_date)}</span>${sg.cur && ds === todayStr() ? `${D}<span>${left === 1 ? 'falta 1 dia' : `faltam ${left} dias`}</span>` : ''}`;
}
/* "dom" se o prazo cai nos próximos 6 dias, senão "dom, 20 dez" */
const dueDayWord = ds => diffDays(todayStr(), ds) <= 6 ? DOW[parse(ds).getDay()] : dayShort(ds);
/* meta (linha de baixo) de uma tarefa num dia */
function rowMeta(it, ds, opts = {}) {
  const t = todayStr();
  if (it.pending) return `<span class="s pend">${ic('cloud', 's12')}envia quando a conexão voltar</span>`;
  const sg = !isDone(it) ? dueSeg(it, ds) : null;
  if (sg) return segMeta(it, ds, sg) + (opts.cont ? '' : (() => { const cl = checklist(it); return cl ? `<span class="dot">·</span><span class="s">${ic('done', 's12')}${cl.done}/${cl.total}</span>` : ''; })());
  const bits = [];
  const done = isDone(it, ds);
  const r = ds === t ? rolled(it) : null;
  const pd = perDay(it);
  if (done && !pd) {
    const at = doneAt(it, ds);
    bits.push(`<span class="s" style="color:var(--saude)">${at ? `Feita às ${at}` : 'Feita'}</span>`);
  } else if (r && r.deadline) {
    bits.push(`<span class="s" style="color:var(--red)">Prazo venceu ${relDay(r.from)}</span>`);
  } else if (isOverdue(it, ds)) {
    bits.push(`<span class="s" style="color:var(--red)">Prazo venceu às ${it.time}</span>`);
  } else if (r && S.prefs.showOrigin) {
    bits.push(`<span class="pill">${ic('repeat', 's12')}veio de ${relDay(r.from)}</span>`);
  }
  if (!done && it.kind === 'event' && it.time && ds === t) {
    const diff = toMin(it.time) - nowMin();
    const endM = it.end_time ? toMin(it.end_time) : toMin(it.time) + 60;
    if (diff > 0 && diff <= 240) bits.push(`<span class="s" style="color:${cc(it)}">${fmtIn(diff)}</span>`);
    else if (diff <= 0 && nowMin() < endM) bits.push(`<span class="s" style="color:${cc(it)}">agora</span>`);
  }
  if (!done && hasTimeDue(it) && !isOverdue(it, ds) && !opts.noDue) {
    bits.push(`<span class="s" style="color:${cc(it)}">até ${it.time}</span>`);
    if (ds === t && !isRepeating(it)) bits.push(minsLeftLabel(toMin(it.time) - nowMin()));
  }
  if (!done && hasDateDue(it) && !(r && r.deadline)) {
    const left = diffDays(ds > t ? ds : t, it.end_date);
    if (left <= 0) bits.push(`<span class="s" style="color:var(--red)">vence hoje</span>`);
    else {
      bits.push(`<span class="s" style="color:${left === 1 ? 'var(--red)' : cc(it)}">até ${left === 1 && ds <= t ? 'amanhã' : dueDayWord(it.end_date)}</span>`);
      bits.push(left === 1 ? 'falta 1 dia' : `faltam ${left} dias`);
    }
  }
  if (pd) {
    const n = countOn(it, ds);
    bits.push(`<span class="pips">${[...Array(pd)].map((_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`);
    bits.push(n >= pd ? `<span class="s" style="color:var(--saude)">${n} de ${pd} · meta do dia</span>` : `${n} de ${pd} · clique no círculo soma +1`);
  } else if (it.repeat === 'xweek') {
    bits.push(`${weekCount(it, ds)} de ${it.target || 1} na semana`);
  } else if (isRepeating(it) && !opts.compact) {
    bits.push(`<span class="s">${ic('repeat', 's12')}${repeatLabel(it)}</span>`);
  }
  { const et = isRepeating(it) && !opts.compact ? endTag(it, ds) : ''; if (et) bits.push(et); }
  if (opts.showCat && catKey(it)) bits.push(catOf(it).n);
  const cl = checklist(it);
  if (cl) bits.push(`<span class="s">${ic('done', 's12')}${cl.done}/${cl.total}</span>`);
  const note = notePreview(it);
  if (note && !opts.compact && bits.length < 3) bits.push(`<span class="np">${esc(note)}</span>`);
  if (opts.showDay && it.start_date) bits.push(dayShort(it.start_date));
  return bits.join('<span class="dot">·</span>');
}
/* lado direito: horário, duração ou cadência */
function rowRight(it, ds) {
  const done = isDone(it, ds);
  if (it.time && (it.kind === 'event' || it.end_time)) return `<div class="right${done ? ' soft' : ''}">${it.time}${it.end_time ? `<small>– ${it.end_time}</small>` : ''}</div>`;
  const pd = perDay(it);
  if (pd) {
    const span = toMin(S.prefs.tlEnd) - toMin(S.prefs.tlStart);
    return `<div class="right soft">a cada ${fmtDur(Math.max(15, Math.round(span / pd / 15) * 15))}</div>`;
  }
  const d = durationOf(it);
  if (d) return `<div class="right soft">~${fmtDur(d)}</div>`;
  return `<div class="right soft"></div>`;
}
function rowHtml(it, ds, opts = {}) {
  if (opts.cont) return contRowHtml(it, ds);
  const done = isDone(it, ds);
  const sg = !done ? dueSeg(it, ds) : null;
  const sel = S.openItem && S.openItem.id === it.id;
  const drag = !isRepeating(it) && opts.drag !== false;
  const pd = perDay(it);
  const alert = isOverdue(it, ds) && !done;
  const chk = pd && !done
    ? `<button class="chk" data-act="check" aria-label="Somar uma">${countOn(it, ds) ? `<b>${countOn(it, ds)}</b>` : ''}</button>`
    : `<button class="chk${done ? ' done' : ''}" data-act="check" aria-label="${done ? 'Desmarcar' : 'Concluir'}">${CHECK}</button>`;
  return `<div class="row${done ? ' done' : ''}${sel ? ' sel' : ''}${sg ? ` rep p${sg.pos}${sg.cur ? ' cur' : ''}` : ''}${opts.cls ? ' ' + opts.cls : ''}" data-id="${it.id}" data-ds="${ds || ''}"${drag ? ' draggable="true"' : ''} style="--cc:${cc(it)}" tabindex="-1">
    <span class="grip">${ic('grip')}</span>
    ${chk}
    ${catIcon(catKey(it), 32, { alert })}
    <div class="tt"><div class="t"><span class="x">${esc(it.title)}</span>${it.priority === 2 ? ic('flag', 'flag') : ''}</div><div class="m">${rowMeta(it, ds, opts)}</div></div>
    <div class="acts"><button class="ab" data-act="move" title="Mudar dia">${ic('cal', 's14')}</button><button class="ab" data-act="more" title="Mais">${ic('more', 's14')}</button></div>
    ${rowRight(it, ds)}
  </div>`;
}

/* a mesma tarefa nos dias seguintes até o prazo (Cape 2e): concluir por aqui vale para o dia atual */
function contRowHtml(it, ds) {
  const sel = S.openItem && S.openItem.id === it.id;
  const sg = dueSeg(it, ds);
  return `<div class="row cont rep p${sg.pos}${sel ? ' sel' : ''}" data-id="${it.id}" data-ds="${dueAnchor(it)}" style="--cc:${cc(it)}" tabindex="-1">
    <span class="grip"></span>
    <button class="chk" data-act="check" aria-label="Concluir">${CHECK}</button>
    ${catIcon(catKey(it), 32)}
    <div class="tt"><div class="t"><span class="x">${esc(it.title)}</span></div><div class="m">${segMeta(it, ds, sg)}</div></div>
    <div class="acts"><button class="ab" data-act="move" title="Mudar dia">${ic('cal', 's14')}</button><button class="ab" data-act="more" title="Mais">${ic('more', 's14')}</button></div>
    <div class="right soft"></div>
  </div>`;
}

/* ==========================================================
   SIDEBAR VIVA (13a) e recolhida (2b)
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
  </div>`;
}
function nextTimed(list, ds) {
  const now = nowMin();
  return list.filter(it => it.time && !isDone(it, ds) && (it.end_time ? toMin(it.end_time) : toMin(it.time) + (it.kind === 'event' ? 60 : 0)) > now)
    .sort((a, b) => a.time.localeCompare(b.time))[0];
}
/* com o detalhe aberto a sidebar vira trilho sozinha, para o meio não ficar espremido */
const autoRail = () => !!(S.openItem && S.view !== 'settings') && !S.sbForceOpen;
const railOn = () => isDesktop() && (S.sbCollapsed || autoRail());
function renderSidebar() {
  const sb = $('sb');
  const t = todayStr();
  const st = dayStats(t);
  const undated = S.items.filter(it => isUndated(it) && !isDone(it)).length;
  const pending = st.total - st.done;
  if (railOn()) {
    sb.className = 'sb rail';
    const ri = (v, icon, label, badge) => `<button class="ri${S.view === v ? ' on' : ''}" data-go="${v}" data-tip="${label}" aria-label="${label}">${ic(icon, 's18')}${badge ? `<span class="bd">${badge}</span>` : ''}</button>`;
    sb.innerHTML = `<img class="logo" src="${SLOTH}" alt="Calenday">
      <button class="expand" data-act="sb-toggle" data-tip="Expandir sidebar" aria-label="Expandir sidebar">${ic('sidebar', 's18')}</button>
      ${ri('list', 'list', 'Lista', pending)}${ri('day', 'day', 'Dia')}${ri('week', 'week', 'Semana')}${ri('month', 'month', 'Mês')}${ri('undated', 'inbox', 'Sem data', undated)}${ri('done', 'done', 'Concluídas')}
      <span class="rsep"></span>
      ${catList().map(k => `<button class="rcat${S.cat === k ? ' on' : ''}" data-cat="${k}" data-tip="${esc(CATS[k].n)}"><span style="background:${CATS[k].t}"><img src="/icons/categorias/${CATS[k].icon}.png" alt="" width="15" height="15"></span></button>`).join('')}
      <span class="sp"></span>
      <button class="ri" data-search data-tip="Ações rápidas · ⌘K">${ic('search', 's18')}</button>
      <button class="ri${S.view === 'settings' ? ' on' : ''}" data-go="settings" data-tip="Ajustes"><span class="av">${esc(((S.user && S.user.username) || 'V')[0].toUpperCase())}</span></button>`;
    return;
  }
  sb.className = 'sb';
  const now = nowMin();
  const d = new Date();
  const next = nextTimed(st.list, t);
  const ahead = st.list.filter(it => !isDone(it, t)).reduce((s, it) => s + durationOf(it), 0);
  const segs = st.list.map(it => {
    const on = !isDone(it, t) && it.time && toMin(it.time) <= now && now < (it.end_time ? toMin(it.end_time) : toMin(it.time) + 60);
    return `<i class="${isDone(it, t) ? 'ok' : on ? 'pr' : ''}"></i>`;
  }).join('') || '<i></i>';
  const h0 = toMin(S.prefs.tlStart), h1 = toMin(S.prefs.tlEnd), span = Math.max(60, h1 - h0);
  const pos = m => Math.max(0, Math.min(100, (m - h0) / span * 100));
  const tline = st.list.filter(it => it.time).map(it => {
    const s = toMin(it.time), e = it.end_time ? toMin(it.end_time) : s + (it.kind === 'event' ? 60 : 20);
    return `<i style="left:${pos(s).toFixed(1)}%;width:${Math.max(3, pos(e) - pos(s)).toFixed(1)}%;background:${isDone(it, t) ? 'rgba(47,138,87,.5)' : cc(it)}"></i>`;
  }).join('') + `<b style="left:${pos(now).toFixed(1)}%"></b>`;
  const ws = weekStart(new Date());
  const counts = [...Array(7)].map((_, i) => itemsOn(ymd(addDays(ws, i))).length);
  const mx = Math.max(1, ...counts);
  const spark = counts.map((c, i) => `<i class="${ymd(addDays(ws, i)) === t ? 'td' : ''}" style="height:${c ? Math.round(2 + c / mx * 12) : 2}px"></i>`).join('');
  let mdots = '';
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  for (let i = 0; i < d.getDate() + 4 && i < 35; i++) {
    const ds = ymd(addDays(first, i));
    if (parse(ds).getMonth() !== d.getMonth()) break;
    if (ds === t) { mdots += '<i class="n"></i>'; continue; }
    if (ds > t) { mdots += '<i></i>'; continue; }
    const s2 = dayStats(ds);
    mdots += `<i class="${s2.total && s2.done === s2.total ? 'b' : s2.done ? 'a' : ''}"></i>`;
  }
  const { days } = streak();
  const strk = [...Array(7)].map((_, i) => `<i class="${days.has(shift(t, i - 6)) ? '' : 'o'}"></i>`).join('');
  const nav = (v, icon, label, extra) => `<button class="nav${S.view === v ? ' on' : ''}" data-go="${v}"><span class="l">${ic(icon)}${label}</span>${extra || ''}</button>`;
  const cats = catList().map(k => {
    const c = CATS[k];
    const list = st.list.filter(it => catKey(it) === k);
    const dn = list.filter(it => isDone(it, t)).length;
    const pct = list.length ? Math.round(dn / list.length * 100) : 0;
    const onlyEvent = list.length === 1 && list[0].kind === 'event' && list[0].time && !dn;
    const label = !list.length ? 'livre' : onlyEvent ? list[0].time : `${dn}/${list.length}`;
    return `<button class="cat${S.cat === k ? ' on' : ''}" data-cat="${k}"><span class="l"><span class="cs" style="background:${c.t}"><img src="/icons/categorias/${c.icon}.png" width="17" height="17" alt=""></span>${esc(c.n)}</span>
      <span class="rg${list.length ? '' : ' free'}">${label}${list.length ? `<span class="donut" style="background:conic-gradient(${c.c} 0 ${pct}%,rgba(29,42,34,.1) 0)"></span>` : ''}</span></button>`;
  }).join('');
  const name = (S.user && S.user.username) || 'Você';
  const nextIn = next ? (toMin(next.time) - now <= 0 ? 'agora' : fmtIn(toMin(next.time) - now)) : '';
  sb.innerHTML = `
    <div class="ws"><div class="b"><img class="logo" src="${SLOTH}" alt="">Calenday</div><button class="collapse" data-act="sb-toggle" title="Recolher sidebar" aria-label="Recolher sidebar">${ic('sidebar')}</button></div>
    <button class="nowc" data-go="day" data-day="${t}">
      <div class="t1"><b>${hhmm(d)}</b><small>${dayMid(t)}</small></div>
      ${next ? `<div class="nx"><span class="pulse" style="background:${cc(next)};box-shadow:0 0 0 3px ${tint(cc(next), .25)}"></span><span>${esc(next.title)}</span><em style="color:${cc(next)}">${hasTimeDue(next) ? `até ${next.time}` : nextIn}</em></div>`
        : `<div class="nx idle"><span class="pulse idle"></span><span>Nada marcado pela frente</span></div>`}
      <div class="segs" title="Tarefas de hoje">${segs}</div>
      <div class="t3"><span>${st.total ? '' : 'Dia livre'}</span><span>${ahead ? `~${fmtDur(ahead)} pela frente` : st.total && st.done === st.total ? 'tudo feito' : ''}</span></div>
    </button>
    ${nav('list', 'list', 'Lista', `<span class="c">${pending || ''}</span>`)}
    ${nav('day', 'day', 'Dia', `<span class="tline">${tline}</span>`)}
    ${nav('week', 'week', 'Semana', `<span class="spark">${spark}</span>`)}
    ${nav('month', 'month', 'Mês', `<span class="mdots">${mdots}</span>`)}
    ${nav('undated', 'inbox', 'Sem data', `<span class="c">${undated || ''}</span>`)}
    ${nav('done', 'done', 'Concluídas', `<span class="viz"><span class="strk" title="Sequência">${strk}</span></span>`)}
    <div class="sbh"><span>Categorias · hoje</span><button data-act="new-cat" title="Nova categoria" aria-label="Nova categoria">${ic('plus', 's14')}</button></div>
    ${cats}
    <div class="sp"></div>
    ${galhoHtml(st.done, st.total)}
    <button class="cmd" data-search><span>Ações rápidas</span><span class="k"><kbd>⌘</kbd><kbd>K</kbd></span></button>
    <button class="me${S.view === 'settings' ? ' on' : ''}" data-go="settings"><span class="l"><span class="av">${esc(name[0].toUpperCase())}</span>${esc(name)}</span>${ic('gear')}</button>`;
}

/* ==========================================================
   PEÇAS COMUNS
   ========================================================== */
const draftBadge = () => store('draft') && store('draft').title ? '<span class="draftdot">1</span>' : '';
const primaryBtn = (day) => `<button class="primary" data-new${day ? ` data-day="${day}"` : ''}>${ic('plus')}Nova tarefa<kbd>N</kbd>${draftBadge()}</button>`;
const searchBox = (ph = 'Buscar', key = '/') => `<button class="search" data-search><span>${ic('search', 's14')}${ph}</span><kbd>${key}</kbd></button>`;
const seg = (items, cur, attr) => `<div class="seg">${items.map(([k, label, n]) => `<button class="${cur === k ? 'on' : ''}" data-${attr}="${k}">${label}${n != null ? `<em>${n}</em>` : ''}</button>`).join('')}</div>`;
const catTool = () => `<button class="${S.cat ? 'on' : ''}" data-act="cat-filter">${ic('tag', 's14')}${S.cat ? `<b>${esc(CATS[S.cat].n)}</b>` : 'Categoria'}</button>`;
const applyCat = list => S.cat ? list.filter(it => catKey(it) === S.cat) : list;

function pushCard() {
  if (S.pushOn || !['all', 'push'].includes(notifyWhere())) return '';
  if (store('pushDismiss') || !('PushManager' in window)) return '';
  if (isIOS() && !isStandalone()) return ''; /* no iPhone, avisos só com o app instalado */
  if (typeof Notification !== 'undefined' && Notification.permission === 'denied') return '';
  return `<div class="push-card"><span class="pi2">${ic('bell')}</span><div class="tx"><b>Avisos neste aparelho</b><small>Aviso na hora certa, mesmo com o app fechado.</small></div><button class="btn dark" data-act="push">Ativar</button><button class="ib2" data-act="push-x" aria-label="Agora não">${ic('x', 's14')}</button></div>`;
}

/* ==========================================================
   LISTA (13a / 1k / 11a)
   ========================================================== */
function listFilter(list) {
  let out = applyCat(list);
  if (S.filter === 'prio') out = out.filter(it => it.priority === 2);
  if (S.filter === 'due') out = out.filter(hasDue);
  if (S.filter === 'repeat') out = out.filter(isRepeating);
  return out;
}
function stripHtml() {
  const t = todayStr();
  let h = '';
  for (let i = 0; i < 14; i++) {
    const ds = shift(t, i);
    const d = parse(ds);
    const list = applyCat(itemsOn(ds, { withRolled: i === 0 }));
    const bars = list.slice(0, 6).map(it => `<i class="${isDone(it, ds) ? 'dn' : ''}" style="background:${cc(it)}"></i>`).join('');
    const evs = list.filter(it => it.kind === 'event' && it.time).length;
    const pzs = list.filter(it => hasDue(it) && (hasTimeDue(it) || it.end_date === ds)).length;
    const wk = d.getDay() === 0 || d.getDay() === 6;
    h += `<button class="sday${i === 0 ? ' today' : ''}${wk ? ' off' : ''}" data-strip="${ds}" data-drop="${ds}">
      <span class="tip">${dayShort(ds)} <em>${list.length ? tarefas(list.length) : 'livre'}</em></span>
      <span class="bar">${bars || '<i class="ghost"></i>'}</span>
      <span class="dl"><small>${i === 0 ? 'hoje' : DOW[d.getDay()]}</small><b>${d.getDate()}</b></span>
      <span class="pins">${evs ? '<i class="ev"></i>' : ''}${pzs ? '<i class="pz"></i>' : ''}</span>
    </button>`;
  }
  return `<section class="strip"><div class="days">${h}</div></section>`;
}
function addRow(ds, label) {
  return `<div class="add" data-quick="${ds}"><span class="plus">${ic('plus', 's14')}</span><span class="ph"><input placeholder="${label}" data-quick-in="${ds}" aria-label="${label}" maxlength="200"></span><span class="hint"><span><kbd>#</kbd>categoria</span><span><kbd>!</kbd>principal</span><span><kbd>@</kbd>dia ou hora</span></span></div>`;
}
function collHtml(key, label, sub, list, cont = []) {
  const timed = list.find(it => it.time && it.kind === 'event');
  const summary = [timed ? `${esc(timed.title)} ${timed.time}` : '', list.length ? tarefas(list.length) : '', !list.length && cont.length ? `${esc(cont[0].title)} continua` : ''].filter(Boolean).join(' · ');
  const dots = [...new Set(list.map(cc))].slice(0, 4).map(c => `<i style="background:${c}"></i>`).join('');
  return `<button class="coll" data-toggle="${key}"><span class="l">${ic('right', 'chev s14')}${label}<small>${sub}</small></span><span class="r"><span>${summary}</span><span class="dots">${dots}</span></span></button>`;
}
function renderList(root) {
  const t = todayStr();
  const st = dayStats(t);
  const today = listFilter(st.list);
  const pend = today.filter(it => !isDone(it, t)).sort(sorter());
  const feitas = today.filter(it => isDone(it, t));
  const seen = new Map();
  for (let i = 0; i < 14; i++) for (const it of applyCat(itemsOn(shift(t, i), { withRolled: i === 0 }))) seen.set(it.id, it);
  const all = [...seen.values()];
  const next = pend.find(it => it.kind === 'event' && it.time && toMin(it.time) > nowMin());
  const orderLabel = { mine: 'minha', time: 'horário', cat: 'categoria' }[S.order];
  let h = `<header class="top"><div class="l"><h1>Lista</h1><span class="hsum">${ringSvg(st.done, st.total)}${st.done} de ${st.total} hoje</span></div>
    <div class="r">${searchBox()}${primaryBtn()}</div></header>`;
  h += stripHtml();
  h += `<div class="fr">${seg([['all', 'Todas', all.length], ['prio', 'Principais', all.filter(i => i.priority === 2).length], ['due', 'Com prazo', all.filter(hasDue).length], ['repeat', 'Repetem', all.filter(isRepeating).length]], S.filter, 'filter')}
    <div class="tools">${catTool()}<button data-act="order">${ic('sort', 's14')}Ordem: <b>${orderLabel}</b></button></div></div>`;
  h += '<div class="scroll" id="list-scroll">';
  h += offlineBar() + installBanner() + pushCard();
  h += `<div class="gh"><span class="l">Hoje<small>${dayMid(t)}</small><span class="n">${pend.length || ''}</span></span>${next ? `<span class="nextp" style="background:${catOf(next).t}"><span class="pulse" style="background:${cc(next)};box-shadow:0 0 0 3px ${tint(cc(next), .25)}"></span>${esc(next.title)}<b style="color:${cc(next)}">${fmtIn(toMin(next.time) - nowMin())}</b></span>` : ''}</div>`;
  if (!st.total && !S.cat && S.filter === 'all') {
    h += `<div class="empty"><span class="ring">${ic('check')}</span><b>Hoje está livre</b><p>Nada marcado. Puxe algo de Sem data ou só aproveite.</p></div>`;
  } else if (!pend.length && feitas.length && !S.cat && S.filter === 'all') {
    h += `<div class="empty"><span class="ring">${ic('check')}</span><b>Tudo feito por hoje</b><p>${plural(feitas.length, 'tarefa concluída', 'tarefas concluídas')}. A preguiça agradece.</p></div>`;
  } else {
    h += `<div class="rows" data-day="${t}">${pend.map(it => rowHtml(it, t)).join('')}</div>`;
  }
  h += addRow(t, 'Adicionar em Hoje…');
  if (feitas.length) {
    const open = S.expanded.has('feitas');
    h += `<button class="coll${open ? ' open' : ''}" data-toggle="feitas"><span class="l">${ic('right', 'chev s14')}Feitas hoje<small>${feitas.length}</small></span><span class="r">${open ? '' : esc(feitas.slice(0, 3).map(i => i.title).join(', '))}</span></button>`;
    if (open) h += feitas.map(it => rowHtml(it, t)).join('');
  }
  for (let i = 1; i < 14; i++) {
    const ds = shift(t, i);
    const list = listFilter(itemsOn(ds)).sort(sorter());
    const cont = listFilter(contOn(ds));
    if (!list.length && !cont.length) continue;
    const open = i === 1 ? !S.expanded.has('x' + ds) : S.expanded.has(ds);
    if (open) {
      h += `<button class="gh gtog dayh" data-toggle="${ds}" aria-expanded="true" aria-label="Recolher"><span class="l">${ic('right', 'chev s14')}${i === 1 ? 'Amanhã' : cap(DOW_LONG[parse(ds).getDay()])}<small>${dayMid(ds)}</small><span class="n">${list.length}</span></span></button>`;
      h += `<div class="rows" data-day="${ds}">${list.map(it => rowHtml(it, ds)).join('')}${cont.map(it => contRowHtml(it, ds)).join('')}</div>`;
    } else {
      h += collHtml(ds, dayName(ds), dayMid(ds), list, cont).replace('class="coll"', 'class="coll dayh"');
    }
  }
  h += '</div>';
  root.innerHTML = h;
}
/* painel "Sobrou tempo hoje" (11a) */
function listPanelHtml() {
  const t = todayStr();
  const st = dayStats(t);
  if (st.total - st.done > 0) return '';
  const cand = S.items.filter(it => isUndated(it) && !isDone(it)).sort((a, b) => (durationOf(a) || 99) - (durationOf(b) || 99)).slice(0, 6);
  if (!cand.length) return '';
  return `<div class="panel" style="background:var(--surface)"><div class="sug"><h3>Sobrou tempo hoje</h3><p>Coisas de Sem data que cabem no dia.</p>
    ${cand.map(it => `<div class="sr" data-id="${it.id}" data-ds="">${catIcon(catKey(it), 32)}<div class="tx"><b>${esc(it.title)}</b><small>${[catKey(it) ? catOf(it).n : '', durationOf(it) ? `~${fmtDur(durationOf(it))}` : 'sem tempo', HORIZON[horizonOf(it)].toLowerCase()].filter(Boolean).join(' · ')}</small></div><button class="pull" data-act="today">${ic('arrow', 's12')}Para hoje</button></div>`).join('')}
  </div></div>`;
}

/* ==========================================================
   DIA (7a)
   ========================================================== */
function blocksOf(list) {
  return list.filter(it => it.time && (it.kind === 'event' || it.end_time))
    .map(it => ({ it, s: toMin(it.time), e: it.end_time ? toMin(it.end_time) : toMin(it.time) + 60 }))
    .sort((a, b) => a.s - b.s);
}
function timelineHtml(ds, list) {
  const h0 = Math.floor(toMin(S.prefs.tlStart) / 60), h1 = Math.ceil(toMin(S.prefs.tlEnd) / 60);
  const m0 = h0 * 60, span = Math.max(60, (h1 - h0) * 60);
  const pct = m => Math.max(0, Math.min(100, (m - m0) / span * 100));
  let h = '';
  const stepH = 1; /* com zoom, sempre uma marca por hora */
  for (let hr = h0; hr <= h1; hr += stepH) h += `<span class="hr" style="left:${pct(hr * 60)}%">${pad(hr % 24)}</span><span class="vl" style="left:${pct(hr * 60)}%"></span>`;
  const blocks = blocksOf(list);
  const lanes = [];
  for (const b of blocks) {
    let l = lanes.findIndex(end => end <= b.s);
    if (l < 0) { l = lanes.length; lanes.push(0); }
    lanes[l] = b.e; b.lane = l;
  }
  const nL = Math.max(1, Math.min(2, lanes.length));
  for (const b of blocks) {
    const it = b.it, c = catOf(it), done = isDone(it, ds);
    const lane = Math.min(b.lane, 1);
    const top = 48 + lane * (60 / nL), hgt = 60 / nL - (nL > 1 ? 2 : 0);
    /* o nome e a hora nunca são cortados: se não cabem no bloco, seguem ao lado dele
       e o compromisso seguinte desce de linha (layoutTl, depois de desenhar) */
    h += `<button class="ev${done ? ' done' : ''}" data-open="${it.id}" data-ds="${ds}" style="left:${pct(b.s)}%;width:calc(${Math.max(1.5, pct(b.e) - pct(b.s))}% - 3px);top:${top}px;height:${hgt}px;--ct:${c.t};--cc:${c.c}" title="${esc(it.title)}"><span class="lb"><b>${esc(it.title)}</b><small style="color:${c.c}">${it.time}${it.end_time ? ` – ${it.end_time}` : ''}</small></span></button>`;
  }
  const isToday = ds === todayStr();
  let cur = Math.max(m0, isToday ? nowMin() : m0);
  const gaps = [];
  for (const b of blocks) { if (b.s - cur >= 120) gaps.push([cur, b.s]); cur = Math.max(cur, b.e); }
  if (m0 + span - cur >= 120) gaps.push([cur, m0 + span]);
  gaps.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])).slice(0, 2).forEach(([a, b]) => {
    h += `<span class="free" style="left:${pct(a) + .4}%;width:calc(${pct(b) - pct(a)}% - 6px)">livre · ${fmtDur(b - a)}</span>`;
  });
  let lane2 = '';
  /* as bolinhas de "N vezes ao dia" ficam só na linha da tarefa, fora da linha do tempo */
  for (const it of list.filter(x => hasTimeDue(x) && !perDay(x))) {
    const c = catOf(it);
    lane2 += `<button class="flag${isDone(it, ds) ? ' done' : ''}" data-open="${it.id}" data-ds="${ds}" style="left:${pct(toMin(it.time))}%;background:${c.t};color:${c.c}">${ic('flag', 's12')}${esc(it.title)} · até ${it.time}</button>`;
  }
  h += `<div class="lane2">${lane2}</div>`;
  if (isToday && nowMin() >= m0 && nowMin() <= m0 + span) h += `<span class="now" style="left:${pct(nowMin())}%"><span>${hhmm(new Date())}</span></span>`;
  /* zoom: cada hora tem largura fixa e a faixa corre de lado, como um carrossel */
  return `<div class="tlw"><div class="tl" data-tl="${ds}" data-m0="${m0}" data-span="${span}"><div class="in" style="width:${span / 60 * TL_PXH}px">${h}</div></div>
    <button class="tlnav l" data-tlnav="-1" aria-label="Horas antes">${ic('left', 's14')}</button><button class="tlnav r" data-tlnav="1" aria-label="Horas depois">${ic('right', 's14')}</button>${isToday ? `<button class="tlnow" data-tlnav="now">Agora</button>` : ''}</div>`;
}
function renderDay(root) {
  const ds = S.day;
  const t = todayStr();
  const isToday = ds === t;
  const st = dayStats(ds);
  const list = applyCat(st.list);
  const blocks = blocksOf(list);
  const blockIds = new Set(blocks.map(b => b.it.id));
  const untimed = list.filter(it => !blockIds.has(it.id));
  const pend = untimed.filter(it => !isDone(it, ds)).sort(sorter());
  const feitas = list.filter(it => isDone(it, ds));
  const prazos = list.filter(it => hasDue(it) && !isDone(it, ds)).length;
  const taskMin = pend.reduce((s, it) => s + durationOf(it), 0);
  const windowEnd = toMin(S.prefs.tlEnd);
  const from = isToday ? Math.max(nowMin(), toMin(S.prefs.tlStart)) : toMin(S.prefs.tlStart);
  const avail = Math.max(0, windowEnd - from);
  const schedLeft = blocks.filter(b => !isDone(b.it, ds) && b.e > from).reduce((s, b) => s + (b.e - Math.max(b.s, from)), 0);
  const free = Math.max(0, avail - schedLeft - taskMin);
  const dn = dayName(ds);
  const title = dn === cap(DOW_LONG[parse(ds).getDay()]) ? cap(dayMid(ds).split(',')[0]) : dn;
  const sub = dn === cap(DOW_LONG[parse(ds).getDay()]) ? `${parse(ds).getDate()} de ${MONTHS[parse(ds).getMonth()]}` : dayLong(ds);
  let h = `<header class="top"><div class="l"><h1>${title}<small>${sub}</small></h1><div class="nb"><button class="navbtn" data-nav="day-prev" aria-label="Dia anterior">${ic('left', 's14')}</button><button class="navbtn" data-nav="day-next" aria-label="Próximo dia">${ic('right', 's14')}</button></div>${isToday ? '' : '<button class="todayb" data-nav="today">Hoje</button>'}</div>
    <div class="r">${seg([['day', 'Dia'], ['three', '3 dias'], ['week', 'Semana']], 'day', 'dmode')}${primaryBtn(ds)}</div></header>`;
  if (isMob()) {
    h = mobHeader(title === 'Hoje' || title === 'Amanhã' || title === 'Ontem' ? title : cap(DOW_LONG[parse(ds).getDay()]), `${DOW[parse(ds).getDay()]}, ${parse(ds).getDate()} ${MON[parse(ds).getMonth()]}`, 'day-prev', 'day-next') + agendaSeg('day') + offlineBar();
    h += `<div class="msum"><span><b>${st.done} de ${st.total}</b> feitas</span>${D}<span><b class="g">${fmtDur(free) || '0 min'}</b> livres</span>${taskMin ? `${D}<span>~${fmtDur(taskMin)} de tarefas</span>` : ''}</div>`;
    h += vTimelineHtml(ds, list);
  } else {
  h += `<div class="sumrow"><span><b>${st.done} de ${st.total}</b> feitas</span>${prazos ? `<span>${ic('flag', 's14')}<b>${prazos}</b> prazo${prazos === 1 ? '' : 's'}</span>` : ''}${blocks.length ? `<span>${ic('diamond', 's12')}<b>${blocks.length}</b> com horário</span>` : ''}
    <span class="gr">${taskMin ? `~${fmtDur(taskMin)} de tarefas` : 'tarefas sem tempo'}</span><span><b class="g">${fmtDur(free) || '0 min'}</b> livres</span></div>`;
  h += timelineHtml(ds, list);
  }
  /* Dia igual à Lista: o que tem hora também vira linha, em ordem de horário */
  const timedP = blocks.map(b => b.it).filter(it => !isDone(it, ds));
  let lft = timedP.length ? `<div class="gh"><span class="l">Com horário<span class="n">${timedP.length}</span></span></div>${timedP.map(it => rowHtml(it, ds)).join('')}` : '';
  lft += `<div class="gh"><span class="l">Sem hora marcada<span class="n">${pend.length || ''}</span></span><span class="r">${taskMin ? `~${fmtDur(taskMin)}` : ''}</span></div>`;
  const cont = applyCat(contOn(ds));
  lft += pend.length || cont.length ? pend.map(it => rowHtml(it, ds)).join('') + cont.map(it => contRowHtml(it, ds)).join('') : (st.total ? '' : `<div class="empty sm"><span class="ring">${ic('check')}</span><b>Dia livre</b><p>Clique na linha do tempo para marcar algo.</p></div>`);
  lft += addRow(ds, `Adicionar em ${dn}…`);
  if (feitas.length) {
    const open = S.expanded.has('dfeitas');
    lft += `<button class="coll${open ? ' open' : ''}" data-toggle="dfeitas"><span class="l">${ic('right', 'chev s14')}Feitas${isToday ? ' hoje' : ''}<small>${feitas.length}</small></span><span class="r">${open ? '' : esc(feitas.slice(0, 2).map(it => `${it.title}${doneAt(it, ds) ? ' · ' + doneAt(it, ds) : ''}`).join(', '))}</span></button>`;
    if (open) lft += feitas.map(it => rowHtml(it, ds)).join('');
  }
  const tot = Math.max(1, avail);
  const fitP = m => Math.min(100, m / tot * 100);
  const nx = isToday ? nextTimed(list, ds) : (blocks.find(b => !isDone(b.it, ds)) || {}).it;
  const tm = shift(ds, 1);
  const tmList = applyCat(itemsOn(tm)).sort(sortByTime);
  const lw = loadWord(tm);
  let rgt = `<div><h3>Cabe no dia?</h3><div class="fit"><div class="fitbar"><i style="width:${fitP(schedLeft)}%;background:var(--ink-2)"></i><i style="width:${fitP(taskMin)}%;background:var(--saude)"></i></div>
    <div class="fitleg"><span><em style="background:var(--ink-2)"></em>com horário ${fmtDur(schedLeft) || '0 min'}</span><span><em style="background:var(--saude)"></em>tarefas ~${fmtDur(taskMin) || '0 min'}</span><span><em style="background:rgba(29,42,34,.12)"></em>livre ${fmtDur(free) || '0 min'}</span></div>
    <p>${free > 60 ? 'Cabe com folga. Tarefas sem tempo esticam no que sobrar.' : free > 0 ? 'Cabe, mas apertado. Dá para passar algo para amanhã.' : 'Não cabe tudo. Passe algo para amanhã ou para Sem data.'}</p></div></div>`;
  if (nx) {
    const diff = nx.time ? toMin(nx.time) - nowMin() : 0;
    rgt += `<div><h3>A seguir</h3><button class="nxc" data-open="${nx.id}" data-ds="${ds}">${catIcon(catKey(nx), 36)}<span class="tt"><b>${esc(nx.title)}</b><small>${nx.time}${nx.end_time ? ` – ${nx.end_time}` : ''}${notePreview(nx) ? ' · ' + esc(notePreview(nx)) : ''}</small></span><span class="when" style="color:${cc(nx)}">${isToday ? (hasTimeDue(nx) ? `até ${nx.time}` : fmtIn(Math.max(0, diff))) : nx.time}</span></button></div>`;
  }
  rgt += `<div><h3>${dayName(tm) === 'Amanhã' ? 'Amanhã' : cap(dayMid(tm))}</h3><div class="tm">${tmList.slice(0, 5).map(it => `<button class="r2" data-open="${it.id}" data-ds="${tm}"><span class="l"><i class="d" style="background:${cc(it)}"></i><span>${esc(it.title)}</span></span><small>${it.time || (durationOf(it) ? '~' + fmtDur(durationOf(it)) : '')}</small></button>`).join('') || '<div class="r2"><span class="l"><span style="color:var(--ink-3)">Nada marcado</span></span></div>'}
    <div class="more"><span>${lw === 'livre' ? 'dia livre' : lw === 'quase livre' ? 'dia leve' : lw} · ${tarefas(tmList.length)}</span><button data-go="day" data-day="${tm}">ver →</button></div></div></div>`;
  h += `<div class="cols"><div class="lft">${lft}</div><div class="rgt">${rgt}</div></div>`;
  root.innerHTML = h;
  layoutTl(root);
}
/* linha do tempo com zoom: 1 hora = TL_PXH px. Compromissos que se cruzam vão para linhas diferentes.
   Hoje, a faixa acompanha a linha do agora; se a pessoa passar a mão, para de acompanhar até ela tocar em "Agora". */
const TL_PXH = 200;
const TL = { manual: 0, pos: {} };
function layoutTl(root) {
  const tl = root.querySelector('.tl');
  if (!tl) return;
  const ds = tl.dataset.tl, isToday = ds === todayStr();
  /* compromisso curto com nome comprido: o bloco cresce até o nome caber (em até 2 linhas) */
  tl.querySelectorAll('.ev').forEach(el => {
    const b = el.querySelector('.lb b');
    b.style.whiteSpace = 'nowrap';
    const one = Math.max(b.scrollWidth, el.querySelector('.lb small').scrollWidth) + 24;
    b.style.whiteSpace = '';
    if (one > el.offsetWidth) el.style.minWidth = Math.ceil(Math.min(one, Math.max(170, one / 2 + 16))) + 'px';
  });
  const evs = [...tl.querySelectorAll('.ev')].map(el => ({ el, x: el.offsetLeft, w: el.offsetWidth })).sort((a, b) => a.x - b.x);
  const lanes = [];
  for (const e of evs) {
    let l = lanes.findIndex(end => end + 4 <= e.x);
    if (l < 0) { l = lanes.length; lanes.push(0); }
    lanes[l] = e.x + e.w;
    e.el.style.top = (44 + l * 70) + 'px';
    e.el.style.height = '64px';
  }
  const n = Math.max(1, lanes.length);
  const bottom = 44 + n * 70;
  tl.querySelectorAll('.free').forEach(f => { f.style.top = '44px'; f.style.height = (n * 70 - 6) + 'px'; });
  const l2 = tl.querySelector('.lane2');
  const has2 = l2 && l2.children.length;
  if (l2) l2.style.top = (bottom + 2) + 'px';
  tl.style.height = (bottom + (has2 ? 46 : 8)) + 'px';
  /* posição da faixa */
  if (TL.manual && Date.now() - TL.manual > 120000) TL.manual = 0; /* depois de 2 min parada, volta a acompanhar o agora */
  const follow = isToday && !TL.manual;
  const now = tl.querySelector('.now');
  if (follow && now) tl.scrollLeft = now.offsetLeft - tl.clientWidth * .3;
  else if (TL.pos[ds] != null) tl.scrollLeft = TL.pos[ds];
  else { const first = evs[0]; tl.scrollLeft = first ? first.x - 60 : 0; }
  const wrap = tl.parentElement;
  const edges = () => {
    wrap.classList.toggle('at-start', tl.scrollLeft < 4);
    wrap.classList.toggle('at-end', tl.scrollLeft > tl.scrollWidth - tl.clientWidth - 4);
    wrap.classList.toggle('away', isToday && !!TL.manual);
  };
  edges();
  const mine = () => { if (isToday) TL.manual = Date.now(); };
  tl.addEventListener('wheel', mine, { passive: true });
  tl.addEventListener('pointerdown', mine);
  tl.addEventListener('touchstart', mine, { passive: true });
  tl.addEventListener('scroll', () => { TL.pos[ds] = tl.scrollLeft; edges(); }, { passive: true });
  /* arrastar com o mouse (o toque já corre sozinho) */
  let drag = null;
  tl.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button !== 0) return; drag = { x: e.clientX, s: tl.scrollLeft, moved: false, id: e.pointerId }; });
  tl.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > 4) { drag.moved = true; tl.setPointerCapture(drag.id); tl.classList.add('dragging'); }
    if (drag.moved) tl.scrollLeft = drag.s - dx;
  });
  const end = () => { if (drag && drag.moved) { tl._noClick = true; setTimeout(() => { tl._noClick = false; }, 0); } drag = null; tl.classList.remove('dragging'); };
  tl.addEventListener('pointerup', end);
  tl.addEventListener('pointercancel', end);
}
function tlNav(v) {
  const tl = document.querySelector('.tl');
  if (!tl) return;
  if (v === 'now') { TL.manual = 0; const now = tl.querySelector('.now'); if (now) tl.scrollTo({ left: now.offsetLeft - tl.clientWidth * .3, behavior: 'smooth' }); tl.parentElement.classList.remove('away'); return; }
  if (tl.dataset.tl === todayStr()) TL.manual = Date.now();
  tl.scrollBy({ left: Number(v) * TL_PXH * 3, behavior: 'smooth' });
}

/* ==========================================================
   SEMANA (2a) — Semana / Úteis / 3 dias
   ========================================================== */
function weekDays() {
  if (S.weekMode === 'three') return [0, 1, 2].map(i => shift(S.threeFrom || todayStr(), i));
  const all = [...Array(7)].map((_, i) => shift(S.week, i));
  if (S.weekMode === 'work' || !S.prefs.showWeekend) return all.filter(ds => { const d = parse(ds).getDay(); return d !== 0 && d !== 6; });
  return all;
}
function weekItem(it, ds, cont) {
  const done = !cont && isDone(it, ds);
  const sg = !done ? dueSeg(it, ds) : null;
  if (sg) {
    const sel0 = S.openItem && S.openItem.id === it.id;
    return `<div class="tk rep p${sg.pos}${sg.cur ? ' cur' : ''}${sel0 ? ' sel' : ''}" data-id="${it.id}" data-ds="${dueAnchor(it)}"${sg.cur ? ' draggable="true"' : ''} style="--cc:${cc(it)}">
    <button class="chk" data-act="check" aria-label="Concluir">${CHECK}</button>
    <span class="x"><b>${esc(it.title)}</b><small>${segMeta(it, ds, sg, true)}</small></span></div>`;
  }
  const c = catOf(it);
  const sel = S.openItem && S.openItem.id === it.id;
  const drag = !isRepeating(it);
  if (it.kind === 'event' && it.time) {
    return `<button class="wev${done ? ' done' : ''}${sel ? ' sel' : ''}" data-open="${it.id}" data-id="${it.id}" data-ds="${ds}"${drag ? ' draggable="true"' : ''} style="--ct:${c.t};--cc:${c.c}"><span class="tm2">${it.time}${it.end_time ? `<i>– ${it.end_time}</i>` : ''}</span><span class="x"><b>${esc(it.title)}</b>${notePreview(it) ? `<small>${esc(notePreview(it))}</small>` : ''}</span></button>`;
  }
  const r = ds === todayStr() ? rolled(it) : null;
  const sub = [];
  if (done && !perDay(it)) sub.push(doneAt(it, ds) ? `feita às ${doneAt(it, ds)}` : 'feita');
  else if (r && r.deadline) sub.push(`<span style="color:var(--red)">venceu ${relDay(r.from)}</span>`);
  else if (r && S.prefs.showOrigin) sub.push(`<span class="pill">${ic('repeat', 's12')}${relDay(r.from)}</span>`);
  if (!done && hasTimeDue(it)) sub.push(`<span style="color:${c.c}">até ${it.time}</span>`);
  else if (it.time && it.end_time) sub.push(`${it.time} – ${it.end_time}`);
  if (perDay(it)) sub.push(`${countOn(it, ds)} de ${perDay(it)}`);
  else if (isRepeating(it)) sub.push(`${ic('repeat', 's12')}${repeatLabel(it)}`);
  if (isRepeating(it) && !done) { const et = endTag(it, ds); if (et) sub.push(et); }
  if (!isRepeating(it) && !perDay(it) && durationOf(it) && !done) sub.push(`~${fmtDur(durationOf(it))}`);
  return `<div class="tk${done ? ' done' : ''}${sel ? ' sel' : ''}" data-id="${it.id}" data-ds="${ds}"${drag ? ' draggable="true"' : ''} style="--cc:${c.c}">
    <button class="chk${done ? ' done' : ''}" data-act="check" aria-label="Concluir">${CHECK}</button>
    <span class="x"><b>${esc(it.title)}</b>${sub.length ? `<small>${sub.join('<span class="dot">·</span>')}</small>` : ''}</span>
    ${catIcon(catKey(it), 24, { alert: isOverdue(it, ds) && !done })}</div>`;
}
function renderWeek(root) {
  const t = todayStr();
  const days = weekDays();
  const first = days[0], last = days[days.length - 1];
  const lists = days.map(ds => applyCat(itemsOn(ds, { withRolled: ds === t })));
  const total = lists.flat().length;
  const done = lists.reduce((s, l, i) => s + l.filter(it => isDone(it, days[i])).length, 0);
  const prazos = new Set(lists.flat().filter(hasDue).map(it => it.id)).size;
  const timed = lists.flat().filter(it => it.kind === 'event' && it.time).length;
  const future = days.filter(ds => ds >= t);
  const lightest = future.length > 1 ? future.reduce((a, b) => (itemsOn(b).length < itemsOn(a).length ? b : a)) : null;
  const rangeLabel = parse(first).getMonth() === parse(last).getMonth()
    ? `${parse(first).getDate()} – ${parse(last).getDate()} ${MON[parse(last).getMonth()]}`
    : `${parse(first).getDate()} ${MON[parse(first).getMonth()]} – ${parse(last).getDate()} ${MON[parse(last).getMonth()]}`;
  const prev = S.weekMode === 'three' ? 'three-prev' : 'week-prev', next = S.weekMode === 'three' ? 'three-next' : 'week-next';
  let h = `<header class="top"><div class="l"><h1>${S.weekMode === 'three' ? '3 dias' : 'Semana'}</h1><span class="range">${rangeLabel}</span><div class="nb"><button class="ib" data-nav="${prev}" aria-label="Anterior">${ic('left', 's14')}</button><button class="ib" data-nav="${next}" aria-label="Próxima">${ic('right', 's14')}</button></div><button class="tb" data-nav="today">Hoje</button></div>
    <div class="r">${seg([['week', 'Semana'], ['work', 'Úteis'], ['three', '3 dias']], S.weekMode, 'wmode')}${S.trayCollapsed ? `<button class="ib" data-act="tray-toggle" title="Mostrar Sem data" aria-label="Mostrar Sem data">${ic('inbox', 's14')}</button>` : ''}${primaryBtn()}</div></header>`;
  h += `<div class="sumrow"><span><b>${done} de ${total}</b> feitas</span>${prazos ? `<span>${ic('flag', 's14')}<b>${prazos}</b> prazo${prazos === 1 ? '' : 's'}</span>` : ''}${timed ? `<span>${ic('diamond', 's12')}<b>${timed}</b> com horário</span>` : ''}${lightest ? `<span class="gr">Dia mais leve: <b>${DOW_LONG[parse(lightest).getDay()]}</b></span>` : ''}</div>`;
  h += `<div class="week" style="--n:${days.length}">`;
  days.forEach((ds, i) => {
    const d = parse(ds);
    const list = lists[i].slice().sort((a, b) => (a.kind === 'event' && a.time ? 0 : 1) - (b.kind === 'event' && b.time ? 0 : 1) || sortByTime(a, b));
    const dn = list.filter(it => isDone(it, ds)).length;
    const past = ds < t, isT = ds === t, wk = d.getDay() === 0 || d.getDay() === 6;
    const cnt = !list.length ? '<span class="cnt">livre</span>' : past ? `<span class="cnt${dn === list.length ? ' g' : ''}">${dn}/${list.length}</span>` : `<span class="cnt">${isT ? `${dn}/${list.length}` : list.length}</span>`;
    /* Cape 2a: dia que passou mostra só o quanto foi feito, em verde */
    const load = past ? (list.length ? `<i style="flex:${dn};background:var(--saude);opacity:.6"></i><i style="flex:${list.length - dn}"></i>` : '')
      : list.slice(0, 8).map(it => `<i style="flex:1;background:${cc(it)};opacity:${isDone(it, ds) ? .35 : 1}"></i>`).join('');
    let items = '';
    if (past) {
      /* dia que passou: o que repete e ficou sem marcar continua marcável ali mesmo */
      const doneL = list.filter(it => isDone(it, ds));
      const open = list.filter(it => !isDone(it, ds) && isRepeating(it) && !perDay(it) && it.repeat !== 'xweek');
      const missed = list.filter(it => !isDone(it, ds) && !isRepeating(it));
      items += open.map(it => weekItem(it, ds).replace('class="tk', 'class="tk late')).join('');
      items += doneL.map(it => weekItem(it, ds)).join('');
      if (missed.length) items += `<div class="wpast">${ic('arrow', 's12')}${missed.length} passou para hoje</div>`;
    } else {
      items += list.map(it => weekItem(it, ds)).join('');
      items += applyCat(contOn(ds)).map(it => weekItem(it, ds, true)).join('');
      items += `<button class="addd" data-new data-day="${ds}">${ic('plus', 's12')}Adicionar</button>`;
    }
    h += `<div class="col${isT ? ' today' : ''}${past ? ' past' : ''}${wk ? ' wknd' : ''}" data-drop="${ds}">
      <div class="wdh" data-go="day" data-day="${ds}"><div class="r1"><span class="dname"><small>${isT ? 'hoje' : DOW[d.getDay()]}</small><b>${d.getDate()}</b></span>${cnt}</div><div class="wload">${load}</div></div>
      <div class="items">${items}</div></div>`;
  });
  h += '</div>';
  root.innerHTML = h;
}
function undatedGroups() {
  const und = applyCat(S.items.filter(it => isUndated(it) && !isDone(it)));
  return { week: und.filter(it => horizonOf(it) === 'week'), month: und.filter(it => horizonOf(it) === 'month'), someday: und.filter(it => horizonOf(it) === 'someday'), all: und };
}
function trayHtml() {
  const g = undatedGroups();
  const ut = it => `<button class="ut${S.openItem && S.openItem.id === it.id ? ' sel' : ''}" data-id="${it.id}" data-ds="" draggable="true" style="--cc:${cc(it)}">${catIcon(catKey(it), 26)}<span class="x"><b>${esc(it.title)}</b><small>${[catKey(it) ? catOf(it).n : '', durationOf(it) ? `~${fmtDur(durationOf(it))}` : ''].filter(Boolean).join(' · ') || 'sem tempo'}</small></span></button>`;
  const sunday = ymd(addDays(weekStart(new Date()), 6));
  return `<div class="tray"><div class="ph"><div class="t"><span class="lbl">Sem data<em>${g.all.length}</em></span><button class="ib2" data-act="tray-toggle" title="Recolher" aria-label="Recolher">${ic('right', 's14')}</button></div><p>Arraste para um dia quando souber. Nada aqui fica atrasado.</p></div>
    <div class="tb2">
      <div class="hz"><span>Esta semana</span><em>até ${dayShort(sunday)} · ${g.week.length}</em></div>${g.week.map(ut).join('') || '<div class="ut hole">Nada para esta semana</div>'}
      <div class="hz"><span>Este mês</span><em>${g.month.length}</em></div>${g.month.map(ut).join('') || '<div class="ut hole">Vazio</div>'}
      <div class="hz"><span>Algum dia</span><em>${g.someday.length}</em></div><div class="someday">${g.someday.map(it => `<button data-id="${it.id}" data-ds="" draggable="true">${esc(it.title)}</button>`).join('') || '<span style="font-size:13px;color:var(--ink-3)">Ideias soltas aparecem aqui</span>'}</div>
    </div>
    <div class="keys"><span><kbd>T</kbd>amanhã</span><span><kbd>W</kbd>fim de semana</span><span><kbd>←</kbd><kbd>→</kbd>mover dia</span></div></div>`;
}

/* ==========================================================
   MÊS (3a)
   ========================================================== */
function monthCellItems(ds) {
  // repetições diárias poluem a grade: ficam de fora das células
  return applyCat(itemsOn(ds, { withRolled: ds === todayStr() })).filter(it => !['daily', 'weekdays', 'xweek'].includes(it.repeat));
}
function renderMonth(root) {
  const t = todayStr();
  const m = parse(S.month);
  const y = m.getFullYear(), mo = m.getMonth();
  const start = weekStart(new Date(y, mo, 1));
  const lastDay = new Date(y, mo + 1, 0);
  const weeks = Math.ceil((diffDays(ymd(start), ymd(lastDay)) + 1) / 7);
  let done = 0, total = 0, timed = 0;
  const prazos = new Set();
  let fullest = null, fullN = -1;
  for (let i = 0; i < weeks * 7; i++) {
    const ds = ymd(addDays(start, i));
    const list = applyCat(itemsOn(ds));
    if (parse(ds).getMonth() === mo) {
      total += list.length; done += list.filter(it => isDone(it, ds)).length;
      timed += list.filter(it => it.kind === 'event' && it.time).length;
      list.filter(hasDue).forEach(it => prazos.add(it.id));
    }
    if (i % 7 === 0) {
      let n = 0; for (let k = 0; k < 7; k++) n += applyCat(itemsOn(ymd(addDays(start, i + k)))).length;
      if (n > fullN) { fullN = n; fullest = ymd(addDays(start, i)); }
    }
  }
  const order = S.prefs.weekStart === 0 ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0];
  let h = `<header class="top"><div class="l"><h1>${cap(MONTHS[mo])}</h1><span class="range">${y}</span><div class="nb"><button class="ib" data-nav="month-prev" aria-label="Mês anterior">${ic('left', 's14')}</button><button class="ib" data-nav="month-next" aria-label="Próximo mês">${ic('right', 's14')}</button></div><button class="tb" data-nav="today">Hoje</button></div>
    <div class="r">${seg([['all', 'Tudo'], ['timed', 'Só com horário'], ['due', 'Prazos']], S.monthFilter, 'mfilter')}${S.trayCollapsed ? `<button class="ib" data-act="tray-toggle" title="Mostrar o dia" aria-label="Mostrar o dia">${ic('panel', 's14')}</button>` : ''}${primaryBtn()}</div></header>`;
  h += `<div class="sumrow"><span><b>${done} de ${total}</b> feitas no mês</span>${prazos.size ? `<span>${ic('flag', 's14')}<b>${prazos.size}</b> prazo${prazos.size === 1 ? '' : 's'}</span>` : ''}${timed ? `<span>${ic('diamond', 's12')}<b>${timed}</b> com horário</span>` : ''}${fullN > 0 ? `<span class="gr">Semana mais cheia: <b>${parse(fullest).getDate()} – ${parse(shift(fullest, 6)).getDate()} ${MON[parse(shift(fullest, 6)).getMonth()]}</b></span>` : ''}</div>`;
  h += `<div class="wd">${order.map(d => `<span>${DOW[d]}</span>`).join('')}</div><div class="mgrid" style="grid-template-rows:repeat(${weeks},minmax(0,1fr))">`;
  for (let i = 0; i < weeks * 7; i++) {
    const ds = ymd(addDays(start, i));
    const d = parse(ds);
    const out = d.getMonth() !== mo;
    let list = monthCellItems(ds).sort((a, b) => (a.kind === 'event' && a.time ? 0 : 1) - (b.kind === 'event' && b.time ? 0 : 1) || sortByTime(a, b));
    if (S.monthFilter === 'timed') list = list.filter(it => it.time);
    if (S.monthFilter === 'due') list = list.filter(hasDue);
    const past = ds < t;
    const dn = list.filter(it => isDone(it, ds)).length;
    const hol = holiday(ds);
    const load = list.slice(0, 8).map(it => `<i style="flex:1;background:${cc(it)};opacity:${isDone(it, ds) ? .35 : 1}"></i>`).join('');
    let items = '';
    if (past && list.length && dn === list.length) items = `<div class="ok"><i></i>tudo feito</div>`;
    else if (past && list.length) {
      const missed = list.filter(it => !isDone(it, ds) && !isRepeating(it)).length;
      items = list.filter(it => isDone(it, ds)).slice(0, 2).map(it => `<div class="it done"><span class="d" style="background:${cc(it)}"></span><b>${esc(it.title)}</b></div>`).join('')
        + (missed ? `<div class="ok">${ic('repeat', 's12')}${missed} passou ${diffDays(ds, t) === 1 ? 'para hoje' : 'adiante'}</div>` : '');
    } else {
      const max = 3;
      const segs = S.monthFilter === 'timed' ? [] : [...list.filter(it => dueSeg(it, ds)), ...applyCat(contOn(ds))];
      const shown = list.filter(it => !dueSeg(it, ds));
      items = segs.map(it => { const sg = dueSeg(it, ds); return `<div class="it chip p${sg.pos}${sg.cur ? ' cur' : ''}" style="--cc:${cc(it)}">${sg.pos === 'e' ? ic('flag') : ''}<b>${esc(it.title)}</b></div>`; }).join('')
        + shown.slice(0, Math.max(1, max - segs.length)).map(it => {
        const pz = hasDue(it) && !isDone(it, ds);
        if (it.kind === 'event' && it.time) return `<div class="it ev${isDone(it, ds) ? ' done' : ''}"><span class="t2" style="color:${cc(it)}">${it.time}</span><b>${esc(it.title)}</b></div>`;
        return `<div class="it${isDone(it, ds) ? ' done' : ''}${pz ? ' pz' : ''}">${pz ? ic('flag') : `<span class="d" style="background:${cc(it)}"></span>`}<b>${esc(it.title)}</b></div>`;
      }).join('') + (shown.length > Math.max(1, max - segs.length) ? `<div class="more">+${shown.length - Math.max(1, max - segs.length)} tarefa${shown.length - Math.max(1, max - segs.length) === 1 ? '' : 's'}</div>` : '');
    }

    const wk = d.getDay() === 0 || d.getDay() === 6;
    h += `<div class="c${out ? ' out' : ''}${past ? ' past' : ''}${wk ? ' we' : ''}${ds === t ? ' today' : ''}${ds === S.day ? ' sel' : ''}" data-mday="${ds}" data-drop="${ds}">
      <div class="ch"><span class="l"><span class="num">${d.getDate()}</span>${hol ? `<span class="hol">${hol}</span>` : ''}</span>${list.length ? `<span class="meta">${past || ds === t ? `${dn}/${list.length}` : list.length}</span>` : ''}</div>
      ${list.length && !past ? `<div class="ld">${load}</div>` : ''}${items}</div>`; /* Cape 3a: dia que passou só conta */
  }
  h += '</div>';
  root.innerHTML = h;
}
function monthPanelHtml() {
  const ds = S.day;
  const t = todayStr();
  const list = applyCat(itemsOn(ds, { withRolled: ds === t })).sort(sortByTime);
  const dn = list.filter(it => isDone(it, ds)).length;
  const est = list.filter(it => !isDone(it, ds)).reduce((s, it) => s + durationOf(it), 0);
  const und = S.items.filter(it => isUndated(it) && !isDone(it)).length;
  const hol = holiday(ds);
  const rows = list.map(it => {
    const done = isDone(it, ds);
    const sel = S.openItem && S.openItem.id === it.id;
    const sub = rowMeta(it, ds, { compact: true }).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const right = it.time ? `<span class="tm3">${it.time}</span>` : durationOf(it) ? `<span class="tm3 s">~${fmtDur(durationOf(it))}</span>` : '';
    return `<div class="r${done ? ' done' : ''}${sel ? ' sel' : ''}" data-id="${it.id}" data-ds="${ds}" style="--cc:${cc(it)}"><button class="chk${done ? ' done' : ''}" data-act="check" aria-label="Concluir">${CHECK}</button>${catIcon(catKey(it), 28, { alert: isOverdue(it, ds) && !done })}<span class="x"><b>${esc(it.title)}</b>${sub ? `<small>${sub}</small>` : ''}</span>${right}</div>`;
  }).join('');
  return `<div class="mday"><div class="mdh"><div><h2>${dayName(ds)}</h2><p>${dayLong(ds)}${hol ? ` · ${hol}` : ''}</p></div><div class="x"><button class="ib2" data-nav="mday-prev" aria-label="Dia anterior">${ic('left', 's14')}</button><button class="ib2" data-nav="mday-next" aria-label="Próximo dia">${ic('right', 's14')}</button><button class="ib2" data-act="tray-toggle" aria-label="Recolher">${ic('x', 's14')}</button></div></div>
    <div class="mprog"><span>${dn} de ${list.length}</span><span class="b"><i style="width:${list.length ? dn / list.length * 100 : 0}%"></i></span><span>${est ? `~${fmtDur(est)} estimadas` : list.length ? 'sem estimativa' : 'dia livre'}</span></div>
    <div class="mlist">${rows}<button class="r add2" data-new data-day="${ds}">${ic('plus', 's14')}Adicionar em ${dayName(ds) === 'Hoje' ? 'hoje' : dayShort(ds)}</button></div>
    <div class="mfoot"><button class="mfr" data-go="undated"><span class="l">${ic('inbox')}Sem data<small>${und}</small></span><small>arraste para um dia do mês ${ic('right', 's12')}</small></button></div></div>`;
}

/* ==========================================================
   SEM DATA (4a)
   ========================================================== */
function weeksAgo(it) {
  const c = fromSql(it.created_at);
  return c ? Math.floor((Date.now() - c) / (7 * 864e5)) : 0;
}
function nextDays(n = 14) {
  const t = todayStr();
  return [...Array(n)].map((_, i) => shift(t, i)).map(ds => ({ ds, n: itemsOn(ds).filter(it => !isDone(it, ds)).length }));
}
function undatedRow(it, opts = {}) {
  const picked = S.picked.has(it.id);
  const sel = S.openItem && S.openItem.id === it.id;
  const some = horizonOf(it) === 'someday';
  const w = weeksAgo(it);
  const meta = [];
  if (catKey(it)) meta.push(`<span class="s">${catOf(it).n}</span>`);
  if (some) { const c = fromSql(it.created_at); meta.push(`Ideia${c ? ` · criada em ${MON[c.getMonth()]}` : ''}`); }
  if (w >= 2) meta.push(`<span class="pill">aqui há ${w} semanas</span>`);
  const cl = checklist(it);
  if (cl) meta.push(`<span class="s">${ic('done', 's12')}${cl.done}/${cl.total}</span>`);
  if (notePreview(it) && meta.length < 3) meta.push(`<span class="np">${esc(notePreview(it))}</span>`);
  let sug = '';
  if (!some && opts.sug) {
    const d = durationOf(it);
    if (loadOf(todayStr()) <= 4 && (!d || d <= 60)) sug += `<button class="chip g" data-act="today">${ic('arrow', 's12')}Hoje cabe${d ? ` · ${fmtDur(d)}` : ''}</button>`;
    else if (opts.light) sug += `<button class="chip" data-act="to" data-to="${opts.light}">${ic('cal', 's12')}${dayShort(opts.light).replace(/ \S+$/, '')}</button>`;
    if (d > 90) sug += `<span class="chip">${ic('split', 's12')}Dividir em partes</span>`;
  }
  return `<div class="row${picked ? ' picked' : ''}${sel ? ' sel' : ''}${some ? ' some' : ''}" data-id="${it.id}" data-ds="" draggable="true" style="--cc:${cc(it)}">
    <span class="grip">${ic('grip')}</span>
    <button class="sel-box" data-act="pick" aria-label="Selecionar">${CHECK}</button>
    ${catIcon(catKey(it), 36)}
    <div class="tt"><div class="t"><span class="x">${esc(it.title)}</span>${it.priority === 2 ? ic('flag', 'flag') : ''}</div><div class="m">${meta.join('<span class="dot">·</span>') || 'sem detalhes'}</div></div>
    ${sug ? `<div class="sugc">${sug}</div>` : ''}
    <div class="dur">${durationOf(it) ? `~${fmtDur(durationOf(it))}` : 'sem tempo'}</div>
  </div>`;
}
function renderUndated(root) {
  const g = undatedGroups();
  let list = g.all;
  if (S.undatedFilter === 'quick') list = list.filter(it => durationOf(it) && durationOf(it) <= 15);
  const total = g.all.reduce((s, it) => s + durationOf(it), 0);
  const ahead = nextDays(7).filter(d => d.ds > todayStr()).sort((a, b) => a.n - b.n);
  const light = ahead[0] && ahead[0].ds;
  const sunday = ymd(addDays(weekStart(new Date()), 6));
  const monthEnd = ymd(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0));
  let h = `<header class="top"><div><h1>Sem data<em>${tarefas(g.all.length)}${total ? ` · ~${fmtDur(total)} no total` : ''}</em></h1><p>Nada aqui vence. Dê um dia quando fizer sentido, ou deixe para algum dia.</p></div><div class="r">${searchBox()}${primaryBtn('none')}</div></header>`;
  h += `<div class="fr">${seg([['all', 'Todas', g.all.length], ['quick', 'Rapidinhas', g.all.filter(it => durationOf(it) && durationOf(it) <= 15).length], ['week', 'Esta semana', g.week.length], ['month', 'Este mês', g.month.length], ['someday', 'Algum dia', g.someday.length]], S.undatedFilter, 'ufilter')}<div class="tools">${catTool()}<button class="${S.undatedSort === 'dur' ? 'on' : ''}" data-act="dur-sort">${ic('hourglass', 's14')}Duração</button></div></div>`;
  h += '<div class="scroll">';
  const groups = [['week', 'Esta semana', `até ${dayShort(sunday)}`], ['month', 'Este mês', `até ${dayShort(monthEnd)}`], ['someday', 'Algum dia', '']];
  let any = false;
  for (const [k, label, sub] of groups) {
    if (!['all', 'quick', k].includes(S.undatedFilter)) continue;
    let gl = list.filter(it => horizonOf(it) === k);
    if (S.undatedSort === 'dur') gl = gl.slice().sort((a, b) => (durationOf(a) || 999) - (durationOf(b) || 999));
    if (!gl.length) continue;
    any = true;
    const gt = gl.reduce((s, it) => s + durationOf(it), 0);
    h += `<div class="gh" data-hz="${k}"><span class="l">${label}${sub ? `<small>${sub}</small>` : ''}<span class="n">${gl.length}${gt ? ` · ~${fmtDur(gt)}` : ''}</span></span>${k !== 'someday' ? '<span class="r">Sugestões pelo dia mais leve</span>' : ''}</div>`;
    h += gl.map(it => undatedRow(it, { sug: k !== 'someday', light })).join('');
  }
  if (!any) h += `<div class="empty"><span class="ring">${ic('inbox')}</span><b>Nada sem data</b><p>Quando algo não tiver dia, ele espera aqui sem atrasar.</p></div>`;
  h += addRow('none', 'Adicionar em Sem data…');
  h += '</div>';
  if (S.picked.size) {
    h += `<div class="bulk"><span class="n">${ic('done', 's14')}${S.picked.size} selecionada${S.picked.size === 1 ? '' : 's'}</span>
      <button data-bulk="day">Dar um dia <kbd>D</kbd></button><button data-bulk="horizon">Horizonte <kbd>H</kbd></button><button data-bulk="cat">Categoria <kbd>C</kbd></button><button data-bulk="done">Concluir <kbd>X</kbd></button><button data-bulk="clear"><kbd>Esc</kbd></button></div>`;
  }
  root.innerHTML = h;
}
function undatedPanelHtml() {
  const t = todayStr();
  const rows = nextDays(14).map(({ ds, n }) => {
    const d = parse(ds);
    const list = itemsOn(ds);
    /* Cape 4a: uma marca por tarefa, sem casas vazias */
    const bars = list.length ? list.slice(0, 8).map(it => `<i style="background:${cc(it)};opacity:${isDone(it, ds) ? .35 : 1}"></i>`).join('') : '<i class="em"></i>';
    const wk = d.getDay() === 0 || d.getDay() === 6;
    return `<button class="dd${ds === t ? ' today' : ''}${n === 0 ? ' free' : ''}${wk ? ' we' : ''}" data-drop="${ds}" data-go="day" data-day="${ds}"><span class="w"><small>${DOW[d.getDay()]}</small><b>${d.getDate()}</b></span><span class="bar">${bars}</span><span class="cc2">${n === 0 ? 'livre' : n >= 5 ? `${n} · cheio` : n}</span></button>`;
  }).join('');
  return `<div class="panel"><div class="ph"><div class="t">Próximos dias</div><p>Arraste uma ou várias tarefas para um dia. A barra mostra quanto ele já tem.</p></div>
    <div class="dlist">${rows}</div>
    <div class="keys"><span><kbd>D</kbd>dar um dia</span><span><kbd>H</kbd>mudar horizonte</span><span><kbd>X</kbd>concluir</span></div></div>`;
}

/* ==========================================================
   CONCLUÍDAS (5a)
   ========================================================== */
function completionsIn(from, to) {
  const out = [];
  for (const it of S.items) for (const c of it.completions || []) if (c >= from && c <= to) out.push({ it, ds: c });
  return out;
}
const normTxt = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
function renderDone(root) {
  const t = todayStr();
  const ws = ymd(weekStart(new Date()));
  const ms = t.slice(0, 8) + '01';
  const from = S.doneRange === 'week' ? ws : S.doneRange === 'month' ? ms : '0000-01-01';
  const q = normTxt(S.doneQuery);
  // repetição concluída antes do dia (ex.: pagar dia 10 adiantado) aparece no topo em qualquer período, para dar para reabrir
  const list = completionsIn(from, '9999-12-31').filter(x => (!S.cat || catKey(x.it) === S.cat) && (!S.donePrio || x.it.priority === 2) && (!q || normTxt(x.it.title).includes(q)));
  const weekN = completionsIn(ws, t).length;
  let h = isMob() ? `${backToMore()}<header class="top"><div><h1>Concluídas</h1></div></header>${doneStripHtml()}` : '';
  if (!isMob()) h += `<header class="top"><div><h1>Concluídas<em>${weekN} esta semana</em></h1><p>O que você já tirou da frente. Dá para reabrir qualquer uma.</p></div>
    <div class="r"><label class="search" style="width:220px"><span>${ic('search', 's14')}<input id="done-q" placeholder="Buscar nas concluídas" value="${esc(S.doneQuery || '')}"></span></label></div></header>`;
  if (isMob()) h += '<div class="scroll">';
  else {
  h += `<div class="fr">${seg([['week', 'Esta semana', weekN], ['month', 'Este mês', completionsIn(ms, t).length], ['all', 'Tudo', completionsIn('0000-01-01', t).length]], S.doneRange, 'drange')}<div class="tools">${catTool()}<button class="${S.donePrio ? 'on' : ''}" data-act="done-prio">${ic('flag', 's14')}Só principais</button></div></div>`;
  h += '<div class="scroll">';
  }
  const byDay = new Map();
  for (const x of list) { if (!byDay.has(x.ds)) byDay.set(x.ds, []); byDay.get(x.ds).push(x); }
  const daysSorted = [...byDay.keys()].sort().reverse();
  if (!daysSorted.length) h += `<div class="empty"><span class="ring">${ic('done')}</span><b>Nada concluído ${S.doneRange === 'week' ? 'esta semana' : S.doneRange === 'month' ? 'este mês' : 'ainda'}</b><p>${q ? 'Nada com esse nome.' : 'Quando você concluir algo, aparece aqui.'}</p></div>`;
  let shown = 0;
  for (const ds of daysSorted) {
    const xs = byDay.get(ds).sort((a, b) => ((b.it.done_at || {})[ds] || '').localeCompare((a.it.done_at || {})[ds] || ''));
    const dayAll = itemsOn(ds);
    const missed = dayAll.filter(it => !isDone(it, ds) && !isRepeating(it)).length;
    const key = 'd' + ds;
    const mini = xs.slice(0, 6).map(x => `<i style="background:${cc(x.it)}"></i>`).join('');
    const status = ds > t ? '' : dayAll.length && dayAll.every(it => isDone(it, ds)) ? 'dia completo' : `${xs.length} de ${Math.max(xs.length, dayAll.length)}${missed ? ` · ${missed} passou para ${diffDays(ds, t) === 1 ? 'hoje' : 'depois'}` : ''}`;
    if (ds < ws && !S.expanded.has(key) && shown > 12) {
      h += `<button class="coll" data-toggle="${key}"><span class="l">${ic('right', 'chev s14')}${cap(dayShort(ds))}</span><span class="r"><span class="mini">${mini}</span>${xs.length} feita${xs.length === 1 ? '' : 's'}</span></button>`;
      continue;
    }
    h += `<div class="gh"><span class="l">${dayName(ds)}<small>${dayMid(ds)}</small></span><span class="r"><span class="mini">${mini}</span>${status}</span></div>`;
    for (const { it } of xs) {
      shown++;
      const at = doneAt(it, ds);
      const pills = [];
      if (isRepeating(it)) {
        const n = (it.completions || []).filter(c => c <= ds).length;
        if (n > 1) pills.push(`<span class="pill g">${n}ª vez</span>`);
      }
      if (ds > t) pills.push(`<span class="pill g">feita antes do dia</span>`);
      if (isEnded(it) && ds === doneDate(it)) { const all = endDates(it), dn = new Set(it.completions || []); pills.push(`<span class="pill">repetição encerrada · ${all.filter(d => dn.has(d)).length} de ${all.length}</span>`); }
      if (!isRepeating(it) && it.start_date && it.start_date < ds) pills.push(`<span class="pill">${ic('repeat', 's12')}veio de ${relDay(it.start_date)}</span>`);
      const meta = [catKey(it) ? `<span class="s">${catOf(it).n}</span>` : '', ...pills, perDay(it) ? `${countOn(it, ds)}× no dia` : ''].filter(Boolean);
      h += `<div class="row done" data-id="${it.id}" data-ds="${ds}" style="--cc:${cc(it)}">
        <button class="chk done" data-act="uncheck" aria-label="Reabrir">${CHECK}</button>
        ${catIcon(catKey(it), 32)}
        <div class="tt"><div class="t"><span class="x" style="text-decoration:none">${esc(it.title)}</span></div><div class="m">${meta.join('<span class="dot">·</span>') || 'sem categoria'}</div></div>
        <div class="acts"><button class="ab txt" data-act="uncheck">${ic('undo', 's14')}Reabrir</button>${isRepeating(it) ? '' : `<button class="ab txt" data-act="again">${ic('repeat', 's14')}Repetir amanhã</button>`}</div>
        <div class="when">${at ? `às ${at}` : ''}</div></div>`;
    }
  }
  h += '</div>';
  root.innerHTML = h;
  const qi = $('done-q');
  if (qi) qi.addEventListener('input', () => { S.doneQuery = qi.value; const pos = qi.selectionStart; renderDone(root); const n = $('done-q'); n.focus(); n.setSelectionRange(pos, pos); });
}
function donePanelHtml() {
  const t = todayStr();
  const ws = ymd(weekStart(new Date()));
  const thisW = completionsIn(ws, t);
  const lastW = completionsIn(shift(ws, -7), shift(t, -7));
  const diff = thisW.length - lastW.length;
  const mins = thisW.reduce((s, x) => s + durationOf(x.it), 0);
  const d = new Date();
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const lead = (first.getDay() + 7 - (S.prefs.weekStart ?? 1)) % 7;
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const counts = {};
  for (const x of completionsIn(ymd(first), t)) counts[x.ds] = (counts[x.ds] || 0) + 1;
  const mx = Math.max(1, ...Object.values(counts));
  let heat = '';
  for (let i = 0; i < lead; i++) heat += '<i class="pad"></i>';
  for (let i = 1; i <= last; i++) {
    const ds = ymd(new Date(d.getFullYear(), d.getMonth(), i));
    const n = counts[ds] || 0;
    const lv = n ? Math.min(4, Math.ceil(n / mx * 4)) : 0;
    heat += `<i class="${ds > t ? 'fut' : lv ? 'l' + lv : ''}${ds === t ? ' today' : ''}" title="${dayShort(ds)} · ${n} feita${n === 1 ? '' : 's'}"></i>`;
  }
  const order = S.prefs.weekStart === 0 ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0];
  const { n: sN, days } = streak();
  const dots = [...Array(7)].map((_, i) => { const ds = shift(t, i - 6); return `<i class="${days.has(ds) ? '' : ds === t ? 'n' : 'o'}"></i>`; }).join('');
  const byCat = {};
  for (const x of thisW) { const k = catKey(x.it) || '_'; byCat[k] = (byCat[k] || 0) + 1; }
  const cmax = Math.max(1, ...Object.values(byCat));
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([k, n]) => {
    const c = CATS[k] || NO_CAT;
    return `<div class="crr"><span class="nm"><i style="background:${c.c}"></i>${esc(c.n)}</span><span class="bar"><i style="width:${n / cmax * 100}%;background:${c.c}"></i></span><span class="v">${n}</span></div>`;
  }).join('') || '<div class="crr"><span style="color:var(--ink-3)">Nada esta semana ainda</span></div>';
  const all = completionsIn(shift(t, -56), t);
  let ins = '';
  if (all.length >= 10) {
    const byDow = [0, 0, 0, 0, 0, 0, 0];
    for (const x of all) byDow[parse(x.ds).getDay()]++;
    const best = byDow.indexOf(Math.max(...byDow));
    ins = `<div class="ins">${ic('sparkle')}<span>Você conclui mais na <b>${DOW_LONG[best]}</b>. Dá para deixar as tarefas maiores para esse dia.</span></div>`;
  }
  return `<div class="panel"><div class="ph"><div class="t">Seu ritmo</div><p>Sem placar: só para você enxergar a semana.</p></div>
    <div class="pscroll">
    <div class="big"><div><b>${thisW.length}</b><small>concluídas esta semana</small><span class="${diff > 0 ? 'up' : 'down'}">${diff ? `${diff > 0 ? '+' : ''}${diff} que a passada` : 'igual à passada'}</span></div><div><b>${mins ? `~${fmtDur(mins)}` : '—'}</b><small>de tarefas feitas</small><span class="down">${mins ? 'estimativa somada' : 'sem estimativas'}</span></div></div>
    <div class="blk"><h3>${cap(MONTHS[d.getMonth()])}<small>cada quadrado é um dia</small></h3><div class="wdl">${order.map(i => `<span>${DOW[i][0]}</span>`).join('')}</div><div class="heat">${heat}</div></div>
    <div class="blk"><h3>Sequência</h3><div class="streak"><span class="dts">${dots}</span><span class="x"><b>${sN ? plural(sN, 'dia seguido', 'dias seguidos') : 'Comece hoje'}</b><small>${sN ? 'concluindo pelo menos uma coisa' : 'conclua uma tarefa para começar'}</small></span></div></div>
    <div class="blk"><h3>Por categoria<small>esta semana</small></h3><div class="cats">${cats}</div></div>
    ${ins}</div></div>`;
}

/* ==========================================================
   AJUSTES (8a–d)
   ========================================================== */
function renderSettings(root) {
  const tab = S.settingsTab;
  const cn = (k, icon, label) => `<button class="cn${tab === k ? ' on' : ''}" data-stab="${k}">${ic(icon)}${label}</button>`;
  const body = tab === 'avisos' ? settingsAvisos() : tab === 'categorias' ? settingsCats() : tab === 'tarefas' ? settingsTasks() : settingsConta();
  root.innerHTML = `${backToMore()}<div class="cfg"><nav class="cnav"><h1>Ajustes</h1>${cn('avisos', 'bell', 'Avisos')}${cn('categorias', 'tag', 'Categorias')}${cn('tarefas', 'cal', 'Tarefas e dias')}${cn('conta', 'user', 'Conta')}${buildTag()}</nav><div class="cbody"><div class="wrap">${body}</div></div></div>`;
}
const swBtn = (key, on, label) => `<button class="sw${on ? ' on' : ''}" data-pref-sw="${key}" role="switch" aria-checked="${!!on}" aria-label="${label}"></button>`;
const chipsSel = (key, opts, cur) => `<div class="chips">${opts.map(([v, l]) => `<button class="${String(cur) === String(v) ? 'on' : ''}" data-pref="${key}" data-val="${v}">${l}</button>`).join('')}</div>`;
/* onde os avisos chegam: all · push · email · none.
   Quem desligou o resumo antes (digestEnabled falso) conta como sem email. */
function notifyWhere() {
  const m = S.prefs.notifyMode || 'all';
  const mail = S.settings ? S.settings.digestEnabled !== false : true;
  if (mail) return m;
  return m === 'all' ? 'push' : m === 'email' ? 'none' : m;
}
const NOTIFY_OPTS = [
  ['all', 'bell', 'No aparelho e por email', 'Aviso na hora + resumo de manhã e à tarde'],
  ['push', 'device', 'Só no aparelho', 'Aviso na hora, sem email'],
  ['email', 'mail', 'Só por email', 'Resumo de manhã e à tarde, sem notificação'],
  ['none', 'bell-off', 'Em lugar nenhum', 'Eu abro o Calenday quando lembrar'],
];
function settingsAvisos() {
  const s = S.settings || {};
  const p = S.prefs;
  const where = notifyWhere();
  const dev = where === 'all' || where === 'push', mail = where === 'all' || where === 'email';
  const email = (S.user && S.user.email) || '';
  const perm = typeof Notification !== 'undefined' ? Notification.permission : 'default';
  const push = S.pushOn ? `<span class="st"><i></i>Ativadas</span><button class="btn" data-act="push-test">Testar</button>`
    : perm === 'denied' ? '<span class="st off"><i></i>Bloqueadas no navegador</span>'
    : `<span class="st off"><i></i>Desligadas</span><button class="btn dark" data-act="push">Ativar</button>`;
  const t = todayStr();
  const pend = dayStats(t).list.filter(it => !isDone(it, t)).slice(0, 4);
  const opts = NOTIFY_OPTS.map(([v, icon, b, sm]) => `<button class="dst${where === v ? ' on' : ''}" data-notify="${v}" role="radio" aria-checked="${where === v}"><span class="oi">${ic(icon)}</span><span class="ot"><b>${b}</b><small>${sm}</small></span><span class="rd"></span></button>`).join('');
  const mailNote = !s.emailReady ? '<small class="warn">O servidor ainda não está configurado para mandar email. O resumo começa a chegar quando estiver.</small>'
    : email ? `<small>O resumo chega em <b>${esc(email)}</b>.</small>` : '<small class="warn">Coloque um email para o resumo chegar.</small>';
  return `<h2 class="chh">Avisos</h2><p class="csub">Quando e como o Calenday te chama: só quando tem algo que você precisa saber agora.</p>
    <div class="grp"><h3>Onde os avisos chegam</h3><div class="dsts" role="radiogroup" aria-label="Onde os avisos chegam">${opts}</div>
    ${mail ? `<div class="box" style="margin-top:14px"><div class="sit"><div class="tx"><b>Email dos avisos</b>${mailNote}</div><div class="rr"><input class="inp" id="notify-email" type="email" value="${esc(email)}" placeholder="voce@email.com" autocomplete="email"><button class="btn" data-act="mail-test"${s.emailReady && email ? '' : ' disabled'}>Enviar teste</button></div></div></div>` : ''}</div>
    ${dev ? `<div class="grp"><h3>Neste aparelho</h3><div class="box">
      <div class="sit"><div class="tx"><b>Notificações no navegador</b><small>Chegam mesmo com o app fechado. Dá para concluir ou passar para amanhã direto no aviso.</small></div><div class="rr">${push}</div></div>
      <div class="sit"><div class="tx"><b>Avisar antes</b><small>Para compromissos com horário. Prazos avisam com tempo de fazer e de novo na hora. Nada avisa no momento em que você cria ou muda a tarefa.</small></div>${chipsSel('remindBefore', [[0, 'Na hora'], [10, '10 min'], [30, '30 min'], [60, '1h']], p.remindBefore)}</div>
      <div class="sit"><div class="tx"><b>Insistir até concluir</b><small>Nas tarefas novas, repete o aviso a cada 30 min até você concluir, só entre o início e o fim do seu dia. Dá para mudar em cada tarefa.</small></div>${swBtn('nagDefault', p.nagDefault, 'Insistir')}</div>
    </div></div>` : ''}
    ${mail ? `<div class="grp"><h3>Resumo por email</h3><div class="box">
      <div class="sit"><div class="tx"><b>Manhã</b><small>O que falta até a tarde, com o que veio de ontem.</small></div><label class="tin"><input type="time" data-set="digestMorningTime" value="${s.digestMorningTime || '07:00'}">${ic('clock')}</label></div>
      <div class="sit"><div class="tx"><b>Tarde</b><small>O resto do dia, a partir deste horário.</small></div><label class="tin"><input type="time" data-set="digestSplitTime" value="${s.digestSplitTime || '14:00'}">${ic('clock')}</label></div>
    </div>
    <div class="mail"><div class="mh"><span><b>Seu dia · ${dayMid(t)}</b> · resumo da manhã</span><a href="/api/settings/email-preview/digest" target="_blank" rel="noopener">Ver o email completo</a></div><div class="mb">
      <div style="font-weight:600">${pend.length ? `Bom dia. Hoje tem ${plural(pend.length, 'coisa', 'coisas')}.` : 'Nada pendente: hoje o email não seria enviado.'}</div>
      ${pend.map(it => `<div class="mr"><i style="background:${cc(it)}"></i>${esc(it.title)}<small>${it.time || (durationOf(it) ? '~' + fmtDur(durationOf(it)) : '')}</small></div>`).join('')}
    </div></div></div>` : ''}
    ${where === 'none' ? '<p class="csub" style="margin-top:-12px">Nenhum aviso vai sair. Suas tarefas continuam aqui quando você abrir.</p>' : ''}`;
}
function settingsCats() {
  const keys = catList();
  const counts = Object.fromEntries(keys.map(k => [k, S.items.filter(it => catKey(it) === k).length]));
  const rows = keys.map(k => {
    const c = CATS[k];
    const open = S.catEdit === k;
    const row = `<button class="ccr${open ? ' sel' : ''}" data-catedit="${k}" draggable="true" data-catdrag="${k}"><span class="gp">${ic('grip')}</span>${catIcon(k, 36)}<span class="nm">${esc(c.n)}<small>${tarefas(counts[k] || 0)}</small></span><span class="sw2" style="background:${c.c}"></span><span class="more">${ic(open ? 'up' : 'more', 's14')}</span></button>`;
    if (!open) return row;
    return row + `<div class="ced"><span class="k">Nome</span><input class="inp" id="cat-name" value="${esc(c.n)}" maxlength="30">
      <span class="k">Cor</span><div class="palc">${CAT_COLORS.map(col => `<button class="${col === c.c ? 'on' : ''}" data-catcolor="${col}" style="background:${col};color:${col}" aria-label="Cor"></button>`).join('')}</div>
      <span class="k">Ícone</span><div class="slots" style="--cc:${c.c}">${CAT_ICONS.map(icn => `<button class="slot${icn === c.icon ? ' on' : ''}" data-caticon="${icn}"><img src="/icons/categorias/${icn}.png" alt=""></button>`).join('')}</div>
      <div class="eda"><button class="del" data-act="cat-del">Apagar categoria</button><small>${counts[k] ? `as ${tarefas(counts[k])} ficam sem categoria` : 'nenhuma tarefa usa esta categoria'}</small></div></div>`;
  }).join('');
  return `<h2 class="chh">Categorias</h2><p class="csub">Arraste para mudar a ordem. A ordem vale para a sidebar e para o anel da Nova tarefa.</p>
    <div class="grp"><div class="box">${rows}${keys.length < 20 ? `<button class="addc" data-act="cat-add">${ic('plus')}Nova categoria</button>` : ''}</div></div>`;
}
function settingsTasks() {
  const p = S.prefs;
  return `<h2 class="chh">Tarefas e dias</h2><p class="csub">Como o Calenday lida com o que sobra e como os dias aparecem.</p>
    <div class="grp"><h3>O que não deu tempo</h3><div class="box">
      <div class="sit"><div class="tx"><b>Tarefa sem prazo que sobrou</b><small>Só o que tem hora ou prazo fica preso. O resto anda sozinho.</small></div>${chipsSel('rollover', [['tomorrow', 'Vai para amanhã'], ['undated', 'Vai para Sem data']], p.rollover)}</div>
      <div class="sit"><div class="tx"><b>Mostrar de onde veio</b><small>Uma etiqueta "veio de ontem" na tarefa que passou.</small></div>${swBtn('showOrigin', p.showOrigin, 'Mostrar de onde veio')}</div>
      <div class="sit"><div class="tx"><b>Prazo vencido</b><small>Tarefa com prazo fica no dia e avisa até você resolver.</small></div><span class="st">sempre</span></div>
    </div></div>
    <div class="grp"><h3>Nova tarefa</h3><div class="box">
      <div class="sit"><div class="tx"><b>Dia padrão</b><small>Onde a tarefa cai quando você não escolhe um dia.</small></div>${chipsSel('defaultDay', [['today', 'Hoje'], ['none', 'Sem data']], p.defaultDay)}</div>
      <div class="sit"><div class="tx"><b>Duração</b><small>Fica vazia até você dizer. Tarefa sem tempo estica no que sobrar.</small></div><span class="st off">sem tempo</span></div>
    </div></div>
    <div class="grp"><h3>Calendário</h3><div class="box">
      <div class="sit"><div class="tx"><b>Semana começa em</b></div>${chipsSel('weekStart', [[1, 'Segunda'], [0, 'Domingo']], p.weekStart)}</div>
      <div class="sit"><div class="tx"><b>Fim de semana na Semana</b><small>Desligado, a Semana mostra só os dias úteis.</small></div>${swBtn('showWeekend', p.showWeekend, 'Fim de semana')}</div>
      <div class="sit"><div class="tx"><b>Linha do tempo do Dia</b><small>Horas que aparecem no Dia e no cálculo de tempo livre.</small></div><div class="rr"><label class="tin"><input type="time" data-pref-time="tlStart" value="${p.tlStart}"></label>${ic('arrow')}<label class="tin"><input type="time" data-pref-time="tlEnd" value="${p.tlEnd}"></label></div></div>
    </div></div>`;
}
function settingsConta() {
  const u = S.user || {};
  const since = u.created_at ? fromSql(u.created_at) : null;
  return `<h2 class="chh">Conta</h2><p class="csub">Seus dados ficam só com você.</p>
    <div class="acct"><span class="av">${esc((u.username || 'V')[0].toUpperCase())}</span><div><b>${esc(u.username || '')}</b><small>${since ? `no Calenday desde ${MONTHS[since.getMonth()]} de ${since.getFullYear()}` : ''}</small></div></div>
    <div class="grp"><h3>Dados</h3><div class="box">
      <div class="sit"><div class="tx"><b>Usuário</b></div><input class="inp" id="acc-user" value="${esc(u.username || '')}" maxlength="40" autocomplete="username"></div>
      <div class="sit"><div class="tx"><b>Email</b><small>Para o resumo diário.</small></div><input class="inp" id="acc-email" type="email" value="${esc(u.email || '')}" placeholder="voce@email.com" autocomplete="email"></div>
      <div class="sit"><div class="tx"></div><button class="btn dark" data-act="acc-save">Salvar</button></div>
    </div></div>
    <div class="grp"><h3>Segurança</h3><div class="box">
      <div class="sit"><div class="tx"><b>Senha</b><small>Pelo menos 6 caracteres.</small></div><button class="btn" data-act="pass">Trocar senha</button></div>
      <div class="sit"><div class="tx"><b>Sair deste aparelho</b></div><button class="btn" data-act="logout">${ic('out', 's14')}Sair</button></div>
      <div class="sit"><div class="tx"><b>Apagar conta</b><small>Apaga todas as tarefas, notas e fotos. Não tem volta.</small></div><button class="btn red" data-act="acc-del">Apagar conta</button></div>
    </div></div>`;
}

/* ==========================================================
   DETALHE (13a)
   ========================================================== */
const VIEW_NAME = { list: 'Lista', day: 'Dia', week: 'Semana', month: 'Mês', undated: 'Sem data', done: 'Concluídas', settings: 'Ajustes' };
function historyHtml(it) {
  const r = it.repeat;
  const t = todayStr();
  const comps = new Set(it.completions || []);
  const cells = [];
  if (r === 'monthly' || r === 'yearly') {
    const base = parse(it.start_date);
    for (let i = -5; i <= 1; i++) {
      const now = new Date();
      const day = r === 'monthly' ? new Date(now.getFullYear(), now.getMonth() + i, 1) : new Date(now.getFullYear() + i, base.getMonth(), 1);
      const key = ymd(day);
      const ok = [...comps].some(c => r === 'monthly' ? c.slice(0, 7) === key.slice(0, 7) : c.slice(0, 4) === key.slice(0, 4));
      cells.push({ label: r === 'monthly' ? MON[day.getMonth()] : String(day.getFullYear()), ok, now: i === 0, fut: i > 0, miss: i < 0 && !ok && key >= it.start_date.slice(0, 8) + '01' });
    }
  } else if (r === 'weekly' || r === 'xweek' || Recurrence.daysOf(r)) {
    const ws0 = weekStart(new Date());
    const need = r === 'xweek' ? (it.target || 1) : Recurrence.daysOf(r) ? Recurrence.daysOf(r).length : 1;
    for (let i = -5; i <= 1; i++) {
      const wsd = ymd(addDays(ws0, i * 7));
      const n = [...comps].filter(c => c >= wsd && c <= shift(wsd, 6)).length;
      cells.push({ label: `${parse(wsd).getDate()} ${MON[parse(wsd).getMonth()]}`, ok: n >= need, now: i === 0, fut: i > 0, miss: i < 0 && n < need && shift(wsd, 6) >= it.start_date });
    }
  } else {
    for (let i = -5; i <= 1; i++) {
      const d = shift(t, i);
      const ok = perDay(it) ? countOn(it, d) >= perDay(it) : comps.has(d);
      cells.push({ label: i === 0 ? 'hoje' : DOW[parse(d).getDay()], ok, now: i === 0, fut: i > 0, miss: i < 0 && occursOn(it, d) && !ok, ds: !perDay(it) && i <= 0 && occursOn(it, d) ? d : null, num: parse(d).getDate(), pre: d < it.start_date });
    }
  }
  const past = cells.filter(c => !c.fut && !c.pre);
  return `<div class="sec"><div class="sech"><span class="l">Histórico<em>${past.filter(c => c.ok).length} de ${past.length}</em></span><small>${repeatKind(it)}</small></div>
    <div class="months">${cells.map(c => c.ds
      ? `<button class="mo tap${c.ok ? ' ok' : ''}${c.now ? ' now' : ''}${c.miss ? ' miss' : ''}" data-hist="${c.ds}" title="${c.ok ? 'Desmarcar' : 'Marcar como feita'} · ${dayShort(c.ds)}"><i>${c.ok ? CHECK : ''}</i>${c.label} ${c.num}</button>`
      : `<div class="mo${c.ok ? ' ok' : ''}${c.now ? ' now' : ''}${c.fut || c.pre ? ' fut' : ''}${c.miss ? ' miss' : ''}"><i>${c.ok ? CHECK : ''}</i>${c.label}${c.num && !c.fut ? '' : ''}</div>`).join('')}</div></div>`;
}
function relStamp(d) {
  const ds = ymd(d), t = todayStr();
  if (ds === t) return `hoje, ${hhmm(d)}`;
  if (ds === shift(t, -1)) return `ontem, ${hhmm(d)}`;
  return `${d.getDate()} ${MON[d.getMonth()]}`;
}
function activityHtml(it) {
  const rows = [];
  const c = fromSql(it.created_at);
  if (c) rows.push({ at: c, html: `<i></i><span>Criada${it.start_date ? '' : ' em <b>Sem data</b>'}</span><small>${relStamp(c)}</small>` });
  for (const ds of (it.completions || []).slice().sort().reverse().slice(0, 4)) {
    const s = it.done_at && it.done_at[ds] ? fromSql(it.done_at[ds]) : parse(ds);
    rows.push({ at: s, html: `<i class="g"></i><span><b>Concluída</b>${isRepeating(it) ? ` · ${dayShort(ds)}` : ''}</span><small>${relStamp(s)}</small>` });
  }
  rows.sort((a, b) => b.at - a.at);
  return `<div class="sec"><div class="sech"><span class="l">Atividade</span></div><div class="act">${rows.map(r => `<div class="ai">${r.html}</div>`).join('')}</div></div>`;
}
function detailProps(it, ds) {
  const t = todayStr();
  const c = catOf(it);
  const r = ds === t ? rolled(it) : null;
  const P = (icon, label, v, act) => `<div class="k">${ic(icon, 's14')}${label}</div><button class="v${v.empty ? ' empty-v' : ''}" data-dact="${act}">${v.html}</button>`;
  let dia;
  if (isUndated(it)) dia = { html: `Sem data <small>· ${HORIZON[horizonOf(it)].toLowerCase()}</small>` };
  else {
    const base = r ? t : (ds && occursOn(it, ds) ? ds : it.start_date);
    dia = { html: `${dayName(base)} <small>${dayShort(base)}${isMulti(it) && it.kind === 'event' ? ` – ${dayShort(it.end_date)}` : ''}</small>${r ? ` <span class="pill${r.deadline ? ' r' : ''}">${r.deadline ? 'venceu' : 'veio de'} ${relDay(r.from)}</span>` : ''}` };
  }
  const timed = it.time && (it.kind === 'event' || it.end_time);
  const hor = P('clock', 'Horário', timed ? { html: `${it.time}${it.end_time ? ` – ${it.end_time}` : ''} <small>${it.end_time ? fmtDur(toMin(it.end_time) - toMin(it.time)) : ''}</small>` } : { html: 'Sem horário', empty: true }, 'time');
  let due = '';
  if (it.kind === 'event') due = '';
  else if (hasTimeDue(it)) {
    const left = ds === t ? toMin(it.time) - nowMin() : null;
    due = P('flag', 'Prazo', { html: `<span class="tag" style="background:${c.t};color:${c.c}">até ${it.time}</span>${left != null && !isDone(it, ds) ? ` <small>${left > 0 ? `faltam ${fmtDur(left)}` : 'venceu'}</small>` : ''}` }, 'due');
  } else if (hasDateDue(it)) {
    const left = diffDays(t, it.end_date);
    due = P('flag', 'Prazo', { html: `<span class="tag" style="background:var(--red-t);color:var(--red)">${relDueLabel(it.start_date, it.end_date)}</span> <small>${dayShort(it.end_date)} · ${left > 1 ? `faltam ${plural(left, 'dia', 'dias')}` : left === 1 ? 'falta 1 dia' : left === 0 ? 'vence hoje' : 'venceu'}</small>` }, 'due');
  } else due = P('flag', 'Prazo', { html: 'Sem prazo', empty: true }, 'due');
  const second = hor + due;
  const d = durationOf(it);
  const dur = d ? { html: `~${fmtDur(d)} <small>estimativa, pode esticar</small>` } : { html: 'Sem tempo', empty: true };
  const rep = isRepeating(it) ? { html: `${repeatLabel(it)} <small>${repeatKind(it)}</small>` } : { html: 'Não repete', empty: true };
  const cat = catKey(it) ? { html: `<span class="tag" style="background:var(--side)"><i style="background:${c.c}"></i>${esc(c.n)}</span>` } : { html: 'Nenhuma', empty: true };
  const fail = it.nag ? { html: 'Insiste a cada 30 min <small>· até concluir</small>' }
    : isRepeating(it) ? { html: 'Volta na próxima vez <small>· sem cobrança</small>' }
    : isUndated(it) ? { html: 'Fica em Sem data <small>· nada atrasa aqui</small>' }
    : it.kind === 'event' ? { html: 'Fica no dia <small>· compromisso com hora</small>' }
    : S.prefs.rollover === 'undated' ? { html: 'Vai para Sem data <small>· sem aviso de atraso</small>' } : { html: 'Passa para amanhã <small>· sem aviso de atraso</small>' };
  return `<div class="props">${P('cal', 'Dia', dia, 'day')}${second}${P('hourglass', 'Duração', dur, 'dur')}${P('repeat', 'Repete', rep, 'repeat')}${isRepeating(it) ? P('done', 'Termina', endProp(it), 'end') : ''}${P('tag', 'Categoria', cat, 'cat')}${hasDue(it) ? '' : P('bell', 'Se não der', fail, 'nag')}</div>`;
}
function endProp(it) {
  const e = repEnd(it);
  if (!e) return { html: 'Sempre' };
  const ds = endDates(it), l = lastOf(it);
  if (!l) return { html: `${endLabel(it)} <small>não cabe nenhuma vez</small>` };
  if (isEnded(it)) return { html: `<span class="tag endt">Encerrada</span>${endMeter(it, { dates: ds, gray: true })}<small>última ${dayShort(l)}</small>` };
  const done = new Set(it.completions || []);
  const n = ds.filter(d => done.has(d)).length;
  return { html: `${endLabel(it)}${endMeter(it, { dates: ds })}<small>${plural(n, 'feita', 'feitas')} · até ${dayShort(l)}</small>` };
}
function checklistHtml(it) {
  const todos = todosOf(it);
  const dn = todos.filter(b => b.done).length;
  return `<div class="sech"><span class="l">Checklist${todos.length ? `<em>${dn} de ${todos.length}</em>` : ''}</span>${todos.length ? `<span class="prog"><i style="width:${dn / todos.length * 100}%"></i></span>` : ''}</div>
    <div class="cl">${todos.map((b, i) => `<div class="ci${b.done ? ' d' : ''}" data-todo="${i}"><button class="chk${b.done ? ' done' : ''}" data-tact="toggle" aria-label="Marcar">${CHECK}</button><span class="x" contenteditable="true" spellcheck="false">${esc(b.text)}</span><button class="rm" data-tact="rm" aria-label="Remover">${ic('x', 's12')}</button></div>`).join('')}
      <div class="ci new"><span class="plus">${ic('plus', 's14')}</span><input id="todo-new" placeholder="Adicionar item" maxlength="200"><kbd>↵</kbd></div></div>`;
}
