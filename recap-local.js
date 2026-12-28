/* ============================================================
   v20.429 — ✏️ Récap du jour du Local, modifiable par le chef boulanger / le chef tourier (Phil, 21/12/2026 :
   « fais la même fiche pour le chef tourier et les boulangers, et surtout au Local je veux pouvoir modifier les quantités et les
   commandes depuis cette fiche » + « rentrer les noms des clients pour les marchés à la main si besoin », approche A).
   Ouvert depuis 🗓️ Semaine du Local (bouton, ou appui sur un jour). Une ligne par produit (fiche vendue, pbVenteKey).
   Colonnes (mêmes règles que Prod. Boulangers / Prod. Touriers et la grille Semaine) :
     🧺 Marché  = marché du jour (stand + commandes + 🔪) ; un appui = la ligne dans la feuille 🧺 (Marché, Cmd, clients, + client)
     St-Av      = Prévis de St-Avertin (modifiable) ; boulangers : + après-midi − reste d'hier ; touriers : le plus grand de prévis /
                  réassort (modifiable aussi, en pièces sauf fiche en caisses), − reste d'hier
     Veigné / Tours = leur réassort au Local (modifiable ; touriers = surgelé en caisses, colonnes cachées d'office : congélo)
     💼 Pros, ⭐ Clients = lecture (une commande pro se corrige dans l'onglet Pros)
   Regarder et modifier : sans code (v20.430, Phil : « ne mets pas de code »).
   Écrit avec updated_by = 'chef_boul' / 'chef_tour' → « ✏️ chef » côté boutique ; un réassort posé ici compte comme envoyé.
   ============================================================ */
let rlState = null;   // { at, iso, data, unlocked, vides, vt, q, detail, modif, feuille }
const RL_BY = { boul: 'chef_boul', tour: 'chef_tour' };
const RL_CODE = { boul: 'local_boul_chef', tour: 'local_tour_chef' };

function rlLs(k, def) { try { const v = localStorage.getItem(k); return v == null ? def : v === '1'; } catch (e) { return def; } }
function openRecapLocal(at, iso) {
  at = at === 'tour' ? 'tour' : 'boul';
  rlState = { at: at, iso: iso || todayISO(), data: null, unlocked: true,   // v20.430 — Phil : « ne mets pas de code »
    vides: rlLs('lbdd_rl_vides_' + at, true), vt: at === 'boul' ? true : rlLs('lbdd_rl_vt', false), q: '', detail: null };
  rlCharger();
}
function closeRecapLocal() {
  const el = document.getElementById('rl-modal'); if (el) el.classList.remove('show');
  const modif = rlState && rlState.modif;
  rlState = null;
  if (modif && psState && typeof loadProdSemaine === 'function') loadProdSemaine();
  if (modif && currentBoutique === 'local' && (currentVue === 'prod_boul' || currentVue === 'prod_tour') && typeof changeProductionDate === 'function') changeProductionDate(0);
}
function rlJour(d) { if (!rlState) return; rlState.iso = addDays(rlState.iso, d); rlState.detail = null; rlCharger(); }
function rlSet(k, v) {
  const s = rlState; if (!s) return;
  s[k] = !!v;
  try { localStorage.setItem(k === 'vides' ? 'lbdd_rl_vides_' + s.at : 'lbdd_rl_vt', v ? '1' : '0'); } catch (e) {}
  rlRender();
}
function rlAtelier(at) { if (!rlState || rlState.at === at) return; openRecapLocal(at, rlState.iso); }

