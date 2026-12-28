/* v20.444 — ce que Le Local ne doit plus jamais rater (Phil, 28/12/2026)
   1. 👑 Galettes : un seul écran pour les touriers, par galette et par boutique, avec les restes de la veille.
      Règle de Phil : galettes SPÉCIALES (étoile chocolat, hollandaise, La Pomme, brioches des rois) = toujours faites au Local ;
      galettes FRANGIPANE = cuites dans les boutiques (Veigné, Tours), le Local les envoie crues ; St-Avertin les reçoit cuites.
   2. 🔴 Bandeau « sans fiche » : une ligne de commande à faire au Local qui n'est dans aucun tableau reste affichée jusqu'au « ✓ Vu ». */

// ===== Qui fait quoi =====
function estGalette(pid) { return /^(gal_|brioche_rois)/.test(String(pid || '')); }
function galetteCrue(pid) { return /^gal_.*_cru$/.test(String(pid || '')); }
function galetteSpeciale(pid) { return /^(gal_(etoile|hollandaise|pomme)|brioche_rois)/.test(String(pid || '')) && !galetteCrue(pid); }
// Fait au Local quelle que soit la boutique qui commande (Tours, 26/12 : des bouchées à la reine que le Local n'avait pas vues)
const LOCAL_TOUJOURS = ['bouchee_reine_marche'];
function toujoursLocal(pid) { return LOCAL_TOUJOURS.indexOf(pid) !== -1 || galetteSpeciale(pid); }
// Commandé par Veigné / Tours et à FABRIQUER (pas pioché au congélo) : compte dans Prod. Touriers
function galetteAFaire(pid) { return galetteSpeciale(pid) || galetteCrue(pid); }
function galettesOnglet(boutique) { return boutique === 'local' && (products || []).some(function(p) { return estGalette(p.id); }); }

// ===== St-Avertin : un lendemain de fermeture est un mardi =====
function stAvFermeVeille(iso) {
  const v = addDays(iso, -1);
  return new Date(v + 'T12:00').getDay() === 1 || !boutiqueOuverte('saint-avertin', v).ouvert;
}
function stAvReouvertureHtml(iso) {
  if (!stAvFermeVeille(iso) || !boutiqueOuverte('saint-avertin', iso).ouvert || new Date(iso + 'T12:00').getDay() === 1) return '';
  const nom = boutiqueOuverte('saint-avertin', addDays(iso, -1)).nom;
  return '<div class="sa-rouvre">🏪 <div><strong>St-Avertin était fermé la veille' + (nom ? ' (' + escapeHtml(nom) + ')' : '') + ' : sortir aussi SES gâteaux.</strong> '
    + 'Ses petits gâteaux sont comptés dans la colonne « Matin SA ». Case vide = St-Avertin n\'a rien prévu, appelle-les.</div></div>';
}

// ===== 👑 Galettes =====
let galState = null;      // { iso, data }
let galProdLignes = {};   // { product_id: { veigne, tours } } pour Prod. Touriers
const GAL_SHOPS = ['veigne', 'tours', 'saint-avertin'];
const GAL_FAM = [['frangipane', '🥐 Frangipane'], ['etoile', '⭐ Étoile chocolat'], ['hollandaise', '🌷 Hollandaise'], ['pomme', '🍏 La Pomme'], ['brioche_rois', '👑 Brioches des rois']];

