/* ==========================================================
   Calenday — modelos de email (Cape · página "E-mails", E1–E6)
   HTML de email: tabelas, estilos inline, imagens como anexos
   inline (cid:), que o Gmail mostra sem depender do servidor.
   Cada função devolve { subject, html, text, attachments }.
   ========================================================== */
const path = require('path');
const jwt = require('jsonwebtoken');
const R = require('../public/recurrence');
const { SECRET } = require('../middleware/auth');

const APP_URL = (process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, '');
const ICONS = path.join(__dirname, '..', 'public', 'icons');

/* links de ação assinados com uma chave só deles: nunca valem como login */
const ACTION_SECRET = SECRET + ':email-actions';
const actionUrl = (payload, days = 3) => `${APP_URL}/e/${jwt.sign(payload, ACTION_SECRET, { expiresIn: days + 'd' })}`;
const readAction = t => jwt.verify(t, ACTION_SECRET);

const appLink = (q = '') => `${APP_URL}/${q ? '?' + q : ''}`;

/* ---------- cores e categorias (iguais ao app) ---------- */
/* tipografia do projeto: Geist com -5% de letter spacing (Gmail não carrega
   fonte web e cai no fallback do sistema, com o mesmo tracking) */
const FONT = "Geist,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const INK = '#1D2A22', INK2 = '#5E6A62', INK3 = '#9AA49D', LINE = '#EEF1EF', RED = '#D9453B', RED_T = '#FBEAE8', DUE = '#E0773A';
const DEFAULT_CATS = [
  { key: 'trabalho', n: 'Trabalho', c: '#3F6FD8', icon: 'trabalho' },
  { key: 'casa', n: 'Casa', c: '#E0773A', icon: 'casa' },
  { key: 'saude', n: 'Saúde', c: '#2F8A57', icon: 'saude' },
  { key: 'estudos', n: 'Estudos', c: '#B58B1E', icon: 'estudos' },
  { key: 'eventos', n: 'Eventos', c: '#CF5A86', icon: 'eventos' },
];
const TINTS = { '#3F6FD8': '#EAF0FB', '#E0773A': '#FCF0E8', '#2F8A57': '#E7F2EB', '#B58B1E': '#F7F2E4', '#CF5A86': '#FAECF2' };
function tint(hex, a = .11) {
  if (TINTS[hex.toUpperCase()]) return TINTS[hex.toUpperCase()];
  const n = parseInt(hex.slice(1), 16);
  const mix = c => Math.round(255 - (255 - c) * a).toString(16).padStart(2, '0');
  return '#' + mix(n >> 16) + mix((n >> 8) & 255) + mix(n & 255);
}
function catsFrom(prefCats) {
  const list = Array.isArray(prefCats) && prefCats.length ? prefCats : DEFAULT_CATS;
  return Object.fromEntries(list.map(c => [c.key, { n: c.n, c: c.c, t: tint(c.c), icon: c.icon || c.key }]));
}
/* itens antigos sem categoria: compromisso vira "Eventos", tarefa fica neutra */
function catOf(it, cats) {
  if (it.category && cats[it.category]) return cats[it.category];
  if (!it.category && it.kind === 'event' && cats.eventos) return cats.eventos;
  return null;
}

