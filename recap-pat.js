/* ============================================================
   v20.428 — ✏️ Récap pâtisserie du jour (Phil, 21/12/2026 : « une fiche visuelle consultable et un récapitulatif modifiable par
   le chef pâtissier pour la pâtisserie (commande et prévis magasin) », « les trois boutiques », option A2).
   Ouvert depuis la grille 🗓️ Semaine de Veigné (appui sur un jour, ou bouton). Une ligne par gâteau (fiche vendue), colonnes :
     Veigné   = Prévis de Veigné (pièces)
     Tours    = commande Cmd Veigné Pât. de Tours (dans l'unité de la boutique : grilles ou pièces)
     St-Av    = Prévis de St-Av quand Veigné fabrique d'après lui (veigneFaitPrevisStAv), sinon sa commande Cmd Veigné Pât.
     ⭐       = commandes clients faites à Veigné, SOUS la case du magasin de retrait (v20.435, Phil : « juste en dessous »), bûches
                de la carte de Noël comprises (lecture, détail d'un appui) ; « = N » = vitrine + clients du magasin
     💼 Pros  = commandes pros de Veigné (lecture)
   Regarder et modifier : sans code (v20.431, Phil : « enlève-le »).
   Écrit avec updated_by = 'chef_pat' → « ✏️ chef » côté boutique tant qu'elle n'a pas retapé.
   Commande écrite par le chef = envoyée (sent_at) : elle apparaît dans Stock Pât. et le stock baisse comme à l'envoi.
   ============================================================ */
const RP_BY = 'chef_pat';
let rpState = null;   // { iso, data, unlocked, vides, q, detail }

