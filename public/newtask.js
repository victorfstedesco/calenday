/* ==========================================================
   Calenday — Nova tarefa (anel de 8 fatias) e Ações rápidas (⌘K)
   ========================================================== */
const NT = { open: false, day: null, dayFromRep: false, cat: null, due: null, repeat: 'none', target: null, repEnd: '', drawer: false, sec: null, ring: null };
let ntEditor = null;

/* ---------- geometria do anel (Cape · desk-dia4) ---------- */
const GEO_DESK = { size: 840, c: 420, out: 396, in: 292, lab: 348, key: 412, arc: 384, band: 344, fs: 15, fs2: 11.5, dy: [-2, 14], dayR: 17, dayFs: 13 };
const GEO_MOB = { size: 400, c: 200, out: 188, in: 72, lab: 126, key: 0, arc: 176, band: 150, fs: 13, fs2: 10, dy: [-1, 12], dayR: 13, dayFs: 11.5 };
let G = GEO_DESK, RC = 420, R_OUT = 396, R_IN = 292;
function setGeo() { G = isDesktop() ? GEO_DESK : GEO_MOB; RC = G.c; R_OUT = G.out; R_IN = G.in; }
const SLOT_ANGLE = { 8: 0, 9: 45, 6: 90, 3: 135, 2: 180, 1: 225, 4: 270, 7: 315 };
const SLOTS = [8, 9, 6, 3, 2, 1, 4, 7];
const ringPt = (a, r) => [+(RC + r * Math.sin(a * Math.PI / 180)).toFixed(2), +(RC - r * Math.cos(a * Math.PI / 180)).toFixed(2)];
function sectorPath(a) {
  const [x1, y1] = ringPt(a - 22.5, R_OUT), [x2, y2] = ringPt(a + 22.5, R_OUT), [x3, y3] = ringPt(a + 22.5, R_IN), [x4, y4] = ringPt(a - 22.5, R_IN);
  return `M${x1} ${y1}A${R_OUT} ${R_OUT} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${R_IN} ${R_IN} 0 0 0 ${x4} ${y4}Z`;
}
function arcPath(a0, a1, r) {
  const [x1, y1] = ringPt(a0, r), [x2, y2] = ringPt(a1, r);
  return `M${x1} ${y1}A${r} ${r} 0 0 1 ${x2} ${y2}`;
}
const ntDayLabel = ds => ds === '' ? 'Sem data' : ds === todayStr() ? 'Hoje' : ds === shift(todayStr(), 1) ? 'Amanhã' : diffDays(todayStr(), ds) < 7 && ds > todayStr() ? `${cap(DOW_LONG[parse(ds).getDay()].split('-')[0])}, ${parse(ds).getDate()}` : dayShort(ds);
const loadFrac = ds => Math.min(1, loadOf(ds) / 6);
const loadSub = ds => { const w = loadWord(ds); return { s: w, free: w === 'livre' }; };

