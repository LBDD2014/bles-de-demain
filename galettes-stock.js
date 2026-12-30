/* v20.448 (Phil, 30/12/2026) — 🧊 Stock de galettes CRUES du Local, sur la page 👑 Galettes.
   Un journal (galettes_stock_mvt), une ligne par geste, jamais modifiée : stock = dernier comptage + ce qui a bougé après.
   ＋ Fabriqué (tapé) · 🔥 Cuit au Local (un appui, quantité prévue) · 📦 Envoyé à Veigné / Tours (retiré tout seul) · 📋 Compter (recale). */
const GAL_STK_RAPPEL = 3;    // jours sans comptage avant le rappel
let galStkEnCours = false;   // un geste à la fois : pas de double appui
let galStkDernier = null;    // dernier ＋ Fabriqué de cette tablette, annulable { pid, q }
let galStkModal = null;      // { kind: 'cuit' | 'compte', L: [{ pid, nom, q, theo }] }

function galStkFiches() { return galFiches().filter(function(p) { return p.id !== 'gal_frangipane_part'; }); }   // la part se coupe dans une galette
async function galStkLire() {
  const r = await oublisFetchAll(function(a, b) { return supa.from('galettes_stock_mvt').select('*').eq('tenant_id', TENANT_ID).gte('jour', addDays(todayISO(), -60)).order('id').range(a, b); });
  if (r.error) return { erreur: r.error, mv: [] };
  const n = function(x) { return Number(String(x.id).replace(/\D/g, '')) || 0; };
  return { mv: (r.data || []).sort(function(a, b) { return n(a) - n(b); }) };
}
// { stock (undefined = jamais compté), compteLe, ecart } pour une galette
function galStkEtat(stk, pid) {
  const o = { stock: undefined, compteLe: null, idx: -1 };
  stk.mv.forEach(function(m, i) {
    if (m.product_id !== pid) return;
    if (m.kind === 'compte') { o.stock = Number(m.qty) || 0; o.compteLe = String(m.created_at || m.jour).slice(0, 10); o.idx = i; }
    else if (o.stock !== undefined) o.stock += Number(m.qty) || 0;
  });
  if (o.stock !== undefined) o.stock = Math.round(o.stock * 100) / 100;
  return o;
}
function galStkSomme(stk, pid, kind, jour, sh) {
  return stk.mv.reduce(function(a, m) { return a + (m.product_id === pid && m.kind === kind && m.jour === jour && (!sh || m.boutique_id === sh) ? Number(m.qty) || 0 : 0); }, 0);
}
// Ce qui doit encore sortir du stock pour ce jour : crues pas envoyées + galettes à cuire au Local pas encore cuites
function galStkReste(stk, r, jour) {
  const cru = GAL_SHOPS.reduce(function(a, sh) { const c = r.cells[sh]; return a + (c.crue && !c.cmd ? c.need : 0); }, 0);
  return cru + Math.max(0, r.cuites + galStkSomme(stk, r.pid, 'cuit', jour));   // cuit = négatif dans le journal
}
// Le stock couvre d'abord les jours les plus proches → ce qu'il manque, jour par jour
function galStkManque(s, pid) {
  let st = Math.max(0, galStkEtat(s.stk, pid).stock || 0); const out = [];
  s.besoins.forEach(function(b) { const q = b.r[pid] || 0, m = Math.max(0, q - st); st = Math.max(0, st - q); if (m) out.push({ j: b.j, q: m }); });
  return out;
}
async function galStkCharger(s) {   // s = galState, D du jour affiché déjà lu
  const auj = todayISO(), R = await Promise.all([galStkLire(), s.iso === auj ? s.data : galLire(auj, 7)]);
  s.stk = R[0]; s.besoins = [];
  if (!R[1]) { s.stk.erreur = s.stk.erreur || { message: 'besoins pas lus' }; return; }
  for (let i = 0; i < 7; i++) {
    const j = addDays(auj, i), m = {};
    galLignes(R[1], j).forEach(function(r) { m[r.pid] = galStkReste(s.stk, r, j); });
    s.besoins.push({ j: j, r: m });
  }
}

