/* ============================================================
   v20.428 — ✏️ Récap pâtisserie du jour (Phil, 21/12/2026 : « une fiche visuelle consultable et un récapitulatif modifiable par
   le chef pâtissier pour la pâtisserie (commande et prévis magasin) », « les trois boutiques », option A2).
   Ouvert depuis la grille 🗓️ Semaine de Veigné (appui sur un jour, ou bouton). Une ligne par gâteau (fiche vendue), colonnes :
     Veigné   = Prévis de Veigné (pièces)
     Tours    = commande Cmd Veigné Pât. de Tours (dans l'unité de la boutique : grilles ou pièces)
     St-Av    = Prévis de St-Av quand Veigné fabrique d'après lui (veigneFaitPrevisStAv), sinon sa commande Cmd Veigné Pât.
     ⭐ Cmd   = commandes clients faites à Veigné (lecture, détail d'un appui)
     💼 Pros  = commandes pros de Veigné (lecture)
   Regarder : libre. Modifier : code chef pâtissier (ou code maître), une fois par ouverture.
   Écrit avec updated_by = 'chef_pat' → « ✏️ chef » côté boutique tant qu'elle n'a pas retapé.
   Commande écrite par le chef = envoyée (sent_at) : elle apparaît dans Stock Pât. et le stock baisse comme à l'envoi.
   ============================================================ */
const RP_BY = 'chef_pat';
let rpState = null;   // { iso, data, unlocked, vides, q, detail }

function rpVide() { try { return localStorage.getItem('lbdd_rp_vides') === '1'; } catch (e) { return false; } }
function openRecapPat(iso) {
  rpState = { iso: iso || todayISO(), data: null, unlocked: false, vides: rpVide(), q: '', detail: null };
  rpCharger();
}
function closeRecapPat() {
  const el = document.getElementById('rp-modal'); if (el) el.classList.remove('show');
  const modif = rpState && rpState.modif;
  rpState = null;
  if (modif && psState && typeof loadProdSemaine === 'function') loadProdSemaine();
}
function rpJour(delta) { if (!rpState) return; rpState.iso = addDays(rpState.iso, delta); rpState.detail = null; rpCharger(); }

async function rpCharger() {
  const s = rpState; if (!s) return;
  s.data = null; rpRender();
  const iso = s.iso;
  const res = await Promise.all([
    supa.from('previs').select('boutique_id,product_id,qty,updated_by').eq('tenant_id', TENANT_ID).in('boutique_id', ['veigne', 'saint-avertin']).eq('service_date', iso),
    supa.from('reappros').select('id,boutique_id,product_id,commander,sent_at,updated_by').eq('tenant_id', TENANT_ID).in('boutique_id', ['tours', 'saint-avertin']).eq('service_date', iso),
    supa.from('special_orders').select('*').eq('tenant_id', TENANT_ID).eq('pickup_date', iso).neq('status', 'annulee'),
    supa.from('pro_orders').select('*, pro_order_items(*)').eq('tenant_id', TENANT_ID).eq('boutique_source', 'veigne').eq('date_livraison', iso).neq('statut', 'annule'),
    supa.from('veigne_pat_stock').select('*').eq('tenant_id', TENANT_ID)
  ]);
  if (rpState !== s || s.iso !== iso) return;
  const bad = res.find(function(r) { return r && r.error; });
  if (bad) showToast('Récap pâtisserie : ' + bad.error.message, 'error');
  const d = { prev: { veigne: {}, 'saint-avertin': {} }, prevBy: { veigne: {}, 'saint-avertin': {} }, reap: { tours: {}, 'saint-avertin': {} }, vps: {}, spe: [], pros: (res[3].data || []) };
  (res[0].data || []).forEach(function(r) { if (!d.prev[r.boutique_id]) return; d.prev[r.boutique_id][r.product_id] = r.qty == null ? null : parseQty(r.qty); d.prevBy[r.boutique_id][r.product_id] = r.updated_by; });
  (res[1].data || []).forEach(function(r) { if (d.reap[r.boutique_id]) d.reap[r.boutique_id][r.product_id] = r; });
  (res[4].data || []).forEach(function(v) { d.vps[v.product_id] = v; });
  const orders = res[2].data || [];
  if (orders.length) {
    const its = await specialItemsDe(orders.map(function(o) { return o.id; }));
    orders.forEach(function(o) { o.items = ((its && its.data) || []).filter(function(i) { return i.order_id === o.id; }); });
  }
  if (!adminPros.length) { try { await loadAdminPros(); } catch (e) {} }
  if (rpState !== s || s.iso !== iso) return;
  d.spe = orders;
  s.data = d;
  rpRender();
}

