/* ==========================================================
   Calenday — celular e web app (Cape · Mobile M1, M2, M3)
   Só entra em ação abaixo de 900px; o desktop não muda.
   ========================================================== */
const isMob = () => !isDesktop();
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const AGENDA = ['day', 'week', 'month'];

/* seletor Dia · Semana · Mês no topo da Agenda */
function agendaSeg(v) {
  return `<div class="aseg">${[['day', 'Dia'], ['week', 'Semana'], ['month', 'Mês']].map(([k, l]) => `<button class="${v === k ? 'on' : ''}" data-agenda="${k}">${l}</button>`).join('')}</div>`;
}
function mobHeader(title, sub, prev, next) {
  return `<header class="top mtop"><div class="l"><h1>${title}<small>${sub}</small></h1></div><div class="nb"><button class="navbtn" data-nav="${prev}" aria-label="Anterior">${ic('left', 's14')}</button><button class="navbtn" data-nav="${next}" aria-label="Próximo">${ic('right', 's14')}</button></div></header>`;
}
const D = '<span class="dot">·</span>';

/* ---------- Dia: linha do tempo em pé ---------- */
function vTimelineHtml(ds, list) {
  const isToday = ds === todayStr();
  const blocks = blocksOf(list);
  const flags = list.filter(x => hasTimeDue(x) && !perDay(x));
  const PX = 46;
  const now = nowMin();
  const starts = blocks.map(b => b.s), ends = blocks.map(b => b.e);
  let lo = Math.min(...starts, isToday ? now : toMin(S.prefs.tlStart));
  let hi = Math.max(...ends, isToday ? now + 60 : lo + 360);
  lo = Math.max(0, Math.floor(lo / 60) * 60 - 60);
  hi = Math.min(24 * 60, Math.ceil(hi / 60) * 60 + 60);
  if (hi - lo < 360) hi = Math.min(24 * 60, lo + 360);
  const y = m => (m - lo) / 60 * PX;
  let h = '';
  for (let m = lo; m <= hi; m += 60) h += `<span class="vh" style="top:${y(m)}px">${pad((m / 60) % 24)}</span><span class="vl" style="top:${y(m)}px"></span>`;
  const lanes = [];
  for (const b of blocks) {
    let l = lanes.findIndex(end => end <= b.s);
    if (l < 0) { l = lanes.length; lanes.push(0); }
    lanes[l] = b.e; b.lane = Math.min(l, 1);
  }
  const nL = Math.max(1, Math.min(2, lanes.length));
  for (const b of blocks) {
    const it = b.it, c = catOf(it), done = isDone(it, ds);
    const top = y(b.s), hgt = Math.max(30, y(b.e) - y(b.s) - 2);
    const w = 100 / nL;
    h += `<button class="vev${done ? ' done' : ''}" data-open="${it.id}" data-ds="${ds}" style="top:${top}px;height:${hgt}px;left:calc(${b.lane * w}% + ${b.lane ? 2 : 0}px);width:calc(${w}% - ${nL > 1 ? 2 : 0}px);background:${c.t};--cc:${c.c}"><b>${esc(it.title)}</b><small>${it.time}${it.end_time ? ` – ${it.end_time}` : ''}${notePreview(it) && hgt > 44 ? ' · ' + esc(notePreview(it)) : ''}</small></button>`;
  }
  /* maior folga depois de agora */
  let cur = Math.max(lo, isToday ? now : lo);
  const gaps = [];
  for (const b of blocks) { if (b.s - cur >= 90) gaps.push([cur, b.s]); cur = Math.max(cur, b.e); }
  if (hi - cur >= 90) gaps.push([cur, hi]);
  const g = gaps.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0];
  if (g) h += `<span class="vfree" style="top:${y(g[0]) + 3}px;height:${y(g[1]) - y(g[0]) - 6}px"><span>livre · ${fmtDur(g[1] - g[0])}</span></span>`;
  if (isToday && now >= lo && now <= hi) h += `<span class="vnow" style="top:${y(now)}px"><span>${hhmm(new Date())}</span></span>`;
  const fl = flags.length ? `<div class="vflags">${flags.map(it => `<button class="vflag${isDone(it, ds) ? ' done' : ''}" data-open="${it.id}" data-ds="${ds}" style="background:${catOf(it).t};color:${cc(it)}">${ic('flag', 's12')}${esc(it.title)} · até ${it.time}</button>`).join('')}</div>` : '';
  return `${fl}<div class="vtl" style="height:${y(hi) + 12}px"><div class="vin">${h}</div></div>`;
}

