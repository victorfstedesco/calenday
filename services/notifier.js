const cron = require('node-cron');
const webpush = require('web-push');
const nodemailer = require('nodemailer');
const db = require('../db/database');
const R = require('../public/recurrence');
const E = require('./emails');
const { readPrefs } = require('../routes/settings');

// Horário em que itens sem hora marcada são avisados
const ALL_DAY_HOUR = process.env.ALL_DAY_NOTIFY_TIME || '08:00';
// de quanto em quanto tempo o aviso insistente volta, em minutos
const NAG_EVERY_MIN = Number(process.env.NAG_EVERY_MIN || 30);

let mailer = null;
if (process.env.SMTP_HOST) {
  mailer = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}
const emailReady = () => !!mailer;

const pad = n => String(n).padStart(2, '0');
const dateOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const timeOf = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const firstLine = it => (it.description || '').split('\n')[0].slice(0, 80);
const at = (date, hm) => { const [y, mo, d] = date.split('-').map(Number); const [h, m] = hm.split(':').map(Number); return new Date(y, mo - 1, d, h, m).getTime(); };
const isoMs = s => !s ? 0 : Date.parse(/T/.test(s) ? s : s.replace(' ', 'T') + 'Z') || 0;
const fmtLead = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? pad(m % 60) : ''}`;
const addDay = (date, n) => { const d = R.parse(date); d.setDate(d.getDate() + n); return R.ymd(d); };
const hasDeadline = it => it.kind === 'task' && (!!it.time || (!!it.end_date && it.end_date > it.start_date));

/* ---------- envio ---------- */
async function sendPush(userId, payload) {
  const subs = db.prepare('SELECT * FROM push_subscriptions WHERE user_id = ?').all(userId);
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: JSON.parse(s.keys_json) }, JSON.stringify(payload));
    } catch (err) {
      // 404/410 = inscrição morta (app removido, navegador limpo)
      if (err.statusCode === 404 || err.statusCode === 410) db.prepare('DELETE FROM push_subscriptions WHERE id = ?').run(s.id);
      else console.error('[push]', err.statusCode || '', err.message);
    }
  }
}
/* manda um email montado por services/emails.js; erro sobe para quem chamou */
async function sendMail(to, tpl) {
  if (!mailer) throw Object.assign(new Error('O servidor ainda não tem email configurado (SMTP).'), { code: 'NO_SMTP' });
  await mailer.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to, subject: tpl.subject, text: tpl.text, html: tpl.html, attachments: tpl.attachments,
  });
}

/* Onde os avisos chegam (Ajustes → Avisos). Resumo desligado conta como "sem email". */
function whereOf(user) {
  const m = readPrefs(user.prefs).notifyMode || 'all';
  if (user.digest_enabled) return m;
  return m === 'all' ? 'push' : m === 'email' ? 'none' : m;
}

/* ==========================================================
   E1 · RESUMO DO DIA (manhã e tarde)
   ========================================================== */
const STALE_MIN = 20;
const FRESH_MIN = 120;
const MAX_LEAD = 240;

/* period 'morning': o que tem hora antes do corte + sem hora + atrasados.
   'afternoon': o que tem hora a partir do corte. */
function digestBucket(user, period, date, splitTime) {
  const done = new Set(db.prepare('SELECT item_id || \'|\' || date AS k FROM completions WHERE user_id = ?').all(user.id).map(r => r.k));
  const anyDone = new Set(db.prepare('SELECT DISTINCT item_id FROM completions WHERE user_id = ?').all(user.id).map(r => r.item_id));
  const isDone = it => (it.repeat || 'none') === 'none' ? anyDone.has(it.id) : done.has(it.id + '|' + date);
  const candidates = db.prepare(
    "SELECT * FROM items WHERE user_id = ? AND start_date != '' AND start_date <= ? ORDER BY priority DESC, (time IS NULL) DESC, time"
  ).all(user.id, date);
  const today = [];
  for (const it of candidates) {
    if (R.occursOn(it, date)) { if (!isDone(it)) today.push(it); continue; }
    // tarefa sem repetição que passou do fim sem ser feita: entra como atrasada
    if (it.kind === 'task' && (it.repeat || 'none') === 'none' && it.end_date < date && !isDone(it)) today.push({ ...it, _rolled: true });
  }
  return today.filter(it => {
    if (!it.time || it._rolled) return period === 'morning';
    return period === 'morning' ? it.time < splitTime : it.time >= splitTime;
  });
}
async function sendUserDigest(user, period, date, splitTime, test = false) {
  const bucket = digestBucket(user, period, date, splitTime);
  if (!bucket.length && !test) return false;
  // tudo no resumo foi criado/remarcado nas últimas 2h? você acabou de planejar: não manda
  const fresh = it => Date.now() - (isoMs(it.sched_at) || isoMs(it.created_at)) < FRESH_MIN * 60000;
  if (!test && bucket.every(fresh)) return false;
  const tpl = E.digest({ user, items: bucket, date, period, cats: E.catsFrom(readPrefs(user.prefs).cats), test });
  if (test) { await sendMail(user.email, tpl); return true; }   // no teste o erro sobe para a tela
  try { await sendMail(user.email, tpl); return true; }
  catch (err) { console.error('[digest]', err.message); return false; }
}

/* Botão "Enviar teste" em Ajustes → Avisos: o resumo da manhã agora, mesmo vazio. */
async function sendTestDigest(userId) {
  if (!mailer) throw Object.assign(new Error('O servidor ainda não tem email configurado (SMTP).'), { code: 'NO_SMTP' });
  const u = db.prepare('SELECT id, email, digest_morning_time, digest_split_time, prefs FROM users WHERE id = ?').get(userId);
  if (!u || !u.email) throw Object.assign(new Error('Coloque um email para receber os avisos.'), { code: 'NO_EMAIL' });
  await sendUserDigest(u, 'morning', dateOf(new Date()), u.digest_split_time || '14:00', true);
  return u.email;
}

/* Roda a cada minuto: cada usuário tem seu horário de manhã/tarde.
   "Última data enviada" evita mandar duas vezes no mesmo dia. */
async function digestTick(nowDate = new Date()) {
  if (!mailer) return;
  const date = dateOf(nowDate), time = timeOf(nowDate);
  const users = db.prepare(`
    SELECT id, email, digest_morning_time, digest_split_time, digest_enabled,
           digest_morning_sent_date, digest_afternoon_sent_date, prefs
    FROM users WHERE email IS NOT NULL AND email != ''
  `).all();
  for (const u of users) {
    const where = whereOf(u);
    if (where !== 'all' && where !== 'email') continue;
    const morningTime = u.digest_morning_time || '07:00';
    const splitTime = u.digest_split_time || '14:00';
    if (time === morningTime && u.digest_morning_sent_date !== date) {
      db.prepare('UPDATE users SET digest_morning_sent_date = ? WHERE id = ?').run(date, u.id);
      await sendUserDigest(u, 'morning', date, splitTime);
    }
    if (time === splitTime && u.digest_afternoon_sent_date !== date) {
      db.prepare('UPDATE users SET digest_afternoon_sent_date = ? WHERE id = ?').run(date, u.id);
      await sendUserDigest(u, 'afternoon', date, splitTime);
    }
  }
}

/* Dispara o resumo na hora (teste manual): ignora horário e trava do dia. */
async function runDigestNow(period) {
  if (!mailer) return 0;
  const date = dateOf(new Date());
  const users = db.prepare('SELECT id, email, digest_morning_time, digest_split_time, prefs FROM users WHERE email IS NOT NULL AND email != \'\'').all();
  let sent = 0;
  for (const u of users) if (await sendUserDigest(u, period, date, u.digest_split_time || '14:00')) sent++;
  return sent;
}

/* ==========================================================
   AVISOS DE CADA TAREFA — regra de negócio
   Um aviso existe para te dizer algo que você ainda não sabe, na hora em
   que dá para agir. Por isso:
   1. Cada tarefa tem "momentos" no dia (ex.: 10 min antes da reunião).
      O aviso sai quando o relógio passa por um momento.
   2. Só vale momento que acontece DEPOIS de você criar ou mexer no
      horário da tarefa (items.sched_at). Criou às 9h55 uma reunião das
      10h com aviso 10 min antes? Você já sabe: nada é enviado.
   3. Momento perdido (servidor fora do ar) só é enviado até 20 min depois.
   4. Tipos (e o email de cada um, Cape · E-mails):
      · compromisso: "Avisar antes" (Ajustes) antes de começar ........ E2
      · prazo com hora: com tempo de fazer (1h, ou duração + 15 min, até
        4h) e de novo na hora, se não estiver feita .................... E2
      · prazo em data: "vence amanhã" e "vence hoje", de manhã ......... E2
      · prazo que passou: na manhã seguinte, uma vez, com "mudar para" . E4
      · sem horário e sem prazo: nunca avisa (fica no resumo, E1).
   5. Insistir: repete a cada NAG_EVERY_MIN, só depois do primeiro momento
      da tarefa, nunca antes de 30 min da criação e só dentro do horário em
      que você está acordado (Tarefas e dias → início/fim do dia) ....... E3
   6. Canal: notificação no aparelho para "No aparelho" e "No aparelho e
      por email". Por email para "Só por email", ou para "No aparelho e por
      email" quando nenhum aparelho tem notificação ativada. Nunca os dois:
      o mesmo aviso não chega em dobro.
   7. Feita, não avisa. "Para amanhã" muda o dia e zera o relógio.
   ========================================================== */
const morningOf = p => p.tlStart > ALL_DAY_HOUR ? p.tlStart : ALL_DAY_HOUR;

/* Os momentos de hoje para um item. Cada um: { at, title, body, actions, mail } */
function momentsFor(item, date, p) {
  const rep = item.repeat || 'none';
  const desc = firstLine(item);
  const out = [];
  const morning = morningOf(p);
  const isBlock = item.kind === 'event' || (item.time && item.end_time) || (item.time && rep !== 'none');
  if (item.time && isBlock) {
    const before = p.remindBefore || 0;
    out.push({
      at: at(date, item.time) - before * 60000,
      title: before ? `${item.title} em ${before} min` : `${item.title} agora`,
      body: [item.time + (item.end_time ? ' – ' + item.end_time : ''), desc].filter(Boolean).join(' · '),
      actions: item.kind === 'task',
      mail: { tpl: 'reminder', kind: 'event', minutes: before },
    });
  } else if (item.kind === 'task' && item.time) {
    const lead = Math.min(MAX_LEAD, Math.max(60, item.duration ? item.duration + 15 : 60));
    out.push({
      at: at(date, item.time) - lead * 60000,
      title: `${item.title} · prazo às ${item.time}`,
      body: [item.duration ? `Leva uns ${fmtLead(item.duration)}: começando agora dá tempo.` : `Falta${lead === 60 ? '' : 'm'} ${fmtLead(lead)}.`, desc].filter(Boolean).join(' '),
      actions: true,
      mail: { tpl: 'reminder', kind: 'due', minutes: lead },
    });
    out.push({ at: at(date, item.time), title: `${item.title} · o prazo é agora`, body: 'Ainda não está concluída.', actions: true, mail: { tpl: 'reminder', kind: 'due', minutes: 0 } });
  } else if (item.kind === 'task' && rep === 'none' && item.end_date > item.start_date) {
    if (addDay(item.end_date, -1) === date) out.push({ at: at(date, morning), title: `${item.title} vence amanhã`, body: desc || 'Ainda dá tempo hoje.', actions: true, mail: { tpl: 'reminder', kind: 'due-date' } });
    if (item.end_date === date) out.push({ at: at(date, morning), title: `${item.title} vence hoje`, body: desc || 'Último dia do prazo.', actions: true, mail: { tpl: 'reminder', kind: 'due-date' } });
  }
  return out;
}
/* Prazo que passou ontem (tarefa sem repetição, com prazo, não feita):
   um aviso na manhã seguinte para escolher um dia novo. */
function overdueMoment(item, date, p) {
  if (item.kind !== 'task' || (item.repeat || 'none') !== 'none' || !hasDeadline(item)) return null;
  if (item.end_date !== addDay(date, -1)) return null;
  return { at: at(date, morningOf(p)), title: `O prazo de “${item.title}” passou`, body: 'Escolha um dia novo ou marque como feita.', actions: true, mail: { tpl: 'overdue' } };
}

/* Quando o "insistir" começa: depois do primeiro momento do dia (ou da manhã). */
function nagStart(item, date, p, moments) {
  return moments.length ? Math.min(...moments.map(m => m.at)) : at(date, morningOf(p));
}

/* hooks (para teste): { push(uid, payload), mail(to, tpl), subs(uid) } */
async function tick(nowDate = new Date(), hooks = {}) {
  const push = hooks.push || sendPush;
  const mail = hooks.mail || sendMail;
  const subsOf = hooks.subs || (uid => db.prepare('SELECT COUNT(*) AS n FROM push_subscriptions WHERE user_id = ?').get(uid).n);
  const canMail = hooks.mail ? true : !!mailer;
  const date = dateOf(nowDate), time = timeOf(nowDate);
  const nowMs = nowDate.getTime();

  const candidates = db.prepare(`SELECT * FROM items WHERE start_date != '' AND start_date <= ? ORDER BY priority DESC, time`).all(date);
  const doneRows = db.prepare('SELECT item_id, date, count FROM completions').all();
  const doneOn = new Map(), doneAny = new Set();
  for (const r of doneRows) { doneOn.set(r.item_id + '|' + r.date, r.count || 1); doneAny.add(r.item_id); }
  const users = new Map();
  const userOf = uid => {
    if (!users.has(uid)) {
      const u = db.prepare('SELECT id, email, prefs, digest_enabled FROM users WHERE id = ?').get(uid) || { id: uid };
      u.p = readPrefs(u.prefs); u.where = whereOf(u); u.subs = subsOf(uid); u.cats = E.catsFrom(u.p.cats);
      users.set(uid, u);
    }
    return users.get(uid);
  };

  let sent = 0;
  for (const item of candidates) {
    const rep = item.repeat || 'none';
    const occurs = R.occursOn(item, date);
    const over = !occurs && rep === 'none' && !doneAny.has(item.id) && item.end_date < date;
    if (!occurs && !over) continue;
    if (occurs) {
      const cnt = doneOn.get(item.id + '|' + date) || 0;
      if (rep === 'none' ? doneAny.has(item.id) : cnt >= (rep === 'daily' && item.target ? item.target : 1)) continue;
      if (rep === 'xweek') continue; // N× por semana não tem hora para cobrar
    }

    const u = userOf(item.user_id);
    const p = u.p;
    const byPush = (u.where === 'all' || u.where === 'push') && u.subs > 0;
    const byMail = canMail && !!u.email && (u.where === 'email' || (u.where === 'all' && !u.subs));
    if (!byPush && !byMail) continue;

    const sched = isoMs(item.sched_at) || isoMs(item.created_at);
    const anchor = Math.max(sched, isoMs(item.last_notified));
    const ms = over ? [overdueMoment(item, date, p)].filter(Boolean) : momentsFor(item, date, p);

    // o momento mais recente que já passou, depois da criação/edição e ainda fresco
    let payload = ms.filter(m => m.at <= nowMs && m.at > anchor && nowMs - m.at <= STALE_MIN * 60000).sort((a, b) => b.at - a.at)[0] || null;

    let nagN = 0;
    if (!payload && occurs && item.nag && time >= p.tlStart && time < p.tlEnd) {
      const first = Math.max(nagStart(item, date, p, ms), sched + NAG_EVERY_MIN * 60000);
      const next = Math.max(first, isoMs(item.last_notified) + NAG_EVERY_MIN * 60000);
      if (nowMs >= next) {
        const [d, n] = String(item.nag_seq || '').split(':');
        nagN = d === date ? Number(n || 0) + 1 : 1;
        payload = { title: `Ainda pendente: ${item.title}`, body: firstLine(item) || `Repete a cada ${NAG_EVERY_MIN} min até você concluir.`, actions: true, nag: true, mail: { tpl: 'nag' } };
      }
    }
    if (!payload) continue;

    try {
      if (byPush) {
        await push(item.user_id, {
          title: payload.title,
          body: payload.body,
          tag: 'item-' + item.id,                 // substitui o aviso anterior, não empilha
          renotify: !!item.nag,
          requireInteraction: !!payload.nag,       // insistência fica na tela até você tocar
          itemId: item.id,
          date,
          actions: payload.actions ? (payload.nag ? ['done', 'stop'] : ['done', 'tomorrow']) : [],
          url: '/',
        });
      } else {
        const m = payload.mail;
        const ctx = { user: u, item, date, cats: u.cats };
        const tpl = m.tpl === 'nag' ? E.nag({ ...ctx, n: nagN, every: NAG_EVERY_MIN })
          : m.tpl === 'overdue' ? E.overdue(ctx)
          : E.reminder({ ...ctx, kind: m.kind, minutes: m.minutes, remindBefore: p.remindBefore || 0 });
        await mail(u.email, tpl);
      }
    } catch (err) { console.error('[aviso]', err.message); continue; }

    db.prepare('UPDATE items SET last_notified = ?, notified = 1, nag_seq = COALESCE(?, nag_seq) WHERE id = ?')
      .run(new Date(nowMs).toISOString(), nagN ? `${date}:${nagN}` : null, item.id);
    sent++;
  }
  return sent;
}

/* ==========================================================
   E5 · Boas-vindas e E6 · Redefinir senha
   ========================================================== */
let welcomeBusy = false;
async function sendWelcome(userId) {
  if (!mailer) return false;
  const u = db.prepare('SELECT id, username, email, welcome_sent_at FROM users WHERE id = ?').get(userId);
  if (!u || !u.email || u.welcome_sent_at) return false;
  try {
    await sendMail(u.email, E.welcome({ user: u }));
    db.prepare('UPDATE users SET welcome_sent_at = ? WHERE id = ?').run(new Date().toISOString(), u.id);
    return true;
  } catch (err) {
    console.error('[boas-vindas]', u.id, err.message.split('\n')[0]);
    // problema do servidor de email (login, conexão): a fila espera a próxima rodada
    if (['EAUTH', 'ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS'].includes(err.code)) throw err;
    return false;
  }
}
/* Fila: quem tem email e ainda não recebeu (envio falhou, ou colocou o
   email depois). Roda a cada 15 min; se o servidor de email recusar o
   login, para e tenta na próxima rodada. */
async function welcomeTick() {
  if (!mailer || welcomeBusy) return 0;
  welcomeBusy = true;
  let sent = 0;
  try {
    const pend = db.prepare("SELECT id FROM users WHERE email IS NOT NULL AND email != '' AND welcome_sent_at IS NULL ORDER BY id").all();
    for (const { id } of pend) if (await sendWelcome(id)) sent++;
  } catch { /* servidor de email recusou: tenta de novo na próxima rodada */ }
  finally { welcomeBusy = false; }
  return sent;
}
async function sendReset(user, link, minutes) {
  await sendMail(user.email, E.resetPassword({ user, link, minutes }));
}

function start() {
  cron.schedule('* * * * *', () => {
    tick().catch(err => console.error('[notifier]', err));
    digestTick().catch(err => console.error('[digest]', err));
    if (new Date().getMinutes() % 15 === 0) welcomeTick().catch(err => console.error('[boas-vindas]', err));
  });
  setTimeout(() => welcomeTick().catch(() => {}), 20000);   // logo depois de subir
  console.log('Notificador ativo. Insistencia a cada ' + NAG_EVERY_MIN + ' min. Resumo diario configuravel por usuario em Configuracoes.');
}

module.exports = { start, tick, digestTick, sendPush, sendMail, runDigestNow, sendTestDigest, sendWelcome, welcomeTick, sendReset, emailReady, momentsFor, digestBucket };
