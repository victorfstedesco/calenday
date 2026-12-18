/* ==========================================================
   Calenday — eventos, Ajustes, push, entrar e início
   ========================================================== */

/* ---------- Ajustes ---------- */
const PREF_KEYS = Object.keys(PREF_DEFAULTS);
function applySettings(s) {
  S.settings = { ...(S.settings || {}), ...s };
  const p = { ...PREF_DEFAULTS };
  for (const k of PREF_KEYS) if (s[k] !== undefined) p[k] = s[k];
  S.prefs = p;
  setCats(p.cats || DEFAULT_CATS);
}
async function saveSettings(patch, msg = 'Salvo') {
  try {
    const r = await api('/settings', { method: 'PUT', json: patch });
    applySettings(r);
    render();
    if (msg) toast(msg);
    return true;
  } catch (e) { fail(e); render(); return false; }
}
const catsArray = () => catList().map(k => ({ key: k, n: CATS[k].n, c: CATS[k].c, icon: CATS[k].icon }));
function saveCats(list, removed, msg) { return saveSettings(removed ? { cats: list, removedCats: removed } : { cats: list }, msg); }
async function addCategory(name) {
  const list = catsArray();
  if (list.length >= 20) { toast('Limite de 20 categorias', null, { err: true }); return null; }
  const base = normTxt(name).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 18) || 'cat';
  let key = base, i = 2;
  while (CATS[key]) key = `${base}_${i++}`;
  const used = new Set(list.map(c => c.c));
  const c = CAT_COLORS.find(x => !used.has(x)) || CAT_COLORS[list.length % CAT_COLORS.length];
  const usedI = new Set(list.map(x => x.icon));
  const icon = CAT_ICONS.find(x => !usedI.has(x)) || CAT_ICONS[0];
  list.push({ key, n: name.slice(0, 30), c, icon });
  const ok = await saveCats(list, null, `Categoria ${name} criada`);
  return ok ? key : null;
}
function toggleSidebar() {
  // trilho automático (detalhe aberto): expandir vale só até fechar o detalhe
  if (!S.sbCollapsed && (autoRail() || S.sbForceOpen) && S.openItem) S.sbForceOpen = !S.sbForceOpen;
  else { S.sbCollapsed = !S.sbCollapsed; S.sbForceOpen = !S.sbCollapsed && !!S.openItem; store('sbCollapsed', S.sbCollapsed); }
  render();
}

/* ---------- push ---------- */
function b64ToUint8(base64) {
  const padding = '='.repeat((4 - base64.length % 4) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}
let swReg = null;
async function setupPush() {
  /* o service worker também guarda o app para abrir sem internet: registra mesmo sem push */
  if (!('serviceWorker' in navigator)) return;
  try { swReg = await navigator.serviceWorker.register('/sw.js'); } catch { return; }
  if (!('PushManager' in window)) { swReg = null; return; }
  const existing = await swReg.pushManager.getSubscription();
  if (existing) {
    S.pushOn = true;
    api('/push/subscribe', { method: 'POST', json: existing }).catch(() => {});
    render();
  }
}
async function enablePush(quiet) {
  try {
    if (!swReg) await setupPush();
    if (!swReg) return toast('Este navegador não aceita avisos', null, { err: true });
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { if (!quiet) toast('Permissão negada no navegador', null, { err: true }); return render(); }
    const { key } = await api('/push/vapid-public-key');
    if (!key) return toast('Servidor sem chave de push', null, { err: true });
    const sub = await swReg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(key) });
    await api('/push/subscribe', { method: 'POST', json: sub });
    S.pushOn = true; render(); toast('Avisos ativados neste aparelho');
  } catch (e) { fail(e); }
}

/* ---------- ações em lote (Sem data) ---------- */
async function bulk(kind, anchor) {
  const ids = [...S.picked];
  if (!ids.length) return;
  const run = async body => {
    try {
      for (const id of ids) { const { item } = await api(`/items/${id}`, { method: 'PATCH', json: body }); putLocal(item); }
      S.picked.clear(); render(); toast(`${plural(ids.length, 'tarefa atualizada', 'tarefas atualizadas')}`);
    } catch (e) { fail(e); }
  };
  if (kind === 'clear') { S.picked.clear(); return render(); }
  if (kind === 'day') return openDayPop(anchor, 'Dar um dia', false, null, d => run({ start_date: d, end_date: d }));
  if (kind === 'horizon') return openHorizonPop(anchor, null, v => run({ horizon: v }));
  if (kind === 'cat') return openPop(anchor, catMenuHtml(null), v => { closePop(); run({ category: v === 'none' ? '' : v }); });
  if (kind === 'done') {
    try { for (const id of ids) { const it = byId(id); if (it) await setDone(it, todayStr(), true); } } catch (e) { return fail(e); }
    S.picked.clear(); updateGalho(); render();
    toast(`${plural(ids.length, 'tarefa concluída', 'tarefas concluídas')}`, { label: 'Desfazer', fn: async () => { for (const id of ids) { const it = byId(id); if (it) await setDone(it, todayStr(), false); } render(); } });
  }
}