/* ---------- conteúdo de cada anel ---------- */
function ringSlots() {
  const R = NT.ring, t = todayStr();
  const out = {};
  if (R.field === 'day') {
    const days = { 8: t, 9: shift(t, 1), 6: shift(t, 2), 3: shift(t, 3), 2: shift(t, 4), 1: nextMonday() };
    for (const [k, ds] of Object.entries(days)) {
      const l = loadSub(ds);
      const title = k === '8' ? 'Hoje' : k === '9' ? 'Amanhã' : k === '1' ? 'Próx. semana' : cap(DOW_LONG[parse(ds).getDay()].split('-')[0]);
      out[k] = { t: title, s: k === '1' ? `${dayShort(ds)} · ${l.s}` : l.s, free: l.free, load: loadFrac(ds), sel: NT.day === ds, run: () => setNT({ day: ds }) };
    }
    out[4] = { t: 'Escolher', s: 'outro dia', soft: true, sel: NT.day && !Object.values(days).includes(NT.day), run: () => openMonthRing() };
    out[7] = { t: 'Sem data', s: 'quando der', soft: true, sel: NT.day === '', run: () => setNT({ day: '', repeat: 'none', target: null }) };
    return { ctx: ['Dia', NT.day === '' ? 'Sem data' : ntDayLabel(NT.day)], out };
  }
  if (R.field === 'cat') {
    const keys = catList();
    const today = dayStats(t).list;
    [8, 9, 6, 3, 2, 1].forEach((k, i) => {
      const key = keys[i];
      if (!key) { out[k] = { t: '—', s: '', soft: true, empty: true }; return; }
      const n = today.filter(it => catKey(it) === key && !isDone(it, t)).length;
      out[k] = { t: CATS[key].n, s: n ? `${n} hoje` : 'livre', free: !n, load: Math.min(1, n / 6), sel: NT.cat === key, dot: CATS[key].c, run: () => setNT({ cat: key }) };
    });
    out[4] = { t: 'Nova…', s: 'categoria', soft: true, run: () => newCatPrompt() };
    out[7] = { t: 'Nenhuma', s: 'sem categoria', soft: true, sel: !NT.cat, run: () => setNT({ cat: null }) };
    return { ctx: ['Categoria', NT.cat ? CATS[NT.cat].n : 'Nenhuma'], out };
  }
  if (R.field === 'due') {
    const steps = NT.dueSteps || [];
    const last = steps[steps.length - 1];
    const nOf = k => steps.filter(x => x === k).length;
    for (const k of [9, 6, 3, 2, 1]) {
      const n = nOf(k);
      out[k] = { t: DUE_STEP[k].t, big: true, sel: n > 0, count: n, edge: k === last, keep: true, run: () => addDueStep(k) };
    }
    const same = !!NT.dueSteps && !steps.length, hr = normTime(NT.dueTime);
    out[8] = { t: 'Mesmo dia', s: same && hr ? `até ${hr}` : '', big: true, sel: same, edge: same, keep: true, run: () => { NT.dueSteps = []; NT.due = null; ensureDay(); paintRing(); focusUntil(); } };
    out[4] = { t: 'Escolher', s: 'calendário', soft: true, sel: !NT.dueSteps && !!NT.due, run: () => openMonthRing() };
    out[7] = { t: 'Sem prazo', soft: true, big: true, sel: !hasNtDue(), run: () => setNT({ due: null, dueSteps: null }) };
    return { ctx: ['Prazo', hasNtDue() ? dueLabel() : 'Sem prazo'], out };
  }
  /* repete · Termina (Cape R7): passo opcional depois de escolher a repetição */
  if (R.sub === 'end') {
    const base = { repeat: NT.repeat, target: NT.target, start_date: NT.day || t };
    const prev = end => { const l = Recurrence.lastDate({ ...base, rep_end: end }); return l ? `até ${dayShort(l)}` : 'nenhuma vez'; };
    const plusM = m => { const d = parse(base.start_date); const x = new Date(d.getFullYear(), d.getMonth() + m, 1); x.setDate(Math.min(d.getDate(), new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return ymd(addDays(x, -1)); };
    const opt = (end, title) => ({ t: title, s: prev(end), sel: NT.repEnd === end, run: () => setNtEnd(end) });
    out[7] = { t: 'Sempre', s: 'não tem fim', soft: true, sel: !NT.repEnd, run: () => setNtEnd('') };
    out[8] = opt(`date:${plusM(1)}`, 'Por 1 mês');
    out[9] = opt(`date:${plusM(3)}`, 'Por 3 meses');
    const isDate = NT.repEnd.startsWith('date:') && ![`date:${plusM(1)}`, `date:${plusM(3)}`].includes(NT.repEnd);
    out[6] = { t: 'Até uma data', s: isDate ? prev(NT.repEnd) : 'calendário', soft: true, sel: isDate, run: () => { NT.ring.endPick = true; openMonthRing(); } };
    if (NT.repeat !== 'xweek') [[1, 4], [2, 8], [3, 10], [4, 12]].forEach(([k, n]) => { out[k] = opt(`count:${n}`, `${n} vezes`); });
    else [1, 2, 3, 4].forEach(k => { out[k] = { t: '—', s: '', soft: true, empty: true }; });
    return { ctx: ['Termina', ntEndLabel() || 'Sempre'], out };
  }
  /* repete */
  if (R.sub === 'xweek' || R.sub === 'xday') {
    const week = R.sub === 'xweek';
    const ns = week ? [1, 2, 3, 4, 5, 6] : [2, 3, 4, 5, 6, 8];
    [8, 9, 6, 3, 2, 1].forEach((k, i) => {
      const n = ns[i];
      const sel = week ? NT.repeat === 'xweek' && (NT.target || 1) === n : NT.repeat === 'daily' && NT.target === n;
      out[k] = { t: `${n}×`, s: week ? (n === 1 ? 'uma vez' : 'na semana') : 'no dia', sel, run: () => setRepeat(week ? 'xweek' : 'daily', week ? (n > 1 ? n : null) : n) };
    });
    out[4] = week ? { t: 'Escolher dias', s: 'dias fixos', soft: true, run: () => { NT.ring.sub = 'days'; NT.ring.days = new Set(Recurrence.daysOf(NT.repeat) || []); paintRing(); } } : { t: 'Voltar', s: 'repete', soft: true, run: () => { NT.ring.sub = null; paintRing(); } };
    out[7] = { t: 'Não repete', s: '', soft: true, sel: NT.repeat === 'none', run: () => setRepeat('none') };
    return { ctx: ['Repete', week ? 'Por semana' : 'Por dia'], out };
  }
  if (R.sub === 'days') {
    const order = [[8, 1], [9, 2], [6, 3], [3, 4], [2, 5], [1, 6], [4, 0]];
    for (const [k, dow] of order) out[k] = { t: cap(DOW[dow]), s: R.days.has(dow) ? 'sim' : '', sel: R.days.has(dow), keep: true, run: () => { R.days.has(dow) ? R.days.delete(dow) : R.days.add(dow); paintRing(); } };
    out[7] = { t: 'Pronto', s: R.days.size ? daysLabel([...R.days]) : 'escolha os dias', soft: true, run: () => { if (!R.days.size) return setRepeat('none'); setRepeat(R.days.size === 7 ? 'daily' : `days:${[...R.days].sort().join(',')}`); } };
    return { ctx: ['Repete', 'Escolher dias'], out };
  }
  const d = NT.day ? parse(NT.day) : new Date();
  const days = Recurrence.daysOf(NT.repeat);
  out[8] = { t: 'Todo dia', s: 'diário', sel: NT.repeat === 'daily' && !(NT.target > 1), run: () => setRepeat('daily') };
  out[9] = { t: 'N× por dia', s: NT.repeat === 'daily' && NT.target > 1 ? `${NT.target}× por dia` : 'água, remédio', sel: NT.repeat === 'daily' && NT.target > 1, run: () => { NT.ring.sub = 'xday'; paintRing(); } };
  out[6] = { t: 'N× semana', s: NT.repeat === 'xweek' ? `${NT.target || 1}× por semana` : 'qualquer dia', sel: NT.repeat === 'xweek', run: () => { NT.ring.sub = 'xweek'; paintRing(); } };
  out[3] = { t: 'Seg·qua·sex', s: 'dias fixos', sel: NT.repeat === 'days:1,3,5', run: () => setRepeat('days:1,3,5') };
  out[2] = { t: 'Todo mês', s: NT.repeat === 'monthly' ? `dia ${d.getDate()}` : 'escolher dia', sel: NT.repeat === 'monthly', run: () => { NT.ring.sub = 'mday'; paintRing(); } };
  out[1] = { t: 'Todo ano', s: NT.repeat === 'yearly' ? `${d.getDate()} ${MON[d.getMonth()]}` : 'escolher dia', sel: NT.repeat === 'yearly', run: () => { NT.ring.yearly = true; openMonthRing(); } };
  out[4] = { t: 'Personalizar', s: days && NT.repeat !== 'days:1,3,5' ? daysLabel(days) : 'dias da semana', soft: true, sel: !!days && NT.repeat !== 'days:1,3,5', run: () => { NT.ring.sub = 'days'; NT.ring.days = new Set(days || []); paintRing(); } };
  out[7] = { t: 'Não repete', s: 'uma vez', soft: true, sel: NT.repeat === 'none', run: () => setRepeat('none') };
  return { ctx: ['Repete', ntRepeatLabel() || 'Não repete'], out };
}

function ringBase() {
  const mid = (G.out + G.in) / 2, w = G.out - G.in;
  return `<svg viewBox="0 0 ${G.size} ${G.size}" aria-hidden="true"><defs><filter id="rsh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="${G.size / 35}" stdDeviation="${G.size / 30}" flood-color="#0C130F" flood-opacity=".28"/></filter></defs>
    <circle cx="${G.c}" cy="${G.c}" r="${mid}" fill="none" stroke="#fff" stroke-width="${w}" filter="url(#rsh)"/>
    <circle cx="${G.c}" cy="${G.c}" r="${G.in}" fill="#26312B"/>`;
}
function ringSvg8(slots) {
  let g = '';
  for (const k of SLOTS) {
    const s = slots[k] || { t: '', s: '' };
    const a = SLOT_ANGLE[k];
    const fill = s.sel ? '#E7F2EB' : s.soft ? '#F6F7F5' : '#FFFFFF';
    const [lx, ly] = ringPt(a, G.lab);
    const [kx, ky] = ringPt(a, G.key || G.out);
    let arc = '';
    if (s.load != null) {
      arc = `<path d="${arcPath(a - 12, a + 12, G.arc)}" fill="none" stroke="rgba(29,42,34,.07)" stroke-width="3" stroke-linecap="round"/>`;
      if (s.load > 0) arc += `<path d="${arcPath(a - 12, a - 12 + 24 * Math.max(.08, s.load), G.arc)}" fill="none" stroke="${s.sel ? '#2F8A57' : 'rgba(29,42,34,.26)'}" stroke-width="3" stroke-linecap="round"/>`;
    }
    const dot = s.dot ? `<circle cx="${lx - Math.min(60, s.t.length * 4.3) - 9}" cy="${ly - 5}" r="3.5" fill="${s.dot}"/>` : '';
    const kk = G.size / 840;
    const one = !s.s;
    const tfs = s.big ? G.fs * (s.soft ? 16 : 17) / 15 : G.fs;
    let edge = '';
    if (s.edge) {
      edge = `<path d="${arcPath(a - 22.5, a + 22.5, G.out - 1.5 * kk)}" stroke="#2F8A57" stroke-width="${3 * kk}" fill="none"/>`;
      for (let i = 1; i < Math.min(3, s.count || 0); i++) edge += `<path d="${arcPath(a - 20 + i, a + 20 - i, G.out + (7 * i) * kk)}" stroke="#2F8A57" stroke-opacity="${i === 1 ? .4 : .2}" stroke-width="${2 * kk}" stroke-linecap="round" fill="none"/>`;
    }
    const badge = s.count > 1 ? `<g transform="translate(${lx} ${ly + 22 * kk})"><rect x="${-19 * kk}" y="${-11 * kk}" width="${38 * kk}" height="${22 * kk}" rx="${11 * kk}" fill="#2F8A57"/><text x="0" y="${4.5 * kk}" text-anchor="middle" font-size="${12.5 * kk}" font-weight="700" fill="#fff">×${s.count}</text></g>` : '';
    g += `<g class="sl${s.sel ? ' on' : ''}" data-slot="${k}"${s.empty ? ' style="pointer-events:none"' : ''}><path class="f" d="${sectorPath(a)}" fill="${fill}"/>${arc}${dot}${edge}${badge}
      <text x="${lx}" y="${one ? ly + (badge ? -2 * kk : tfs / 3) : ly + G.dy[0]}" text-anchor="middle" font-size="${tfs}" font-weight="600" fill="${s.sel ? '#1D4D33' : s.empty ? '#C2C9C4' : s.soft ? '#5E6A62' : '#1D2A22'}">${esc(s.t)}</text>
      <text x="${lx}" y="${ly + G.dy[1]}" text-anchor="middle" font-size="${G.fs2}" font-weight="500" fill="${s.sel ? '#2F8A57' : s.free ? '#2F8A57' : '#9AA49D'}">${esc(s.s || '')}</text>
      ${G.key ? `<text x="${kx}" y="${ky + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="${s.sel ? '#8FD1AA' : 'rgba(255,255,255,.55)'}">${k}</text>` : ''}</g>`;
  }
  let lines = '';
  for (let i = 0; i < 8; i++) { const a = i * 45 + 22.5; const [x1, y1] = ringPt(a, R_IN), [x2, y2] = ringPt(a, R_OUT); lines += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(29,42,34,.08)"/>`; }
  return `${ringBase()}${g}${lines}</svg>`;
}
/* relógio do mês: dias em volta do anel */
function monthRingSvg() {
  const R = NT.ring, t = todayStr();
  const m = parse(R.month);
  const n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const cur = R.field === 'due' ? dueDate() : NT.day;
  let g = '';
  for (let i = 1; i <= n; i++) {
    const ds = ymd(new Date(m.getFullYear(), m.getMonth(), i));
    const a = (i - 1) * 360 / n;
    const [x, y] = ringPt(a, G.band);
    const past = ds < t, sel = ds === cur, isT = ds === t;
    const wk = [0, 6].includes(parse(ds).getDay());
    g += `<g class="dayc${past ? ' past' : ''}" data-dayc="${past ? '' : ds}"><circle cx="${x}" cy="${y}" r="${G.dayR}" fill="${sel ? '#2F8A57' : isT ? '#E7F2EB' : 'transparent'}" ${isT && !sel ? 'stroke="#2F8A57" stroke-width="1.5"' : ''}/>
      <text x="${x}" y="${y + G.dayFs / 3}" text-anchor="middle" font-size="${G.dayFs}" font-weight="${sel || isT ? 700 : 600}" fill="${sel ? '#fff' : past ? '#C2C9C4' : wk ? '#9AA49D' : '#1D2A22'}">${i}</text>
      ${!past && loadOf(ds) ? `<circle cx="${ringPt(a, G.band + G.dayR + 9)[0]}" cy="${ringPt(a, G.band + G.dayR + 9)[1]}" r="2" fill="${sel ? '#2F8A57' : 'rgba(29,42,34,.3)'}"/>` : ''}</g>`;
  }
  return `${ringBase()}${g}</svg>`;
}
/* Todo mês: os dias 1–31 em volta do anel, sem mês nem passado */
function mdayRingSvg() {
  const cur = NT.repeat === 'monthly' && NT.day ? parse(NT.day).getDate() : 0;
  let g = '';
  for (let i = 1; i <= 31; i++) {
    const a = (i - 1) * 360 / 31;
    const [x, y] = ringPt(a, G.band);
    const sel = i === cur;
    g += `<g class="dayc" data-mday="${i}"><circle cx="${x}" cy="${y}" r="${G.dayR}" fill="${sel ? '#2F8A57' : 'transparent'}"/>
      <text x="${x}" y="${y + G.dayFs / 3}" text-anchor="middle" font-size="${G.dayFs}" font-weight="${sel ? 700 : 600}" fill="${sel ? '#fff' : '#1D2A22'}">${i}</text></g>`;
  }
  return `${ringBase()}${g}</svg>`;
}
/* de onde contar a primeira vez: o Dia que a pessoa escolheu (se for futuro) ou hoje */
const repFrom = () => NT.day && NT.day > todayStr() && !NT.dayFromRep ? NT.day : todayStr();
function setMonthDay(n) { NT.day = nextMonthDay(n, repFrom()); NT.dayFromRep = true; setRepeat('monthly'); }
function setYearDay(ds) { NT.day = ds; NT.dayFromRep = true; setRepeat('yearly'); }
function paintRing() {
  const w = $('ring');
  if (!NT.ring) { w.classList.remove('show'); setTimeout(() => { if (!NT.ring) w.classList.add('hidden'); }, 180); paintNT(); return; }
  w.classList.remove('hidden');
  setGeo();
  if (NT.ring.sub === 'mday') {
    const cur = NT.repeat === 'monthly' && NT.day ? parse(NT.day).getDate() : 0;
    w.innerHTML = mdayRingSvg() + `<div class="ctx"><small>Todo mês</small><b>${cur ? `Dia ${cur}` : 'Dia'}</b></div>`;
  } else if (NT.ring.sub === 'month') {
    const m = parse(NT.ring.month);
    const now = new Date();
    const atNow = m.getFullYear() === now.getFullYear() && m.getMonth() === now.getMonth();
    w.innerHTML = monthRingSvg() + `<div class="mnav"><button class="mb" data-mnav="-1" aria-label="Mês anterior"${atNow ? ' disabled' : ''}>${ic('left', 's14')}</button><div class="mt"><b>${cap(MONTHS[m.getMonth()])}</b><small>${m.getFullYear()}</small></div><button class="mb" data-mnav="1" aria-label="Próximo mês">${ic('right', 's14')}</button></div>`;
  } else {
    const { ctx, out } = ringSlots();
    NT.ring.slots = out;
    w.innerHTML = ringSvg8(out) + (NT.ring.field === "due" ? "" : `<div class="ctx"><small>${ctx[0]}</small><b>${esc(ctx[1])}</b></div>`);
  }
  requestAnimationFrame(() => w.classList.add('show'));
  paintNT();
}
function openRing(field) {
  closePop();
  /* Repete já escolhido: R (ou tocar em Repete) troca o anel para Termina, e de novo volta para Repete */
  if (field === 'repeat' && NT.repeat !== 'none') {
    const onRep = NT.ring && NT.ring.field === 'repeat';
    NT.ring = { field, sub: onRep && NT.ring.sub === 'end' ? null : 'end' };
    $('nt-title').blur();
    return paintRing();
  }
  if (NT.ring && NT.ring.field === field && !NT.ring.sub) return closeRing();
  NT.ring = { field, sub: null };
  $('nt-title').blur();
  paintRing();
}
function closeRing() { NT.ring = null; paintRing(); setTimeout(() => NT.open && $('nt-title').focus(), 20); }
function openMonthRing() {
  const base = (NT.ring.field === 'due' ? dueDate() : NT.day) || todayStr();
  const d = parse(base);
  NT.ring.sub = 'month';
  NT.ring.month = ymd(new Date(d.getFullYear(), d.getMonth(), 1));
  paintRing();
}
function pickSlot(k) {
  if (!NT.ring || NT.ring.sub === 'month' || NT.ring.sub === 'mday') return;
  const s = NT.ring.slots && NT.ring.slots[k];
  if (s && s.run && !s.empty) s.run();
}

/* ---------- valores ---------- */
/* prazo relativo ao Dia: cada clique soma o valor da fatia; Mesmo dia zera */
const DUE_STEP = { 9: { t: '+1 dia', d: 1 }, 6: { t: '+2 dias', d: 2 }, 3: { t: '+1 semana', d: 7 }, 2: { t: '+2 semanas', d: 14 }, 1: { t: '+1 mês', m: 1 } };
const hasNtDue = () => !!NT.dueSteps || !!NT.due;
/* compartilhado com a edição (painel de detalhe) */
function stepsSum(steps) {
  let d = 0, m = 0;
  for (const k of steps || []) { d += DUE_STEP[k].d || 0; m += DUE_STEP[k].m || 0; }
  return { d, m };
}
function stepsDate(base, steps) {
  const b = parse(base || todayStr());
  const { d, m } = stepsSum(steps);
  const x = new Date(b.getFullYear(), b.getMonth() + m, 1);
  x.setDate(Math.min(b.getDate(), new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()));
  return ymd(addDays(x, d));
}
function stepsLabel(steps) {
  const { d, m } = stepsSum(steps);
  if (!d && !m) return 'Mesmo dia';
  const parts = [];
  if (m) parts.push(`${m} ${m === 1 ? 'mês' : 'meses'}`);
  if (d) parts.push(d % 7 === 0 ? `${d / 7} semana${d === 7 ? '' : 's'}` : `${d} dia${d === 1 ? '' : 's'}`);
  return '+' + parts.join(' e ');
}
const dueSum = () => stepsSum(NT.dueSteps);
function dueDate() { return NT.dueSteps ? stepsDate(NT.day, NT.dueSteps) : NT.due; }
function dueLabel() {
  if (!NT.dueSteps) return NT.due ? ntDayLabel(NT.due) : '';
  const hr = !NT.dueSteps.length && normTime(NT.dueTime);
  return hr ? `até ${hr}` : stepsLabel(NT.dueSteps);
}
/* Cape 6.5c: com Mesmo dia marcado, a gaveta "Até" abre embaixo do card */
const untilOpen = () => !!NT.ring && NT.ring.field === 'due' && !NT.ring.sub && !!NT.dueSteps && !NT.dueSteps.length;
function focusUntil() { setTimeout(() => { if (untilOpen()) $('nt-until-in').focus(); }, 30); }
function ensureDay() { if (!NT.day) NT.day = todayStr(); NT.repeat = 'none'; NT.target = null; }
function addDueStep(k) { NT.dueSteps = [...(NT.dueSteps || []), k]; NT.due = null; ensureDay(); paintRing(); }
function popDueStep() { if (NT.dueSteps && NT.dueSteps.length) { NT.dueSteps = NT.dueSteps.slice(0, -1); paintRing(); } }
function setNT(patch) {
  Object.assign(NT, patch);
  if ('day' in patch) NT.dayFromRep = false;
  if ('day' in patch && NT.due && !NT.dueSteps && NT.day && NT.day > NT.due) NT.due = null;
  if ('day' in patch && NT.day === '') { NT.due = null; NT.dueSteps = null; NT.repeat = 'none'; NT.target = null; }
  closeRing();
}
function setDue(ds) {
  NT.due = ds; NT.dueSteps = null;
  if (!NT.day || NT.day > ds) NT.day = ds < todayStr() ? ds : todayStr();
  NT.repeat = 'none'; NT.target = null;
  closeRing();
}
function setNtEnd(end) { NT.repEnd = end; closeRing(); }
function ntEndLabel() {
  if (NT.repeat === 'none' || !NT.repEnd) return '';
  const e = Recurrence.endOf({ rep_end: NT.repEnd });
  if (!e) return '';
  if (e.type === 'count') return `${e.value} vezes`;
  const d = parse(e.value); return `até ${d.getDate()} ${MON[d.getMonth()]}`;
}
function setRepeat(rep, target = null) {
  NT.repeat = rep; NT.target = target;
  if (rep === 'none' || (rep === 'xweek' && NT.repEnd.startsWith('count:'))) NT.repEnd = '';
  if (NT.dayFromRep && rep !== 'monthly' && rep !== 'yearly') { NT.day = todayStr(); NT.dayFromRep = false; }
  if (rep !== 'none') { if (!NT.day) NT.day = todayStr(); NT.due = null; NT.dueSteps = null; }
  closeRing();
}
function ntRepeatLabel() {
  if (NT.repeat === 'none') return '';
  const l = repeatLabel({ repeat: NT.repeat, target: NT.target, start_date: NT.day || todayStr() });
  const e = ntEndLabel();
  return e ? `${l} · ${e}` : l;
}
function newCatPrompt() {
  const anchor = document.querySelector('#nt-chips [data-f="cat"]');
  NT.ring = null; paintRing();
  const pop = openPop(anchor, `<div class="h"><span>Nova categoria</span></div><div style="padding:6px 10px 4px"><input class="inp" id="nc-name" placeholder="Nome" maxlength="30" style="width:100%"></div><div class="pfoot"><button class="ghost" data-pick="cancel">Cancelar</button><button class="btn dark" data-pick="ok">Criar</button></div>`, async v => {
    const name = $('nc-name').value.trim();
    closePop();
    if (v !== 'ok' || !name) return $('nt-title').focus();
    const key = await addCategory(name);
    if (key) { NT.cat = key; paintNT(); }
    $('nt-title').focus();
  }, { focus: false });
  setTimeout(() => $('nc-name').focus(), 30);
  pop.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pop.querySelector('[data-pick="ok"]').click(); } });
}