/* ---------- Semana ---------- */
function mobDayHead(ds, list) {
  const t = todayStr(), d = parse(ds), isT = ds === t;
  const dn = list.filter(it => isDone(it, ds)).length;
  const p = list.length ? dn / list.length * 100 : 0;
  return `<div class="mdh${isT ? ' today' : ''}" data-go="day" data-day="${ds}"><small>${isT ? 'hoje' : DOW[d.getDay()]}</small><b>${d.getDate()}</b><i class="mbar"><i style="width:${p}%"></i></i><em>${isT ? `${dn}/${list.length}` : list.length || 'livre'}</em></div>`;
}
function renderWeekM(root) {
  const t = todayStr();
  const days = [...Array(7)].map((_, i) => shift(S.week, i));
  const first = days[0], last = days[6];
  const lists = days.map(ds => applyCat(itemsOn(ds, { withRolled: ds === t })));
  const total = lists.flat().length;
  const done = lists.reduce((s, l, i) => s + l.filter(it => isDone(it, days[i])).length, 0);
  const prazos = new Set(lists.flat().filter(hasDue).map(it => it.id)).size;
  const future = days.filter(ds => ds >= t);
  const lightest = future.length > 1 ? future.reduce((a, b) => (itemsOn(b).length < itemsOn(a).length ? b : a)) : null;
  const range = parse(first).getMonth() === parse(last).getMonth()
    ? `${parse(first).getDate()} – ${parse(last).getDate()} ${MON[parse(last).getMonth()]}`
    : `${parse(first).getDate()} ${MON[parse(first).getMonth()]} – ${parse(last).getDate()} ${MON[parse(last).getMonth()]}`;
  let h = mobHeader('Semana', range, 'week-prev', 'week-next') + agendaSeg('week');
  h += `<div class="msum"><span><b>${done} de ${total}</b> feitas</span>${prazos ? `${D}<span>${ic('flag', 's12')}<b>${prazos}</b> prazo${prazos === 1 ? '' : 's'}</span>` : ''}${lightest ? `${D}<span>mais leve: <b>${DOW[parse(lightest).getDay()]}</b></span>` : ''}</div>`;
  h += '<div class="scroll">';
  const past = days.filter(ds => ds < t);
  if (past.length) {
    const key = 'wpast' + S.week;
    const pl = past.map(ds => lists[days.indexOf(ds)]);
    const pdone = pl.reduce((s, l, i) => s + l.filter(it => isDone(it, past[i])).length, 0);
    const missed = pl.reduce((s, l, i) => s + l.filter(it => !isDone(it, past[i]) && !isRepeating(it)).length, 0);
    const open = S.expanded.has(key);
    const lbl = past.length === 1 ? `${DOW[parse(past[0]).getDay()]} ${parse(past[0]).getDate()}` : `${DOW[parse(past[0]).getDay()]} ${parse(past[0]).getDate()} – ${DOW[parse(past[past.length - 1]).getDay()]} ${parse(past[past.length - 1]).getDate()}`;
    h += `<button class="mpast${open ? ' open' : ''}" data-toggle="${key}"><span class="ok">${CHECK}</span><b>${lbl}</b><span>${pdone} feita${pdone === 1 ? '' : 's'}</span>${missed ? `<em>${missed} passou para hoje</em>` : ''}${ic('right', 'chev s14')}</button>`;
    if (open) past.forEach(ds => {
      const l = lists[days.indexOf(ds)];
      h += mobDayHead(ds, l) + `<div class="rows">${l.filter(it => isDone(it, ds)).map(it => rowHtml(it, ds)).join('')}</div>`;
    });
  }
  days.filter(ds => ds >= t).forEach(ds => {
    const l = lists[days.indexOf(ds)].slice().sort(sortByTime);
    const cont = applyCat(contOn(ds));
    h += mobDayHead(ds, l);
    h += `<div class="rows" data-day="${ds}">${l.filter(it => !isDone(it, ds)).map(it => rowHtml(it, ds)).join('')}${cont.map(it => contRowHtml(it, ds)).join('')}</div>`;
  });
  h += '</div>';
  root.innerHTML = h;
}

