/* Links de ação dos emails (Cape · E-mails: "Feito", "Estica pra amanhã",
   "Mudar para", "Parar de insistir", "Desligar resumo").
   GET mostra uma página que confirma sozinha (POST) — leitores de link
   que só "visitam" o endereço, como antivírus de email, não executam nada. */
const express = require('express');
const db = require('../db/database');
const R = require('../public/recurrence');
const E = require('../services/emails');

const router = express.Router();
router.use(express.urlencoded({ extended: false }));

const today = () => R.ymd(new Date());
const plusDays = (ds, n) => R.ymd(R.addDays(R.parse(ds), n));
function weekend() {
  const t = today(), d = R.parse(t).getDay();
  return d === 6 || d === 0 ? t : plusDays(t, 6 - d);
}
const DOW = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const dayName = ds => ds === today() ? 'hoje' : ds === plusDays(today(), 1) ? 'amanhã' : `${DOW[R.parse(ds).getDay()]}, ${R.parse(ds).getDate()}`;
const q = t => `“${t}”`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function load(req) {
  let a;
  try { a = E.readAction(req.params.token); } catch { return { err: ['Este link expirou', 'Links de email valem por alguns dias. Abra o Calenday para fazer isso por lá.'] }; }
  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(a.u);
  if (!user) return { err: ['Conta não encontrada', 'Esta conta não existe mais.'] };
  const item = a.i ? db.prepare('SELECT * FROM items WHERE id = ? AND user_id = ?').get(a.i, a.u) : null;
  if (a.i && !item) return { err: ['Essa tarefa não existe mais', 'Ela pode ter sido apagada no app.'] };
  return { a, item };
}
const page = (res, opts, status = 200) => res.status(status).type('html').send(E.actionPage(opts));

/* o que o link faz, em palavras (antes de confirmar) */
function label(a, item) {
  if (a.a === 'done') return `Marcar ${q(item.title)} como feita`;
  if (a.a === 'move') return `Mudar ${q(item.title)} para ${a.to === 'weekend' ? 'o fim de semana' : a.to === 'today' ? 'hoje' : 'amanhã'}`;
  if (a.a === 'stop') return `Parar de insistir em ${q(item.title)}`;
  if (a.a === 'digest-off') return 'Desligar o resumo por email';
  return 'Abrir o Calenday';
}

router.get('/:token', (req, res) => {
  const { a, item, err } = load(req);
  if (err) return page(res, { title: err[0], body: esc(err[1]), error: true }, 400);
  page(res, { title: label(a, item), body: 'Só um instante…', cta: 'Confirmar', auto: true });
});

router.post('/:token', (req, res) => {
  const { a, item, err } = load(req);
  if (err) return page(res, { title: err[0], body: esc(err[1]), error: true }, 400);
  const now = new Date().toISOString();

  if (a.a === 'done') {
    const date = a.d || today();
    db.prepare('INSERT OR IGNORE INTO completions (item_id, user_id, date) VALUES (?, ?, ?)').run(item.id, a.u, date);
    if ((item.repeat || 'none') === 'none') db.prepare('UPDATE items SET done = 1 WHERE id = ?').run(item.id);
    return page(res, { title: `${q(item.title)} está feita`, body: 'Pronto. Seu dia já está atualizado.', href: E.appLink() });
  }
  if (a.a === 'move') {
    const to = a.to === 'today' ? today() : a.to === 'weekend' ? weekend() : plusDays(today(), 1);
    let end = to;
    if (!a.due && item.start_date && item.end_date) {
      // como no app: mudar o dia preserva o tamanho do intervalo
      const span = Math.round((R.parse(item.end_date) - R.parse(item.start_date)) / 864e5);
      end = plusDays(to, span);
    }
    db.prepare('UPDATE items SET start_date = ?, end_date = ?, sched_at = ?, horizon = NULL WHERE id = ?').run(to, end, now, item.id);
    return page(res, { title: `${q(item.title)} foi para ${dayName(to)}`, body: a.due ? `O novo prazo é ${dayName(to)}.` : 'Os avisos dela começam de novo a partir de lá.', cta: 'Abrir a tarefa', href: E.appLink('item=' + item.id) });
  }
  if (a.a === 'stop') {
    db.prepare('UPDATE items SET nag = 0, sched_at = ? WHERE id = ?').run(now, item.id);
    return page(res, { title: `Não vamos mais insistir em ${q(item.title)}`, body: 'Os outros avisos dessa tarefa continuam. Dá para ligar de novo na própria tarefa.', cta: 'Abrir a tarefa', href: E.appLink('item=' + item.id) });
  }
  if (a.a === 'digest-off') {
    db.prepare('UPDATE users SET digest_enabled = 0 WHERE id = ?').run(a.u);
    return page(res, { title: 'Resumo por email desligado', body: 'Você não recebe mais o resumo de manhã e de tarde. Dá para ligar de novo em Ajustes → Avisos.', cta: 'Abrir Ajustes', href: E.appLink('ajustes=avisos') });
  }
  page(res, { title: 'Link inválido', body: 'Abra o Calenday para continuar.', error: true }, 400);
});

module.exports = router;