async function rlCharger() {
  const s = rlState; if (!s) return;
  s.data = null; rlRender();
  const iso = s.iso, veille = addDays(iso, -1);
  const res = await Promise.all([
    supa.from('previs').select('boutique_id,product_id,qty,updated_by').eq('tenant_id', TENANT_ID).eq('boutique_id', 'saint-avertin').eq('service_date', iso),
    supa.from('reappros').select('id,boutique_id,product_id,commander,sent_at,updated_by').eq('tenant_id', TENANT_ID).in('boutique_id', ['veigne', 'tours', 'saint-avertin']).eq('service_date', iso),
    supa.from('sales').select('boutique_id,product_id,date,aprem,reste_j1,reste_j2').eq('tenant_id', TENANT_ID).eq('boutique_id', 'saint-avertin').in('date', [veille, iso]),
    supa.from('market_entries').select('*').eq('tenant_id', TENANT_ID).eq('service_date', iso),
    supa.from('special_orders').select('*').eq('tenant_id', TENANT_ID).eq('pickup_date', iso).neq('status', 'annulee'),
    supa.from('pro_orders').select('*, pro_order_items(*)').eq('tenant_id', TENANT_ID).eq('boutique_source', 'local').eq('date_livraison', iso).neq('statut', 'annule'),
    supa.from('veigne_pat_stock').select('product_id,stock_unit,unit_pieces').eq('tenant_id', TENANT_ID),
    supa.from('marche_commandes').select('*').eq('tenant_id', TENANT_ID).eq('service_date', iso)
  ]);
  if (rlState !== s || s.iso !== iso) return;
  const bad = res.slice(0, 7).find(function(r) { return r && r.error; });
  if (bad) showToast('Récap du Local : ' + bad.error.message, 'error');
  const d = { prev: {}, prevBy: {}, reap: { veigne: {}, tours: {}, 'saint-avertin': {} }, reste: {}, aprem: {}, mk: {}, mkCli: {}, mkIds: {}, spe: [], pros: res[5].data || [], vps: {} };
  (res[0].data || []).forEach(function(r) { d.prev[r.product_id] = r.qty == null ? null : parseQty(r.qty); d.prevBy[r.product_id] = r.updated_by; });
  (res[1].data || []).forEach(function(r) { if (d.reap[r.boutique_id]) d.reap[r.boutique_id][r.product_id] = r; });
  (res[2].data || []).forEach(function(r) {
    if (r.date === veille) d.reste[r.product_id] = (parseQty(r.reste_j1) || 0) + (parseQty(r.reste_j2) || 0);
    else if (!(r.aprem == null || r.aprem === '' || String(r.aprem) === '0')) d.aprem[r.product_id] = parseQty(r.aprem) || 0;
  });
  (res[3].data || []).forEach(function(r) { d.mkIds[r.market_id] = 1; (d.mk[r.market_id] = d.mk[r.market_id] || {})[r.product_id] = r; });
  ((res[7] && !res[7].error && res[7].data) || []).forEach(function(l) { d.mkIds[l.market_id] = 1; if (!l.product_id) return; const m = (d.mkCli[l.market_id] = d.mkCli[l.market_id] || {}); (m[l.product_id] = m[l.product_id] || []).push(l); });
  const dow = new Date(iso + 'T12:00').getDay();
  MARKET_IDS.forEach(function(mid) { if (MARKET_DAY_OF_WEEK[mid] === dow) d.mkIds[mid] = 1; });
  d.marches = MARKET_IDS.filter(function(mid) { return d.mkIds[mid]; });
  (res[6].data || []).forEach(function(v) { d.vps[v.product_id] = v; });
  const orders = res[4].data || [];
  if (orders.length) {
    const its = await specialItemsDe(orders.map(function(o) { return o.id; }));
    orders.forEach(function(o) { o.items = ((its && its.data) || []).filter(function(i) { return i.order_id === o.id; }); });
  }
  if (!adminPros.length) { try { await loadAdminPros(); } catch (e) {} }
  if (rlState !== s || s.iso !== iso) return;
  if (s.at === 'tour' && galEnVente()) { d.gal = galVT(await galLire(iso, 1), iso); if (rlState !== s || s.iso !== iso) return; }
  d.spe = orders;
  s.data = d;
  rlRender();
}