/* ---------- Mês: grade compacta + lista do dia tocado ---------- */
function renderMonthM(root) {
  const t = todayStr();
  const m = parse(S.month);
  const y = m.getFullYear(), mo = m.getMonth();
  const start = weekStart(new Date(y, mo, 1));
  const lastDay = new Date(y, mo + 1, 0);
  const weeks = Math.ceil((diffDays(ymd(start), ymd(lastDay)) + 1) / 7);
  if (S.day.slice(0, 7) !== S.month.slice(0, 7)) S.day = t.slice(0, 7) === S.month.slice(0, 7) ? t : S.month;
  let done = 0, total = 0; const prazos = new Set();
  for (let d = 1; d <= lastDay.getDate(); d++) {
    const ds = ymd(new Date(y, mo, d));
    const l = applyCat(itemsOn(ds));
    total += l.length; done += l.filter(it => isDone(it, ds)).length;
    l.filter(hasDue).forEach(it => prazos.add(it.id));
  }
  const order = S.prefs.weekStart === 0 ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0];
  let h = mobHeader(cap(MONTHS[mo]), y, 'month-prev', 'month-next') + agendaSeg('month');
  h += `<div class="msum"><span><b>${done} de ${total}</b> feitas</span>${prazos.size ? `${D}<span>${ic('flag', 's12')}<b>${prazos.size}</b> prazo${prazos.size === 1 ? '' : 's'}</span>` : ''}</div>`;
  h += '<div class="scroll">';
  h += `<div class="mwk">${order.map(d => `<i>${'DSTQQSS'[d]}</i>`).join('')}</div><div class="mg">`;
  for (let i = 0; i < weeks * 7; i++) {
    const ds = ymd(addDays(start, i));
    const d = parse(ds);
    if (d.getMonth() !== mo) { h += '<span class="mc e"></span>'; continue; }
    const l = monthCellItems(ds);
    const n = Math.min(3, l.filter(it => !isDone(it, ds)).length || (ds < t ? 0 : l.length));
    const due = l.some(it => !isDone(it, ds) && (hasTimeDue(it) || (hasDateDue(it) && it.end_date === ds)));
    const segs = [...l.filter(it => dueSeg(it, ds)), ...applyCat(contOn(ds))];
    const ln = segs.length ? `<s class="${segs.some(it => dueSeg(it, ds).pos === 'e') ? 'e' : ''}" style="--cc:${cc(segs[0])}"></s>` : '';
    const cls = ['mc', ds < t ? 'p' : '', ds === t ? 't' : '', ds === S.day ? 'sel' : ''].filter(Boolean).join(' ');
    h += `<button class="${cls}" data-mday="${ds}"><b>${d.getDate()}</b>${due ? '<u></u>' : ''}<span class="dots">${'<i></i>'.repeat(n)}</span>${ln}</button>`;
  }
  h += '</div>';
  const ds = S.day;
  const l = applyCat(itemsOn(ds, { withRolled: ds === t })).sort(sortByTime);
  const cont = applyCat(contOn(ds));
  h += `<div class="gh mselh" data-go="day" data-day="${ds}"><span class="l">${dayName(ds)}<small>${parse(ds).getDate()} ${MON[parse(ds).getMonth()]}</small><span class="n">${l.length || ''}</span></span>${ic('right', 's14')}</div>`;
  h += l.length || cont.length ? `<div class="rows" data-day="${ds}">${l.map(it => rowHtml(it, ds)).join('')}${cont.map(it => contRowHtml(it, ds)).join('')}</div>` : `<div class="mfree">Nada marcado</div>`;
  h += addRow(ds, `Adicionar em ${dayName(ds)}…`);
  h += '</div>';
  root.innerHTML = h;
}