function galStkHtml(s) {
  const k = s.stk; if (!k) return '';
  const titre = '<h3 class="gal-h">🧊 Stock de galettes crues au Local</h3>';
  if (k.erreur) return titre + '<div class="info-banner">' + (/galettes_stock_mvt/.test(k.erreur.message || '') ? 'Le stock n\'est pas encore activé (SQL v20.448 à lancer).' : 'Pas pu lire le stock. Appuie sur 🔄 Actualiser.') + '</div>';
  const F = galStkFiches(), L = {}, auj = todayISO(); galLignes(s.data, s.iso).forEach(function(r) { L[r.pid] = r; });
  const E = F.map(function(p) { return galStkEtat(k, p.id); });
  const neg = E.some(function(e) { return e.stock < 0; }), jamais = E.every(function(e) { return e.stock === undefined; });
  const dernier = E.reduce(function(a, e) { return e.compteLe && e.compteLe > a ? e.compteLe : a; }, '');
  let h = titre + (neg ? '<div class="info-banner gal-stk-neg">🔴 Un stock est passé sous zéro : il manque une saisie. Recompte.</div>'
    : jamais ? '<div class="info-banner">Commence par 📋 Compter : tant que rien n\'est compté, rien n\'est déduit.</div>'
    : dernier < addDays(auj, -GAL_STK_RAPPEL) ? '<div class="info-banner">📋 Dernier comptage ' + galJourTxt(dernier) + ' : pense à recompter.</div>' : '')
    + '<div class="gal-bar"><div class="gal-aide" style="flex:1;margin:0">＋ quand tu fabriques, 🔥 quand tu cuis ici. Les envois à Veigné et Tours se retirent tout seuls avec 📦 Envoyer.</div><button type="button" class="btn-gold-sm" onclick="galStkCompter()">📋 Compter</button></div>'
    + '<div class="pw-grid-scroll"><table class="pw-grid gal-b gal-k"><thead><tr><th>Galette</th><th>Stock cru</th><th>＋ Fabriqué</th><th>🔥 Cuit au Local<br><span>pour ' + galJourTxt(s.iso) + '</span></th><th>À fabriquer</th></tr></thead><tbody>';
  F.forEach(function(p, i) {
    const e = E[i], r = L[p.id], fait = galStkSomme(k, p.id, 'fabrique', auj), cuit = -galStkSomme(k, p.id, 'cuit', s.iso), reste = Math.max(0, r.cuites - cuit), M = galStkManque(s, p.id);
    const tot = M.reduce(function(a, x) { return a + x.q; }, 0);
    // annuler une cuisson notée AVANT le dernier comptage fausserait le stock : le comptage en tient déjà compte
    const annulable = cuit > 0 && !k.mv.some(function(m, n) { return m.product_id === p.id && m.kind === 'cuit' && m.jour === s.iso && n < e.idx; });
    h += '<tr data-g="' + p.id + '"><td class="pw-name">' + escapeHtml(galNom(p)) + '</td>'
      + '<td class="gal-stk' + (e.stock < 0 ? ' neg' : '') + '">' + (e.stock === undefined ? '<small>pas compté</small>' : '<b>' + formatQty(e.stock) + '</b>') + '</td>'
      + '<td><input type="text" inputmode="numeric" class="gal-in" data-k="fabrique" data-p="' + p.id + '" value="" placeholder="＋" onchange="galStkFabrique(\'' + p.id + '\',this.value)">'
        + (fait ? '<small>＋' + formatQty(fait) + ' aujourd\'hui</small>' : '') + (galStkDernier && galStkDernier.pid === p.id ? '<button type="button" class="gal-ann" onclick="galStkAnnulerFab()">↩️ Annuler ' + formatQty(galStkDernier.q) + '</button>' : '') + '</td>'
      + '<td>' + (reste ? '<button type="button" class="gal-cuit" onclick="galStkCuit(\'' + p.id + '\',' + reste + ')">🔥 ' + formatQty(reste) + '</button>' : cuit ? '' : '<span class="ps-zero">0</span>')
        + (cuit ? '<small class="gal-ok">✓ cuit ' + formatQty(cuit) + '</small>' : '') + (annulable ? '<button type="button" class="gal-ann" onclick="galStkCuit(\'' + p.id + '\',' + (-cuit) + ')">↩️ Annuler</button>' : '')
        + '<button type="button" class="gal-ann" onclick="galStkAutre(\'' + p.id + '\',' + reste + ')">autre quantité</button></td>'
      + '<td class="gal-fab">' + (tot ? '<b>' + formatQty(M[0].q) + '</b><small>pour ' + (M[0].j === auj ? 'aujourd\'hui' : galJourTxt(M[0].j)) + '</small>' + (M.length > 1 ? '<small>' + formatQty(tot) + ' sur 7 jours</small>' : '') : '<small class="gal-ok">✓ 7 jours couverts</small>') + '</td></tr>';
  });
  return h + '</tbody></table></div>';
}