/* ---------- utilidades ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DOW = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const longDate = ds => { const d = R.parse(ds); return `${DOW[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`; };
const dayMonth = ds => { const d = R.parse(ds); return `${d.getDate()} de ${MONTHS[d.getMonth()]}`; };
const fmtDur = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) : ''}`;
const firstLine = it => (it.description || '').split('\n').map(s => s.trim()).find(Boolean) || '';
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const ordinal = n => `${n}º`;
function relDay(ds, today) {
  const diff = Math.round((R.parse(ds) - R.parse(today)) / 864e5);
  if (diff === 0) return 'hoje';
  if (diff === -1) return 'ontem';
  if (diff === 1) return 'amanhã';
  if (diff < 0) return `há ${-diff} dias`;
  return `${DOW[R.parse(ds).getDay()].toLowerCase()}, ${R.parse(ds).getDate()}`;
}

/* ---------- montagem ---------- */
/* Cada email junta as imagens que usou; viram anexos inline. */
function mail() {
  const used = new Map();
  const img = (file, w, h, alt = '') => {
    const cid = file.replace(/[^a-z0-9]/gi, '-') + '@calenday';
    used.set(cid, path.join(ICONS, file));
    return `<img src="cid:${cid}" width="${w}" height="${h}" alt="${esc(alt)}" style="display:block;border:0">`;
  };
  const logo = (w = 34, h = 27) => img('logo-email.png', w, h, w > 60 ? 'Calenday' : '');
  /* quadradinho da categoria (ícone 3D sobre o tom claro) */
  const catBox = (cat, size, alert) => {
    const c = alert ? { t: RED_T, icon: 'alerta', c: RED } : cat;
    const inner = c && c.icon
      ? img(`categorias/${c.icon}.png`, Math.round(size * (size >= 50 ? .7 : .7)), Math.round(size * .7))
      : `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${c ? c.c : INK3}"></span>`;
    return `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="${size}" height="${size}" align="center" valign="middle" style="background:${c ? c.t : '#F3F5F2'};border-radius:${size >= 50 ? 14 : 9}px">${inner}</td></tr></table>`;
  };
  const button = (href, label, opts = {}) => opts.ghost
    ? `<td style="background:#F3F5F2;border-radius:10px;border:1px solid #E4E8E5"><a href="${href}" style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:600;color:${INK};text-decoration:none">${esc(label)}</a></td>`
    : opts.outline
    ? `<td style="border:1px solid #E4E8E5;border-radius:10px"><a href="${href}" style="display:inline-block;padding:11px 18px;font-size:15px;font-weight:600;color:${INK};text-decoration:none">${esc(label)}</a></td>`
    : `<td style="background:${INK};border-radius:10px"><a href="${href}" style="display:inline-block;padding:${opts.big ? '14px 28px' : '13px 24px'};font-size:15px;font-weight:600;color:#FFFFFF;text-decoration:none">${esc(label)}</a></td>`;
  const buttons = (...cells) => `<table role="presentation" cellpadding="0" cellspacing="0"><tr>${cells.join('<td width="10"></td>')}</tr></table>`;
  const header = () => `<tr><td class="pad" style="padding:30px 40px 0"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:9px">${logo()}</td><td style="font-size:16px;font-weight:700;color:${INK}">Calenday</td></tr></table></td></tr>`;
  const label = t => `<div style="font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;font-weight:700;color:${INK3};padding-bottom:4px">${esc(t)}</div>`;

  function finish({ subject, preheader, rows, footer, text }) {
    let html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap" rel="stylesheet"><title>${esc(subject)}</title>
<style>@media (max-width:620px){.wrap{width:100%!important}.pad{padding-left:24px!important;padding-right:24px!important}}</style></head>
<body style="margin:0;padding:0;background:#F3F5F2">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F3F5F2">${esc(preheader)}${'&#847;&zwnj;&nbsp;'.repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3F5F2;font-family:${FONT};letter-spacing:-.05em;color:${INK}">
<tr><td align="center" style="padding:36px 16px 40px">
<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;background:#FFFFFF;border:1px solid #E3E7E4;border-radius:16px">
${rows}
</table>
<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%">
<tr><td align="center" class="pad" style="padding:22px 40px 0;font-size:12.5px;line-height:1.6;color:${INK3}">${footer}</td></tr>
</table>
</td></tr></table>
</body></html>`;
    html = html.replace(/style="(?![^"]*letter-spacing)/g, `style="font-family:${FONT};letter-spacing:-.05em;`)
      .replace(/style="(?![^"]*font-family)/g, `style="font-family:${FONT};`);
    const attachments = [...used].map(([cid, p]) => ({ filename: path.basename(p), path: p, cid, contentDisposition: 'inline' }));
    return { subject, html, text, attachments };
  }
  return { img, logo, catBox, button, buttons, header, label, finish };
}
const footLink = (href, t) => `<a href="${href}" style="color:${INK2};text-decoration:underline">${esc(t)}</a>`;
/* uma faixa do email: padding "topo baixo", laterais fixas de 40px (24px no celular) */
const P = (pad, inner) => { const [t, b] = pad.split(' '); return `<tr><td class="pad" style="padding:${t} 40px ${b}">${inner}</td></tr>`; };

/* ==========================================================
   E1 · Resumo do dia
   ========================================================== */