/* ---------- Mais ---------- */
function renderMore(root) {
  const name = (S.user && S.user.username) || 'Você';
  const st = streak();
  const doneToday = S.items.filter(it => (it.completions || []).includes(todayStr())).length;
  const row = (go, icon, label, right, extra = '') => `<button class="mrow" ${go}>${ic(icon)}<span>${label}</span>${right ? `<em>${right}</em>` : ''}${ic('right', 'chev s14')}</button>${extra}`;
  let h = `<header class="top mtop"><div class="l"><h1>Mais</h1></div></header><div class="scroll">`;
  h += `<div class="mprof"><span class="av">${esc(name[0].toUpperCase())}</span><div><b>${esc(name)}</b><small>${st.n ? `${plural(st.n, 'dia seguido', 'dias seguidos')} fechando o dia` : 'Conclua algo hoje para começar a sequência'}</small></div></div>`;
  h += `<div class="mgrp">${row('data-go="done"', 'done', 'Concluídas', `${doneToday} hoje`)}${row('data-more="avisos"', 'bell', 'Avisos', S.pushOn ? 'ligados' : '')}${row('data-more="tarefas"', 'gear', 'Ajustes')}</div>`;
  if (!isStandalone()) h += `<div class="mgrp">${row('data-act="install"', 'dl', 'Instalar o Calenday', '<span class="new">novo</span>')}</div>`;
  h += `<div class="mgrp">${row('data-more="conta"', 'user', 'Conta')}</div>`;
  h += buildTag();
  h += '</div>';
  root.innerHTML = h;
}
/* versão e build no ar: "Calenday 1.5.0 · build 23fb537 · 11 dez 2026" */
function buildTag() {
  const b = S.build;
  if (!b) return '';
  let t = `Calenday ${esc(b.version)}`;
  if (b.commit) t += ` · build ${esc(b.commit)}`;
  if (b.date) { const [y, m, d] = b.date.split('-').map(Number); t += ` · ${d} ${['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'][m - 1]} ${y}`; }
  return `<p class="build">${t}</p>`;
}
const backToMore = () => isMob() ? `<button class="mback" data-go="more">${ic('left', 's14')}Mais</button>` : '';

/* sequência em 7 quadrados (Concluídas no celular) */
function doneStripHtml() {
  const t = todayStr();
  const st = streak();
  const ms = t.slice(0, 8) + '01';
  const monthN = completionsIn(ms, t).length;
  let sq = '';
  for (let i = 6; i >= 0; i--) {
    const ds = shift(t, -i);
    sq += `<span class="${st.days.has(ds) ? 'on' : ''}${i === 0 ? ' t' : ''}"><i></i><small>${i === 0 ? 'hoje' : DOW[parse(ds).getDay()]}</small></span>`;
  }
  return `<div class="dstrip"><p><b>${plural(st.n, 'dia', 'dias')}</b> seguidos ${D} <b>${monthN}</b> feitas em ${MONTHS[parse(t).getMonth()]}</p><div class="sq">${sq}</div></div>`;
}

/* ---------- Instalar ---------- */
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (S.user) render(); });
addEventListener('appinstalled', () => { installEvt = null; store('installed', true); if (S.user) render(); });
function installBanner() {
  if (!isMob() || isStandalone() || !installEvt || store('installX')) return '';
  return `<div class="minst"><img src="/icons/icon-192.png" alt=""><div><b>Instalar o Calenday</b><small>Tela de início, sem navegador</small></div><button class="btn dark" data-act="install">Instalar</button><button class="ib2" data-act="install-x" aria-label="Agora não">${ic('x', 's14')}</button></div>`;
}
async function doInstall() {
  if (installEvt) { installEvt.prompt(); const r = await installEvt.userChoice.catch(() => null); if (r && r.outcome === 'accepted') installEvt = null; return render(); }
  if (isIOS()) return iosSheet();
  toast('Use o menu do navegador e escolha "Instalar app" ou "Adicionar à tela inicial"');
}
function iosSheet() {
  closeIosSheet();
  const el = document.createElement('div');
  el.id = 'ios-sheet';
  el.innerHTML = `<div class="ios-scrim" data-act="ios-x"></div><div class="ios-card" role="dialog" aria-label="Calenday no iPhone">
    <div class="ih"><img src="/icons/icon-192.png" alt=""><div><b>Calenday no iPhone</b><small>Abre como app e avisa na hora certa.</small></div><button class="ib2" data-act="ios-x" aria-label="Fechar">${ic('x', 's14')}</button></div>
    <ol><li><span>1</span><p>Toque em <b>${ic('share', 's14')}Compartilhar</b> na barra do Safari</p></li><li><span>2</span><p>Escolha <b>${ic('plus', 's14')}Adicionar à Tela de Início</b></p></li></ol></div>`;
  document.body.appendChild(el);
}
function closeIosSheet() { const el = $('ios-sheet'); if (el) el.remove(); }
/* iPhone no Safari: aparece uma vez, depois da 3ª visita; fechar some por 30 dias */
function maybeIosSheet() {
  if (!isIOS() || isStandalone() || !isMob()) return;
  const n = (store('visits') || 0) + 1; store('visits', n);
  const x = store('iosX');
  if (n < 3 || (x && Date.now() - x < 30 * 864e5)) return;
  store('iosX', Date.now());
  setTimeout(iosSheet, 1500);
}