async function galStkEcrire(L, ok) {
  if (galStkEnCours) return false;
  galStkEnCours = true; setSyncStatus('syncing');
  let err = null;
  try {
    const r = await supa.from('galettes_stock_mvt').insert(L.map(function(x) { return Object.assign({ tenant_id: TENANT_ID, theo: null, boutique_id: null, updated_by: DEVICE_ID }, x); }));
    err = r.error;
  } catch (e) { err = e; }
  galStkEnCours = false;
  if (err) { setSyncStatus('error'); showToast('Stock pas enregistré : ' + err.message, 'error'); return false; }
  setSyncStatus('ok'); if (ok) showToast(ok, 'sync');
  return true;
}
async function galStkRafraichir() {
  const s = galState; if (!s || !s.data) return;
  await galStkCharger(s);
  if (galState === s && currentVue === 'galettes') galRendreGarderCase();
}
async function galStkFabrique(pid, raw) {
  const q = parseQty(String(raw || '').trim()); if (!q) { if (String(raw || '').trim()) showToast('Mets un nombre', 'error'); return; }
  if (await galStkEcrire([{ product_id: pid, kind: 'fabrique', qty: q, jour: todayISO() }], (q > 0 ? '+' : '') + formatQty(q) + ' au stock')) galStkDernier = { pid: pid, q: q };
  const i = document.querySelector('.gal-in[data-k="fabrique"][data-p="' + pid + '"]'); if (i) i.value = '';
  await galStkRafraichir();
}
async function galStkAnnulerFab() {
  const d = galStkDernier; if (!d) return;
  if (await galStkEcrire([{ product_id: d.pid, kind: 'fabrique', qty: -d.q, jour: todayISO() }], 'Annulé')) galStkDernier = null;
  await galStkRafraichir();
}
async function galStkCuit(pid, q) {
  if (!q || !galState) return;
  if (await galStkEcrire([{ product_id: pid, kind: 'cuit', qty: -q, jour: galState.iso }], q > 0 ? 'Cuit : ' + formatQty(q) + ' retirées du stock' : 'Cuisson annulée')) await galStkRafraichir();
}
// Appelé par « ✓ Envoyé » : retire les crues ; un envoi corrigé ne bouge que de la différence
async function galStkEnvoi(e) {
  const crues = e.L.filter(function(x) { return galetteCrue(x.pid) && (x.q > 0 || x.avant); }); if (!crues.length) return;
  const stk = await galStkLire(); if (stk.erreur) { if (!/galettes_stock_mvt/.test(stk.erreur.message || '')) showToast('Envoi noté, mais stock pas mis à jour : recompte', 'error'); return; }
  const L = crues.map(function(x) {
    const pid = x.pid.replace(/_cru$/, ''), connu = stk.mv.some(function(m) { return m.product_id === pid && m.kind === 'envoi' && m.jour === e.iso && m.boutique_id === e.sh; });
    const deja = connu ? -galStkSomme(stk, pid, 'envoi', e.iso, e.sh) : (x.avant || 0);   // envoyé avant l'arrivée du stock : déjà parti
    return { product_id: pid, kind: 'envoi', qty: deja - x.q, jour: e.iso, boutique_id: e.sh };
  }).filter(function(x) { return x.qty; });
  if (L.length) await galStkEcrire(L);
}