function groupDigest(items, date) {
  const timed = [], due = [], loose = [];
  const hasDeadline = it => it.kind === 'task' && (!!it.time || (!!it.end_date && it.end_date > it.start_date));
  for (const it of items) {
    if (it._rolled && hasDeadline(it)) { due.push({ it, right: `venceu ${relDay(it.end_date, date)}`, color: RED, alert: true }); continue; }
    if (it._rolled) { loose.push({ it, sub: `Veio de ${relDay(it.end_date, date)}`, right: it.duration ? '~' + fmtDur(it.duration) : '' }); continue; }
    const isBlock = it.kind === 'event' || (it.time && it.end_time) || (it.time && (it.repeat || 'none') !== 'none');
    if (it.time && isBlock) timed.push({ it, right: it.time, strong: true, sub: [firstLine(it), it.end_time ? 'até ' + it.end_time : ''].filter(Boolean).join(' · ') });
    else if (it.kind === 'task' && it.time) due.push({ it, right: `até ${it.time}`, color: DUE });
    else if (hasDeadline(it)) due.push({ it, right: it.end_date === date ? 'vence hoje' : `até ${relDay(it.end_date, date)}`, color: it.end_date === date ? RED : DUE });
    else loose.push({ it, right: it.duration ? '~' + fmtDur(it.duration) : '' });
  }
  return [['Com horário', timed], ['Prazo', due], ['Quando der', loose]].filter(g => g[1].length);
}
function countsLine(groups) {
  const name = { 'Com horário': n => `${n} com horário`, Prazo: n => plural(n, 'prazo', 'prazos').replace(/^\d+ /, n + ' '), 'Quando der': n => `${n} quando der` };
  const parts = groups.map(([l, list]) => name[l](list.length));
  return parts.length > 1 ? parts.slice(0, -1).join(', ') + ' e ' + parts.at(-1) : (parts[0] || '');
}
function introLine(groups, period) {
  const timed = (groups.find(g => g[0] === 'Com horário') || [, []])[1];
  const due = (groups.find(g => g[0] === 'Prazo') || [, []])[1];
  const late = due.filter(d => d.alert).length;
  const lead = timed.length === 0 ? 'Nada com hora marcada.'
    : timed.length === 1 ? `Só ${timed[0].it.title.length <= 28 ? '“' + timed[0].it.title + '”' : 'um compromisso'} tem hora marcada.`
    : `${timed.length} coisas com hora marcada.`;
  const tail = late ? ` ${plural(late, 'prazo já passou', 'prazos já passaram')}.` : timed.length ? ' O resto cabe onde der.' : ' Tudo cabe onde der.';
  return period === 'afternoon' && !timed.length && !late ? 'O que ainda falta para fechar o dia.' : lead + tail;
}
/* period: 'morning' | 'afternoon'. user: { email, digest_morning_time, digest_split_time }. */
function digest({ user, items, date, period, cats, test = false }) {
  const m = mail();
  const groups = groupDigest(items, date);
  const n = items.length;
  const head = !n ? 'Tudo certo. Nada pendente hoje.'
    : period === 'morning' ? `Bom dia. Hoje tem ${plural(n, 'coisa', 'coisas')}.`
    : `Boa tarde. ${n === 1 ? 'Falta 1 coisa' : `Faltam ${n} coisas`} hoje.`;
  const subject = (test ? '[Teste] ' : '') + (!n ? 'Nada pendente hoje'
    : period === 'morning' ? `Bom dia · ${plural(n, 'coisa', 'coisas')} pra hoje`
    : `Boa tarde · ${n === 1 ? 'falta 1 coisa' : `faltam ${n} coisas`}`);
  const pre = countsLine(groups) || 'Nada com hora, nada com prazo.';
  const sec = groups.map(([label, list], gi) => P(`${gi ? 22 : 18}px 0`, `${m.label(label)}
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${list.map(({ it, right, color, strong, sub, alert }, i) => {
   const bd = i < list.length - 1 ? `border-bottom:1px solid ${LINE};` : (gi < groups.length - 1 ? `border-bottom:1px solid ${LINE};` : '');
   const s = sub ?? firstLine(it);
   return `<tr><td width="46" style="padding:11px 0;${bd}">${m.catBox(catOf(it, cats), 34, alert)}</td>
  <td style="padding:11px 0;${bd}font-size:15px;font-weight:600;color:${INK}">${esc(it.title)}${s ? `<div style="font-size:13px;font-weight:400;color:${INK2};margin-top:2px">${esc(s)}</div>` : ''}</td>
  <td align="right" style="padding:11px 0 11px 12px;${bd}font-size:${strong ? 15 : 14}px;font-weight:${strong ? 700 : color ? 600 : 400};color:${color || (strong ? INK : INK2)};white-space:nowrap">${esc(right || '')}</td></tr>`;
 }).join('')}</table>`)).join('');
  const morningT = user.digest_morning_time || '07:00', splitT = user.digest_split_time || '14:00';
  const footer = test
    ? `Este é um email de teste, enviado de Ajustes → Avisos.<br>O resumo de verdade chega às ${morningT} e às ${splitT}, só quando tem algo pendente.`
    : `Você recebe este resumo às ${morningT} e às ${splitT}, só quando tem algo pendente.<br>${footLink(appLink('ajustes=avisos'), 'Mudar horários')} · ${footLink(actionUrl({ u: user.id, a: 'digest-off' }, 60), 'Desligar resumo')}`;
  const rows = m.header()
    + P('28px 6px', `<div style="font-size:13px;color:${INK3};font-weight:500">${esc(longDate(date))}</div>
 <h1 style="margin:6px 0 0;font-size:28px;line-height:1.2;font-weight:700;color:${INK}">${esc(head)}</h1>
 <p style="margin:8px 0 0;font-size:15px;line-height:1.5;color:${INK2}">${esc(n ? introLine(groups, period) : 'Aproveite o dia. Se surgir algo, o Calenday guarda.')}</p>`)
    + sec
    + P('28px 36px', m.buttons(m.button(appLink(), 'Abrir o dia')));
  const text = `${head}\n${n ? introLine(groups, period) : ''}\n` + groups.map(([l, list]) => `\n${l.toUpperCase()}\n` + list.map(({ it, right }) => `• ${it.title}${right ? '  —  ' + right : ''}`).join('\n')).join('\n') + `\n\nAbrir o dia: ${appLink()}`;
  return m.finish({ subject, preheader: pre, rows, footer, text });
}