async function galLire(iso, nj) {
  const fin = addDays(iso, nj - 1), veille = addDays(iso, -1);
  const T = function(t, sel) { return supa.from(t).select(sel).eq('tenant_id', TENANT_ID); };
  const res = await Promise.all([
    oublisFetchAll(function(a, b) { return T('previs', 'boutique_id,product_id,service_date,qty').in('boutique_id', GAL_SHOPS).gte('service_date', iso).lte('service_date', fin).order('service_date').order('boutique_id').order('product_id').range(a, b); }),
    oublisFetchAll(function(a, b) { return T('reappros', 'boutique_id,product_id,service_date,commander,sent_at').in('boutique_id', GAL_SHOPS).gte('service_date', iso).lte('service_date', fin).order('service_date').order('boutique_id').order('product_id').range(a, b); }),
    oublisFetchAll(function(a, b) { return T('sales', 'boutique_id,product_id,date,reste_j1,reste_j2').in('boutique_id', GAL_SHOPS).eq('date', veille).order('boutique_id').order('product_id').range(a, b); }),
    T('market_entries', '*').gte('service_date', iso).lte('service_date', fin),
    T('special_orders', '*').gte('pickup_date', iso).lte('pickup_date', fin).neq('status', 'annulee'),
    T('pro_orders', '*, pro_order_items(*)').eq('boutique_source', 'local').gte('date_livraison', iso).lte('date_livraison', fin).neq('statut', 'annule')
  ]);
  const bad = res.find(function(r) { return r && r.error; });
  if (bad) { showToast('Galettes : ' + bad.error.message, 'error'); return null; }
  const d = { iso: iso, prev: {}, cmd: {}, brouillon: {}, reste: {}, mk: {}, spe: res[4].data || [], pros: res[5].data || [] };
  const pose = function(o, r, dk, q) { if (q > 0) o[r[dk] + '|' + r.boutique_id + '|' + r.product_id] = q; };
  (res[0].data || []).forEach(function(r) { if (estGalette(r.product_id)) pose(d.prev, r, 'service_date', parseQty(r.qty)); });
  (res[1].data || []).forEach(function(r) { if (estGalette(r.product_id)) pose(r.sent_at ? d.cmd : d.brouillon, r, 'service_date', parseQty(r.commander)); });
  (res[2].data || []).forEach(function(r) {
    if (!estGalette(r.product_id) || (r.reste_j1 == null && r.reste_j2 == null)) return;   // rien de saisi ≠ zéro
    d.reste[r.boutique_id + '|' + r.product_id] = (parseQty(r.reste_j1) || 0) + (parseQty(r.reste_j2) || 0);
  });
  (res[3].data || []).forEach(function(r) {
    const q = (+r.marche || 0) + (+r.commande || 0) + (+r.commande_tranchee || 0);
    if (!q || !estGalette(r.product_id)) return;
    const k = r.service_date + '|' + r.product_id;
    (d.mk[k] = d.mk[k] || []).push({ mid: r.market_id, q: q });
  });
  if (d.spe.length) {
    const its = await specialItemsDe(d.spe.map(function(o) { return o.id; }));
    if (its.error) { showToast('Galettes : ' + its.error.message, 'error'); return null; }
    d.spe.forEach(function(o) { o.items = (its.data || []).filter(function(i) { return i.order_id === o.id; }); });
  }
  return d;
}