// ----- Fenêtre : 📋 Compter (toutes) ou « autre quantité » cuite (une) -----
function galStkCompter() {
  const s = galState; if (!s || !s.stk) return;
  galStkModal = { kind: 'compte', L: galStkFiches().map(function(p) { return { pid: p.id, nom: galNom(p), q: '', theo: galStkEtat(s.stk, p.id).stock }; }) };
  galStkModalRendre();
}
function galStkAutre(pid, q) {
  const p = galStkFiches().find(function(x) { return x.id === pid; }); if (!p) return;
  galStkModal = { kind: 'cuit', L: [{ pid: pid, nom: galNom(p), q: q || '' }] };
  galStkModalRendre();
}
function galStkModalRendre() {
  const m = galStkModal; let el = document.getElementById('gal-stk-modal');
  if (!m) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'gal-stk-modal'; el.className = 'modal-overlay show'; document.body.appendChild(el); }
  const c = m.kind === 'compte';
  el.innerHTML = '<div class="modal"><div class="modal-title">' + (c ? '📋 Compter les galettes crues' : '🔥 Cuit au Local · pour ' + escapeHtml(galJourTxt(galState.iso))) + '</div>'
    + (c ? '<div class="gal-aide">Tape ce que tu vois au froid. Plus rien = 0. Case vide = pas compté, le stock ne bouge pas.</div>' : '')
    + m.L.map(function(x, i) { return '<div class="gal-el"><span>' + escapeHtml(x.nom) + (c && x.theo !== undefined ? '<small> · l\'app dit ' + formatQty(x.theo) + '</small>' : '') + '</span><input type="text" inputmode="numeric" data-i="' + i + '" value="' + (x.q === '' ? '' : escapeHtml(formatQty(x.q))) + '" placeholder="—" onfocus="this.select()"></div>'; }).join('')
    + '<div class="gal-ea"><button type="button" class="metro-btn" onclick="galStkModal=null;galStkModalRendre()">Annuler</button><button type="button" class="btn-gold" id="gal-stk-ok" onclick="galStkModalValider()">✓ Enregistrer</button></div></div>';
}
async function galStkModalValider() {
  const m = galStkModal, el = document.getElementById('gal-stk-modal'); if (!m || !el || galStkEnCours) return;
  const L = [];
  for (const i of el.querySelectorAll('input[data-i]')) {
    const t = i.value.trim(); if (!t) continue;
    const q = parseQty(t); if (q == null || isNaN(q) || q < 0 || !/\d/.test(t)) { showToast('Mets un nombre', 'error'); i.focus(); return; }
    const x = m.L[+i.dataset.i];
    if (m.kind === 'compte') L.push({ product_id: x.pid, kind: 'compte', qty: q, theo: x.theo === undefined ? null : x.theo, jour: todayISO() });
    else if (q) L.push({ product_id: x.pid, kind: 'cuit', qty: -q, jour: galState.iso });
  }
  if (!L.length) { showToast('Rien de saisi', 'error'); return; }
  if (!await galStkEcrire(L, m.kind === 'compte' ? 'Comptage enregistré' : 'Cuisson notée')) return;
  if (m.kind === 'compte') galStkDernier = null;   // le comptage tient déjà compte de ce qui a été fabriqué
  galStkModal = null; galStkModalRendre();
  await galStkRafraichir();
}