/* ==========================================================
   E2 · Lembrete (compromisso, prazo com hora, prazo em data)
   kind: 'event' | 'due' | 'due-date'
   ========================================================== */
function reminder({ user, item, date, cats, kind, minutes, remindBefore, lead }) {
  const m = mail();
  const cat = catOf(item, cats);
  const accent = kind === 'event' ? (cat || { c: '#3F6FD8', t: '#EAF0FB' }) : kind === 'due-date' && item.end_date === date ? { c: RED, t: RED_T } : { c: DUE, t: '#FCF0E8' };
  let pill, subject, pre, foot;
  if (kind === 'event') {
    pill = minutes > 0 ? `Começa em ${plural(minutes, 'minuto', 'minutos')}` : 'Começa agora';
    subject = minutes > 0 ? `${item.title} em ${minutes} min` : `${item.title} agora`;
    pre = `${relDay(date, R.ymd(new Date())) === 'hoje' ? 'hoje' : longDate(date)}, ${item.time}${firstLine(item) ? ' · ' + firstLine(item) : ''}`;
    foot = remindBefore ? `Compromissos com horário avisam ${plural(remindBefore, 'minuto', 'minutos')} antes.` : 'Compromissos com horário avisam na hora.';
  } else if (kind === 'due') {
    pill = minutes > 0 ? `Prazo às ${item.time} · falta${minutes >= 120 ? 'm' : ''} ${fmtDur(minutes)}` : `O prazo é agora, ${item.time}`;
    subject = minutes > 0 ? `${item.title} · prazo às ${item.time}` : `${item.title} · o prazo é agora`;
    pre = item.duration && minutes > 0 ? `Leva uns ${fmtDur(item.duration)}: começando agora dá tempo.` : (firstLine(item) || 'Ainda não está concluída.');
    foot = 'Prazos com hora avisam com tempo de fazer e de novo na hora.';
  } else {
    const today = item.end_date === date;
    pill = today ? 'Vence hoje' : 'Vence amanhã';
    subject = `${item.title} vence ${today ? 'hoje' : 'amanhã'}`;
    pre = today ? 'Último dia do prazo.' : 'Ainda dá tempo hoje.';
    foot = 'Prazos em data avisam na véspera e no dia.';
  }
  const when = kind === 'event'
    ? `${relDay(date, R.ymd(new Date())) === 'hoje' ? 'Hoje' : longDate(date)} · ${item.time}${item.end_time ? ' – ' + item.end_time : ''}`
    : kind === 'due' ? `Hoje até ${item.time}` : `Até ${relDay(item.end_date, date)}, ${dayMonth(item.end_date)}`;
  const note = firstLine(item);
  const detail = [['Quando', `<b style="font-weight:600">${esc(when)}</b>`], item.duration && kind !== 'event' ? ['Leva', `~${esc(fmtDur(item.duration))}`] : null, note ? ['Nota', `<span style="color:${INK2};line-height:1.5">${esc(note)}</span>`] : null].filter(Boolean);
  const rows = m.header()
    + P('30px 0', `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${accent.t};border-radius:999px;padding:6px 12px;font-size:13px;font-weight:600;color:${accent.c}">${esc(pill)}</td></tr></table>
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px"><tr>
  <td width="76" valign="top">${m.catBox(cat, 60)}</td>
  <td valign="middle"><h1 style="margin:0;font-size:26px;line-height:1.2;font-weight:700;color:${INK}">${esc(item.title)}</h1><div style="margin-top:5px;font-size:15px;color:${INK2}">${esc(cat ? cat.n : 'Sem categoria')}</div></td>
 </tr></table>`)
    + P('22px 0', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8F6;border-radius:12px">${detail.map(([k, v], i) =>
      `<tr><td style="padding:${i ? 6 : 14}px 18px ${i === detail.length - 1 ? 14 : 6}px;font-size:13px;color:${INK3};width:110px;vertical-align:top">${k}</td><td style="padding:${i ? 6 : 14}px 18px ${i === detail.length - 1 ? 14 : 6}px;font-size:15px;color:${INK}">${v}</td></tr>`).join('')}</table>`)
    + P('26px 36px', kind === 'event'
      ? m.buttons(m.button(appLink('item=' + item.id), 'Abrir no Calenday'))
      : m.buttons(m.button(actionUrl({ u: user.id, i: item.id, a: 'done', d: date }), 'Feito'), m.button(actionUrl({ u: user.id, i: item.id, a: 'move', to: 'tomorrow', d: date }), 'Estica pra amanhã', { ghost: true })));
  const text = `${subject}\n${when}${note ? '\n' + note : ''}\n\nAbrir: ${appLink('item=' + item.id)}`;
  return m.finish({ subject, preheader: pre, rows, footer: `${foot}<br>${footLink(appLink('ajustes=avisos'), 'Mudar em Ajustes → Avisos')}`, text });
}

/* ==========================================================
   E3 · Insistir até o check
   ========================================================== */
function nag({ user, item, date, cats, n, every }) {
  const m = mail();
  const cat = catOf(item, cats);
  const since = item.time ? `era pra ${item.time}` : 'pendente hoje';
  const subject = `Ainda pendente: ${item.title}`;
  const rows = m.header()
    + P('30px 0', `<div style="font-size:13px;font-weight:600;color:${INK3}">${ordinal(n)} aviso · repete a cada ${every} min até você marcar</div>
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px"><tr>
  <td width="76" valign="top">${m.catBox(cat, 60)}</td>
  <td valign="middle"><h1 style="margin:0;font-size:26px;line-height:1.2;font-weight:700;color:${INK}">${esc(item.title)}</h1><div style="margin-top:5px;font-size:15px;color:${INK2}">${esc((cat ? cat.n + ' · ' : '') + since)}</div></td>
 </tr></table>
 <p style="margin:20px 0 0;font-size:15px;line-height:1.55;color:${INK2}">Você pediu pra gente lembrar até marcar como feita. Se já fez, é só confirmar aqui embaixo.</p>`)
    + P('24px 0', m.buttons(m.button(actionUrl({ u: user.id, i: item.id, a: 'done', d: date }), 'Feito'), m.button(actionUrl({ u: user.id, i: item.id, a: 'move', to: 'tomorrow', d: date }), 'Estica pra amanhã', { ghost: true })))
    + P('18px 34px', `<a href="${actionUrl({ u: user.id, i: item.id, a: 'stop' })}" style="font-size:14px;color:${INK2};text-decoration:underline">Parar de insistir nesta tarefa</a>`);
  return m.finish({
    subject, preheader: `${ordinal(n)} aviso, repete a cada ${every} min`, rows,
    footer: `“Insistir até o check” só vale nas tarefas em que você ligou essa opção.<br>${footLink(appLink('ajustes=avisos'), 'Mudar em Ajustes → Avisos')}`,
    text: `${subject}\n${ordinal(n)} aviso · ${since}\n\nAbrir: ${appLink('item=' + item.id)}`,
  });
}

/* ==========================================================
   E4 · Prazo venceu
   ========================================================== */
function overdue({ user, item, date }) {
  const m = mail();
  const subject = `O prazo de “${item.title}” passou`;
  const was = `Prazo era ${relDay(item.end_date, date)}, ${dayMonth(item.end_date)}${item.time ? ' às ' + item.time : ''}`;
  /* blocos que quebram linha no celular (como os botões do Cape) */
  const chip = (href, label) => `<a href="${href}" style="display:inline-block;margin:0 8px 8px 0;border:1px solid #E4E8E5;border-radius:10px;padding:11px 18px;font-size:15px;line-height:20px;font-weight:600;color:${INK};text-decoration:none;white-space:nowrap">${esc(label)}</a>`;
  const mv = (to, label) => chip(actionUrl({ u: user.id, i: item.id, a: 'move', to, due: 1, d: date }), label);
  const rows = m.header()
    + P('30px 0', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
  <td width="76" valign="top">${m.catBox(null, 60, true)}</td>
  <td valign="middle"><h1 style="margin:0;font-size:26px;line-height:1.2;font-weight:700;color:${INK}">${esc(item.title)}</h1><div style="margin-top:5px;font-size:15px;color:${RED};font-weight:600">${esc(was)}</div></td>
 </tr></table>
 <p style="margin:20px 0 0;font-size:15px;line-height:1.55;color:${INK2}">Acontece. Escolha quando dá pra fazer, ou marque como feita se já resolveu.</p>`)
    + P('22px 0', `${m.label('Mudar para').replace('padding-bottom:4px', 'padding-bottom:10px')}
 <div style="font-size:0;line-height:0">${[mv('today', 'Hoje'), mv('tomorrow', 'Amanhã'), mv('weekend', 'Fim de semana'), chip(appLink('item=' + item.id), 'Escolher dia…')].join('')}</div>`)
    + P('18px 36px', m.buttons(m.button(actionUrl({ u: user.id, i: item.id, a: 'done', d: date }), 'Já fiz')));
  return m.finish({
    subject, preheader: 'escolha um dia novo em um toque', rows,
    footer: `Só tarefas com prazo avisam quando o prazo passa. Tarefas sem prazo nunca cobram.<br>${footLink(appLink('ajustes=avisos'), 'Mudar em Ajustes → Avisos')}`,
    text: `${subject}\n${was}\n\nAbrir: ${appLink('item=' + item.id)}`,
  });
}