/* ---------- abrir / fechar / desenhar ---------- */
function openNew(preset = {}) {
  closePop();
  const draft = store('draft');
  const t = todayStr();
  const defDay = S.prefs.defaultDay === 'none' ? '' : t;
  Object.assign(NT, { day: defDay, cat: S.cat || null, due: null, dueSteps: null, dueTime: '', repeat: 'none', target: null, repEnd: '', drawer: false, sec: null, ring: null, fromDraft: false });
  if (preset.day !== undefined) NT.day = preset.day === 'none' ? '' : preset.day;
  $('nt-title').value = '';
  $('nt-start').value = preset.time || ''; $('nt-end').value = preset.endTime || '';
  ntEditor.load([]);
  if (draft && draft.title && preset.day === undefined && !preset.time) {
    Object.assign(NT, { day: draft.day ?? NT.day, cat: draft.cat && CATS[draft.cat] ? draft.cat : null, due: draft.due || null, dueSteps: draft.dueSteps || null, dueTime: draft.dueTime || '', repeat: draft.repeat || 'none', target: draft.target || null, repEnd: draft.repEnd || '', fromDraft: true });
    $('nt-title').value = draft.title;
    $('nt-start').value = draft.start || ''; $('nt-end').value = draft.end || '';
    if (draft.content && draft.content.length) ntEditor.load(draft.content);
    if ((draft.content && draft.content.length) || draft.start) NT.drawer = true;
    const at = draft.at ? new Date(draft.at) : null;
    $('nt-draft-t').textContent = at ? `Rascunho de ${relStamp(at)}` : 'Rascunho';
  }
  $('nt-draft').classList.toggle('hidden', !NT.fromDraft);
  if (preset.time) { NT.drawer = true; NT.sec = 'time'; }
  paintNT();
  $('nt-scrim').classList.remove('hidden'); $('nt').classList.remove('hidden');
  requestAnimationFrame(() => { $('nt-scrim').classList.add('show'); $('nt').classList.add('show'); });
  NT.open = true;
  setTimeout(() => { const ti = $('nt-title'); ti.focus(); ti.setSelectionRange(ti.value.length, ti.value.length); }, 30);
}
function ntSnapshot() {
  return { title: $('nt-title').value.trim(), day: NT.day, cat: NT.cat, due: NT.due, dueSteps: NT.dueSteps, dueTime: NT.dueTime, repeat: NT.repeat, target: NT.target, repEnd: NT.repEnd, start: $('nt-start').value, end: $('nt-end').value, content: ntEditor.serialize().blocks, at: Date.now() };
}
function closeNew(saveDraft) {
  const snap = ntSnapshot();
  if (saveDraft && snap.title) {
    store('draft', snap);
    toast('Rascunho salvo', { label: 'Continuar', kbd: 'N', fn: () => openNew() });
  }
  NT.open = false;
  NT.ring = null;
  $('ring').classList.remove('show'); setTimeout(() => $('ring').classList.add('hidden'), 180);
  closePop();
  $('nt-scrim').classList.remove('show'); $('nt').classList.remove('show');
  setTimeout(() => { if (!NT.open) { $('nt-scrim').classList.add('hidden'); $('nt').classList.add('hidden'); } }, 200);
  render();
}
function fChip(key, label, value, k, dim) {
  const hold = NT.ring && NT.ring.field === key;
  return `<button class="f${value ? ' set' : ''}${dim ? ' dim' : ''}${hold ? ' hold' : ''}" data-f="${key}"><span class="k">${label}<kbd>${k}</kbd></span><span class="v">${value || 'vazio'}</span></button>`;
}
function paintNT() {
  const dayV = NT.day === '' ? 'Sem data' : ntDayLabel(NT.day);
  const catV = NT.cat && CATS[NT.cat] ? `<span class="cd" style="background:${CATS[NT.cat].c}"></span>${esc(CATS[NT.cat].n)}` : '';
  const dueV = hasNtDue() ? dueLabel() : '';
  const repV = ntRepeatLabel();
  $('nt-chips').innerHTML = fChip('day', 'Dia', dayV, 'D', NT.day === '') + fChip('cat', 'Categoria', catV, 'C') + fChip('due', 'Prazo', dueV, 'P') + fChip('repeat', 'Repete', repV, 'R');
  const uo = untilOpen();
  $('nt-until').classList.toggle('show', uo);
  if (uo && document.activeElement !== $('nt-until-in')) $('nt-until-in').value = NT.dueTime || '';
  $('nt-close').querySelector('span').textContent = NT.ring ? 'Voltar' : 'Fechar';
  $('nt').classList.toggle('drawer-open', NT.drawer);
  $('nt-more').innerHTML = NT.drawer ? 'Menos −' : 'Mais +';
  $('nt-sec-note').classList.toggle('open', NT.sec === 'note');
  $('nt-sec-time').classList.toggle('open', NT.sec === 'time');
  const s = normTime($('nt-start').value), e = normTime($('nt-end').value);
  $('nt-time-v').textContent = s ? `${s} – ${e && e > s ? e : blockEnd(s)}` : 'sem';
  const nb = ntEditor.serialize().blocks;
  const todos = nb.filter(b => b.type === 'todo').length;
  const first = (nb.find(b => b.type !== 'img' && b.text) || {}).text || '';
  $('nt-note-v').textContent = nb.length ? (first.slice(0, 28) || 'foto') + (todos ? ` · ${todos} ite${todos === 1 ? 'm' : 'ns'}` : '') : 'vazia';
  $('nt-end').disabled = !s;
  $('nt-dur').textContent = s && e && e > s ? fmtDur(toMin(e) - toMin(s)) : '';
  $('nt-create').disabled = !$('nt-title').value.trim();
}
/* "930" → 09:30, "9" → 09:00, "14:5" → inválido */
function normTime(v) {
  v = (v || '').trim().replace('h', ':');
  if (!v) return '';
  let h, m;
  if (/^\d{1,2}:\d{2}$/.test(v)) [h, m] = v.split(':').map(Number);
  else if (/^\d{3,4}$/.test(v)) { h = Number(v.slice(0, -2)); m = Number(v.slice(-2)); }
  else if (/^\d{1,2}:?$/.test(v)) { h = Number(v.replace(':', '')); m = 0; }
  else return '';
  return h < 24 && m < 60 ? `${pad(h)}:${pad(m)}` : '';
}
async function createNew() {
  const raw = $('nt-title').value.trim();
  if (!raw) { $('nt-title').focus(); return; }
  const q = parseQuick(raw, NT.day);
  const title = q.title || raw;
  const { blocks, files } = ntEditor.serialize();
  const s = normTime($('nt-start').value) || q.time || '', e = normTime($('nt-end').value);
  const cat = q.cat || NT.cat || '';
  let day = q.day ?? NT.day;
  if (!day && (s || NT.repeat !== 'none')) day = todayStr();
  const fd = new FormData();
  fd.append('title', title);
  fd.append('kind', cat === 'eventos' && s && e ? 'event' : 'task');
  fd.append('start_date', day || '');
  const due = day && hasNtDue() ? (NT.dueSteps ? (NT.day = day, dueDate()) : NT.due) : null;
  fd.append('end_date', due && due > day ? due : (day || ''));
  /* prazo com hora (Mesmo dia + Até) só vale sem Horário marcado */
  const until = day && !s && NT.dueSteps && !NT.dueSteps.length ? normTime(NT.dueTime) : '';
  if (until) { fd.append('time', until); fd.append('end_time', ''); }
  else { fd.append('time', day ? s : ''); fd.append('end_time', day && s ? (e && e > s ? e : blockEnd(s)) : ''); }
  fd.append('repeat', day ? NT.repeat : 'none');
  if (NT.target) fd.append('target', NT.target);
  if (day && NT.repeat !== 'none' && NT.repEnd) fd.append('rep_end', NT.repEnd);
  fd.append('priority', q.prio ? 2 : 1);
  fd.append('nag', S.prefs.nagDefault ? '1' : '0');
  fd.append('category', cat);
  fd.append('content', JSON.stringify(blocks));
  for (const f of files) fd.append('photos', f);
  const btn = $('nt-create'); btn.disabled = true;
  try {
    const { item } = navigator.onLine
      ? await offlineSafe(() => api('/items', { method: 'POST', body: fd }), () => ({ item: offlineCreate(fd) }))
      : (toast('Guardado. Envia quando voltar.'), { item: offlineCreate(fd) });
    putLocal(item);
    store('draft', null);
    closeNew(false);
    afterCreate(item);
  } catch (err) { fail(err); btn.disabled = false; }
}
function afterCreate(item, opts = {}) {
  const ds = item.start_date;
  if (ds) { S.expanded.add(ds); S.expanded.delete('x' + ds); }
  if (isDesktop() && !opts.noOpen) S.openItem = { id: item.id, ds: ds || '' };
  render();
  const row = document.querySelector(`#main [data-id="${item.id}"]`);
  if (row) { row.classList.add('fresh'); row.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' }); }
  if (item.pending) return;
  toast(item.title, { label: 'Desfazer', fn: () => { const it = byId(item.id); if (it) { S.items.splice(S.items.indexOf(it), 1); if (S.openItem && S.openItem.id === item.id) S.openItem = null; render(); api(`/items/${item.id}`, { method: 'DELETE' }).catch(fail); } } }, { em: ds ? dayChip(ds) : 'Sem data' });
}

/* ---------- linha "Adicionar…" ---------- */
async function quickAdd(input) {
  const raw = input.value.trim();
  if (!raw) return;
  const base = input.dataset.quickIn === 'none' ? '' : input.dataset.quickIn;
  const q = parseQuick(raw, base);
  if (!q.title) return;
  input.disabled = true;
  try {
    const item = await quickCreate({ title: q.title, start_date: q.day || '', end_date: q.day || '', time: q.day ? q.time : '', category: q.cat || S.cat || '', priority: q.prio ? 2 : 1 });
    afterCreate(item, { noOpen: true });
    const again = document.querySelector(`[data-quick-in="${input.dataset.quickIn}"]`);
    if (again) again.focus();
  } catch (e) { fail(e); input.disabled = false; }
}

/* ==========================================================
   AÇÕES RÁPIDAS (10a / 10b)
   ========================================================== */
function openPalette() {
  closePop();
  const layer = $('pop-layer');
  layer.innerHTML = `<div class="kscrim"></div><div class="pal" role="dialog" aria-label="Ações rápidas"><div class="pin">${ic('search')}<input id="pal-q" placeholder="Buscar tarefas ou digitar um comando" autocomplete="off" spellcheck="false"><kbd>Esc</kbd></div><div class="plist" id="pal-list"></div>
    <div class="pft"><span><kbd>↑</kbd><kbd>↓</kbd>navegar</span><span><kbd>↵</kbd>abrir</span><span><kbd>⌥X</kbd>concluir</span><span><kbd>⌥T</kbd>amanhã</span></div></div>`;
  layer.querySelector('.kscrim').onclick = closePop;
  const q = $('pal-q');
  let sel = 0, results = [];
  const t = todayStr();
  const cmds = [
    { t: 'Nova tarefa', k: 'N', icon: 'plus', run: () => openNew() },
    { t: 'Ir para Lista', k: '1', icon: 'list', run: () => go('list') },
    { t: 'Ir para Dia', k: '2', icon: 'day', run: () => go('day', { day: t }) },
    { t: 'Ir para Semana', k: '3', icon: 'week', run: () => go('week') },
    { t: 'Ir para Mês', k: '4', icon: 'month', run: () => go('month') },
    { t: 'Ir para Sem data', k: '5', icon: 'inbox', run: () => go('undated') },
    { t: 'Ir para Concluídas', k: '6', icon: 'done', run: () => go('done') },
    { t: 'Ajustes', k: 'G S', icon: 'gear', run: () => go('settings') },
    { t: railOn() ? 'Expandir sidebar' : 'Recolher sidebar', icon: 'sidebar', run: () => toggleSidebar() },
  ];
  const hl = (s, v) => {
    if (!v) return esc(s);
    const i = normTxt(s).indexOf(v);
    return i < 0 ? esc(s) : `${esc(s.slice(0, i))}<mark>${esc(s.slice(i, i + v.length))}</mark>${esc(s.slice(i + v.length))}`;
  };
  const itemRow = (it, v, done) => {
    const ds = isUndated(it) ? '' : (occursOn(it, t) || rolled(it) ? t : it.start_date);
    const sub = isUndated(it) ? 'Sem data' : [dayName(ds), it.time].filter(Boolean).join(' · ');
    return { it, ds, done, html: `${catIcon(catKey(it), 28)}<span class="tx2">${hl(it.title, v)}</span><small>${done ? `feita ${relDay((it.completions || []).slice().sort().pop() || t)}` : sub}</small>` };
  };
  function paint() {
    const raw = q.value.trim();
    const v = normTxt(raw);
    const groups = [];
    if (!v) {
      const rec = (S.recent || []).map(byId).filter(Boolean).slice(0, 4).map(it => itemRow(it, '', isDone(it)));
      groups.push(['Ações', cmds.slice(0, 7).map(c => ({ cmd: c, html: `<span class="pic">${ic(c.icon, 's14')}</span><span class="tx2">${c.t}</span><span class="k"><kbd>${c.k}</kbd></span>` }))]);
      if (rec.length) groups.push(['Recentes', rec]);
    } else {
      const match = S.items.filter(it => normTxt(it.title).includes(v) || normTxt(it.description || '').includes(v));
      const open = match.filter(it => isRepeating(it) || !isDone(it)).slice(0, 7).map(it => itemRow(it, v, false));
      const done = match.filter(it => !isRepeating(it) && isDone(it)).slice(0, 4).map(it => itemRow(it, v, true));
      const cs = cmds.filter(c => normTxt(c.t).includes(v)).map(c => ({ cmd: c, html: `<span class="pic">${ic(c.icon, 's14')}</span><span class="tx2">${hl(c.t, v)}</span>${c.k ? `<span class="k"><kbd>${c.k}</kbd></span>` : ''}` }));
      if (open.length) groups.push(['Tarefas', open]);
      if (cs.length) groups.push(['Ações', cs]);
      if (done.length) groups.push(['Concluídas', done]);
      const pq = parseQuick(raw, t);
      groups.push(['Criar', [{ create: raw, html: `<span class="pic">${ic('plus', 's14')}</span><span class="tx2">Criar “${esc(pq.title || raw)}”</span><small>${pq.day ? dayName(pq.day) : 'Sem data'}${pq.time ? ' · ' + pq.time : ''}</small><span class="k"><kbd>↵</kbd></span>` }]]);
    }
    results = groups.flatMap(g => g[1]);
    sel = Math.max(0, Math.min(sel, results.length - 1));
    let i = 0;
    $('pal-list').innerHTML = groups.map(([h, rows]) => `<div class="pg"><div class="pgh">${h}</div>${rows.map(r => `<button class="pi${i === sel ? ' on' : ''}${r.done ? ' dn' : ''}" data-i="${i++}">${r.html}</button>`).join('')}</div>`).join('') || '<div class="pempty">Nada encontrado</div>';
    const on = $('pal-list').querySelector('.pi.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
  async function runAt(i, mode) {
    const r = results[i];
    if (!r) return;
    if (r.cmd) { closePop(); return r.cmd.run(); }
    if (r.create) {
      closePop();
      const pq = parseQuick(r.create, t);
      try { const item = await quickCreate({ title: pq.title || r.create, start_date: pq.day || '', time: pq.day ? pq.time : '', category: pq.cat || '', priority: pq.prio ? 2 : 1 }); afterCreate(item); } catch (e) { fail(e); }
      return;
    }
    const it = r.it;
    if (mode === 'x') { closePop(); await doneFromDetail(it, r.ds || t, null); return; }
    if (mode === 't') { closePop(); return moveTo(it.id, shift(t, 1)); }
    closePop();
    if (isUndated(it) && !['undated', 'week'].includes(S.view)) S.view = 'undated';
    else if (r.done) S.view = 'done';
    else if (S.view === 'settings' || S.view === 'done') S.view = 'list';
    openItem(it.id, r.done ? (it.completions || []).slice().sort().pop() : r.ds);
  }
  q.addEventListener('input', () => { sel = 0; paint(); });
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : results.length - 1)) % Math.max(1, results.length); paint(); }
    else if (e.key === 'Enter') { e.preventDefault(); runAt(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); closePop(); }
    else if (e.altKey && (e.code === 'KeyX' || e.code === 'KeyT') && results[sel] && results[sel].it) { e.preventDefault(); runAt(sel, e.code === 'KeyX' ? 'x' : 't'); }
  });
  $('pal-list').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) runAt(Number(b.dataset.i)); });
  $('pal-list').addEventListener('mousemove', e => { const b = e.target.closest('[data-i]'); if (b && Number(b.dataset.i) !== sel) { sel = Number(b.dataset.i); $$('#pal-list .pi').forEach(x => x.classList.toggle('on', Number(x.dataset.i) === sel)); } });
  paint();
  q.focus();
}