/* ---------- Sem conexão ---------- */
const OUTBOX_KEY = 'outbox';
const outbox = () => store(OUTBOX_KEY) || [];
const isNetErr = e => e instanceof TypeError || !navigator.onLine;
function offlineBar() {
  return navigator.onLine ? '' : `<div class="moff">${ic('cloud', 's14')}<b>Sem conexão</b>${D}mostrando o que estava salvo</div>`;
}
/* guarda um pedido para enviar quando a conexão voltar */
function queueReq(path, opts, tempId) {
  const q = outbox(); q.push({ path, opts, tempId }); store(OUTBOX_KEY, q);
}
let flushing = false;
async function flushOutbox() {
  if (flushing || !navigator.onLine || !outbox().length) return;
  flushing = true;
  const map = {};
  try {
    let q = outbox();
    while (q.length) {
      const r = q[0];
      let path = r.path.replace(/\/items\/(-\d+)/, (m, id) => map[id] ? `/items/${map[id]}` : m);
      if (/\/items\/-\d+/.test(path)) { q.shift(); store(OUTBOX_KEY, q); continue; }
      const res = await api(path, r.opts);
      if (r.tempId && res && res.item) map[r.tempId] = res.item.id;
      q.shift(); store(OUTBOX_KEY, q);
    }
    store('pendItems', null);
    await loadItems();
    render(); updateGalho();
    toast('Tudo enviado');
  } catch (e) { /* tenta de novo na próxima vez que a conexão voltar */ }
  flushing = false;
}
/* tarefa criada sem conexão: aparece na hora, com a nuvem, e vai para o servidor depois */
function offlineCreate(fd) {
  const obj = {};
  for (const [k, v] of fd.entries()) if (typeof v === 'string') obj[k] = v;
  const tempId = -Date.now();
  queueReq('/items', { method: 'POST', json: obj }, tempId);
  let content = [];
  try { content = JSON.parse(obj.content || '[]'); } catch {}
  const item = { ...obj, id: tempId, pending: true, content, completions: [], counts: {}, done_at: {}, priority: Number(obj.priority) || 1, target: obj.target ? Number(obj.target) : null, duration: obj.duration ? Number(obj.duration) : null };
  putLocal(item);
  store('pendItems', [...(store('pendItems') || []), item]);
  return item;
}
/* depois de recarregar a lista (do servidor ou do que estava salvo), reaplica o que ainda não foi enviado */
function replayOutbox() {
  const q = outbox();
  if (!q.length) { store('pendItems', null); return; }
  const temp = new Set(q.filter(r => r.tempId).map(r => r.tempId));
  for (const it of store('pendItems') || []) if (temp.has(it.id) && !byId(it.id)) S.items.push(it);
  for (const r of q) {
    const m = r.path.match(/^\/items\/(-?\d+)\/done$/);
    const it = m && byId(Number(m[1]));
    if (!it || !r.opts.json) continue;
    const { date, done } = r.opts.json;
    it.completions = done ? [...new Set([...(it.completions || []), date])] : (it.completions || []).filter(c => c !== date);
  }
}
async function offlineSafe(fn, onNet) {
  try { return await fn(); }
  catch (e) { if (!isNetErr(e)) throw e; const r = onNet(); toast('Guardado. Envia quando voltar.'); return r; }
}
addEventListener('online', () => { if (S.user) { render(); flushOutbox(); } });
addEventListener('offline', () => { if (S.user) render(); });

/* teclado do celular: a folha da nova tarefa sobe junto */
if (window.visualViewport) {
  const kb = () => {
    const v = window.visualViewport;
    const k = Math.max(0, innerHeight - v.height - v.offsetTop);
    document.documentElement.style.setProperty('--kb', k + 'px');
  };
  visualViewport.addEventListener('resize', kb);
  visualViewport.addEventListener('scroll', kb);
}

/* liga as telas novas nos lugares certos */
VIEWS.more = root => { if (isMob()) return renderMore(root); S.view = 'list'; renderList(root); };
{
  const desk = { week: VIEWS.week, month: VIEWS.month };
  VIEWS.week = root => isMob() ? renderWeekM(root) : desk.week(root);
  VIEWS.month = root => isMob() ? renderMonthM(root) : desk.month(root);
}