/* ---------- conta ---------- */
function passPop(anchor) {
  const pop = openPop(anchor, `<div class="h"><span>Trocar senha</span></div><div style="display:flex;flex-direction:column;gap:8px;padding:6px 10px">
    <input class="inp" type="password" id="pw-cur" placeholder="Senha atual" autocomplete="current-password" style="width:100%"><input class="inp" type="password" id="pw-new" placeholder="Nova senha (6+)" autocomplete="new-password" style="width:100%"></div>
    <div class="pfoot"><button class="ghost" data-pick="cancel">Cancelar</button><button class="btn dark" data-pick="ok">Trocar</button></div>`, async v => {
    if (v !== 'ok') return closePop();
    try { await api('/auth/password', { method: 'PUT', json: { current: $('pw-cur').value, next: $('pw-new').value } }); closePop(); toast('Senha trocada'); }
    catch (e) { fail(e); }
  }, { focus: false, alignRight: true });
  setTimeout(() => $('pw-cur').focus(), 30);
  pop.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pop.querySelector('[data-pick="ok"]').click(); } });
}
function delAccountPop(anchor) {
  const n = S.items.length;
  const pop = openPop(anchor, `<div class="h"><span>Apagar conta</span></div><div style="padding:4px 10px 8px;font-size:13.5px;color:var(--ink-2);line-height:1.45">Apaga ${plural(n, 'tarefa', 'tarefas')}, notas e fotos. Não tem como desfazer.</div>
    <div style="padding:0 10px"><input class="inp" type="password" id="del-pw" placeholder="Digite sua senha para confirmar" autocomplete="current-password" style="width:100%"></div>
    <div class="pfoot"><button class="ghost" data-pick="cancel">Cancelar</button><button class="btn red" data-pick="ok">Apagar tudo</button></div>`, async v => {
    if (v !== 'ok') return closePop();
    try { await api('/auth/account', { method: 'DELETE', json: { password: $('del-pw').value } }); location.reload(); }
    catch (e) { fail(e); }
  }, { focus: false, alignRight: true });
  setTimeout(() => $('del-pw').focus(), 30);
  pop.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pop.querySelector('[data-pick="ok"]').click(); } });
}
async function logout() {
  await fetch(API + '/auth/logout', { method: 'POST' }).catch(() => {});
  location.reload();
}

/* ==========================================================
   CLIQUES
   ========================================================== */