// Fiche de commande (Cmd Veigné Pât.) d'une boutique : même règle que son écran (catalogue du pâtissier, actif, boutique cochée)
function rpCmdOk(p, shop, vps) {
  if (!p || p.actif === false) return false;
  const u = p.usage || 'reappro'; if (u !== 'reappro' && u !== 'both') return false;
  if (getProductSupply(p, shop) !== 'veigne') return false;
  if (['patisserie_petits', 'patisserie_gros', 'gateaux_secs'].indexOf(p.category) === -1) return true;
  const v = vps[p.id];
  return !!v && v.actif !== false && patShopsOf(v).indexOf(shop) !== -1;
}
function rpLignes() {
  const s = rpState, D = s.data, iso = s.iso;
  const byId = psProductsById();
  const rows = {};
  const row = function(key) { return rows[key] || (rows[key] = { key: key, p: byId[key], ve: false, saPv: false, toPid: null, saPid: null, cli: 0, cliDet: [], pro: 0, proDet: [] }); };
  Object.keys(byId).forEach(function(id) {
    const p = byId[id];
    if (!p || p.actif === false || PS_PAT_CATS.indexOf(p.category) === -1) return;
    const u = p.usage || 'reappro', vente = u === 'ventes' || u === 'both';
    const key = vente ? id : pbVenteKey(id);
    if (vente) {
      if (getProductSupply(p, 'veigne') === 'on_site') row(key).ve = true;
      if (getProductSupply(p, 'saint-avertin') === 'veigne' && veigneFaitPrevisStAv(p, iso)) row(key).saPv = true;
    }
    ['tours', 'saint-avertin'].forEach(function(shop) {
      if (!rpCmdOk(p, shop, D.vps)) return;
      const r = row(key), f = shop === 'tours' ? 'toPid' : 'saPid';
      const deja = D.reap[shop][id] && parseQty(D.reap[shop][id].commander) > 0;   // la fiche qui a déjà une commande ce jour-là passe devant
      if (!r[f] || deja) r[f] = id;
    });
  });
  D.spe.forEach(function(o) {
    (o.items || []).forEach(function(it) {
      if (!it.product_id || getItemProductionShop(it, o) !== 'veigne') return;
      const p = byId[it.product_id]; if (!p || PS_PAT_CATS.indexOf(p.category) === -1) return;
      const q = parseQty(it.qty) || 0; if (!q) return;
      const r = row(pbVenteKey(it.product_id));
      r.cli += q;
      r.cliDet.push({ h: o.pickup_time ? String(o.pickup_time).slice(0, 5) : '', nom: o.customer_name || 'client', shop: o.origin_shop, q: q, note: [it.notes, o.notes].filter(Boolean).join(' · ') });
    });
  });
  D.pros.forEach(function(o) {
    const pro = (adminPros || []).find(function(x) { return x.id === o.pro_id; });
    (o.pro_order_items || []).forEach(function(it) {
      const p = byId[it.product_id]; if (!p || PS_PAT_CATS.indexOf(p.category) === -1) return;
      const q = Number(it.qty) || 0; if (!q) return;
      const r = row(pbVenteKey(it.product_id));
      r.pro += q; r.proDet.push({ nom: pro ? pro.nom : o.pro_id, q: q });
    });
  });
  const mult = function(pid) { return pid ? pbMult(byId[pid], D.vps) : 1; };
  return Object.keys(rows).map(function(k) {
    const r = rows[k];
    if (!r.p) r.p = byId[r.toPid] || byId[r.saPid] || { id: k, name: k, category: '' };
    r.veQ = r.ve ? (D.prev.veigne[k] || 0) : 0;
    r.toRow = r.toPid ? D.reap.tours[r.toPid] : null;
    r.toQ = r.toRow ? (parseQty(r.toRow.commander) || 0) : 0;
    r.toM = mult(r.toPid);
    r.saRow = r.saPid ? D.reap['saint-avertin'][r.saPid] : null;
    r.saCmdQ = r.saRow ? (parseQty(r.saRow.commander) || 0) : 0;
    r.saM = mult(r.saPid);
    r.saPvQ = r.saPv ? (D.prev['saint-avertin'][k] || 0) : 0;
    r.saPieces = Math.max(r.saPvQ, r.saCmdQ * r.saM);   // même besoin par deux chemins : le plus grand (v20.392)
    r.total = r.veQ + r.toQ * r.toM + r.saPieces + r.cli + r.pro;
    r.chef = { ve: D.prevBy.veigne[k] === RP_BY, sa: r.saPv ? D.prevBy['saint-avertin'][k] === RP_BY : !!(r.saRow && r.saRow.updated_by === RP_BY), to: !!(r.toRow && r.toRow.updated_by === RP_BY) };
    return r;
  }).filter(function(r) { return r.ve || r.saPv || r.toPid || r.saPid || r.cli || r.pro; });
}
function rpUnite(pid) {
  const v = rpState.data.vps[pid];
  return v && v.stock_unit && v.stock_unit !== 'piece' ? (v.stock_unit === 'grille' ? 'gr.' : v.stock_unit) : 'pces';
}
function rpInput(kind, r) {
  const s = rpState, ro = s.unlocked ? '' : ' readonly onclick="rpDeverrouiller()"';
  let v, pid, sous = '', chef;
  if (kind === 've') { if (!r.ve) return '<td class="rp-na">—</td>'; v = r.veQ; pid = r.key; chef = r.chef.ve; }
  else if (kind === 'to') { if (!r.toPid) return '<td class="rp-na">—</td>'; v = r.toQ; pid = r.toPid; chef = r.chef.to; if (r.toM > 1) sous = rpUnite(pid) + (v ? ' = ' + formatQty(v * r.toM) : ''); }
  else {
    if (r.saPv) { v = r.saPvQ; pid = r.key; chef = r.chef.sa; if (r.saCmdQ) sous = '+ cmd ' + formatQty(r.saCmdQ * r.saM) + ' → le plus grand'; kind = 'saPv'; }
    else if (r.saPid) { v = r.saCmdQ; pid = r.saPid; chef = r.chef.sa; if (r.saM > 1) sous = rpUnite(pid) + (v ? ' = ' + formatQty(v * r.saM) : ''); kind = 'saCmd'; }
    else return '<td class="rp-na">—</td>';
  }
  return '<td class="rp-ed' + (v ? ' has' : '') + (chef ? ' chef' : '') + '"><input type="text" inputmode="numeric" class="rp-in" data-k="' + escapeHtml(r.key) + '" data-kind="' + kind + '" value="' + (v ? escapeHtml(formatQty(v)) : '') + '" placeholder="0"' + ro
    + ' onchange="rpSaisir(\'' + kind + '\',\'' + escapeHtml(pid) + '\',this.value)" onfocus="this.select()">'
    + (sous || chef ? '<div class="rp-sous">' + (chef ? '✏️ chef ' : '') + escapeHtml(sous) + '</div>' : '') + '</td>';
}
function rpRender() {
  const s = rpState; if (!s) return;
  let el = document.getElementById('rp-modal');
  if (!el) { el = document.createElement('div'); el.id = 'rp-modal'; el.className = 'modal-overlay'; document.body.appendChild(el); }
  let h = '<div class="modal rp-box"><div class="modal-title" style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span>✏️ Récap pâtisserie · Veigné, Tours, St-Avertin</span>'
    + '<button type="button" class="btn-gold-sm" onclick="closeRecapPat()">✕ Fermer</button></div>'
    + '<div class="pw-week-nav"><button class="tour-btn" onclick="rpJour(-1)">◀</button><div><strong>' + escapeHtml(formatDateFr(s.iso)) + '</strong>' + (s.iso === todayISO() ? '<br><span>aujourd\'hui</span>' : '') + '</div><button class="tour-btn" onclick="rpJour(1)">▶</button></div>';
  if (!s.data) { el.innerHTML = h + '<div class="empty-state">Chargement…</div></div>'; el.classList.add('show'); return; }
  const L = rpLignes();
  h += '<div class="rp-bar">' + (s.unlocked ? '<span class="rp-ok">🔓 Modification ouverte</span>' : '<button type="button" class="btn-gold-sm" onclick="rpDeverrouiller()">🔒 Modifier (code chef pâtissier)</button>')
    + '<input type="search" class="rp-q" placeholder="🔍 Chercher" value="' + escapeHtml(s.q) + '" oninput="rpChercher(this.value)">'
    + '<label class="rp-vides"><input type="checkbox"' + (s.vides ? ' checked' : '') + ' onchange="rpVides(this.checked)"> Seulement ce qui a un chiffre</label>'
    + '<button type="button" class="btn-gold-sm" onclick="rpImprimer()">🖨 A4</button></div>';
  const catOrder = Object.keys(CAT_LABELS);
  const list = L.slice().sort(function(a, b) {
    const ia = catOrder.indexOf(a.p.category), ib = catOrder.indexOf(b.p.category);
    if (ia !== ib) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    return String(a.p.name).localeCompare(String(b.p.name), 'fr');
  });
  const tot = { ve: 0, to: 0, sa: 0, cli: 0, pro: 0, all: 0 };
  let t = '<table class="pw-grid rp-t"><thead><tr><th>Produit</th><th class="cc-ve">Veigné<br><span>prévis</span></th><th class="cc-to">Tours<br><span>commande</span></th><th class="cc-sa">St-Av<br><span>prévis / cmd</span></th><th class="cc-cmd">⭐ Clients</th><th class="cc-pro">💼 Pros</th><th>Total<br><span>pièces</span></th></tr></thead><tbody>';
  let cat = null, n = 0;
  const q = sansAccentsRp(s.q);
  list.forEach(function(r) {
    tot.ve += r.veQ; tot.to += r.toQ * r.toM; tot.sa += r.saPieces; tot.cli += r.cli; tot.pro += r.pro; tot.all += r.total;
    if (s.vides && !r.total) return;
    if (q && sansAccentsRp(r.p.name).indexOf(q) === -1) return;
    n++;
    if (r.p.category !== cat) { cat = r.p.category; t += '<tr class="pw-site"><td colspan="7">' + escapeHtml(CAT_LABELS[cat] || cat || 'Autre') + '</td></tr>'; }
    const sel = s.detail === r.key;
    t += '<tr data-k="' + escapeHtml(r.key) + '"><td class="pw-name">' + escapeHtml(r.p.name) + '</td>' + rpInput('ve', r) + rpInput('to', r) + rpInput('sa', r)
      + '<td class="rp-ro cc-cmd' + (r.cli ? ' has rp-tap' : '') + (sel ? ' sel' : '') + '"' + (r.cli || r.pro ? ' onclick="rpDetail(\'' + escapeHtml(r.key) + '\')"' : '') + '>' + (r.cli ? '⭐ ' + formatQty(r.cli) : '<span class="ps-zero">—</span>') + '</td>'
      + '<td class="rp-ro cc-pro' + (r.pro ? ' has rp-tap' : '') + '"' + (r.cli || r.pro ? ' onclick="rpDetail(\'' + escapeHtml(r.key) + '\')"' : '') + '>' + (r.pro ? '💼 ' + formatQty(r.pro) : '<span class="ps-zero">—</span>') + '</td>'
      + '<td class="pw-tot">' + (r.total ? formatQty(r.total) : '<span class="ps-zero">0</span>') + '</td></tr>';
    if (sel) {
      t += '<tr class="rp-det"><td colspan="7">' + r.cliDet.sort(function(a, b) { return a.h.localeCompare(b.h); }).map(function(c) {
        return '<div class="ps-dline"><span>⭐ ' + escapeHtml((c.h ? c.h + ' ' : '') + c.nom) + ' · retrait ' + escapeHtml(BOUTIQUE_NAMES[c.shop] || c.shop) + (c.note ? ' · <i>' + escapeHtml(c.note) + '</i>' : '') + '</span><span>' + formatQty(c.q) + '</span></div>';
      }).join('') + r.proDet.map(function(c) { return '<div class="ps-dline"><span>💼 ' + escapeHtml(c.nom) + '</span><span>' + formatQty(c.q) + '</span></div>'; }).join('') + '</td></tr>';
    }
  });
  if (!n) t += '<tr><td colspan="7" class="empty-state">Rien à afficher.</td></tr>';
  t += '<tr class="pw-foot"><td>Total pièces</td><td>' + formatQty(tot.ve) + '</td><td>' + formatQty(tot.to) + '</td><td>' + formatQty(tot.sa) + '</td><td>' + formatQty(tot.cli) + '</td><td>' + formatQty(tot.pro) + '</td><td>' + formatQty(tot.all) + '</td></tr></tbody></table>';
  h += '<div class="pw-grid-scroll">' + t + '</div>'
    + '<div class="pw-grid-hint" style="margin-top:8px">Veigné et St-Av : prévis du magasin en pièces (les restes d\'hier sont déduits sur l\'écran « À produire »). Tours et St-Av : commande Cmd Veigné Pât. dans l\'unité de la boutique (gr. = grilles). '
    + 'Une commande modifiée ici compte comme envoyée. « ✏️ chef » = chiffre posé par le chef, la boutique le voit sur son écran. Un appui sur ⭐ ou 💼 = le détail.</div>';
  el.innerHTML = h + '</div>';
  el.classList.add('show');
}
function sansAccentsRp(v) { return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
function rpChercher(v) {
  if (!rpState) return; rpState.q = v;
  const q = sansAccentsRp(v);
  // filtre sans re-rendu (le clavier reste ouvert)
  document.querySelectorAll('#rp-modal .rp-t tbody tr[data-k]').forEach(function(tr) {
    const nm = tr.querySelector('.pw-name'); tr.style.display = !q || sansAccentsRp(nm && nm.textContent).indexOf(q) !== -1 ? '' : 'none';
  });
}
function rpVides(on) { try { localStorage.setItem('lbdd_rp_vides', on ? '1' : '0'); } catch (e) {} rpState.vides = !!on; rpRender(); }
function rpDetail(k) { rpState.detail = rpState.detail === k ? null : k; rpRender(); }

async function rpDeverrouiller() {
  const s = rpState; if (!s || s.unlocked) return;
  if (!boutiqueCodesLoaded) { try { await loadBoutiqueCodes(); } catch (e) {} }
  const need = boutiqueCodes['veigne_pat_chef'];
  const ok = await askCodeOuMaitre('Code chef pâtissier', need ? [need] : []);
  if (!ok || rpState !== s) return;
  s.unlocked = true; rpRender();
}

async function rpSaisir(kind, pid, raw) {
  const s = rpState; if (!s || !s.unlocked) return;
  const txt = String(raw || '').trim();
  const v = txt === '' ? null : parseQty(txt);
  if (v != null && (isNaN(v) || v < 0)) { showToast('Chiffre incorrect', 'error'); rpRender(); return; }
  const iso = s.iso, now = new Date().toISOString();
  setSyncStatus('syncing');
  let err = null;
  if (kind === 've' || kind === 'saPv') {
    const shop = kind === 've' ? 'veigne' : 'saint-avertin';
    const r = await supa.from('previs').upsert({ tenant_id: TENANT_ID, boutique_id: shop, product_id: pid, service_date: iso, qty: v, updated_by: RP_BY, updated_at: now }, { onConflict: 'tenant_id,boutique_id,product_id,service_date' });
    err = r.error;
    if (!err) {
      s.data.prev[shop][pid] = v; s.data.prevBy[shop][pid] = RP_BY;
      if (typeof noelJourDe === 'function' && noelJourDe(iso)) noelPrevisSaisi(pid, shop, iso, v);   // jour de Noël : Prod Noël suit
    }
  } else {
    const shop = kind === 'to' ? 'tours' : 'saint-avertin';
    const ex = s.data.reap[shop][pid];
    const r = await supa.from('reappros').upsert({ tenant_id: TENANT_ID, boutique_id: shop, product_id: pid, service_date: iso, commander: v ? String(v) : null,
      supplier: 'veigne', sent_at: (ex && ex.sent_at) || now, updated_by: RP_BY, updated_at: now }, { onConflict: 'tenant_id,boutique_id,product_id,service_date' });
    err = r.error;
    if (!err) {
      s.data.reap[shop][pid] = Object.assign({}, ex || {}, { boutique_id: shop, product_id: pid, commander: v ? String(v) : null, sent_at: (ex && ex.sent_at) || now, updated_by: RP_BY });
      if (typeof patDecompteEnvoi === 'function') { try { await patDecompteEnvoi(shop, iso, [pid]); } catch (e) {} }   // le stock du pâtissier suit, comme à l'envoi
    }
  }
  if (err) { setSyncStatus('error'); showToast(err.message, 'error'); return; }
  setSyncStatus('ok');
  s.modif = true;
  if (rpState === s) rpRender();
}

function rpImprimer() {
  const s = rpState; if (!s || !s.data) return;
  const L = rpLignes().filter(function(r) { return r.total; });
  if (!L.length) { showToast('Rien à imprimer ce jour-là', 'error'); return; }
  const catOrder = Object.keys(CAT_LABELS);
  L.sort(function(a, b) { const ia = catOrder.indexOf(a.p.category), ib = catOrder.indexOf(b.p.category); return ia !== ib ? (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib) : String(a.p.name).localeCompare(String(b.p.name), 'fr'); });
  const cell = function(n) { return n ? formatQty(n) : ''; };
  let cat = null, t = '';
  L.forEach(function(r) {
    if (r.p.category !== cat) { cat = r.p.category; t += '<tr class="c"><td colspan="8">' + escapeHtml(CAT_LABELS[cat] || cat || 'Autre') + '</td></tr>'; }
    t += '<tr><td>' + escapeHtml(r.p.name) + '</td><td>' + cell(r.veQ) + '</td><td>' + cell(r.toQ * r.toM) + '</td><td>' + cell(r.saPieces) + '</td><td class="cmd">' + cell(r.cli) + '</td><td class="pro">' + cell(r.pro) + '</td><td class="t">' + formatQty(r.total) + '</td><td class="ok">☐</td></tr>';
    if (r.cliDet.length) t += '<tr class="d"><td colspan="8">⭐ ' + r.cliDet.map(function(c) { return escapeHtml((c.h ? c.h + ' ' : '') + c.nom + ' ' + formatQty(c.q) + (c.note ? ' (' + c.note + ')' : '')); }).join(' · ') + '</td></tr>';
  });
  const css = 'body{font-family:Georgia,serif;color:#3D2B1F}h1{font-size:18px;margin:0 0 4px}.s{font-size:11px;color:#6B4226;margin-bottom:8px}table{width:100%;border-collapse:collapse;font-size:12px}'
    + 'th,td{border:1px solid #CCB98A;padding:3px 5px;text-align:right}td:first-child,th:first-child{text-align:left}th{background:#FAF6EE}tr.c td{background:#EFE6D2;font-weight:700;text-align:left}'
    + 'tr.d td{text-align:left;font-size:10px;color:#8B6914;font-style:italic}td.t{font-weight:700}td.cmd{color:#8B6914}td.pro{color:#2C5F8A}td.ok{text-align:center}'
    + 'th.ve{color:#6B4FA0}th.to{color:#4A7C59}th.sa{color:#1E8A8A}';
  const html = '<style>' + css + '</style><h1>🍰 Récap pâtisserie · ' + escapeHtml(formatDateFr(s.iso)) + '</h1><div class="s">Fait à Veigné pour Veigné, Tours et St-Avertin · en pièces · imprimé le '
    + escapeHtml(new Date().toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) + '</div>'
    + '<table><thead><tr><th>Produit</th><th class="ve">Veigné</th><th class="to">Tours</th><th class="sa">St-Av</th><th>⭐ Clients</th><th>💼 Pros</th><th>Total</th><th>✓</th></tr></thead><tbody>' + t + '</tbody></table>';
  showToast('Dans la fenêtre d\'impression : choisir l\'imprimante A4 (pas la Brother)', 'sync');
  _printDocument(html, '@page { size: A4 portrait; margin: 10mm; }');
}
