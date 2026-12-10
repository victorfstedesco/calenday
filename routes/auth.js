const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/database');
const { signToken } = require('../middleware/auth');

const router = express.Router();

router.post('/register', (req, res) => {
  const { username, password, email } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Usuário e senha são obrigatórios' });
  }
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) return res.status(409).json({ error: 'Usuário já existe' });

  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare('INSERT INTO users (username, password_hash, email) VALUES (?, ?, ?)')
    .run(username, hash, email || null);

  const token = signToken(info.lastInsertRowid);
  res.cookie('token', token, { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 180 * 24 * 60 * 60 * 1000 });
  res.json({ ok: true, userId: info.lastInsertRowid });
  // E5 · boas-vindas (só se tiver email; não segura a resposta)
  require('../services/notifier').sendWelcome(info.lastInsertRowid).catch(() => {});   // falhou: a fila tenta de novo
});

/* ---- Esqueci a senha (E6) ----
   Responde sempre igual, exista ou não a conta: não dá para descobrir
   quem usa o Calenday pelo formulário. */
const crypto = require('crypto');
const RESET_MIN = 30;
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
router.post('/forgot', async (req, res) => {
  const login = String((req.body || {}).login || '').trim();
  const generic = { ok: true, message: 'Se a conta tiver um email, o link chega em alguns minutos. Ele vale por 30 minutos.' };
  if (!login) return res.status(400).json({ error: 'Digite seu usuário ou email.' });
  const user = db.prepare('SELECT id, username, email FROM users WHERE username = ? OR lower(email) = lower(?)').get(login, login);
  if (!user || !user.email) return res.json(generic);
  // um pedido por minuto por conta
  const last = db.prepare('SELECT created_at FROM password_resets WHERE user_id = ? ORDER BY created_at DESC LIMIT 1').get(user.id);
  if (last && Date.now() - last.created_at < 60000) return res.json(generic);
  const token = crypto.randomBytes(24).toString('base64url');
  const nowMs = Date.now();
  db.prepare('INSERT INTO password_resets (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .run(user.id, sha(token), nowMs + RESET_MIN * 60000, nowMs);
  const { APP_URL } = require('../services/emails');
  try {
    await require('../services/notifier').sendReset(user, `${APP_URL}/senha/${token}`, RESET_MIN);
  } catch (err) {
    console.error('[senha]', err.message);
    if (err.code === 'NO_SMTP') return res.status(503).json({ error: 'O envio de email ainda não está configurado. Peça para quem cuida do Calenday redefinir sua senha.' });
  }
  res.json(generic);
});

const findReset = token => {
  const r = token && db.prepare('SELECT * FROM password_resets WHERE token_hash = ?').get(sha(String(token)));
  return r && !r.used_at && r.expires_at > Date.now() ? r : null;
};
router.get('/reset/:token', (req, res) => {
  const r = findReset(req.params.token);
  if (!r) return res.status(400).json({ error: 'Este link expirou ou já foi usado. Peça um novo em “Esqueci”.' });
  const u = db.prepare('SELECT username FROM users WHERE id = ?').get(r.user_id);
  res.json({ ok: true, username: u.username });
});
router.post('/reset', (req, res) => {
  const { token, password } = req.body || {};
  const r = findReset(token);
  if (!r) return res.status(400).json({ error: 'Este link expirou ou já foi usado. Peça um novo em “Esqueci”.' });
  if (!password || String(password).length < 6) return res.status(400).json({ error: 'A senha precisa de 6 caracteres ou mais.' });
  db.transaction(() => {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(String(password), 10), r.user_id);
    // usa este e invalida qualquer outro pedido aberto
    db.prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(Date.now(), r.user_id);
  })();
  res.cookie('token', signToken(r.user_id), { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 180 * 24 * 60 * 60 * 1000 });
  res.json({ ok: true });
});

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Usuário ou senha inválidos' });
  }
  const token = signToken(user.id);
  res.cookie('token', token, { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 180 * 24 * 60 * 60 * 1000 });
  res.json({ ok: true, userId: user.id });
});

router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  const jwt = require('jsonwebtoken');
  const { SECRET } = require('../middleware/auth');
  try {
    const payload = jwt.verify(req.cookies.token, SECRET);
    const user = db.prepare('SELECT id, username, email, created_at FROM users WHERE id = ?').get(payload.userId);
    res.json({ user });
  } catch {
    res.json({ user: null });
  }
});

/* ---- conta (Ajustes → Conta) ---- */
const { requireAuth } = require('../middleware/auth');

router.put('/account', requireAuth, (req, res) => {
  const cur = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
  const username = typeof req.body.username === 'string' ? req.body.username.trim() : cur.username;
  const email = typeof req.body.email === 'string' ? req.body.email.trim() : cur.email;
  if (!username) return res.status(400).json({ error: 'Usuário não pode ficar vazio' });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Email inválido' });
  if (username !== cur.username && db.prepare('SELECT id FROM users WHERE username = ? AND id != ?').get(username, req.userId)) {
    return res.status(409).json({ error: 'Esse usuário já existe' });
  }
  db.prepare('UPDATE users SET username = ?, email = ? WHERE id = ?').run(username, email || null, req.userId);
  res.json({ user: db.prepare('SELECT id, username, email, created_at FROM users WHERE id = ?').get(req.userId) });
});

router.put('/password', requireAuth, (req, res) => {
  const { current, next } = req.body || {};
  const cur = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.userId);
  if (!current || !bcrypt.compareSync(current, cur.password_hash)) return res.status(400).json({ error: 'Senha atual incorreta' });
  if (!next || String(next).length < 6) return res.status(400).json({ error: 'A nova senha precisa de 6 caracteres ou mais' });
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(String(next), 10), req.userId);
  res.json({ ok: true });
});

router.delete('/account', requireAuth, (req, res) => {
  const { password } = req.body || {};
  const cur = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.userId);
  if (!password || !bcrypt.compareSync(password, cur.password_hash)) return res.status(400).json({ error: 'Senha incorreta' });
  const fs = require('fs'), path = require('path');
  for (const a of db.prepare('SELECT path FROM attachments WHERE user_id = ?').all(req.userId)) {
    fs.unlink(path.join(__dirname, '..', a.path), () => {});
  }
  const id = req.userId;
  db.transaction(() => {
    db.prepare('DELETE FROM attachments WHERE user_id = ?').run(id);
    db.prepare('DELETE FROM completions WHERE user_id = ?').run(id);
    db.prepare('DELETE FROM items WHERE user_id = ?').run(id);
    db.prepare('DELETE FROM push_subscriptions WHERE user_id = ?').run(id);
    db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(id);
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
  })();
  res.clearCookie('token');
  res.json({ ok: true });
});

module.exports = router;