function rowCtx(el) {
  const r = el.closest('[data-id]');
  if (!r) return {};
  return { it: byId(Number(r.dataset.id)), ds: r.dataset.ds || '' , row: r };
}
document.addEventListener('click', e => {
  if (e.target.closest && e.target.closest('.tl')?._noClick) return; /* soltou depois de arrastar a linha do tempo */
  const t = e.target;
  if (t.closest('#pop-layer') || t.closest('#nt') || t.closest('#ring') || t.closest('#auth')) return;
  const el = sel => t.closest(sel);
  let b;
  if ((b = el('[data-note]')) && b.closest('#dt-notes')) {
    if (b.dataset.note === 'toggle' && t.closest('.ntitle') && !t.closest('.ntitle').readOnly) return;
    return noteAction(b.dataset.note, t.closest('[data-note]') === b ? b : t);
  }
  if ((b = el('[data-tact]'))) return todoAction(b);
  if ((b = el('[data-act="check"]'))) { e.stopPropagation(); return toggleCheck(b); }
  if ((b = el('[data-dact]'))) return detailAction(b.dataset.dact, b);
  if ((b = el('[data-act]'))) {
    const a = b.dataset.act;
    const { it, ds } = rowCtx(b);
    switch (a) {
      case 'move': return it && openMoveMenu(b, it, ds);
      case 'more': return it && openRowMenu(b, it, ds);
      case 'today': return it && moveTo(it.id, todayStr());
      case 'to': return it && moveTo(it.id, b.dataset.to);
      case 'pick': if (it) { S.picked.has(it.id) ? S.picked.delete(it.id) : S.picked.add(it.id); render(); } return;
      case 'uncheck': return it && setDone(it, ds, false).then(() => { updateGalho(); render(); toast(`${it.title} reaberta`); }).catch(fail);
      case 'again': return it && quickCreate({ title: it.title, start_date: shift(todayStr(), 1), category: it.category || '', duration: it.duration || '', priority: it.priority, time: it.kind === 'task' ? (it.time || '') : '', content: JSON.stringify((it.content || []).filter(x => x.type !== 'img').map(x => x.type === 'todo' ? { ...x, done: false } : x)) }).then(n => afterCreate(n, { noOpen: true })).catch(fail);
      case 'drop-inc': { const x = byId(Number(b.dataset.id)); if (x && !isDone(x, b.dataset.ds)) incOnce(x, b.dataset.ds, b); return; }
      case 'push': return enablePush();
      case 'push-x': store('pushDismiss', todayStr()); return render();
      case 'install': return doInstall();
      case 'install-x': store('installX', true); return render();
      case 'ios-x': return closeIosSheet();
      case 'mail-test': b.disabled = true; return api('/settings/test-email', { method: 'POST' }).then(r => toast(`Email de teste enviado para ${r.to}`)).catch(fail).finally(() => { b.disabled = false; });
      case 'push-test': return api('/push/test', { method: 'POST' }).then(() => toast('Aviso de teste enviado')).catch(fail);
      case 'order': return openOrderMenu(b);
      case 'cat-filter': return openCatFilter(b);
      case 'tray-toggle': S.trayCollapsed = !S.trayCollapsed; store('trayCollapsed', S.trayCollapsed); return render();
      case 'sb-toggle': return toggleSidebar();
      case 'new-cat': S.settingsTab = 'categorias'; go('settings'); return setTimeout(() => document.querySelector('[data-act="cat-add"]') && catAdd(), 0);
      case 'dur-sort': S.undatedSort = S.undatedSort === 'dur' ? null : 'dur'; return render();
      case 'done-prio': S.donePrio = !S.donePrio; return render();
      case 'logout': return logout();
      case 'pass': return passPop(b);
      case 'acc-del': return delAccountPop(b);
      case 'acc-save': return api('/auth/account', { method: 'PUT', json: { username: $('acc-user').value, email: $('acc-email').value } }).then(r => { S.user = r.user; render(); toast('Conta salva'); }).catch(fail);
      case 'cat-add': return catAdd();
      case 'cat-del': return catDel(b);
    }
  }
  if ((b = el('[data-bulk]'))) return bulk(b.dataset.bulk, b);
  if ((b = el('[data-new]'))) { const d = b.dataset.day; return openNew(d ? { day: d } : {}); }
  if ((b = el('[data-search]'))) return openPalette();
  if ((b = el('[data-strip]'))) return go('day', { day: b.dataset.strip });
  if ((b = el('[data-stab]'))) { S.settingsTab = b.dataset.stab; store('settingsTab', S.settingsTab); S.catEdit = null; return render(); }
  if ((b = el('[data-pref]'))) { const k = b.dataset.pref; let v = b.dataset.val; if (['remindBefore', 'weekStart'].includes(k)) v = Number(v); if (k === 'weekStart') S.week = null; return saveSettings({ [k]: v }).then(() => { if (k === 'weekStart') { S.week = ymd(weekStart(parse(S.day))); render(); } }); }
  if ((b = el('[data-notify]'))) {
    const v = b.dataset.notify;
    return saveSettings({ notifyMode: v, digestEnabled: v === 'all' || v === 'email' }, null).then(ok => {
      if (!ok) return;
      toast(NOTIFY_OPTS.find(o => o[0] === v)[2]);
      if ((v === 'all' || v === 'push') && !S.pushOn) enablePush();
    });
  }
  if ((b = el('[data-pref-sw]'))) return saveSettings({ [b.dataset.prefSw]: !S.prefs[b.dataset.prefSw] });
  if ((b = el('[data-set-sw]'))) return saveSettings({ [b.dataset.setSw]: !S.settings[b.dataset.setSw] });
  if ((b = el('[data-catcolor]'))) return catEditSave({ c: b.dataset.catcolor });
  if ((b = el('[data-caticon]'))) return catEditSave({ icon: b.dataset.caticon });
  if ((b = el('[data-catedit]'))) { S.catEdit = S.catEdit === b.dataset.catedit ? null : b.dataset.catedit; return render(); }
  if ((b = el('[data-agenda]'))) { S.agenda = b.dataset.agenda; store('agenda', S.agenda); if (S.agenda === 'week') { S.weekMode = 'week'; S.week = ymd(weekStart(parse(S.day))); } return go(S.agenda, { day: S.day }); }
  if ((b = el('[data-more]'))) { S.settingsTab = b.dataset.more; store('settingsTab', S.settingsTab); return go('settings'); }
  if ((b = el('[data-go="agenda"]'))) { const a = store('agenda') || 'day'; if (!AGENDA.includes(S.view)) S.day = todayStr(); return go(a, { day: S.day }); }
  if ((b = el('[data-go]'))) {
    const v = b.dataset.go;
    if (v === 'day' && !b.dataset.day && S.view === 'week') S.day = S.week <= todayStr() && todayStr() <= shift(S.week, 6) ? todayStr() : S.week;
    if (v === 'day' && !b.dataset.day && S.view !== 'week' && S.view !== 'month' && S.view !== 'day') S.day = todayStr();
    return go(v, b.dataset.day ? { day: b.dataset.day } : {});
  }
  if ((b = el('[data-cat]'))) { S.cat = S.cat === b.dataset.cat ? null : b.dataset.cat; if (!['list', 'day', 'week', 'month', 'undated', 'done'].includes(S.view)) S.view = 'list'; return render(); }
  if ((b = el('[data-filter]'))) { S.filter = b.dataset.filter; return render(); }
  if ((b = el('[data-dmode]'))) {
    const m = b.dataset.dmode;
    if (m === 'day') return;
    S.weekMode = m === 'three' ? 'three' : 'week'; store('weekMode', S.weekMode);
    if (m === 'three') S.threeFrom = S.day;
    return go('week', { day: S.day });
  }
  if ((b = el('[data-wmode]'))) {
    S.weekMode = b.dataset.wmode; store('weekMode', S.weekMode);
    if (S.weekMode === 'three') S.threeFrom = S.week <= todayStr() && todayStr() <= shift(S.week, 6) ? todayStr() : S.week;
    return render();
  }
  if ((b = el('[data-mfilter]'))) { S.monthFilter = b.dataset.mfilter; return render(); }
  if ((b = el('[data-ufilter]'))) { S.undatedFilter = b.dataset.ufilter; return render(); }
  if ((b = el('[data-drange]'))) { S.doneRange = b.dataset.drange; return render(); }
  if ((b = el('[data-hist]')) && S.openItem) {
    const it = byId(S.openItem.id), d = b.dataset.hist;
    if (!it) return;
    const was = isDone(it, d);
    return setDone(it, d, !was).then(() => { updateGalho(); render(); toast(was ? `${it.title} · ${dayShort(d)} desmarcada` : `${it.title} · feita ${dayShort(d)}`); }).catch(fail);
  }
  if ((b = el('[data-toggle]'))) {
    const k = b.dataset.toggle;
    const key = k === shift(todayStr(), 1) ? 'x' + k : k;
    S.expanded.has(key) ? S.expanded.delete(key) : S.expanded.add(key);
    return render();
  }
  if ((b = el('[data-nav]'))) return navigate(b.dataset.nav);
  if ((b = el('[data-mday]')) && !el('[data-id]')) {
    if (S.day === b.dataset.mday && S.trayCollapsed) { S.trayCollapsed = false; store('trayCollapsed', false); }
    S.day = b.dataset.mday; S.openItem = null; return render();
  }
  if ((b = el('[data-open]'))) return openItem(Number(b.dataset.open), b.dataset.ds);
  if ((b = el('[data-tlnav]'))) return tlNav(b.dataset.tlnav);
  if ((b = el('.tl .in')) && !el('.ev, .flag, .drop')) return timelineClick(e, b);
  if ((b = el('[data-id]')) && !el('#detail .dt') && !el('input, textarea, a, [contenteditable]')) {
    const id = Number(b.dataset.id);
    if (S.openItem && S.openItem.id === id && isDesktop()) return closeItem();
    return openItem(id, b.dataset.ds);
  }
  if ((b = el('.lightbox'))) b.remove();
});
function timelineClick(e, inner) {
  const tl = inner.closest('.tl');
  const r = inner.getBoundingClientRect();
  const p = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  const m = Math.round((Number(tl.dataset.m0) + p * Number(tl.dataset.span)) / 15) * 15;
  openNew({ day: tl.dataset.tl, time: fromMin(Math.min(m, 23 * 60)), endTime: fromMin(Math.min(m + 60, 23 * 60 + 45)) });
}