/* ==========================================================
   E5 · Boas-vindas
   ========================================================== */
function welcome({ user }) {
  const m = mail();
  const step = (n, title, sub, extra = '', last = false) => `<tr><td width="48" valign="top" style="padding:14px 0;border-top:1px solid ${LINE};${last ? `border-bottom:1px solid ${LINE};` : ''}"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="30" height="30" align="center" style="background:${INK};border-radius:999px;color:#FFFFFF;font-size:14px;font-weight:700">${n}</td></tr></table></td>
  <td style="padding:14px 0;border-top:1px solid ${LINE};${last ? `border-bottom:1px solid ${LINE};` : ''}"><div style="font-size:16px;font-weight:600;color:${INK}">${title}</div><div style="margin-top:3px;font-size:14px;line-height:1.5;color:${INK2}">${sub}</div>${extra}</td></tr>`;
  const cats = catsFrom(null);
  const icons = `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:10px"><tr>${Object.values(cats).map(c => `<td width="36" height="36" align="center" style="background:${c.t};border-radius:9px">${m.img(`categorias/${c.icon}.png`, 26, 26)}</td>`).join('<td width="6"></td>')}</tr></table>`;
  const rows = `<tr><td align="center" style="padding:44px 40px 0">${m.logo(120, 96)}</td></tr>`
    + `<tr><td align="center" class="pad" style="padding:24px 56px 0"><h1 style="margin:0;font-size:30px;line-height:1.2;font-weight:700;color:${INK}">Que bom ter você aqui.</h1>
 <p style="margin:12px 0 0;font-size:16px;line-height:1.55;color:${INK2}">O Calenday organiza seu dia sem prender você em horários. Só o que tem hora fica fixo. O resto acompanha o seu ritmo.</p></td></tr>`
    + P('32px 0', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
  ${step(1, 'Crie sua primeira tarefa', 'Só o título já basta. Dia, prazo e categoria são opcionais.')}
  ${step(2, 'Dê uma cara pras suas categorias', 'Cada uma com cor e ícone próprios.', icons)}
  ${step(3, 'Ligue os avisos', 'No aparelho, no e-mail ou nos dois. Um resumo de manhã e outro à tarde.', '', true)}
 </table>`)
    + `<tr><td align="center" style="padding:30px 40px 42px">${m.buttons(m.button(appLink('nova=1'), 'Criar minha primeira tarefa', { big: true }))}</td></tr>`;
  return m.finish({
    subject: 'Bem-vindo ao Calenday', preheader: 'três passos pra começar sem pressa', rows,
    footer: `Você recebeu este e-mail porque criou uma conta no Calenday com ${esc(user.email)}.`,
    text: `Que bom ter você aqui.\n\n1. Crie sua primeira tarefa\n2. Dê uma cara pras suas categorias\n3. Ligue os avisos\n\n${appLink('nova=1')}`,
  });
}

/* ==========================================================
   E6 · Redefinir senha
   ========================================================== */
function resetPassword({ user, link, minutes = 30 }) {
  const m = mail();
  const rows = m.header()
    + P('30px 0', `<h1 style="margin:0;font-size:26px;line-height:1.2;font-weight:700;color:${INK}">Redefinir sua senha</h1>
 <p style="margin:12px 0 0;font-size:15px;line-height:1.55;color:${INK2}">Recebemos um pedido pra trocar a senha da conta <b style="color:${INK};font-weight:600">${esc(user.email || user.username)}</b>. O link abaixo vale por ${minutes} minutos.</p>`)
    + P('24px 0', m.buttons(m.button(link, 'Criar nova senha')))
    + P('22px 0', `<div style="font-size:13px;color:${INK3}">Se o botão não abrir, copie este link:</div>
 <div style="margin-top:4px;font-size:13px;color:${INK2};word-break:break-all">${esc(link)}</div>`)
    + P('24px 34px', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8F6;border-radius:12px"><tr><td style="padding:14px 18px;font-size:14px;line-height:1.5;color:${INK2}"><b style="color:${INK};font-weight:600">Não foi você?</b> Pode ignorar este e-mail. Sua senha continua a mesma.</td></tr></table>`);
  return m.finish({
    subject: 'Redefinir sua senha do Calenday', preheader: `o link vale por ${minutes} minutos`, rows,
    footer: 'Este é um e-mail de segurança. Ele chega mesmo com os avisos desligados.',
    text: `Redefinir sua senha do Calenday\n\nAbra o link (vale por ${minutes} minutos):\n${link}\n\nNão foi você? Pode ignorar este email.`,
  });
}