function rpVide() { try { return localStorage.getItem('lbdd_rp_vides') === '1'; } catch (e) { return false; } }
function openRecapPat(iso) {
  rpState = { iso: iso || todayISO(), data: null, unlocked: true, vides: rpVide(), q: '', detail: null };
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
    supa.from('veigne_pat_stock').select('*').eq('tenant_id', TENANT_ID),
    supa.from('market_entries').select('*').eq('tenant_id', TENANT_ID).eq('service_date', iso),
    supa.from('marche_commandes').select('*').eq('tenant_id', TENANT_ID).eq('service_date', iso)
  ]);
  if (rpState !== s || s.iso !== iso) return;
  const bad = res.slice(0, 6).find(function(r) { return r && r.error; });
  if (bad) showToast('Récap pâtisserie : ' + bad.error.message, 'error');
  const d = { prev: { veigne: {}, 'saint-avertin': {} }, prevBy: { veigne: {}, 'saint-avertin': {} }, reap: { tours: {}, 'saint-avertin': {} }, vps: {}, spe: [], pros: (res[3].data || []), mk: {}, mkCli: [] };
  (res[0].data || []).forEach(function(r) { if (!d.prev[r.boutique_id]) return; d.prev[r.boutique_id][r.product_id] = r.qty == null ? null : parseQty(r.qty); d.prevBy[r.boutique_id][r.product_id] = r.updated_by; });
  (res[1].data || []).forEach(function(r) { if (d.reap[r.boutique_id]) d.reap[r.boutique_id][r.product_id] = r; });
  (res[4].data || []).forEach(function(v) { d.vps[v.product_id] = v; });
  const dow = new Date(iso + 'T12:00').getDay();
  MARKET_IDS.forEach(function(mid) { if (MARKET_DAY_OF_WEEK[mid] === dow) d.mk[mid] = {}; });
  (res[5].data || []).forEach(function(e) { (d.mk[e.market_id] = d.mk[e.market_id] || {})[e.product_id] = e; });
  d.mkCli = (res[6] && !res[6].error && res[6].data) || [];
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
// v20.435 — commandes clients par magasin de retrait ; bûches de la carte de Noël (sans fiche) rattachées à leur fiche vitrine
function rpItemPid(it, byId) {
  if (it.product_id) return it.product_id;
  const k = typeof noelCleItem === 'function' ? noelCleItem(it) : null;
  return k && /^noel_buche/.test(k) && byId[k] ? k : null;
}
function rpShopK(shop) { return shop === 'veigne' ? 've' : shop === 'tours' ? 'to' : shop === 'saint-avertin' ? 'sa' : 'au'; }
function rpCliAdd(r, it, o, q) {
  const k = rpShopK(o.origin_shop);
  r.cli += q; r.cliSh[k] += q;
  r.cliDet.push({ h: o.pickup_time ? String(o.pickup_time).slice(0, 5) : '', nom: o.customer_name || 'client', shop: o.origin_shop, k: k, q: q, note: rpNote(it, o) });
}
// Commandes faites à Veigné sans fiche ni ligne de petits fours (Mont-Blanc, pain d'épices, texte libre) : une ligne par nom, en lecture
function rpAutres() {
  const D = rpState.data, byId = psProductsById(), rows = {};
  D.spe.forEach(function(o) {
    (o.items || []).forEach(function(it) {
      if (it.product_id || rpItemPid(it, byId) || getItemProductionShop(it, o) !== 'veigne') return;
      const nom = String(it.product_name_custom || '').trim(); if (!nom) return;
      if (RP_FOURS.some(function(f) { return f.re.test(nom); })) return;
      const q = parseQty(it.qty) || 0; if (!q) return;
      const k = 'x:' + sansAccentsRp(nom).replace(/[^a-z0-9]+/g, '_');
      const r = rows[k] || (rows[k] = { key: k, p: { name: nom, category: '_autres' }, cli: 0, cliSh: { ve: 0, to: 0, sa: 0, au: 0 }, cliDet: [], pro: 0, proDet: [], chef: {}, veQ: 0, toQ: 0, toM: 1, saPieces: 0 });
      rpCliAdd(r, it, o, q); r.total = r.cli;
    });
  });
  return Object.keys(rows).map(function(k) { rows[k].cliDet.sort(function(a, b) { return a.h.localeCompare(b.h); }); return rows[k]; }).sort(function(a, b) { return a.p.name.localeCompare(b.p.name, 'fr'); });
}
function rpLignes() {
  const s = rpState, D = s.data, iso = s.iso;
  const byId = psProductsById();
  const rows = {};
  const row = function(key) { return rows[key] || (rows[key] = { key: key, p: byId[key], ve: false, saPv: false, toPid: null, saPid: null, cli: 0, cliSh: { ve: 0, to: 0, sa: 0, au: 0 }, cliDet: [], pro: 0, proDet: [] }); };
  Object.keys(byId).forEach(function(id) {
    const p = byId[id];
    if (!p || p.actif === false || PS_PAT_CATS.indexOf(p.category) === -1 || petitFourVeigne(id)) return;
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
      const pid = rpItemPid(it, byId);
      if (!pid || petitFourVeigne(pid) || getItemProductionShop(it, o) !== 'veigne') return;
      const p = byId[pid]; if (!p || PS_PAT_CATS.indexOf(p.category) === -1) return;
      const q = parseQty(it.qty) || 0; if (!q) return;
      rpCliAdd(row(pbVenteKey(pid)), it, o, q);
    });
  });
  D.pros.forEach(function(o) {
    const pro = (adminPros || []).find(function(x) { return x.id === o.pro_id; });
    (o.pro_order_items || []).forEach(function(it) {
      const p = byId[it.product_id]; if (!p || petitFourVeigne(it.product_id) || PS_PAT_CATS.indexOf(p.category) === -1) return;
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
    r.cliDet.sort(function(a, b) { return a.h.localeCompare(b.h); });
    r.chef = { ve: D.prevBy.veigne[k] === RP_BY, sa: r.saPv ? D.prevBy['saint-avertin'][k] === RP_BY : !!(r.saRow && r.saRow.updated_by === RP_BY), to: !!(r.toRow && r.toRow.updated_by === RP_BY) };
    return r;
  }).filter(function(r) { return r.ve || r.saPv || r.toPid || r.saPid || r.cli || r.pro; });
}

/* v20.432 — 🍡 Petits fours (Phil, 22/12/2026, option A) : une ligne par plateau, la fiche et le produit de la carte de Noël ensemble.
   Magasins (prévis) modifiables ici, marché modifiable dans la feuille 🧺 (un appui), clients et pros en lecture. Tout est fait à Veigné. */
const RP_FOURS = [
  { k: 'plateau_mini_sucres_16_p_t9iz', n: 'Mignardises sucrées x16', g: 'Sucrés', re: /(mignardise|mini.? sucr).*16/i },
  { k: 'plateau_mini_sucres_9_pi_i3sk', n: 'Mignardises sucrées x9', g: 'Sucrés', re: /(mignardise|mini.? sucr).*(^|[^0-9])9([^0-9]|$)/i },
  { k: 'plateau_douceurs_d3de', n: 'Plateau douceurs', g: 'Sucrés', re: /plateau.*douceur/i },
  { k: 'truffettes_sachet_150_g_mqqe', n: 'Truffettes (sachet 150 g)', g: 'Sucrés', re: /truffette/i },
  { k: 'plateau_minis_sales_x25_oo4t', n: 'Minis salés / feuilletés x25', g: 'Salés', re: /mini.?s? (feuillet|sal[ée])/i },
  { k: 'pf_bouchees', n: 'Bouchées à la reine', g: 'Salés', re: /bouch[ée]es? (à|a) la reine/i, carte: true }   // carte de Noël seulement : pas de fiche magasin, celles du marché sont faites au Local
];
// v20.433 — la note de la COMMANDE vaut pour tous ses produits (« Baguettes bien blanches » d'un client qui a aussi des bouchées) : on le dit
function rpNote(it, o) { return [it.notes, o.notes ? 'note de toute la commande : « ' + o.notes + ' »' : ''].filter(Boolean).join(' · '); }
function rpFours() {
  const D = rpState.data, byId = psProductsById();
  return RP_FOURS.map(function(f) {
    const p = byId[f.k], ok = !f.carte && !!p && p.actif !== false;
    const r = { key: f.k, f: f, p: { name: f.n }, ve: ok, saPv: ok, toPid: ok ? f.k : null, toM: 1, toRow: ok ? D.reap.tours[f.k] : null, cli: 0, cliSh: { ve: 0, to: 0, sa: 0, au: 0 }, cliDet: [], pro: 0, proDet: [], mk: {}, mkQ: 0, saCmdQ: 0, saM: 1 };
    r.veQ = ok ? (D.prev.veigne[f.k] || 0) : 0;
    r.toQ = r.toRow ? (parseQty(r.toRow.commander) || 0) : 0;   // v20.433 — Tours : une commande à Veigné, comme les gâteaux
    r.saPvQ = ok ? (D.prev['saint-avertin'][f.k] || 0) : 0;
    r.chef = { ve: D.prevBy.veigne[f.k] === RP_BY, sa: D.prevBy['saint-avertin'][f.k] === RP_BY, to: !!(r.toRow && r.toRow.updated_by === RP_BY) };
    D.spe.forEach(function(o) {
      (o.items || []).forEach(function(it) {
        if (it.product_id ? it.product_id !== f.k : !f.re.test(it.product_name_custom || '')) return;
        if (getItemProductionShop(it, o) !== 'veigne') return;
        const q = parseQty(it.qty) || 0; if (!q) return;
        rpCliAdd(r, it, o, q);
      });
    });
    r.cliDet.sort(function(a, b) { return a.h.localeCompare(b.h); });
    if (!f.carte) {
      D.pros.forEach(function(o) {
        const pro = (adminPros || []).find(function(x) { return x.id === o.pro_id; });
        (o.pro_order_items || []).forEach(function(it) {
          const q = it.product_id === f.k ? Number(it.qty) || 0 : 0; if (!q) return;
          r.pro += q; r.proDet.push({ nom: pro ? pro.nom : o.pro_id, q: q });
        });
      });
      Object.keys(D.mk).forEach(function(mid) {
        const e = D.mk[mid][f.k] || {};
        const m = parseQty(e.marche) || 0, c = (parseQty(e.commande) || 0) + (parseQty(e.commande_tranchee) || 0);
        r.mk[mid] = { marche: m, cmd: c, q: m + c, cli: D.mkCli.filter(function(l) { return l.market_id === mid && l.product_id === f.k; }) };
        r.mkQ += m + c;
      });
    }
    r.total = r.veQ + r.toQ + r.saPvQ + r.mkQ + r.cli + r.pro;
    return r;
  });
}
function rpFoursHtml() {
  const s = rpState, mids = Object.keys(s.data.mk), q = sansAccentsRp(s.q), nb = 6 + (mids.length ? 1 : 0);
  const L = rpFours().filter(function(r) { return (!s.vides || r.total) && (!q || sansAccentsRp(r.p.name).indexOf(q) !== -1); });
  let h = '<div class="rp-pf-titre">🍡 Petits fours · en plateaux</div><div class="pw-grid-scroll" style="margin-bottom:14px"><table class="pw-grid rp-t rp-pf"><thead><tr><th>Plateau</th><th class="cc-ve">Veigné<br><span>prévis</span></th><th class="cc-to">Tours<br><span>commande</span></th><th class="cc-sa">St-Av<br><span>prévis</span></th>'
    + (mids.length ? '<th class="cc-mk">🧺 Marché<br><span>' + escapeHtml(mids.map(function(m) { return String(BOUTIQUE_NAMES[m] || m).replace(/^March[ée] /i, ''); }).join(' + ')) + '</span></th>' : '')
    + '<th class="cc-pro">💼 Pros</th><th>Total</th></tr></thead><tbody>';
  let g = null;
  L.forEach(function(r) {
    if (r.f.g !== g) { g = r.f.g; h += '<tr class="pw-site"><td colspan="' + nb + '">' + g + '</td></tr>'; }
    h += '<tr data-k="' + r.key + '"><td class="pw-name">' + escapeHtml(r.p.name) + '</td>' + rpInput('ve', r) + rpInput('to', r) + rpInput('sa', r);
    if (mids.length) h += r.f.carte ? '<td class="rp-na">—</td>' : '<td class="rp-ro cc-mk' + (r.mkQ ? ' has' : '') + '">' + mids.map(function(m) {
      const x = r.mk[m];
      return '<button type="button" class="rp-mk" onclick="rpMarche(\'' + m + '\',\'' + r.key + '\')" title="Modifier dans la feuille de marché">' + (mids.length > 1 ? escapeHtml(BOUTIQUE_NAMES[m] || m) + ' ' : '') + (x.q ? formatQty(x.q) + ' ✏️' : '+')
        + (x.cmd ? '<div class="rp-sous">' + formatQty(x.marche) + ' marché + ' + formatQty(x.cmd) + ' cmd</div>' : '') + '</button>';
    }).join('') + '</td>';
    h += rpProTotHtml(r) + '</tr>' + rpDetRow(r, nb);
  });
  if (!L.length) h += '<tr><td colspan="' + nb + '" class="empty-state">Pas de petits fours à afficher.</td></tr>';
  return h + '</tbody></table></div>';
}
function rpProTotHtml(r) {
  const d = function(k) { return ' onclick="rpDetail(\'' + escapeHtml(r.key) + '|' + k + '\')"'; };
  return '<td class="rp-ro cc-pro' + (r.pro ? ' has rp-tap"' + d('pro') : '"') + '>' + (r.pro ? '💼 ' + formatQty(r.pro) : '<span class="ps-zero">—</span>') + '</td>'
    + '<td class="pw-tot">' + (r.total ? formatQty(r.total) : '<span class="ps-zero">0</span>')
    + (r.cliSh.au ? '<button type="button" class="rp-cli"' + d('au') + '>dont ⭐ ' + formatQty(r.cliSh.au) + ' ailleurs</button>' : '') + '</td>';
}
// Détail ouvert sous la ligne : les clients d'UN magasin, ou les pros (rpState.detail = « produit|magasin »)
function rpDetRow(r, nb) {
  const d = rpState.detail; if (!d || d.slice(0, d.lastIndexOf('|')) !== r.key) return '';
  return '<tr class="rp-det"><td colspan="' + nb + '">' + rpDetHtml(r, d.slice(d.lastIndexOf('|') + 1)) + '</td></tr>';
}
function rpDetHtml(r, k) {
  if (k !== 'pro') return r.cliDet.filter(function(c) { return c.k === k; }).map(function(c) {
    return '<div class="ps-dline"><span>⭐ ' + escapeHtml((c.h ? c.h + ' ' : '') + c.nom) + ' · retrait ' + escapeHtml(BOUTIQUE_NAMES[c.shop] || c.shop) + (c.note ? ' · <i>' + escapeHtml(c.note) + '</i>' : '') + '</span><span>' + formatQty(c.q) + '</span></div>';
  }).join('');
  return r.proDet.map(function(c) { return '<div class="ps-dline"><span>💼 ' + escapeHtml(c.nom) + '</span><span>' + formatQty(c.q) + '</span></div>'; }).join('');
}
// Marché : la ligne s'ouvre dans la feuille 🧺 par-dessus le récap ; à la fermeture les chiffres sont relus
async function rpMarche(mid, pid) {
  const s = rpState; if (!s || !s.data) return;
  s.feuille = true;
  await openMarcheFeuille(mid, s.iso);
  if (!marcheFeuille) return;
  if (marcheFeuille.fam !== 'p') { marcheFeuille.fam = 'p'; renderMarcheFeuille(); }
  marcheFeuilleEditer(pid);
}
function rpApresFeuille() { const s = rpState; if (!s || !s.feuille) return; s.feuille = false; s.modif = true; rpCharger(); }

function rpUnite(pid) {
  const v = rpState.data.vps[pid];
  return v && v.stock_unit && v.stock_unit !== 'piece' ? (v.stock_unit === 'grille' ? 'gr.' : v.stock_unit) : 'pces';
}
// Sous la case : ⭐ commandes clients de ce magasin (un appui = les noms) et le total à faire pour lui
function rpCliHtml(r, k, mag) {
  const c = r.cliSh[k]; if (!c) return '';
  return '<button type="button" class="rp-cli' + (rpState.detail === r.key + '|' + k ? ' sel' : '') + '" onclick="rpDetail(\'' + escapeHtml(r.key) + '|' + k + '\')">⭐ ' + formatQty(c) + ' cmd</button>'
    + (mag ? '<div class="rp-sum">= ' + formatQty(mag + c) + '</div>' : '');
}
function rpInput(kind, r) {
  const s = rpState, ro = s.unlocked ? '' : ' readonly onclick="rpDeverrouiller()"';
  const k0 = kind, mag = kind === 've' ? r.veQ : kind === 'to' ? r.toQ * r.toM : (r.f ? r.saPvQ : r.saPieces), cliH = rpCliHtml(r, k0, mag), na = '<td class="rp-na rp-c-' + k0 + '">' + (cliH || '—') + '</td>';
  let v, pid, sous = '', chef;
  if (kind === 've') { if (!r.ve) return na; v = r.veQ; pid = r.key; chef = r.chef.ve; }
  else if (kind === 'to') { if (!r.toPid) return na; v = r.toQ; pid = r.toPid; chef = r.chef.to; if (r.toM > 1) sous = rpUnite(pid) + (v ? ' = ' + formatQty(v * r.toM) : ''); }
  else {
    if (r.saPv) { v = r.saPvQ; pid = r.key; chef = r.chef.sa; if (r.saCmdQ) sous = '+ cmd ' + formatQty(r.saCmdQ * r.saM) + ' → le plus grand'; kind = 'saPv'; }
    else if (r.saPid) { v = r.saCmdQ; pid = r.saPid; chef = r.chef.sa; if (r.saM > 1) sous = rpUnite(pid) + (v ? ' = ' + formatQty(v * r.saM) : ''); kind = 'saCmd'; }
    else return na;
  }
  return '<td class="rp-ed rp-c-' + k0 + (v ? ' has' : '') + (chef ? ' chef' : '') + '"><input type="text" inputmode="numeric" class="rp-in" data-k="' + escapeHtml(r.key) + '" data-kind="' + kind + '" value="' + (v ? escapeHtml(formatQty(v)) : '') + '" placeholder="0"' + ro
    + ' onchange="rpSaisir(\'' + kind + '\',\'' + escapeHtml(pid) + '\',this.value)" onfocus="this.select()">'
    + (sous || chef ? '<div class="rp-sous">' + (chef ? '✏️ chef ' : '') + escapeHtml(sous) + '</div>' : '') + cliH + '</td>';
}
function rpCatNom(c) { return c === '_autres' ? '📝 Autres commandes clients (sans fiche)' : CAT_LABELS[c] || c || 'Autre'; }
function rpRender() {
  const s = rpState; if (!s) return;
  let el = document.getElementById('rp-modal');
  if (!el) { el = document.createElement('div'); el.id = 'rp-modal'; el.className = 'modal-overlay'; document.body.appendChild(el); }
  let h = '<div class="modal rp-box"><div class="modal-title" style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span>✏️ Récap pâtisserie · Veigné, Tours, St-Avertin</span>'
    + '<button type="button" class="btn-gold-sm" onclick="closeRecapPat()">✕ Fermer</button></div>'
    + '<div class="pw-week-nav"><button class="tour-btn" onclick="rpJour(-1)">◀</button><div><strong>' + escapeHtml(formatDateFr(s.iso)) + '</strong>' + (s.iso === todayISO() ? '<br><span>aujourd\'hui</span>' : '') + '</div><button class="tour-btn" onclick="rpJour(1)">▶</button></div>';
  if (!s.data) { el.innerHTML = h + '<div class="empty-state">Chargement…</div></div>'; el.classList.add('show'); return; }
  const L = rpLignes();
  h += '<div class="rp-bar">'
    + '<input type="search" class="rp-q" placeholder="🔍 Chercher" value="' + escapeHtml(s.q) + '" oninput="rpChercher(this.value)">'
    + '<label class="rp-vides"><input type="checkbox"' + (s.vides ? ' checked' : '') + ' onchange="rpVides(this.checked)"> Seulement ce qui a un chiffre</label>'
    + '<button type="button" class="btn-gold-sm" onclick="rpImprimer()">🖨 A4</button></div>';
  const catOrder = Object.keys(CAT_LABELS);
  const list = L.slice().sort(function(a, b) {
    const ia = catOrder.indexOf(a.p.category), ib = catOrder.indexOf(b.p.category);
    if (ia !== ib) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    return String(a.p.name).localeCompare(String(b.p.name), 'fr');
  });
  rpAutres().forEach(function(r) { list.push(r); });
  const tot = { ve: 0, to: 0, sa: 0, pro: 0, all: 0 };
  let t = '<table class="pw-grid rp-t"><thead><tr><th>Produit</th><th class="cc-ve">Veigné<br><span>prévis</span></th><th class="cc-to">Tours<br><span>commande</span></th><th class="cc-sa">St-Av<br><span>prévis / cmd</span></th><th class="cc-pro">💼 Pros</th><th>Total<br><span>pièces</span></th></tr></thead><tbody>';
  let cat = null, n = 0;
  const q = sansAccentsRp(s.q);
  list.forEach(function(r) {
    tot.ve += r.veQ + r.cliSh.ve; tot.to += r.toQ * r.toM + r.cliSh.to; tot.sa += r.saPieces + r.cliSh.sa; tot.pro += r.pro; tot.all += r.total;
    if (s.vides && !r.total) return;
    if (q && sansAccentsRp(r.p.name).indexOf(q) === -1) return;
    n++;
    if (r.p.category !== cat) { cat = r.p.category; t += '<tr class="pw-site"><td colspan="6">' + escapeHtml(rpCatNom(cat)) + '</td></tr>'; }
    t += '<tr data-k="' + escapeHtml(r.key) + '"><td class="pw-name">' + escapeHtml(r.p.name) + '</td>' + rpInput('ve', r) + rpInput('to', r) + rpInput('sa', r) + rpProTotHtml(r) + '</tr>' + rpDetRow(r, 6);
  });
  if (!n) t += '<tr><td colspan="6" class="empty-state">Rien à afficher.</td></tr>';
  t += '<tr class="pw-foot"><td>Total pièces<br><span class="rp-sous">magasin + clients</span></td><td>' + formatQty(tot.ve) + '</td><td>' + formatQty(tot.to) + '</td><td>' + formatQty(tot.sa) + '</td><td>' + formatQty(tot.pro) + '</td><td>' + formatQty(tot.all) + '</td></tr></tbody></table>';
  h += rpFoursHtml() + '<div class="rp-pf-titre">🍰 Gâteaux</div><div class="pw-grid-scroll">' + t + '</div>'
    + '<div class="pw-grid-hint" style="margin-top:8px">Veigné et St-Av : prévis du magasin en pièces (les restes d\'hier sont déduits sur l\'écran « À produire »). Tours et St-Av : commande Cmd Veigné Pât. dans l\'unité de la boutique (gr. = grilles). '
    + 'Une commande modifiée ici compte comme envoyée. « ✏️ chef » = chiffre posé par le chef, la boutique le voit sur son écran. ⭐ = commandes clients à retirer dans ce magasin, en plus de sa case (un appui = les noms) ; « = » = vitrine + clients. Petits fours : un appui sur 🧺 = changer le marché ; une commande client se change dans la commande.</div>';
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
  const L = rpLignes().filter(function(r) { return r.total; }), F = rpFours().filter(function(r) { return r.total; });
  rpAutres().forEach(function(r) { L.push(r); });
  if (!L.length && !F.length) { showToast('Rien à imprimer ce jour-là', 'error'); return; }
  const catOrder = Object.keys(CAT_LABELS);
  L.sort(function(a, b) { const ia = catOrder.indexOf(a.p.category), ib = catOrder.indexOf(b.p.category); return ia !== ib ? (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib) : String(a.p.name).localeCompare(String(b.p.name), 'fr'); });
  const cell = function(n) { return n ? formatQty(n) : ''; };
  // « 28 + ⭐33 = 61 » : vitrine + clients du magasin
  const mag = function(n, c) { return cell(n) + (c ? (n ? ' ' : '') + '<span class="cmd">' + (n ? '+ ' : '') + '⭐' + formatQty(c) + '</span>' + (n ? ' = <b>' + formatQty(n + c) + '</b>' : '') : ''); };
  const cliTxt = function(r) { return r.cliDet.map(function(c) { return '⭐ ' + ({ ve: 'Veigné', to: 'Tours', sa: 'St-Av' }[c.k] || BOUTIQUE_NAMES[c.shop] || c.shop) + ' ' + (c.h ? c.h + ' ' : '') + c.nom + ' ' + formatQty(c.q) + (c.note ? ' (' + c.note + ')' : ''); }); };
  let cat = null, t = '';
  L.forEach(function(r) {
    if (r.p.category !== cat) { cat = r.p.category; t += '<tr class="c"><td colspan="7">' + escapeHtml(rpCatNom(cat)) + '</td></tr>'; }
    t += '<tr><td>' + escapeHtml(r.p.name) + '</td><td>' + mag(r.veQ, r.cliSh.ve) + '</td><td>' + mag(r.toQ * r.toM, r.cliSh.to) + '</td><td>' + mag(r.saPieces, r.cliSh.sa) + '</td><td class="pro">' + cell(r.pro) + '</td><td class="t">' + formatQty(r.total) + '</td><td class="ok">☐</td></tr>';
    if (r.cliDet.length) t += '<tr class="d"><td colspan="7">' + escapeHtml(cliTxt(r).join(' · ')) + '</td></tr>';
  });
  let tf = '', gf = null;
  F.forEach(function(r) {
    if (r.f.g !== gf) { gf = r.f.g; tf += '<tr class="c"><td colspan="8">' + gf + '</td></tr>'; }
    tf += '<tr><td>' + escapeHtml(r.p.name) + '</td><td>' + mag(r.veQ, r.cliSh.ve) + '</td><td>' + mag(r.toQ, r.cliSh.to) + '</td><td>' + mag(r.saPvQ, r.cliSh.sa) + '</td><td class="mk">' + cell(r.mkQ) + '</td><td class="pro">' + cell(r.pro) + '</td><td class="t">' + formatQty(r.total) + '</td><td class="ok">☐</td></tr>';
    const cl = cliTxt(r);
    Object.keys(r.mk).forEach(function(m) { r.mk[m].cli.forEach(function(c) { cl.push('🧺 ' + c.client + ' ' + formatQty(+c.qty || 0)); }); });
    if (cl.length) tf += '<tr class="d"><td colspan="8">' + escapeHtml(cl.join(' · ')) + '</td></tr>';
  });
  if (tf) tf = '<h2>🍡 Petits fours · en plateaux</h2><table><thead><tr><th>Plateau</th><th class="ve">Veigné</th><th class="to">Tours</th><th class="sa">St-Av</th><th class="mk">🧺 Marché</th><th>💼 Pros</th><th>Total</th><th>✓</th></tr></thead><tbody>' + tf + '</tbody></table>' + (t ? '<h2>🍰 Gâteaux</h2>' : '');
  const css = 'h2{font-size:14px;margin:10px 0 4px}td.mk,th.mk{color:#D4701A}body{font-family:Georgia,serif;color:#3D2B1F}h1{font-size:18px;margin:0 0 4px}.s{font-size:11px;color:#6B4226;margin-bottom:8px}table{width:100%;border-collapse:collapse;font-size:12px}'
    + 'th,td{border:1px solid #CCB98A;padding:3px 5px;text-align:right}td:first-child,th:first-child{text-align:left}th{background:#FAF6EE}tr.c td{background:#EFE6D2;font-weight:700;text-align:left}'
    + 'tr.d td{text-align:left;font-size:10px;color:#8B6914;font-style:italic}td.t{font-weight:700}td.cmd,span.cmd{color:#8B6914}td.pro{color:#2C5F8A}td.ok{text-align:center}'
    + 'th.ve{color:#6B4FA0}th.to{color:#4A7C59}th.sa{color:#1E8A8A}';
  const html = '<style>' + css + '</style><h1>🍰 Récap pâtisserie · ' + escapeHtml(formatDateFr(s.iso)) + '</h1><div class="s">Fait à Veigné pour Veigné, Tours et St-Avertin · en pièces · ⭐ = commandes clients du magasin, en plus de la vitrine · imprimé le '
    + escapeHtml(new Date().toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) + '</div>'
    + tf + (t ? '<table><thead><tr><th>Produit</th><th class="ve">Veigné</th><th class="to">Tours</th><th class="sa">St-Av</th><th>💼 Pros</th><th>Total</th><th>✓</th></tr></thead><tbody>' + t + '</tbody></table>' : '');
  showToast('Dans la fenêtre d\'impression : choisir l\'imprimante A4 (pas la Brother)', 'sync');
  _printDocument(html, '@page { size: A4 portrait; margin: 10mm; }');
}