/* checklist do detalhe */
function todoAction(b) {
  const it = byId(S.openItem && S.openItem.id);
  if (!it) return;
  const i = Number(b.closest('[data-todo]').dataset.todo);
  const todos = todosOf(it).map(x => ({ ...x }));
  if (b.dataset.tact === 'toggle') todos[i].done = !todos[i].done;
  if (b.dataset.tact === 'rm') todos.splice(i, 1);
  saveTodos(it, todos);
}
document.addEventListener('keydown', e => {
  if (e.target.id === 'todo-new' && e.key === 'Enter') {
    e.preventDefault();
    const v = e.target.value.trim();
    const it = byId(S.openItem && S.openItem.id);
    if (!v || !it) return;
    saveTodos(it, [...todosOf(it).map(x => ({ ...x })), { type: 'todo', text: v, done: false }]).then(() => { const n = $('todo-new'); if (n) n.focus(); });
    e.target.value = '';
  }
  if (e.target.matches && e.target.matches('.ci .x') && e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
}, true);
document.addEventListener('focusout', e => {
  if (!e.target.matches || !e.target.matches('.ci .x')) return;
  const it = byId(S.openItem && S.openItem.id);
  if (!it) return;
  const i = Number(e.target.closest('[data-todo]').dataset.todo);
  const todos = todosOf(it).map(x => ({ ...x }));
  const v = e.target.textContent.trim();
  if (!todos[i] || todos[i].text === v) return;
  if (!v) todos.splice(i, 1); else todos[i].text = v;
  setTimeout(() => saveTodos(it, todos), 0);
});

/* categorias em Ajustes */
function catEditSave(patch) {
  const k = S.catEdit;
  if (!k) return;
  const list = catsArray().map(c => c.key === k ? { ...c, ...patch } : c);
  saveCats(list, null, null);
}
async function catAdd() {
  const key = await addCategory('Nova categoria');
  if (key) { S.catEdit = key; render(); setTimeout(() => { const n = $('cat-name'); if (n) { n.focus(); n.select(); } }, 30); }
}
function catDel(b) {
  if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Confirmar: apagar'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Apagar categoria'; } }, 3500); return; }
  const k = S.catEdit;
  const name = CATS[k] && CATS[k].n;
  S.catEdit = null;
  saveCats(catsArray().filter(c => c.key !== k), [k], `${name} apagada`).then(() => loadItems().then(render));
}

/* inputs */
document.addEventListener('change', e => {
  const t = e.target;
  if (t.matches('input[data-set]')) saveSettings({ [t.dataset.set]: t.value });
  if (t.matches('input[data-pref-time]')) {
    const k = t.dataset.prefTime, other = k === 'tlStart' ? S.prefs.tlEnd : S.prefs.tlStart;
    if ((k === 'tlStart' && t.value >= other) || (k === 'tlEnd' && t.value <= other)) { toast('O fim precisa ser depois do começo', null, { err: true }); t.value = S.prefs[k]; return; }
    saveSettings({ [k]: t.value });
  }
  if (t.id === 'notify-email') {
    const v = t.value.trim();
    if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { toast('Esse email não parece certo', null, { err: true }); return; }
    api('/auth/account', { method: 'PUT', json: { email: v } }).then(r => { S.user = r.user; render(); toast(v ? 'Os avisos vão para ' + v : 'Email removido'); }).catch(fail);
  }
  if (t.id === 'cat-name') { const v = t.value.trim(); if (v) catEditSave({ n: v.slice(0, 30) }); }
});
document.addEventListener('keydown', e => {
  if (e.target.matches && e.target.matches('[data-quick-in]')) {
    if (e.key === 'Enter') { e.preventDefault(); quickAdd(e.target); }
    if (e.key === 'Escape') { e.target.value = ''; e.target.blur(); }
  }
  if (e.target.id === 'cat-name' && e.key === 'Enter') e.target.blur();
}, true);

/* ==========================================================
   TECLADO
   ========================================================== */