// Fiche commandable au Local par cette boutique (même règle que ses écrans de réassort)
function rlReapOk(p, shop) {
  if (!p || p.actif === false || pbExclu(p) || estGalette(p.id)) return false;   // v20.445 — galettes : gérées par les touriers (👑)
  const u = p.usage || 'reappro'; if (u !== 'reappro' && u !== 'both') return false;
  if (getProductSupply(p, shop) !== 'local') return false;
  if ((p.category === 'viennoiserie' || p.category === 'brioches_special') && p.tourier_actif === false) return false;
  return true;
}
// pièces par unité commandée (fiche en caisses / sacs / grilles, règle v20.350) ; boulangers : comme l'écran du jour
function rlMult(pid, shop) {
  const p = psProductsById()[pid]; if (!p) return 1;
  if (rlState.at === 'boul') return 1;
  return reapproCmdEnCaisses(p, shop) ? pbMult(p, rlState.data.vps) : 1;
}
function rlUnite(pid, shop) {
  const p = psProductsById()[pid];
  return p && rlState.at === 'tour' && reapproCmdEnCaisses(p, shop) ? (p.conditioning_unit || 'caisse') : 'pces';
}
function rlLignes() {
  const s = rlState, D = s.data, at = s.at, iso = s.iso;
  const byId = psProductsById();
  const rows = {};
  const row = function(key) { return rows[key] || (rows[key] = { key: key, p: byId[key], pv: false, reap: {}, mk: {}, mkPid: {}, cli: 0, cliDet: [], pro: 0, proDet: [] }); };
  const dans = function(p) { return psDansAtelier(p, 'local', at); };
  Object.keys(byId).forEach(function(id) {
    const p = byId[id];
    if (!p || p.actif === false || !dans(p)) return;
    const u = p.usage || 'reappro', vente = u === 'ventes' || u === 'both';
    const key = vente ? id : pbVenteKey(id);
    if (vente && getProductSupply(p, 'saint-avertin') === 'local') row(key).pv = true;
    ['veigne', 'tours', 'saint-avertin'].forEach(function(shop) {
      if (shop === 'saint-avertin' && at === 'boul') return;   // boulangers : St-Av = son prévis (+ après-midi), comme Prod. Boulangers
      if (!rlReapOk(p, shop)) return;
      const r = row(key), deja = D.reap[shop][id] && parseQty(D.reap[shop][id].commander) > 0;
      if (!r.reap[shop] || deja) r.reap[shop] = id;
    });
  });
  // marché du jour (v20.401 : seulement le marché de la date affichée)
  D.marches.forEach(function(mid) {
    Object.keys(D.mk[mid] || {}).forEach(function(pid) {
      const e = D.mk[mid][pid], p = byId[pid];
      const t = (+e.marche || 0) + (+e.commande || 0) + (+e.commande_tranchee || 0);
      if (!t || !p || !dans(p)) return;
      const r = row(pbVenteKey(pid));
      r.mk[mid] = (r.mk[mid] || 0) + t; r.mkPid[mid] = pid;
      r.mkDet = r.mkDet || {}; r.mkDet[mid] = { marche: +e.marche || 0, cmd: +e.commande || 0, tr: +e.commande_tranchee || 0, cli: ((D.mkCli[mid] || {})[pid] || []) };
    });
  });
  D.spe.forEach(function(o) {
    (o.items || []).forEach(function(it) {
      if (!it.product_id || getItemProductionShop(it, o) !== 'local') return;
      const p = byId[it.product_id]; if (!dans(p)) return;
      const q = parseQty(it.qty) || 0; if (!q) return;
      const r = row(pbVenteKey(it.product_id));
      r.cli += q;
      r.cliDet.push({ h: o.pickup_time ? String(o.pickup_time).slice(0, 5) : '', nom: o.customer_name || 'client', shop: o.origin_shop, q: q, note: [it.notes, o.notes].filter(Boolean).join(' · ') });
    });
  });
  D.pros.forEach(function(o) {
    const pro = (adminPros || []).find(function(x) { return x.id === o.pro_id; });
    (o.pro_order_items || []).forEach(function(it) {
      const p = byId[it.product_id]; if (!dans(p)) return;
      if (at === 'tour' && p.category !== 'viennoiserie' && p.category !== 'brioches_special') return;   // comme Prod. Touriers
      const q = Number(it.qty) || 0; if (!q) return;
      const r = row(pbVenteKey(it.product_id));
      r.pro += q; r.proDet.push({ nom: (pro ? pro.nom : o.pro_id) + (o.creneau === 'apres_midi' ? ' 🌇' : ''), q: q });
    });
  });
  Object.keys(D.gal || {}).forEach(function(pid) { if (byId[pid]) row(pid).gal = D.gal[pid]; });
  const by = RL_BY[at];
  return Object.keys(rows).map(function(k) {
    const r = rows[k];
    if (!r.p) r.p = byId[r.reap.veigne] || byId[r.reap.tours] || byId[r.reap['saint-avertin']] || { id: k, name: k, category: '' };
    r.mkQ = Object.keys(r.mk).reduce(function(a, m) { return a + r.mk[m]; }, 0);
    r.pvQ = r.pv ? (D.prev[k] || 0) : 0;
    r.apQ = at === 'boul' && r.pv ? (D.aprem[k] || 0) : 0;
    r.rq = {}; r.rp = {}; r.chef = { pv: r.pv && D.prevBy[k] === by };
    ['veigne', 'tours', 'saint-avertin'].forEach(function(shop) {
      const pid = r.reap[shop]; if (!pid) return;
      const x = D.reap[shop][pid];
      r.rq[shop] = x ? (parseQty(x.commander) || 0) : 0;
      r.rp[shop] = r.rq[shop] * rlMult(pid, shop);
      r.chef[shop] = !!(x && x.updated_by === by);
    });
    // St-Avertin : boulangers = prévis + après-midi ; touriers = le plus grand de prévis / réassort (v20.198), − reste d'hier
    const brut = at === 'tour' ? Math.max(r.pvQ, r.rp['saint-avertin'] || 0) : r.pvQ + r.apQ;
    let re = 0;
    if (brut) { re = D.reste[k] || 0; if (r.reap['saint-avertin'] && r.reap['saint-avertin'] !== k) re += D.reste[r.reap['saint-avertin']] || 0; re = Math.min(re, brut); }
    r.reste = re; r.saQ = brut - re;
    if (r.gal) { r.rp.veigne = r.gal.veigne; r.rp.tours = r.gal.tours; }
    r.vtQ = (r.rp.veigne || 0) + (r.rp.tours || 0);
    r.total = r.mkQ + r.saQ + (s.vt || galetteAFaire(k) ? r.vtQ : 0) + r.cli + r.pro;
    return r;
  }).filter(function(r) { return r.pv || r.gal || r.reap.veigne || r.reap.tours || r.reap['saint-avertin'] || r.mkQ || r.cli || r.pro; });
}
function rlTrier(L) {
  if (rlState.at === 'boul' && typeof planGroupBreads === 'function') {
    const g = planGroupBreads(L, function(r) { return r.p.name; });
    if (g) { const out = []; g.forEach(function(x) { out.push({ _sec: x.label, _col: x.color }); x.items.forEach(function(r) { out.push(r); }); }); return out; }
  }
  const catOrder = Object.keys(CAT_LABELS), out = [];
  L.slice().sort(function(a, b) {
    const ia = catOrder.indexOf(a.p.category), ib = catOrder.indexOf(b.p.category);
    return ia !== ib ? (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib) : String(a.p.name).localeCompare(String(b.p.name), 'fr');
  }).forEach(function(r, i, arr) { if (!i || arr[i - 1].p.category !== r.p.category) out.push({ _sec: CAT_LABELS[r.p.category] || r.p.category || 'Autre', _col: null }); out.push(r); });
  return out;
}
function rlCellIn(kind, shop, pid, v, chef, sous) {
  const s = rlState, ro = s.unlocked ? '' : ' readonly onclick="rlDeverrouiller()"';
  return '<td class="rp-ed' + (v ? ' has' : '') + (chef ? ' chef' : '') + '"><input type="text" inputmode="decimal" class="rp-in" data-kind="' + kind + '" data-shop="' + shop + '" data-pid="' + escapeHtml(pid) + '" value="' + (v ? escapeHtml(formatQty(v)) : '') + '" placeholder="0"' + ro
    + ' onchange="rlSaisir(\'' + kind + '\',\'' + shop + '\',\'' + escapeHtml(pid) + '\',this.value)" onfocus="this.select()">'
    + (sous || chef ? '<div class="rp-sous">' + (chef ? '✏️ chef ' : '') + escapeHtml(sous || '') + '</div>' : '') + '</td>';
}
function rlCols() {
  const s = rlState, c = [];
  if (s.data.marches.length) c.push('mk');
  c.push('pv');
  if (s.at === 'tour') c.push('sa');
  if (s.vt) c.push('ve', 'to');
  c.push('pro', 'cli');
  return c;
}
function rlMkNom() { return rlState.data.marches.map(function(m) { return MARKET_LABELS_SHORT[m] || m; }).join(' / '); }
function rlCellHtml(c, r) {
  const s = rlState, na = '<td class="rp-na">—</td>';
  if (c === 'mk') {
    const mid = s.data.marches[0], tap = ' onclick="rlMarche(\'' + escapeHtml(r.key) + '\')"';
    if (!r.mkQ) return '<td class="rp-ro cc-mk rp-tap"' + tap + '><span class="ps-zero">+</span></td>';
    const sub = s.data.marches.map(function(m) {
      const x = r.mkDet && r.mkDet[m]; if (!x) return '';
      const t = []; if (x.marche) t.push('stand ' + formatQty(x.marche)); if (x.cmd) t.push('cmd ' + formatQty(x.cmd)); if (x.tr) t.push(formatQty(x.tr) + ' 🔪');
      return (s.data.marches.length > 1 ? (MARKET_LABELS_SHORT[m] || m) + ' ' : '') + t.join(' · ') + (x.cli.length ? ' · 👤 ' + x.cli.length : '');
    }).filter(Boolean).join(' / ');
    return '<td class="rp-ro cc-mk has rp-tap"' + tap + ' title="Modifier dans la feuille de marché">🧺 ' + formatQty(r.mkQ) + ' ✏️<div class="rp-sous">' + escapeHtml(sub) + '</div></td>';
  }
  if (c === 'pv') {
    if (!r.pv) return na;
    const t = [];
    if (r.apQ) t.push('+ après-midi ' + formatQty(r.apQ));
    if (s.at === 'tour' && r.rp['saint-avertin'] && r.pvQ) t.push('le plus grand des deux');
    if (r.reste) t.push('− reste ' + formatQty(r.reste) + ' = ' + formatQty(r.saQ));
    return rlCellIn('pv', 'saint-avertin', r.key, r.pvQ, r.chef.pv, t.join(' '));
  }
  const shop = c === 'sa' ? 'saint-avertin' : c === 've' ? 'veigne' : c === 'to' ? 'tours' : null;
  if (shop) {
    const pid = r.reap[shop]; if (!pid) return na;
    const u = rlUnite(pid, shop), q = r.rq[shop];
    return rlCellIn('reap', shop, pid, q, r.chef[shop], u !== 'pces' ? u + (q ? ' = ' + formatQty(r.rp[shop]) + ' pces' : '') : '');
  }
  const sel = s.detail === r.key ? ' sel' : '', tap = (r.cli || r.pro) ? ' onclick="rlDetail(\'' + escapeHtml(r.key) + '\')"' : '';
  if (c === 'pro') return '<td class="rp-ro cc-pro' + (r.pro ? ' has rp-tap' : '') + sel + '"' + tap + '>' + (r.pro ? '💼 ' + formatQty(r.pro) : '<span class="ps-zero">—</span>') + '</td>';
  return '<td class="rp-ro cc-cmd' + (r.cli ? ' has rp-tap' : '') + sel + '"' + tap + '>' + (r.cli ? '⭐ ' + formatQty(r.cli) : '<span class="ps-zero">—</span>') + '</td>';
}
const RL_TH = {
  mk: function() { return '<th class="cc-mk">🧺 ' + escapeHtml(rlMkNom()) + '<br><span>marché du jour</span></th>'; },
  pv: function() { return '<th class="cc-sa">St-Av<br><span>prévis' + (rlState.at === 'boul' ? ' (+ ap.-midi)' : '') + '</span></th>'; },
  sa: function() { return '<th class="cc-sa">St-Av<br><span>réassort</span></th>'; },
  ve: function() { return '<th class="cc-ve">Veigné<br><span>réassort' + (rlState.at === 'tour' ? ' ❄️' : '') + '</span></th>'; },
  to: function() { return '<th class="cc-to">Tours<br><span>réassort' + (rlState.at === 'tour' ? ' ❄️' : '') + '</span></th>'; },
  pro: function() { return '<th class="cc-pro">💼 Pros</th>'; },
  cli: function() { return '<th class="cc-cmd">⭐ Clients</th>'; }
};
function rlRender() {
  const s = rlState; if (!s) return;
  let el = document.getElementById('rl-modal');
  if (!el) { el = document.createElement('div'); el.id = 'rl-modal'; el.className = 'modal-overlay'; document.body.appendChild(el); }
  const titre = s.at === 'tour' ? '🥐 Touriers' : '🥖 Boulangers';
  let h = '<div class="modal rp-box"><div class="modal-title" style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span>✏️ Récap du jour · Le Local · ' + titre + '</span>'
    + '<button type="button" class="btn-gold-sm" onclick="closeRecapLocal()">✕ Fermer</button></div>'
    + '<div class="rj-bar"><div class="rj-seg">' + [['boul', '🥖 Boulangers'], ['tour', '🥐 Touriers']].map(function(a) { return '<button type="button" class="' + (s.at === a[0] ? 'on' : '') + '" onclick="rlAtelier(\'' + a[0] + '\')">' + a[1] + '</button>'; }).join('') + '</div></div>'
    + '<div class="pw-week-nav"><button class="tour-btn" onclick="rlJour(-1)">◀</button><div><strong>' + escapeHtml(formatDateFr(s.iso)) + '</strong>' + (s.iso === todayISO() ? '<br><span>aujourd\'hui</span>' : '') + '</div><button class="tour-btn" onclick="rlJour(1)">▶</button></div>';
  if (!s.data) { el.innerHTML = h + '<div class="empty-state">Chargement…</div></div>'; el.classList.add('show'); return; }
  const L = rlLignes(), cols = rlCols();
  h += '<div class="rp-bar">'
    + (s.data.marches.length ? '<button type="button" class="btn-gold-sm" onclick="rlClientMarche()">👤 + Client marché</button>' : '')
    + '<input type="search" class="rp-q" placeholder="🔍 Chercher" value="' + escapeHtml(s.q) + '" oninput="rlChercher(this.value)">'
    + '<label class="rp-vides"><input type="checkbox"' + (s.vides ? ' checked' : '') + ' onchange="rlSet(\'vides\',this.checked)"> Seulement ce qui a un chiffre</label>'
    + (s.at === 'tour' ? '<label class="rp-vides"><input type="checkbox"' + (s.vt ? ' checked' : '') + ' onchange="rlSet(\'vt\',this.checked)"> ❄️ Réassorts surgelés Veigné / Tours (congélo)</label>' : '')
    + '<button type="button" class="btn-gold-sm" onclick="rlImprimer()">🖨 A4</button></div>';
  const tot = {}; cols.forEach(function(c) { tot[c] = 0; }); let all = 0;
  const qn = function(c, r) { return c === 'mk' ? r.mkQ : c === 'pv' ? r.saQ : c === 'sa' ? 0 : c === 've' ? (r.rp.veigne || 0) : c === 'to' ? (r.rp.tours || 0) : c === 'pro' ? r.pro : r.cli; };
  let t = '<table class="pw-grid rp-t"><thead><tr><th>Produit</th>' + cols.map(function(c) { return RL_TH[c](); }).join('') + '<th>Total<br><span>pièces</span></th></tr></thead><tbody>';
  const q = sansAccentsRp(s.q); let n = 0, sec = null;
  rlTrier(L).forEach(function(r) {
    if (r._sec) { sec = r; return; }
    cols.forEach(function(c) { tot[c] += qn(c, r); }); all += r.total;
    if (s.vides && !r.total) return;
    if (q && sansAccentsRp(r.p.name).indexOf(q) === -1) return;
    if (sec) { t += '<tr class="pw-site"><td colspan="' + (cols.length + 2) + '"' + (sec._col ? ' style="background:' + sec._col + ';color:#fff"' : '') + '>' + escapeHtml(sec._sec) + '</td></tr>'; sec = null; }
    n++;
    t += '<tr data-k="' + escapeHtml(r.key) + '"><td class="pw-name">' + escapeHtml(r.p.name) + '</td>' + cols.map(function(c) { return rlCellHtml(c, r); }).join('')
      + '<td class="pw-tot">' + (r.total ? formatQty(r.total) : '<span class="ps-zero">0</span>') + (galetteAFaire(r.key) && r.vtQ ? '<div class="rp-sous">dont Veigné / Tours ' + formatQty(r.vtQ) + '</div>' : '') + '</td></tr>';
    if (s.detail === r.key) {
      t += '<tr class="rp-det"><td colspan="' + (cols.length + 2) + '">' + r.cliDet.sort(function(a, b) { return a.h.localeCompare(b.h); }).map(function(c) {
        return '<div class="ps-dline"><span>⭐ ' + escapeHtml((c.h ? c.h + ' ' : '') + c.nom) + ' · retrait ' + escapeHtml(BOUTIQUE_NAMES[c.shop] || c.shop) + (c.note ? ' · <i>' + escapeHtml(c.note) + '</i>' : '') + '</span><span>' + formatQty(c.q) + '</span></div>';
      }).join('') + r.proDet.map(function(c) { return '<div class="ps-dline"><span>💼 ' + escapeHtml(c.nom) + '</span><span>' + formatQty(c.q) + '</span></div>'; }).join('') + '</td></tr>';
    }
  });
  if (!n) t += '<tr><td colspan="' + (cols.length + 2) + '" class="empty-state">Rien à afficher.</td></tr>';
  t += '<tr class="pw-foot"><td>Total pièces</td>' + cols.map(function(c) { return '<td>' + (c === 'sa' ? '' : formatQty(tot[c])) + '</td>'; }).join('') + '<td>' + formatQty(all) + '</td></tr></tbody></table>';
  h += '<div class="pw-grid-scroll">' + t + '</div>'
    + '<div class="pw-grid-hint" style="margin-top:8px">🧺 Un appui sur le marché = la ligne dans la feuille de marché : stand, commandes, <b>clients à la main</b> (+ Ajouter un client). '
    + 'St-Av : prévis du magasin en pièces' + (s.at === 'boul' ? ', + après-midi' : ', le plus grand avec son réassort') + ', − le reste d\'hier. Réassorts : dans l\'unité de la boutique'
    + (s.at === 'tour' ? ' (Veigné / Tours en caisses, sortis du congélo)' : '') + '. Un réassort modifié ici compte comme envoyé. « ✏️ chef » = chiffre posé par le chef, la boutique le voit. Pros et clients : lecture (un appui = le détail).</div>';
  el.innerHTML = h + '</div>';
  el.classList.add('show');
}
function rlChercher(v) {
  if (!rlState) return; rlState.q = v;
  const q = sansAccentsRp(v);
  document.querySelectorAll('#rl-modal .rp-t tbody tr[data-k]').forEach(function(tr) {
    const nm = tr.querySelector('.pw-name'); tr.style.display = !q || sansAccentsRp(nm && nm.textContent).indexOf(q) !== -1 ? '' : 'none';
  });
}
function rlDetail(k) { rlState.detail = rlState.detail === k ? null : k; rlRender(); }