// Une ligne par galette vendue. cells[shop] = { need, prev, cmd, brouillon, reste, cli, crue }
function galLignes(D, iso) {
  const jour1 = iso === D.iso;   // les restes ne valent que pour le premier jour lu
  const ids = {};
  (products || []).forEach(function(p) { if (estGalette(p.id) && !galetteCrue(p.id)) ids[p.id] = p; });
  const rows = Object.keys(ids).map(function(pid) {
    const p = ids[pid], frang = !galetteSpeciale(pid);
    const r = { p: p, pid: pid, frang: frang, cells: {}, crues: 0, mk: D.mk[iso + '|' + pid] || [], cli: 0, cliDet: [], pro: 0, proDet: [] };
    GAL_SHOPS.forEach(function(sh) {
      const crue = frang && sh !== 'saint-avertin' && pid !== 'gal_frangipane_part';
      const cle = iso + '|' + sh + '|';
      const c = { crue: crue, prev: D.prev[cle + pid] || 0, cmd: D.cmd[cle + (crue ? pid + '_cru' : pid)] || 0, brouillon: D.brouillon[cle + (crue ? pid + '_cru' : pid)] || 0,
        reste: jour1 ? D.reste[sh + '|' + pid] : undefined, cli: 0 };
      if (frang && sh !== 'saint-avertin') c.need = c.cmd;                                   // cuite sur place : on envoie ce qui est commandé
      else if (sh === 'saint-avertin') c.need = Math.max(0, Math.max(c.prev, c.cmd) - (c.reste || 0));   // comme Prod. Touriers
      else c.need = Math.max(c.prev - (c.reste || 0), c.cmd, 0);                              // le plus grand des deux, jamais la somme
      r.cells[sh] = c;
      if (crue) r.crues += c.need;
    });
    return r;
  });
  const byId = {}; rows.forEach(function(r) { byId[r.pid] = r; });
  D.spe.forEach(function(o) {
    if (o.pickup_date !== iso) return;
    (o.items || []).forEach(function(it) {
      const r = byId[it.product_id], q = parseQty(it.qty) || 0; if (!r || !q) return;
      if (getItemProductionShop(it, o) === 'local') {
        r.cli += q;
        r.cliDet.push({ h: o.pickup_time ? String(o.pickup_time).slice(0, 5) : '', nom: o.customer_name || 'client', shop: o.origin_shop, q: q, note: [it.notes, o.notes].filter(Boolean).join(' · '), liv: !!o.livraison });
      } else if (r.cells[o.origin_shop]) r.cells[o.origin_shop].cli += q;   // cuite par la boutique
    });
  });
  D.pros.forEach(function(o) {
    if (o.date_livraison !== iso) return;
    const pro = (adminPros || []).find(function(x) { return x.id === o.pro_id; });
    (o.pro_order_items || []).forEach(function(it) {
      const r = byId[it.product_id], q = Number(it.qty) || 0; if (!r || !q) return;
      r.pro += q; r.proDet.push({ nom: pro ? pro.nom : o.pro_id, q: q });
    });
  });
  rows.forEach(function(r) {
    r.mkQ = r.mk.reduce(function(a, m) { return a + m.q; }, 0);
    r.total = GAL_SHOPS.reduce(function(a, sh) { return a + r.cells[sh].need; }, 0) + r.mkQ + r.cli + r.pro;
    r.cuites = r.total - r.crues;
    r.reste = GAL_SHOPS.reduce(function(a, sh) { return a + (r.cells[sh].reste || 0); }, 0);
  });
  const rang = function(r) { const i = GAL_FAM.findIndex(function(f) { return r.pid.indexOf(f[0]) !== -1; }); return i === -1 ? 9 : i; };
  return rows.sort(function(a, b) { return rang(a) - rang(b) || a.p.name.localeCompare(b.p.name, 'fr', { numeric: true }); });
}

// Prod. Touriers : ce que Veigné et Tours attendent (réassort V/T, exclu d'habitude car pioché au congélo)
async function galPourProduction(iso) {
  galProdLignes = {};
  if (!(products || []).some(function(p) { return estGalette(p.id); })) return;
  const D = await galLire(iso, 1); if (!D) return;
  galLignes(D, iso).forEach(function(r) {
    const v = r.cells.veigne, t = r.cells.tours;
    if (!v.need && !t.need) return;
    galProdLignes[r.frang && v.crue ? r.pid + '_cru' : r.pid] = { veigne: v.need, tours: t.need };
  });
}
function galRappelHtml(pid) {
  const g = galProdLignes[pid]; if (!g) return '';
  return '<div class="gal-rap">👑 ' + [g.veigne ? 'Veigné ' + formatQty(g.veigne) : '', g.tours ? 'Tours ' + formatQty(g.tours) : ''].filter(Boolean).join(' · ')
    + (galetteCrue(pid) ? ' · à envoyer crues' : ' · à envoyer cuites') + '</div>';
}

async function openGalettes() {
  const iso = (galState && galState.iso) || currentReapproDate || todayISO();
  if (!adminPros.length) { try { await loadAdminPros(); } catch (e) {} }
  await galCharger(iso);
}
async function galCharger(iso) {
  const s = galState = { iso: iso, data: null };
  renderGalettes();
  const D = await galLire(iso, 7);
  if (galState !== s) return;
  s.data = D; s.erreur = !D;
  if (currentVue === 'galettes') renderGalettes();
}
function galJour(n) { if (galState) galCharger(n === 0 ? todayISO() : addDays(galState.iso, n)); }