let gPending = 0;
document.addEventListener('keydown', e => {
  if (!S.user || !$('auth').classList.contains('hidden')) return;
  const typing = e.target.closest && e.target.closest('input, textarea, [contenteditable="true"]');
  if ($('pop-layer').querySelector('.pal')) return;
  if ($('pop-layer').querySelector('.pop')) {
    const pop = $('pop-layer').querySelector('.pop');
    if (e.key === 'Escape') { e.preventDefault(); if (pop._esc && pop._esc()) return; closePop(); if (NT.open) $('nt-title').focus(); return; }
    if (pop._keys && !typing && pop._keys(e)) return;
    return;
  }
  if (NT.open) return ntKeys(e, typing);
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return openPalette(); }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && toast.undo && !typing) { e.preventDefault(); const f = toast.undo; hideToast(); return f(); }
  if (typing) { if (e.key === 'Escape') e.target.blur(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (gPending && Date.now() - gPending < 1200) {
    gPending = 0;
    const map = { h: 'list', l: 'list', d: 'day', w: 'week', m: 'month', u: 'undated', c: 'done', s: 'settings' };
    if (map[k]) { e.preventDefault(); return go(map[k], k === 'd' ? { day: todayStr() } : {}); }
  }
  if (k === 'g') { gPending = Date.now(); return; }
  if (k === 'n' && toast.action && toast.action.label === 'Continuar') { e.preventDefault(); hideToast(); return openNew(); }
  if (k === 'n') { e.preventDefault(); return openNew(S.view === 'day' ? { day: S.day } : S.view === 'undated' ? { day: 'none' } : {}); }
  if (k === '/') { e.preventDefault(); return openPalette(); }
  if (e.key === 'Escape') {
    if (S.openItem) return closeItem();
    if (S.picked.size) { S.picked.clear(); return render(); }
    if (S.cat) { S.cat = null; return render(); }
    return;
  }
  if (S.view === 'undated' && S.picked.size) {
    const bk = { d: 'day', h: 'horizon', c: 'cat', x: 'done' }[k];
    if (bk) { e.preventDefault(); return bulk(bk, document.querySelector(`[data-bulk="${bk}"]`)); }
  }
  if (S.openItem) {
    const it = byId(S.openItem.id);
    if (k === 'x') return detailAction('done', document.querySelector('[data-dact="done"]'));
    if (k === 't' && !isUndated(it)) return detailAction('tomorrow');
    if (k === 'd' && !isUndated(it)) return detailAction('undate');
    if (k === 'h' && isUndated(it)) return detailAction('today');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); return detailAction(e.key === 'ArrowDown' ? 'next' : 'prev'); }
  } else if (e.key === 'ArrowDown') {
    const first = document.querySelector('#main [data-id]');
    if (first) { e.preventDefault(); return openItem(Number(first.dataset.id), first.dataset.ds); }
  }
  const views = { 1: 'list', 2: 'day', 3: 'week', 4: 'month', 5: 'undated', 6: 'done' };
  if (views[e.key]) return go(views[e.key], e.key === '2' ? { day: S.view === 'day' ? S.day : todayStr() } : {});
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const dir = e.key === 'ArrowLeft' ? 'prev' : 'next';
    if (S.view === 'day') return navigate('day-' + dir);
    if (S.view === 'week') return navigate((S.weekMode === 'three' ? 'three-' : 'week-') + dir);
    if (S.view === 'month') return navigate(S.trayCollapsed ? 'month-' + dir : 'mday-' + dir);
  }
  if (k === '[') return toggleSidebar();
});
function ntKeys(e, typing) {
  const inTitle = e.target === $('nt-title');
  if (e.key === 'Escape') { e.preventDefault(); if (NT.ring) return NT.ring.sub ? (NT.ring.sub = null, paintRing()) : closeRing(); return closeNew(true); }
  if (e.target === $('nt-until-in')) {
    if (e.key === 'Enter') { e.preventDefault(); NT.dueTime = normTime(e.target.value); return closeRing(); }
    if (e.key === 'Backspace' && !e.target.value) { e.preventDefault(); return e.target.blur(); }
    return;
  }
  if (NT.ring) {
    if (e.key === '0' && !inTitle && NT.ring.field === 'due' && !NT.ring.sub) { e.preventDefault(); return pickSlot(8); }
    if (/^[1-9]$/.test(e.key) && !inTitle) { e.preventDefault(); return pickSlot(Number(e.key)); }
    if (e.key === 'Backspace' && !inTitle && NT.ring.field === 'due' && !NT.ring.sub) { e.preventDefault(); return popDueStep(); }
    if (e.key === 'Enter') { e.preventDefault(); return closeRing(); }
  }
  if (e.key === 'Enter' && (inTitle || e.metaKey || e.ctrlKey || e.target.matches('#nt-start, #nt-end')) && !e.shiftKey) { e.preventDefault(); return createNew(); }
  const map = { KeyD: 'day', KeyC: 'cat', KeyP: 'due', KeyR: 'repeat' };
  if (map[e.code] && (!typing || (inTitle && e.altKey))) { e.preventDefault(); return openRing(map[e.code]); }
  if (!typing && e.code === 'KeyN') { e.preventDefault(); NT.drawer = true; NT.sec = 'note'; paintNT(); return setTimeout(() => { const t = $('nt-editor').querySelector('[contenteditable]'); t && t.focus(); }, 60); }
  if (!typing && e.code === 'KeyH') { e.preventDefault(); NT.drawer = true; NT.sec = 'time'; paintNT(); return setTimeout(() => $('nt-start').focus(), 60); }
  if (inTitle && e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); return openRing('day'); }
}

/* ==========================================================
   ARRASTAR
   ========================================================== */