async function rlDeverrouiller() {
  const s = rlState; if (!s || s.unlocked) return;
  if (!boutiqueCodesLoaded) { try { await loadBoutiqueCodes(); } catch (e) {} }
  const need = boutiqueCodes[RL_CODE[s.at]];
  const ok = await askCodeOuMaitre(s.at === 'tour' ? 'Code chef tourier' : 'Code chef boulanger', need ? [need] : []);
  if (!ok || rlState !== s) return;
  s.unlocked = true; rlRender();
}

async function rlSaisir(kind, shop, pid, raw) {
  const s = rlState; if (!s || !s.unlocked) return;
  const txt = String(raw || '').trim();
  const v = txt === '' ? null : parseQty(txt);
  if (v != null && (isNaN(v) || v < 0)) { showToast('Chiffre incorrect', 'error'); rlRender(); return; }
  const iso = s.iso, now = new Date().toISOString(), by = RL_BY[s.at];
  setSyncStatus('syncing');
  let err = null;
  if (kind === 'pv') {
    const r = await supa.from('previs').upsert({ tenant_id: TENANT_ID, boutique_id: 'saint-avertin', product_id: pid, service_date: iso, qty: v, updated_by: by, updated_at: now }, { onConflict: 'tenant_id,boutique_id,product_id,service_date' });
    err = r.error;
    if (!err) {
      s.data.prev[pid] = v; s.data.prevBy[pid] = by;
      if (typeof noelJourDe === 'function' && noelJourDe(iso)) noelPrevisSaisi(pid, 'saint-avertin', iso, v);   // jour de Noël : Prod Noël suit
    }
  } else {
    const ex = s.data.reap[shop][pid];
    const r = await supa.from('reappros').upsert({ tenant_id: TENANT_ID, boutique_id: shop, product_id: pid, service_date: iso, commander: v ? String(v) : null,
      supplier: 'local', sent_at: (ex && ex.sent_at) || now, updated_by: by, updated_at: now }, { onConflict: 'tenant_id,boutique_id,product_id,service_date' });
    err = r.error;
    if (!err) s.data.reap[shop][pid] = Object.assign({}, ex || {}, { boutique_id: shop, product_id: pid, commander: v ? String(v) : null, sent_at: (ex && ex.sent_at) || now, updated_by: by });
  }
  if (err) { setSyncStatus('error'); showToast(err.message, 'error'); return; }
  setSyncStatus('ok');
  s.modif = true;
  if (rlState === s) rlRender();
}

