/* ==========================================================
   Regras de repetição — usado no servidor e no navegador
   ========================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Recurrence = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  const REPEATS = {
    none:     'Não repete',
    daily:    'Todo dia',
    weekdays: 'De segunda a sexta',
    weekly:   'Toda semana',
    monthly:  'Todo mês',
    yearly:   'Todo ano',
    xweek:    'N× por semana',
  };
  /* dias fixos da semana: "days:1,3,5" (0 = domingo) */
  const DAYS_RE = /^days:[0-6](,[0-6]){0,6}$/;
  const isValid = rep => Object.prototype.hasOwnProperty.call(REPEATS, rep) || DAYS_RE.test(rep || '');
  const daysOf = rep => DAYS_RE.test(rep || '') ? rep.slice(5).split(',').map(Number) : null;

  const PRIORITIES = {
    2: { label: 'Alta',   short: 'ALTA' },
    1: { label: 'Normal', short: '' },
    0: { label: 'Baixa',  short: 'BAIXA' },
  };

  const pad = n => String(n).padStart(2, '0');
  function parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
  function ymd(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function addDays(d, n) { const c = new Date(d); c.setDate(c.getDate() + n); return c; }

  /* Fim da repetição ("Termina"): rep_end = 'date:AAAA-MM-DD' | 'count:N'. Sem fim = Sempre. */
  const END_RE = /^(date:\d{4}-\d{2}-\d{2}|count:\d{1,3})$/;
  function endOf(item) {
    const e = item && item.rep_end;
    if (!e || !END_RE.test(e)) return null;
    const [type, v] = e.split(':');
    if (type === 'count') { const n = Number(v); return n >= 1 ? { type, value: n } : null; }
    return { type, value: v };
  }
  /* Dia da última vez. Por vezes, conta do Dia da tarefa (feitas e sem marcar);
     por data, é a última ocorrência até ela. '' = acabou antes de começar; null = Sempre. */
  const lastCache = new Map();
  function lastDate(item) {
    const e = endOf(item);
    if (!e || (item.repeat || 'none') === 'none' || !item.start_date) return null;
    const key = `${item.start_date}|${item.repeat}|${item.rep_end}`;
    if (lastCache.has(key)) return lastCache.get(key);
    let out = '';
    if (e.type === 'date') {
      let d = parse(e.value);
      for (let i = 0; i < 800 && ymd(d) >= item.start_date; i++) { if (baseOccurs(item, ymd(d))) { out = ymd(d); break; } d = addDays(d, -1); }
    } else {
      let d = parse(item.start_date), n = 0;
      for (let i = 0; i < 20000; i++) { const ds = ymd(d); if (baseOccurs(item, ds) && ++n === e.value) { out = ds; break; } d = addDays(d, 1); }
      if (n < e.value) out = null;
    }
    if (lastCache.size > 2000) lastCache.clear();
    lastCache.set(key, out);
    return out;
  }
  /* quantas vezes entre o Dia da tarefa e uma data (inclusive) */
  function countUntil(item, toStr) {
    if (!item.start_date || toStr < item.start_date) return 0;
    let d = parse(item.start_date), n = 0;
    const end = parse(toStr);
    for (let i = 0; d <= end && i < 20000; i++) { if (baseOccurs(item, ymd(d))) n++; d = addDays(d, 1); }
    return n;
  }

  /* O item acontece neste dia? (respeita o fim da repetição) */
  function occursOn(item, dateStr) {
    if (!baseOccurs(item, dateStr)) return false;
    if ((item.repeat || 'none') === 'none' || !item.rep_end) return true;
    const last = lastDate(item);
    return last === null || dateStr <= last;
  }

  function baseOccurs(item, dateStr) {
    const rep = item.repeat || 'none';
    if (rep === 'none') return item.start_date <= dateStr && item.end_date >= dateStr;

    // repetição começa na data de início e segue indefinidamente
    if (dateStr < item.start_date) return false;
    const d = parse(dateStr), s = parse(item.start_date);

    if (rep === 'daily' || rep === 'xweek') return true;
    const days = daysOf(rep);
    if (days) return days.includes(d.getDay());
    if (rep === 'yearly') {
      const lastDay = new Date(d.getFullYear(), s.getMonth() + 1, 0).getDate();
      return d.getMonth() === s.getMonth() && d.getDate() === Math.min(s.getDate(), lastDay);
    }
    if (rep === 'weekdays') { const w = d.getDay(); return w >= 1 && w <= 5; }
    if (rep === 'weekly') return d.getDay() === s.getDay();
    if (rep === 'monthly') {
      const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      // dia 31 em mês curto cai no último dia do mês
      return d.getDate() === Math.min(s.getDate(), lastDay);
    }
    return false;
  }

  /* Ocorrências dentro de uma janela [from, to] */
  function occurrencesBetween(item, from, to, cap = 400) {
    const out = [];
    if ((item.repeat || 'none') === 'none') {
      // um item de vários dias aparece em cada dia do intervalo
      let d = parse(item.start_date > from ? item.start_date : from);
      const end = parse(item.end_date < to ? item.end_date : to);
      while (d <= end && out.length < cap) { out.push(ymd(d)); d = addDays(d, 1); }
      return out;
    }
    let d = parse(item.start_date > from ? item.start_date : from);
    const end = parse(to);
    while (d <= end && out.length < cap) {
      const ds = ymd(d);
      if (occursOn(item, ds)) out.push(ds);
      d = addDays(d, 1);
    }
    return out;
  }

  /* Próxima ocorrência a partir de uma data (inclusive) */
  function nextOccurrence(item, fromStr, limitDays = 400) {
    let d = parse(fromStr);
    for (let i = 0; i < limitDays; i++) {
      const ds = ymd(d);
      if (occursOn(item, ds)) return ds;
      d = addDays(d, 1);
    }
    return null;
  }

  function repeatLabel(rep) { return REPEATS[rep] || REPEATS.none; }

  return { REPEATS, isValid, daysOf, PRIORITIES, occursOn, baseOccurs, endOf, lastDate, countUntil, END_RE, occurrencesBetween, nextOccurrence, repeatLabel, ymd, parse, addDays };
});