function galCellTxt(c) {
  const t = [];
  if (c.prev) t.push('prévis ' + formatQty(c.prev));
  if (c.cmd && c.cmd !== c.need) t.push('commandé ' + formatQty(c.cmd));
  if (c.cli) t.push('⭐ ' + formatQty(c.cli) + ' client' + (c.cli > 1 ? 's' : ''));
  if (c.brouillon) t.push('⚠️ ' + formatQty(c.brouillon) + ' pas envoyé' + (c.brouillon > 1 ? 's' : ''));
  return t.join(' · ');
}
function galTableHtml(D, iso) {
  const L = galLignes(D, iso);
  const mids = []; L.forEach(function(r) { r.mk.forEach(function(m) { if (mids.indexOf(m.mid) === -1) mids.push(m.mid); }); });
  let h = '<table class="pw-grid gal-t"><thead><tr><th>Galette</th><th>À faire</th>'
    + '<th class="cc-ve">Veigné</th><th class="cc-to">Tours</th><th class="cc-sa">St-Av.</th>'
    + mids.map(function(m) { return '<th class="cc-mk">🧺 ' + escapeHtml(MARKET_LABELS_SHORT[m] || m) + '</th>'; }).join('')
    + '<th class="cc-cmd">⭐ Clients</th><th class="cc-pro">💼 Pros</th></tr></thead><tbody>';
  const nc = 7 + mids.length;
  const groupes = [['🏭 SPÉCIALES — faites au Local, envoyées cuites', L.filter(function(r) { return !r.frang; })],
    ['🥐 FRANGIPANE — envoyées CRUES à Veigné et Tours (elles cuisent), cuites pour le reste', L.filter(function(r) { return r.frang; })]];
  let tot = 0;
  groupes.forEach(function(g) {
    if (!g[1].length) return;
    h += '<tr class="pw-site"><td colspan="' + nc + '">' + g[0] + '</td></tr>';
    g[1].forEach(function(r) {
      tot += r.total;
      h += '<tr data-g="' + r.pid + '"' + (r.total ? '' : ' class="gal-0"') + '><td class="pw-name">' + escapeHtml(r.p.name.replace(/^Galette /, '')) + '</td>'
        + '<td class="pw-tot">' + (r.total ? formatQty(r.total) : '<span class="ps-zero">0</span>') + (r.crues && r.cuites ? '<small>' + formatQty(r.crues) + ' crues + ' + formatQty(r.cuites) + ' cuites</small>' : '') + '</td>';
      GAL_SHOPS.forEach(function(sh) {
        const c = r.cells[sh], sub = galCellTxt(c);
        h += '<td data-s="' + sh + '" class="' + (c.need ? 'has' : '') + '"><b>' + (c.need ? formatQty(c.need) + (c.crue ? ' <i>crue' + (c.need > 1 ? 's' : '') + '</i>' : '') : '<span class="ps-zero">0</span>') + '</b>'
          + (sub ? '<small>' + sub + '</small>' : '') + (c.reste === undefined ? '' : '<small class="gal-reste">reste ' + formatQty(c.reste) + '</small>') + '</td>';
      });
      mids.forEach(function(m) { const x = r.mk.find(function(y) { return y.mid === m; }); h += '<td class="' + (x ? 'has' : '') + '"><b>' + (x ? formatQty(x.q) : '<span class="ps-zero">0</span>') + '</b></td>'; });
      h += '<td class="' + (r.cli ? 'has' : '') + '"><b>' + (r.cli ? formatQty(r.cli) : '<span class="ps-zero">0</span>') + '</b>'
        + r.cliDet.map(function(x) { return '<small>' + escapeHtml([x.h, x.nom].filter(Boolean).join(' ') + ' · ' + (x.liv ? 'à livrer' : (BOUTIQUE_NAMES[x.shop] || x.shop)) + (r.cliDet.length > 1 ? ' ×' + formatQty(x.q) : '') + (x.note ? ' · ' + x.note : '')) + '</small>'; }).join('') + '</td>'
        + '<td class="' + (r.pro ? 'has' : '') + '"><b>' + (r.pro ? formatQty(r.pro) : '<span class="ps-zero">0</span>') + '</b>' + r.proDet.map(function(x) { return '<small>' + escapeHtml(x.nom) + (r.proDet.length > 1 ? ' ×' + formatQty(x.q) : '') + '</small>'; }).join('') + '</td>'
        + '</tr>';
    });
  });
  return { html: h + '</tbody></table>', total: tot };
}
function galResteHtml(D) {
  return '<div class="gal-restes"><strong>Restes d\'hier soir</strong>' + GAL_SHOPS.map(function(sh) {
    const L = (products || []).filter(function(p) { return D.reste[sh + '|' + p.id] !== undefined; });
    const pl = L.filter(function(p) { return D.reste[sh + '|' + p.id] > 0; });
    return '<div class="gr-' + sh + '"><b>' + (BOUTIQUE_NAMES[sh] || sh) + '</b> ' + (!L.length ? '<em>restes pas saisis</em>'
      : pl.length ? pl.map(function(p) { return escapeHtml(p.name.replace(/^Galette /, '').replace(/ parts$/, ' p.')) + ' ×' + formatQty(D.reste[sh + '|' + p.id]); }).join(' · ') : 'rien') + '</div>';
  }).join('') + '</div>';
}
function galSemaineHtml(D) {
  const js = []; for (let i = 0; i < 7; i++) js.push(addDays(D.iso, i));
  const par = js.map(function(j) { const m = {}; galLignes(D, j).forEach(function(r) { m[r.pid] = r; }); return m; });
  let h = '<h3 class="gal-h">Les 7 prochains jours · déjà commandé ou prévu</h3><div class="pw-grid-scroll"><table class="pw-grid gal-s"><thead><tr><th>Galette</th><th>Total</th>'
    + js.map(function(j) { return '<th>' + new Date(j + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }) + '</th>'; }).join('') + '</tr></thead><tbody>';
  galLignes(D, D.iso).forEach(function(r) {
    let t = 0;
    const c = par.map(function(m) { const q = m[r.pid] ? m[r.pid].total : 0; t += q; return '<td>' + (q ? '<b>' + formatQty(q) + '</b>' : '<span class="ps-zero">·</span>') + '</td>'; }).join('');
    if (t) h += '<tr><td class="pw-name">' + escapeHtml(r.p.name.replace(/^Galette /, '')) + '</td><td class="pw-tot">' + formatQty(t) + '</td>' + c + '</tr>';
  });
  return h + '</tbody></table></div>';
}
function renderGalettes() {
  const s = galState, mc = document.getElementById('main-content'); if (!s || !mc) return;
  let h = '<div class="date-bar"><button class="date-nav" onclick="galJour(-1)">←</button><div class="date-title">👑 Galettes du <strong>' + escapeHtml(formatDateFr(s.iso)) + '</strong>'
    + (s.iso === todayISO() ? ' <span class="date-today">(aujourd\'hui)</span>' : '') + '<div class="date-sub">Tout ce que les touriers ont à faire</div></div><button class="date-nav" onclick="galJour(1)">→</button></div>';
  if (!s.data) { mc.innerHTML = h + '<div class="empty-state">' + (s.erreur ? 'Pas pu lire les galettes. <button class="btn-gold-sm" onclick="galCharger(galState.iso)">🔄 Réessayer</button>' : 'Chargement…') + '</div>'; return; }
  const t = galTableHtml(s.data, s.iso);
  h += '<div class="gal-bar"><div class="gal-kpi"><b>' + formatQty(t.total) + '</b> galette' + (t.total > 1 ? 's' : '') + ' à faire</div>'
    + '<button type="button" class="btn-gold-sm" onclick="galCharger(galState.iso)">🔄 Actualiser</button><button type="button" class="btn-gold-sm" onclick="galImprimer()">🖨 Imprimer A4</button></div>'
    + galResteHtml(s.data)
    + '<div class="pw-grid-scroll">' + t.html + '</div>'
    + '<div class="gal-aide">Spéciales : le plus grand entre le prévis (moins le reste d\'hier) et la commande de la boutique. Frangipane à Veigné et Tours : leur commande de galettes crues. Les clients et les pros s\'ajoutent.</div>'
    + galSemaineHtml(s.data);
  mc.innerHTML = h;
}
function galImprimer() {
  const s = galState; if (!s || !s.data) return;
  _printDocument('<style>body{font-family:Georgia,serif;color:#222}h1{font-size:19px;margin:0 0 6px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #999;padding:4px 5px;text-align:center;vertical-align:top}'
    + 'td.pw-name{text-align:left;font-weight:700}td small{display:block;font-size:9.5px;color:#444}td b{font-size:14px}td.pw-tot{font-size:16px;font-weight:700;background:#FFF4CF}tr.pw-site td{background:#EEE;text-align:left;font-weight:700}.ps-zero{color:#BBB}'
    + 'tr.gal-0{display:none}.gal-restes{margin:0 0 8px;font-size:12px}</style><h1>👑 Galettes · ' + escapeHtml(formatDateFr(s.iso)) + '</h1>' + galResteHtml(s.data) + galTableHtml(s.data, s.iso).html,
    '@page { size: A4 landscape; margin: 10mm; }');
}