// 🧺 Marché : la feuille de marché (au-dessus du récap) sur la ligne du produit ; à la fermeture, le récap relit les chiffres
async function rlMarche(key) {
  const s = rlState; if (!s || !s.data) return;
  const ms = s.data.marches; if (!ms.length) return;
  const mid = ms.length > 1 ? await rlChoisirMarche() : ms[0];
  if (!mid) return;
  const r = rlLignes().find(function(x) { return x.key === key; });
  const pid = (r && r.mkPid[mid]) || key;
  s.feuille = true;
  await openMarcheFeuille(mid, s.iso);
  const p = (products || []).find(function(x) { return x.id === pid; });
  const fam = p ? marcheFamille(p, pid) : null;
  if (fam && marcheFeuille && marcheFeuille.fam !== fam) { marcheFeuille.fam = fam; renderMarcheFeuille(); }
  marcheFeuilleEditer(pid);
}
async function rlClientMarche() {
  const s = rlState; if (!s || !s.data || !s.data.marches.length) return;
  const mid = s.data.marches.length > 1 ? await rlChoisirMarche() : s.data.marches[0];
  if (!mid) return;
  s.feuille = true;
  await openMarcheFeuille(mid, s.iso);
  if (marcheFeuille) { marcheFeuille.fam = s.at === 'tour' ? 't' : 'pains'; renderMarcheFeuille(); }
  showToast('Touche le produit commandé (✏️), puis « 👤 + Ajouter un client »', 'sync');
}
function rlChoisirMarche() {
  return new Promise(function(res) {
    const ms = rlState.data.marches;
    const el = document.createElement('div'); el.className = 'mfe-ov'; el.id = 'rl-choix';
    el.innerHTML = '<div class="mfe"><div class="mfe-title">Quel marché ?</div><div class="mfe-liste">' + ms.map(function(m) { return '<button type="button" class="mfe-pick" data-m="' + m + '">' + escapeHtml(BOUTIQUE_NAMES[m] || m) + '</button>'; }).join('')
      + '</div><div class="mfe-foot"><button type="button" class="btn-grey" data-m="">Annuler</button></div></div>';
    el.addEventListener('click', function(e) { const b = e.target.closest('[data-m]'); if (!b) return; el.remove(); res(b.getAttribute('data-m') || null); });
    document.body.appendChild(el);
  });
}
function rlApresFeuille() { const s = rlState; if (!s || !s.feuille) return; s.feuille = false; s.modif = true; rlCharger(); }