let dragId = null, catDrag = null;
document.addEventListener('dragstart', e => {
  const c = e.target.closest && e.target.closest('[data-catdrag]');
  if (c) { catDrag = c.dataset.catdrag; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', catDrag); return; }
  const el = e.target.closest && e.target.closest('[data-id][draggable="true"]');
  if (!el) return;
  dragId = Number(el.dataset.id);
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', String(dragId));
  requestAnimationFrame(() => el.classList.add('dragging'));
});
document.addEventListener('dragend', () => { $$('.dragging').forEach(x => x.classList.remove('dragging')); $$('.drop').forEach(x => x.classList.remove('drop')); dragId = null; catDrag = null; });
document.addEventListener('dragover', e => {
  if (catDrag) { const z = e.target.closest && e.target.closest('[data-catdrag]'); if (z) e.preventDefault(); return; }
  const z = e.target.closest && e.target.closest('[data-drop]');
  if (!z || dragId == null) return;
  e.preventDefault();
  $$('.drop').forEach(x => x !== z && x.classList.remove('drop'));
  z.classList.add('drop');
});
document.addEventListener('drop', e => {
  if (catDrag) {
    const z = e.target.closest && e.target.closest('[data-catdrag]');
    if (!z || z.dataset.catdrag === catDrag) return;
    e.preventDefault();
    const list = catsArray();
    const from = list.findIndex(c => c.key === catDrag), to = list.findIndex(c => c.key === z.dataset.catdrag);
    list.splice(to, 0, list.splice(from, 1)[0]);
    catDrag = null;
    return saveCats(list, null, 'Ordem salva');
  }
  const z = e.target.closest && e.target.closest('[data-drop]');
  if (!z || dragId == null) return;
  e.preventDefault();
  const it = byId(dragId);
  const ds = z.dataset.drop;
  z.classList.remove('drop');
  if (it && it.start_date !== ds) moveTo(it.id, ds === 'none' ? '' : ds);
});

/* deslizar no celular: esquerda → amanhã/hoje, direita → concluir */
let sw = null;
document.addEventListener('pointerdown', e => {
  const row = e.target.closest('#main .row[data-id]');
  if (!row || e.pointerType === 'mouse' || e.target.closest('button, input')) return;
  sw = { row, x: e.clientX, y: e.clientY, dx: 0, on: false };
});
document.addEventListener('pointermove', e => {
  if (!sw) return;
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
  if (!sw.on && Math.abs(dy) > Math.abs(dx)) { sw = null; return; }
  if (Math.abs(dx) > 10) sw.on = true;
  if (!sw.on) return;
  sw.dx = dx;
  sw.row.style.transform = `translateX(${dx}px)`;
});
document.addEventListener('pointerup', () => {
  if (!sw) return;
  const { row, dx, on } = sw; sw = null;
  row.style.transition = 'transform .22s cubic-bezier(.23,1,.32,1)'; row.style.transform = '';
  setTimeout(() => { row.style.transition = ''; }, 230);
  if (!on) return;
  const it = byId(Number(row.dataset.id));
  if (!it) return;
  if (dx < -80) moveTo(it.id, isUndated(it) ? todayStr() : shift(todayStr(), 1));
  else if (dx > 80) { const c = row.querySelector('[data-act="check"]'); if (c) toggleCheck(c); }
});

/* ==========================================================
   ENTRAR (9a–d)
   ========================================================== */
let authMode = 'login';
function showAuth() {
  document.body.classList.add('ready');
  $('auth').classList.remove('hidden'); $('app').classList.add('hidden');
  const d = new Date();
  $('sc-date').textContent = `${DOW_LONG[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}`;
  setAuthMode('login');
  setTimeout(() => $('a-user').focus(), 50);
}
function authErr(msg, ok = false) {
  const box = $('a-err');
  box.classList.toggle('hidden', !msg);
  box.classList.toggle('ok', !!ok);
  box.innerHTML = msg ? `${ic(ok ? 'mail' : 'alert', 's14')}<span>${esc(msg)}</span>` : '';
}
/* Esqueci a senha / nova senha pelo link do email (E6) */
let resetToken = null;
const AUTH_COPY = {
  login: ['Bem-vindo de volta', 'Entre para ver o que ficou para hoje.', 'Entrar', 'Primeira vez?', 'Criar conta'],
  register: ['Criar conta', 'Leva meio minuto. Só usuário e senha; o email é para os avisos.', 'Criar conta', 'Já tem conta?', 'Entrar'],
  forgot: ['Esqueci a senha', 'Digite seu usuário ou email. Mandamos um link para criar uma senha nova.', 'Enviar link', 'Lembrou?', 'Entrar'],
  reset: ['Criar nova senha', 'Escolha uma senha com 6 caracteres ou mais.', 'Salvar e entrar', 'Mudou de ideia?', 'Entrar'],
};
function setAuthMode(m) {
  authMode = m;
  const reg = m === 'register';
  const [title, sub, btn, altTxt, alt] = AUTH_COPY[m];
  $('auth-title').textContent = title;
  $('auth-sub').textContent = sub;
  $('a-submit').querySelector('span').textContent = btn;
  $('a-email-f').classList.toggle('hidden', !reg);
  $('a-forgot').classList.toggle('hidden', m !== 'login');
  $('a-user-f').classList.toggle('hidden', m === 'reset');
  $('a-pass-f').classList.toggle('hidden', m === 'forgot');
  $('a-user-l').textContent = m === 'forgot' ? 'Usuário ou email' : 'Usuário';
  $('a-pass-l').textContent = m === 'reset' ? 'Nova senha' : 'Senha';
  $('a-steps').classList.toggle('hidden', !reg);
  $$('#a-steps i').forEach((x, i) => x.classList.toggle('on', i === 0));
  $('a-switch-txt').textContent = altTxt;
  $('a-switch').textContent = alt;
  $('a-pass').autocomplete = reg || m === 'reset' ? 'new-password' : 'current-password';
  $('a-fields').classList.remove('hidden'); $('a-onboard').classList.add('hidden');
  $$('#auth .in').forEach(x => x.classList.remove('err'));
  authErr('');
}
async function submitAuth() {
  if (authMode === 'forgot') return submitForgot();
  if (authMode === 'reset') return submitReset();
  const username = $('a-user').value.trim(), password = $('a-pass').value, email = $('a-email').value.trim();
  $$('#auth .in').forEach(x => x.classList.remove('err'));
  if (!username || !password) {
    authErr('Preencha usuário e senha.');
    (!username ? $('a-user') : $('a-pass')).classList.add('err');
    return;
  }
  if (authMode === 'register' && password.length < 6) { authErr('A senha precisa de 6 caracteres ou mais.'); $('a-pass').classList.add('err'); return; }
  const btn = $('a-submit'); btn.disabled = true;
  try {
    await api(authMode === 'login' ? '/auth/login' : '/auth/register', { method: 'POST', json: { username, password, email } });
    authErr('');
    if (authMode === 'register') return showOnboarding();
    await start();
  } catch (e) {
    authErr(authMode === 'login' ? 'Usuário ou senha não conferem. Confira e tente de novo.' : e.message);
    $('a-pass').classList.add('err');
    $('a-pass').select();
  } finally { btn.disabled = false; }
}
async function submitForgot() {
  const login = $('a-user').value.trim();
  if (!login) { authErr('Digite seu usuário ou email.'); $('a-user').classList.add('err'); return; }
  const btn = $('a-submit'); btn.disabled = true;
  try {
    const r = await api('/auth/forgot', { method: 'POST', json: { login } });
    authErr(r.message, true);
  } catch (e) { authErr(e.message); } finally { btn.disabled = false; }
}
async function submitReset() {
  const password = $('a-pass').value;
  if (password.length < 6) { authErr('A senha precisa de 6 caracteres ou mais.'); $('a-pass').classList.add('err'); return; }
  const btn = $('a-submit'); btn.disabled = true;
  try {
    await api('/auth/reset', { method: 'POST', json: { token: resetToken, password } });
    resetToken = null;
    history.replaceState(null, '', '/');
    await start();
    toast('Senha nova salva');
  } catch (e) { authErr(e.message); $('a-pass').classList.add('err'); } finally { btn.disabled = false; }
}
async function showReset(token) {
  showAuth();
  resetToken = token;
  setAuthMode('reset');
  try { const r = await api('/auth/reset/' + encodeURIComponent(token)); $('auth-sub').textContent = `Conta ${r.username}. Escolha uma senha com 6 caracteres ou mais.`; setTimeout(() => $('a-pass').focus(), 60); }
  catch (e) { history.replaceState(null, '', '/'); resetToken = null; setAuthMode('forgot'); authErr(e.message); }
}
let onbMode = 'all';
function showOnboarding() {
  $('auth-title').textContent = 'Como quer ser avisado?';
  $('auth-sub').textContent = 'Dá para mudar depois em Ajustes.';
  $$('#a-steps i').forEach((x, i) => x.classList.toggle('on', i <= 1));
  $('a-fields').classList.add('hidden'); $('a-onboard').classList.remove('hidden');
  $$('#a-onboard .opt').forEach(o => o.classList.toggle('on', o.dataset.mode === onbMode));
  $('a-onb-go').focus();
}
async function finishOnboarding(skip) {
  $$('#a-steps i').forEach(x => x.classList.add('on'));
  try {
    if (!skip) {
      await api('/settings', { method: 'PUT', json: { notifyMode: onbMode, digestEnabled: onbMode === 'all' || onbMode === 'email' } });
      if (onbMode === 'all' || onbMode === 'push') await enablePush(true);
    }
  } catch {}
  await start();
}
$('a-switch').onclick = () => { if (authMode === 'reset') history.replaceState(null, '', '/'); setAuthMode(authMode === 'login' ? 'register' : 'login'); };
$('a-submit').onclick = submitAuth;
$('a-forgot').onclick = () => { setAuthMode('forgot'); setTimeout(() => $('a-user').focus(), 30); };
$('a-eye').onclick = () => {
  const p = $('a-pass'); const show = p.type === 'password';
  p.type = show ? 'text' : 'password';
  $('a-eye').innerHTML = ic(show ? 'eye-off' : 'eye');
  $('a-eye').setAttribute('aria-label', show ? 'Esconder senha' : 'Mostrar senha');
};
['a-user', 'a-pass', 'a-email'].forEach(id => $(id).addEventListener('keydown', e => { if (e.key === 'Enter') submitAuth(); }));
$('a-onboard').addEventListener('click', e => { const o = e.target.closest('.opt'); if (o) { onbMode = o.dataset.mode; $$('#a-onboard .opt').forEach(x => x.classList.toggle('on', x === o)); } });
$('a-onb-go').onclick = () => finishOnboarding(false);
$('a-onb-skip').onclick = () => finishOnboarding(true);
$('a-onboard').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.target.closest('.auth-skip')) { e.preventDefault(); finishOnboarding(false); } });