// ===== 🔴 Lignes de commande sans fiche : dans aucun tableau =====
function sansFicheEquipe() { return currentVue === 'prod_tour' ? 'tour' : 'boul'; }
function sansFicheLignes() {
  const out = [];
  (productionSpecialOrders || []).forEach(function(o) {
    (o.items || []).forEach(function(it) {
      if (it.product_id && products.some(function(p) { return p.id === it.product_id; })) return;   // elle est dans un tableau
      if (getItemProductionShop(it, o) !== 'local') return;
      const q = parseQty(it.qty) || 0; if (!q) return;
      const cle = 'vu_' + sansFicheEquipe() + '_' + it.id, e = productionEnvoi('local', cle);
      out.push({ o: o, it: it, q: q, cle: cle, vu: !!(e && e.done_at && (parseQty(e.qty_total) || 0) === q) });   // quantité changée depuis = à revoir
    });
  });
  return out.sort(function(a, b) { return String(a.o.pickup_time || '99').localeCompare(String(b.o.pickup_time || '99')); });
}
function sansFicheHtml() {
  if (currentBoutique !== 'local' || (currentVue !== 'prod_boul' && currentVue !== 'prod_tour')) return '';
  const L = sansFicheLignes(); if (!L.length) return '';
  const a = L.filter(function(x) { return !x.vu; }), vus = L.filter(function(x) { return x.vu; });
  const txt = function(x) { return '<b>' + formatQty(x.q) + ' × ' + escapeHtml(specialItemName(x.it, '?')) + (x.it.tranche ? ' 🔪' : '') + '</b> <span>' + escapeHtml([x.o.pickup_time ? String(x.o.pickup_time).slice(0, 5).replace(':', 'h') : '', x.o.customer_name || 'client',
    x.o.livraison ? 'à livrer' : 'retrait ' + (BOUTIQUE_NAMES[x.o.origin_shop] || x.o.origin_shop)].filter(Boolean).join(' · ')) + '</span>' + (x.it.notes || x.o.notes ? '<em>' + escapeHtml([x.it.notes, x.o.notes].filter(Boolean).join(' · ')) + '</em>' : ''); };
  return (a.length ? '<div class="sf-box"><div class="sf-t">🔴 À faire aussi · pas dans le tableau (' + a.length + ')</div>'
      + a.map(function(x) { return '<div class="sf-l" data-vu="' + x.cle + '"><div>' + txt(x) + '</div><button type="button" onclick="sansFicheVu(\'' + x.cle + '\',' + x.q + ',true)">✓ Vu</button></div>'; }).join('') + '</div>' : '')
    + (vus.length ? '<div class="sf-vus">' + vus.map(function(x) { return '<div data-vu="' + x.cle + '">✓ vu · ' + txt(x) + ' <button type="button" onclick="sansFicheVu(\'' + x.cle + '\',' + x.q + ',false)">↩️</button></div>'; }).join('') + '</div>' : '');
}
async function sansFicheVu(cle, q, on) {
  const row = { tenant_id: TENANT_ID, site: 'local', service_date: currentReapproDate, product_id: cle, done_at: on ? new Date().toISOString() : null, qty_total: on ? q : null, done_by: DEVICE_ID, updated_at: new Date().toISOString() };
  const { error } = await supa.from('production_done').upsert(row, { onConflict: 'tenant_id,site,service_date,product_id' });
  if (error) { showToast('Pas enregistré : ' + error.message, 'error'); return; }
  const m = (productionDoneData.local = productionDoneData.local || {});
  if (on) m[cle] = row; else delete m[cle];
  if (isProductionVue()) renderProduction();
}