function rlImprimer() {
  const s = rlState; if (!s || !s.data) return;
  const L = rlLignes().filter(function(r) { return r.total; });
  if (!L.length) { showToast('Rien à imprimer ce jour-là', 'error'); return; }
  const cols = rlCols().filter(function(c) { return c !== 'sa'; });
  const lbl = { mk: '🧺 ' + rlMkNom(), pv: 'St-Av', ve: 'Veigné', to: 'Tours', pro: '💼 Pros', cli: '⭐ Clients' };
  const qn = function(c, r) { return c === 'mk' ? r.mkQ : c === 'pv' ? r.saQ : c === 've' ? (r.rp.veigne || 0) : c === 'to' ? (r.rp.tours || 0) : c === 'pro' ? r.pro : r.cli; };
  let t = '';
  rlTrier(L).forEach(function(r) {
    if (r._sec) { t += '<tr class="c"><td colspan="' + (cols.length + 3) + '">' + escapeHtml(r._sec) + '</td></tr>'; return; }
    t += '<tr><td>' + escapeHtml(r.p.name) + '</td>' + cols.map(function(c) { const v = qn(c, r); return '<td class="' + c + '">' + (v ? formatQty(v) : '') + '</td>'; }).join('') + '<td class="t">' + formatQty(r.total) + '</td><td class="ok">☐</td></tr>';
    const cl = [];
    s.data.marches.forEach(function(m) { const x = r.mkDet && r.mkDet[m]; if (x) x.cli.forEach(function(c) { cl.push('🧺 ' + c.client + ' ' + formatQty(+c.qty || 0) + (c.tranche ? ' 🔪' : '')); }); });
    r.cliDet.forEach(function(c) { cl.push('⭐ ' + (c.h ? c.h + ' ' : '') + c.nom + ' ' + formatQty(c.q) + (c.note ? ' (' + c.note + ')' : '')); });
    if (cl.length) t += '<tr class="d"><td colspan="' + (cols.length + 3) + '">' + escapeHtml(cl.join(' · ')) + '</td></tr>';
  });
  const css = 'body{font-family:Georgia,serif;color:#3D2B1F}h1{font-size:18px;margin:0 0 4px}.s{font-size:11px;color:#6B4226;margin-bottom:8px}table{width:100%;border-collapse:collapse;font-size:12px}'
    + 'th,td{border:1px solid #CCB98A;padding:3px 5px;text-align:right}td:first-child,th:first-child{text-align:left}th{background:#FAF6EE}tr.c td{background:#EFE6D2;font-weight:700;text-align:left}'
    + 'tr.d td{text-align:left;font-size:10px;color:#8B6914;font-style:italic}td.t{font-weight:700}td.mk{color:#D4701A}td.pv{color:#1E8A8A}td.ve{color:#6B4FA0}td.to{color:#4A7C59}td.cli{color:#8B6914}td.pro{color:#2C5F8A}td.ok{text-align:center}';
  const html = '<style>' + css + '</style><h1>' + (s.at === 'tour' ? '🥐 Touriers' : '🥖 Boulangers') + ' · Le Local · ' + escapeHtml(formatDateFr(s.iso)) + '</h1><div class="s">En pièces · St-Av = à faire (restes d\'hier déduits) · imprimé le '
    + escapeHtml(new Date().toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) + '</div>'
    + '<table><thead><tr><th>Produit</th>' + cols.map(function(c) { return '<th>' + escapeHtml(lbl[c]) + '</th>'; }).join('') + '<th>Total</th><th>✓</th></tr></thead><tbody>' + t + '</tbody></table>';
  showToast('Dans la fenêtre d\'impression : choisir l\'imprimante A4 (pas la Brother)', 'sync');
  _printDocument(html, '@page { size: A4 portrait; margin: 10mm; }');
}