/* ==========================================================
   NOVA TAREFA — listeners fixos
   ========================================================== */
$('nt-scrim').onclick = () => NT.ring ? closeRing() : closeNew(true);
$('nt-close').onclick = () => NT.ring ? closeRing() : closeNew(true);
$('nt-create').onclick = createNew;
$('nt-discard').onclick = () => { store('draft', null); NT.fromDraft = false; $('nt-draft').classList.add('hidden'); $('nt-title').value = ''; ntEditor.load([]); $('nt-start').value = ''; $('nt-end').value = ''; Object.assign(NT, { cat: null, due: null, repeat: 'none', target: null, drawer: false }); paintNT(); $('nt-title').focus(); };
$('nt-more').onclick = () => { NT.drawer = !NT.drawer; if (NT.drawer && !NT.sec) NT.sec = 'note'; paintNT(); };
$('nt-title').addEventListener('input', paintNT);
$('nt-chips').addEventListener('click', e => { const c = e.target.closest('[data-f]'); if (c) openRing(c.dataset.f); });
$('ring').addEventListener('click', e => {
  const s = e.target.closest('[data-slot]');
  if (s) return pickSlot(Number(s.dataset.slot));
  const d = e.target.closest('[data-dayc]');
  if (d && d.dataset.dayc) return NT.ring.field === 'due' ? setDue(d.dataset.dayc) : NT.ring.endPick ? setNtEnd('date:' + d.dataset.dayc) : NT.ring.yearly ? setYearDay(d.dataset.dayc) : setNT({ day: d.dataset.dayc });
  const md = e.target.closest('[data-mday]');
  if (md) return setMonthDay(Number(md.dataset.mday));
  const m = e.target.closest('[data-mnav]');
  if (m && !m.disabled) { const x = parse(NT.ring.month); NT.ring.month = ymd(new Date(x.getFullYear(), x.getMonth() + Number(m.dataset.mnav), 1)); return paintRing(); }
});
$('nt-drawer').addEventListener('click', e => {
  const h = e.target.closest('[data-sec]');
  if (!h) return;
  NT.sec = NT.sec === h.dataset.sec ? null : h.dataset.sec;
  paintNT();
  if (NT.sec === 'time') setTimeout(() => $('nt-start').focus(), 60);
  if (NT.sec === 'note') setTimeout(() => { const t = $('nt-editor').querySelector('[contenteditable]'); t && t.focus(); }, 60);
});
$('nt-until-in').addEventListener('input', e => { if (/^\d{4}$/.test(e.target.value)) e.target.value = normTime(e.target.value) || e.target.value; NT.dueTime = e.target.value; NT.ring ? paintRing() : paintNT(); });
$('nt-until-in').addEventListener('blur', e => { const v = normTime(e.target.value); e.target.value = v; NT.dueTime = v; paintNT(); });
['nt-start', 'nt-end'].forEach(id => {
  $(id).addEventListener('input', paintNT);
  $(id).addEventListener('blur', () => { const v = normTime($(id).value); if (v) $(id).value = v; paintNT(); });
});
$('nt-start').addEventListener('keydown', e => { if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); $('nt-start').value = normTime($('nt-start').value) || $('nt-start').value; paintNT(); $('nt-end').focus(); } });
ntEditor = createEditor();
ntEditor.init($('nt-editor'), $('nt-photo'), () => paintNT());