/* Página simples, no mesmo visual, para o resultado de um link de ação */
function actionPage({ title, body, cta = 'Abrir o Calenday', href = appLink(), auto = false, error = false }) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · Calenday</title><link rel="icon" href="/favicon.svg">
<style>@font-face{font-family:Geist;src:url(/fonts/geist-latin.woff2) format('woff2');font-weight:100 900}
body{margin:0;background:#F3F5F2;font-family:Geist,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:${INK};letter-spacing:-.05em;min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box}
.c{background:#fff;border:1px solid #E3E7E4;border-radius:16px;padding:32px 36px;max-width:440px;width:100%;box-sizing:border-box}
.b{display:flex;align-items:center;gap:9px;font-weight:700;font-size:16px}.b img{width:34px;height:auto}
h1{margin:26px 0 0;font-size:24px;line-height:1.25}p{margin:10px 0 0;font-size:15px;line-height:1.55;color:${INK2}}
.a{display:inline-block;margin-top:24px;background:${INK};color:#fff;border-radius:10px;padding:13px 24px;font-weight:600;font-size:15px;text-decoration:none;border:0;font:inherit;cursor:pointer}
.e{color:${RED}}</style></head><body><div class="c"><div class="b"><img src="/icons/logo-email.png" alt="">Calenday</div>
<h1${error ? ' class="e"' : ''}>${esc(title)}</h1><p>${body}</p>
${auto ? `<form method="post" id="f"><button class="a" type="submit">${esc(cta)}</button></form><script>document.getElementById('f').submit()</script>` : `<a class="a" href="${href}">${esc(cta)}</a>`}
</div></body></html>`;
}

module.exports = { digest, reminder, nag, overdue, welcome, resetPassword, actionPage, actionUrl, readAction, catsFrom, appLink, APP_URL };
