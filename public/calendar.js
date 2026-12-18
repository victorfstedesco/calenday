/* ==========================================================
   Calenday — Escolher dia (Cape · Componentes · Calendário)
   Segundo passo do popover de Dia/Mudar para e de Prazo.
   Nada aplica sozinho: clicar ou digitar só marca; aplica no
   botão ou no Enter.
   ========================================================== */
const CAL_DOWS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
const calLong = ds => { const d = parse(ds); return `${DOW_LONG[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}`; };
const calNorm = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/* "18/12", "18", "sex", "amanhã", "+3" → { ds } | { err } | null */
function calParse(raw, base, min) {
  const v = calNorm(raw);
  if (!v) return null;
  const t = todayStr();
  const from = min > t ? min : t;
  if (v === 'hoje') return { ds: t };
  if (/^amanh/.test(v)) return { ds: shift(t, 1) };
  let m = v.match(/^\+\s*(\d{1,3})\s*(d|dia|dias|s|sem|semana|semanas)?$/);
  if (m) return { ds: shift(base, Number(m[1]) * (/^s/.test(m[2] || '') ? 7 : 1)) };
  const w = /^[a-z][a-z-]{2,}$/.test(v) ? CAL_DOWS.indexOf(v.slice(0, 3)) : -1;
  if (w >= 0) {
    let d = parse(from);
    while (d.getDay() !== w) d = addDays(d, 1);
    return { ds: ymd(d) };
  }
  m = v.match(/^(\d{1,2})(?:\s*[/.-]\s*(\d{1,2})(?:\s*[/.-]\s*(\d{2}|\d{4}))?)?$/);
  if (!m) return null; /* ainda digitando ou algo que não é dia: sem prévia, sem erro */
  const f = parse(from);
  const day = Number(m[1]);
  let mon = m[2] ? Number(m[2]) - 1 : f.getMonth();
  let yr = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : f.getFullYear();
  const make = (y, mo) => { const d = new Date(y, mo, day); return d.getMonth() === ((mo % 12) + 12) % 12 && day >= 1 ? ymd(d) : null; };
  if (mon > 11) return { err: 'Esse dia não existe' };
  let ds = make(yr, mon);
  if (!ds) return { err: 'Esse dia não existe' };
  if (ds < from && !m[3]) ds = m[2] ? make(yr + 1, mon) : make(yr, mon + 1);
  if (!ds) return { err: 'Esse dia não existe' };
  return { ds };
}