/* ==========================================================
   INÍCIO
   ========================================================== */
async function rollToUndated() {
  const t = todayStr();
  if (S.prefs.rollover !== 'undated' || store('rollUndated') === t) return;
  const list = S.items.filter(it => { const r = rolled(it); return r && !r.deadline; });
  for (const it of list) { try { const { item } = await api(`/items/${it.id}`, { method: 'PATCH', json: { start_date: '' } }); putLocal(item); } catch {} }
  store('rollUndated', t);
  if (list.length) { render(); toast(`${plural(list.length, 'tarefa foi', 'tarefas foram')} para Sem data`); }
}
async function start() {
  const { user } = await api('/auth/me');
  if (!user) return showAuth();
  S.user = user;
  try { applySettings(await api('/settings')); } catch {}
  S.week = ymd(weekStart(new Date()));
  S.threeFrom = todayStr();
  S.sbCollapsed = !!store('sbCollapsed');
  S.trayCollapsed = !!store('trayCollapsed');
  S.settingsTab = store('settingsTab') || S.settingsTab || 'avisos';
  S.recent = store('recent') || [];
  $('auth').classList.add('hidden'); $('app').classList.remove('hidden');
  await loadItems();
  render();
  api('/version').then(b => { S.build = b; if (S.view === 'more' || S.view === 'settings') render(); }).catch(() => {});
  setupPush();
  rollToUndated();
  openFromLink();
  maybeIosSheet();
  flushOutbox();
  document.body.classList.add('ready');
}
/* links dos emails: ?ajustes=avisos · ?item=ID · ?nova=1 */
function openFromLink() {
  const q = new URLSearchParams(location.search);
  if (![...q.keys()].length) return;
  history.replaceState(null, '', '/');
  if (q.get('ajustes')) { S.settingsTab = q.get('ajustes'); return go('settings'); }
  if (q.get('item')) { const it = byId(Number(q.get('item'))); return it ? openItem(it.id) : toast('Essa tarefa não existe mais', null, { err: true }); }
  if (q.get('nova')) return openNew({ fresh: true });
  if (q.get('agenda')) { S.day = todayStr(); return go('day'); }
}

setInterval(() => {
  if ($('app').classList.contains('hidden')) return;
  const busy = NT.open || popOpen() || (document.activeElement && document.activeElement.closest('#detail, input, textarea, [contenteditable]'));
  if (!busy) render(); else renderSidebar();
}, 60000);
let wasDesk = isDesktop();
addEventListener('resize', () => {
  const sc = Math.min(1, Math.min(innerWidth, innerHeight) / 900);
  $('ring').style.setProperty('--rs', sc.toFixed(3));
  if (isDesktop() !== wasDesk) { wasDesk = isDesktop(); if (S.user) render(); }
});
$('ring').style.setProperty('--rs', Math.min(1, Math.min(innerWidth, innerHeight) / 900).toFixed(3));
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.user && !NT.open) loadItems().then(render).catch(() => {}); });

setTimeout(() => document.body.classList.add('ready'), 4000); /* a abertura nunca fica presa */
if (location.pathname.startsWith('/senha/')) showReset(decodeURIComponent(location.pathname.slice(7)));
else start().catch(() => showAuth());
