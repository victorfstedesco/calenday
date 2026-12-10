const express = require('express');
const db = require('../db/database');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/* Preferências do app (Ajustes). Guardadas como JSON em users.prefs;
   cada chave tem um valor padrão e uma validação. */
const PREFS = {
  remindBefore: { def: 10, ok: v => [0, 10, 30, 60].includes(v) },
  nagDefault:   { def: false, ok: v => typeof v === 'boolean' },
  rollover:     { def: 'tomorrow', ok: v => ['tomorrow', 'undated'].includes(v) },
  showOrigin:   { def: true, ok: v => typeof v === 'boolean' },
  defaultDay:   { def: 'today', ok: v => ['today', 'none'].includes(v) },
  weekStart:    { def: 1, ok: v => [0, 1].includes(v) },
  showWeekend:  { def: true, ok: v => typeof v === 'boolean' },
  tlStart:      { def: '07:00', ok: v => TIME_RE.test(v) },
  tlEnd:        { def: '23:00', ok: v => TIME_RE.test(v) },
  notifyMode:   { def: null, ok: v => v === null || ['all', 'push', 'email', 'none'].includes(v) },
  cats:         { def: null, ok: v => v === null || (Array.isArray(v) && v.length <= 20 && v.every(c =>
    c && /^[a-z0-9_]{1,24}$/.test(c.key) && typeof c.n === 'string' && c.n.trim() && c.n.length <= 30 &&
    /^#[0-9A-Fa-f]{6}$/.test(c.c) && /^[a-z0-9_-]{1,24}$/.test(c.icon || ''))) },
};

function readPrefs(raw) {
  let p = {};
  try { p = JSON.parse(raw || '{}') || {}; } catch {}
  const out = {};
  for (const [k, d] of Object.entries(PREFS)) out[k] = k in p && d.ok(p[k]) ? p[k] : d.def;
  return out;
}

function payload(userId) {
  const u = db.prepare('SELECT digest_morning_time, digest_split_time, digest_enabled, prefs FROM users WHERE id = ?').get(userId);
  return {
    digestMorningTime: u.digest_morning_time || '07:00',
    digestSplitTime: u.digest_split_time || '14:00',
    digestEnabled: !!u.digest_enabled,
    emailReady: require('../services/notifier').emailReady(),
    ...readPrefs(u.prefs),
  };
}

router.get('/', (req, res) => res.json(payload(req.userId)));

router.put('/', (req, res) => {
  const b = req.body || {};
  const { digestMorningTime, digestSplitTime, digestEnabled } = b;
  if (digestMorningTime !== undefined && !TIME_RE.test(digestMorningTime)) {
    return res.status(400).json({ error: 'Horário da manhã inválido' });
  }
  if (digestSplitTime !== undefined && !TIME_RE.test(digestSplitTime)) {
    return res.status(400).json({ error: 'Horário da tarde inválido' });
  }

  const cur = db.prepare('SELECT digest_morning_time, digest_split_time, digest_enabled, prefs FROM users WHERE id = ?')
    .get(req.userId);
  const morning = digestMorningTime !== undefined ? digestMorningTime : cur.digest_morning_time;
  const split = digestSplitTime !== undefined ? digestSplitTime : cur.digest_split_time;
  const enabled = digestEnabled !== undefined ? (digestEnabled ? 1 : 0) : cur.digest_enabled;

  const prefs = readPrefs(cur.prefs);
  for (const [k, d] of Object.entries(PREFS)) {
    if (b[k] === undefined) continue;
    if (!d.ok(b[k])) return res.status(400).json({ error: 'Valor inválido' });
    prefs[k] = b[k];
  }

  db.prepare('UPDATE users SET digest_morning_time = ?, digest_split_time = ?, digest_enabled = ?, prefs = ? WHERE id = ?')
    .run(morning, split, enabled, JSON.stringify(prefs), req.userId);

  // categoria apagada: as tarefas dela ficam sem categoria
  if (Array.isArray(b.cats) && Array.isArray(b.removedCats)) {
    const del = db.prepare('UPDATE items SET category = NULL WHERE user_id = ? AND category = ?');
    for (const k of b.removedCats) if (typeof k === 'string') del.run(req.userId, k);
  }

  res.json({ ok: true, ...payload(req.userId) });
});

// manda o resumo agora para o email do usuário (botão "Enviar teste")
router.post('/test-email', async (req, res) => {
  try {
    const to = await require('../services/notifier').sendTestDigest(req.userId);
    res.json({ ok: true, to });
  } catch (err) {
    console.error('[email teste]', err.message);
    res.status(err.code ? 400 : 502).json({ error: err.code ? err.message : 'Não deu para enviar: ' + err.message });
  }
});

/* Prévia dos emails no navegador (Ajustes → Avisos e QA visual).
   kind: digest | afternoon | reminder | due | nag | overdue | welcome | reset */
router.get('/email-preview/:kind', (req, res) => {
  const E = require('../services/emails');
  const R = require('../public/recurrence');
  const N = require('../services/notifier');
  const u = db.prepare('SELECT id, username, email, digest_morning_time, digest_split_time, prefs FROM users WHERE id = ?').get(req.userId);
  u.email = u.email || 'voce@email.com';
  const p = readPrefs(u.prefs);
  const cats = E.catsFrom(p.cats);
  const date = R.ymd(new Date());
  const ago = n => R.ymd(R.addDays(new Date(), -n));
  const sample = {
    event: { id: 0, kind: 'event', title: 'Reunião com cliente', category: 'trabalho', start_date: date, end_date: date, time: '11:45', end_time: '12:30', description: 'Levar a proposta revisada e os números de novembro.' },
    due: { id: 0, kind: 'task', title: 'Pagar boleto', category: 'casa', start_date: date, end_date: date, time: '14:00', duration: 15, description: 'Condomínio de dezembro' },
    nag: { id: 0, kind: 'task', title: 'Tomar remédio', category: 'saude', start_date: date, end_date: date, time: '08:00', nag: 1 },
    over: { id: 0, kind: 'task', title: 'Renovar CNH', category: 'trabalho', start_date: ago(4), end_date: ago(1) },
  };
  const k = req.params.kind;
  let tpl;
  if (k === 'digest' || k === 'afternoon') {
    const period = k === 'digest' ? 'morning' : 'afternoon';
    tpl = E.digest({ user: u, items: N.digestBucket(u, period, date, u.digest_split_time || '14:00'), date, period, cats });
  } else if (k === 'reminder') tpl = E.reminder({ user: u, item: sample.event, date, cats, kind: 'event', minutes: p.remindBefore, remindBefore: p.remindBefore });
  else if (k === 'due') tpl = E.reminder({ user: u, item: sample.due, date, cats, kind: 'due', minutes: 60 });
  else if (k === 'nag') tpl = E.nag({ user: u, item: sample.nag, date, cats, n: 3, every: Number(process.env.NAG_EVERY_MIN || 30) });
  else if (k === 'overdue') tpl = E.overdue({ user: u, item: sample.over, date });
  else if (k === 'welcome') tpl = E.welcome({ user: u });
  else if (k === 'reset') tpl = E.resetPassword({ user: u, link: E.APP_URL + '/senha/exemplo', minutes: 30 });
  else return res.status(404).json({ error: 'Modelo desconhecido' });
  // no navegador as imagens vêm do próprio app em vez de anexo
  const html = tpl.html.replace(/src="cid:([^"]+)"/g, (m, cid) => {
    const a = tpl.attachments.find(x => x.cid === cid);
    return `src="/icons/${a.path.split('/icons/')[1]}"`;
  });
  res.set('X-Email-Subject', encodeURIComponent(tpl.subject)).type('html').send(html);
});

module.exports = router;
module.exports.readPrefs = readPrefs;