/*
  opts: { title, mode: 'day' | 'due', base (Dia da tarefa, no Prazo), cur, btn, onDone(ds), onBack() }
*/
function openCalStep(pop, opts) {
  const t = todayStr();
  const due = opts.mode === 'due';
  const base = opts.base || t;
  const min = due ? (base > t ? base : t) : t;
  const st = { pick: opts.cur && opts.cur >= min ? opts.cur : null, typed: false, err: '', month: null };
  const m0 = parse(st.pick || min);
  st.month = new Date(m0.getFullYear(), m0.getMonth(), 1);
  pop.classList.add('cal');
  pop.innerHTML = `<div class="ctp"><button class="cbk" data-cal="back" aria-label="Voltar">‹<kbd>Esc</kbd></button><span>${esc(opts.title)}</span></div>
    <label class="cfld">${ic('cal', 's14')}<input id="cal-in" type="text" autocomplete="off" spellcheck="false" placeholder="18/12, sex, +3"></label>
    <div class="cmn"><button class="car" data-cal="prev" aria-label="Mês anterior">‹</button><span class="cmt"></span><button class="car" data-cal="next" aria-label="Próximo mês">›</button></div>
    <div class="cwk">${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(d => `<i>${d}</i>`).join('')}</div>
    <div class="cgd"></div>
    <div class="cft"><span class="cpv"></span><button class="btn dark" data-cal="ok">${esc(opts.btn)}<kbd>↵</kbd></button></div>`;
  const inp = pop.querySelector('#cal-in');

  function grid() {
    const y = st.month.getFullYear(), mo = st.month.getMonth();
    const first = new Date(y, mo, 1).getDay(), n = new Date(y, mo + 1, 0).getDate();
    let h = '';
    for (let i = 0; i < first; i++) h += '<span class="c e"></span>';
    for (let d = 1; d <= n; d++) {
      const ds = ymd(new Date(y, mo, d));
      const cls = ['c'];
      if (ds < min) cls.push('p');
      if (ds === t) cls.push('t');
      if (due && ds === base) cls.push('b');
      if (due && st.pick && ds > base && ds < st.pick) cls.push('r');
      if (ds === st.pick) cls.push(st.typed ? 'k' : 's');
      const ld = ds >= t && ds !== st.pick ? loadOf(ds) : 0;
      h += `<button class="${cls.join(' ')}" data-cd="${ds}"${ds < min ? ' disabled' : ''} tabindex="-1">${d}${due && ds === base ? '<em>Dia</em>' : ld ? `<u class="${ld >= 3 ? 'l3' : ''}"></u>` : ''}</button>`;
    }
    return h;
  }
  function preview() {
    if (st.err) return `<span class="no"><b>${st.err}</b></span>`;
    if (opts.preview) return st.pick ? opts.preview(st.pick) : '<small>Escolha o último dia</small>';
    if (!st.pick) return `<small>${due ? 'Escolha o prazo' : 'Escolha um dia'}</small>`;
    if (due) { const n = diffDays(base, st.pick); return `<b>${n === 0 ? 'Mesmo dia' : `+${n} dia${n === 1 ? '' : 's'}`}</b><small>${calLong(st.pick)}</small>`; }
    const n = diffDays(t, st.pick), ld = loadOf(st.pick);
    const when = n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `daqui a ${n} dias`;
    return `<b>${calLong(st.pick)}</b><small>${when} · ${ld ? plural(ld, 'tarefa', 'tarefas') : 'livre'}</small>`;
  }
  function paint() {
    const y = st.month.getFullYear(), mo = st.month.getMonth();
    pop.querySelector('.cmt').innerHTML = `<b>${MONTHS[mo]}</b><small>${y}</small>`;
    const now = parse(min);
    pop.querySelector('[data-cal="prev"]').disabled = y < now.getFullYear() || (y === now.getFullYear() && mo <= now.getMonth());
    pop.querySelector('.cgd').innerHTML = grid();
    pop.querySelector('.cpv').innerHTML = preview();
    pop.querySelector('.cpv').classList.toggle('no', !!st.err);
    pop.querySelector('[data-cal="ok"]').disabled = !st.pick || !!st.err;
  }
  function select(ds, typed) {
    st.pick = ds; st.typed = !!typed; st.err = '';
    const d = parse(ds);
    st.month = new Date(d.getFullYear(), d.getMonth(), 1);
    paint();
  }
  function moveMonth(k) {
    const n = new Date(st.month.getFullYear(), st.month.getMonth() + k, 1);
    const mm = parse(min);
    if (n < new Date(mm.getFullYear(), mm.getMonth(), 1)) return;
    st.month = n; paint();
  }
  const confirm = () => { if (st.pick && !st.err) opts.onDone(st.pick); };
  const back = () => { pop.classList.remove('cal'); opts.onBack(); };

  pop.addEventListener('click', e => {
    const c = e.target.closest('[data-cd]');
    if (c && !c.disabled) { e.stopPropagation(); inp.value = ''; return select(c.dataset.cd, false); }
    const a = e.target.closest('[data-cal]');
    if (!a) return;
    e.stopPropagation();
    if (a.dataset.cal === 'back') back();
    else if (a.dataset.cal === 'prev') moveMonth(-1);
    else if (a.dataset.cal === 'next') moveMonth(1);
    else if (a.dataset.cal === 'ok') confirm();
  }, true);
  inp.addEventListener('input', () => {
    const r = calParse(inp.value, due ? base : t, min);
    if (!r) { st.err = ''; st.typed = false; return paint(); }
    if (r.err) { st.err = r.err; st.pick = null; return paint(); }
    if (r.ds < min) { st.err = due ? 'Antes do Dia da tarefa' : 'Esse dia já passou'; st.pick = null; return paint(); }
    select(r.ds, true);
  });
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); confirm(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); inp.value ? (inp.value = '', inp.dispatchEvent(new Event('input'))) : back(); }
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !inp.value) { e.preventDefault(); inp.blur(); pop.focus(); }
  });
  /* teclado na grade (o atalho global chama pop._keys quando não está digitando) */
  pop.tabIndex = -1;
  pop._esc = () => { back(); return true; };
  pop._keys = e => {
    const k = e.key;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[k];
    if (step) { e.preventDefault(); const nd = shift(st.pick || min, step); if (nd >= min) select(nd, false); return true; }
    if (k === 'PageUp' || k === 'PageDown') { e.preventDefault(); moveMonth(k === 'PageUp' ? -1 : 1); return true; }
    if (k === 'Enter') { e.preventDefault(); confirm(); return true; }
    if ((k === 't' || k === 'T') && !e.metaKey && !e.ctrlKey) { e.preventDefault(); select(min, false); return true; }
    if (k.length === 1 && /[\w+/]/.test(k) && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); inp.focus(); inp.value += k; inp.dispatchEvent(new Event('input')); return true; }
    return false;
  };
  paint();
  /* o popover cresce: mantém dentro da tela */
  const r = pop.getBoundingClientRect();
  if (!isDesktop()) { pop.style.left = ''; pop.style.top = ''; }
  else if (r.bottom > innerHeight - 8) pop.style.top = Math.max(8, innerHeight - 8 - r.height) + 'px';
  setTimeout(() => (isDesktop() ? inp : pop).focus({ preventScroll: true }), 20);
}
