require('dotenv').config();
const express = require('express');
const cookieParser = require('cookie-parser');
const webpush = require('web-push');
const path = require('path');

const authRoutes = require('./routes/auth');
const itemRoutes = require('./routes/items');
const pushRoutes = require('./routes/push');
const settingsRoutes = require('./routes/settings');
const notifier = require('./services/notifier');

const app = express();

// Versão e build mostradas no app (Mais / Ajustes). A versão vem do package.json; o build é o commit no ar.
const BUILD = (() => {
  const v = require('./package.json').version;
  let commit = '', date = '';
  try {
    const { execSync } = require('child_process');
    const out = execSync('git log -1 --format=%h_%cs', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    [commit, date] = out.split('_');
  } catch (e) { /* sem git: só a versão */ }
  return { version: v, commit, date };
})();
const PORT = process.env.PORT || 3000;

// Atrás do nginx: necessário para cookies "secure" funcionarem
app.set('trust proxy', 1);

if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:admin@example.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
} else {
  console.warn('AVISO: chaves VAPID ausentes no .env. Rode: node scripts/generate-vapid.js');
}

app.use(express.json());
app.use(cookieParser());
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), { maxAge: '7d' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/version', (req, res) => res.json(BUILD));
app.use('/api/auth', authRoutes);
app.use('/api/items', itemRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/settings', settingsRoutes);
// links de ação dos emails e página de nova senha
app.use('/e', require('./routes/email'));
app.get('/senha/:token', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

// Erros de upload (tamanho, tipo de arquivo) viram JSON em vez de HTML
app.use((err, req, res, next) => {
  if (err) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Imagem acima de 8 MB' : err.message;
    return res.status(400).json({ error: msg });
  }
  next();
});

app.listen(PORT, () => {
  console.log('Servidor na porta ' + PORT);
  // NOTIFIER=off: sobe sem mandar avisos (teste lado a lado com o app no ar)
  if (process.env.NOTIFIER !== 'off') notifier.start();
  else console.log('Notificador desligado (NOTIFIER=off)');
});
