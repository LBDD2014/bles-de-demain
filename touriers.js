/* v20.444 — ce que Le Local ne doit plus jamais rater (Phil, 28/12/2026)
   1. 👑 Galettes : un seul écran pour les touriers, par galette et par boutique, avec les restes de la veille.
      Règle de Phil : galettes SPÉCIALES (étoile chocolat, hollandaise, La Pomme, Châtaigne-Cassis, brioches des rois ; toute gal_ hors frangipane) = toujours faites au Local ;
      v20.447 : sauf la hollandaise de Veigné, envoyée CRUE et cuite sur place (galCuitIci) ;
      galettes FRANGIPANE = cuites dans les boutiques (Veigné, Tours), le Local les envoie crues ; St-Avertin les reçoit cuites.
   2. 🔴 Bandeau « sans fiche » : une ligne de commande à faire au Local qui n'est dans aucun tableau reste affichée jusqu'au « ✓ Vu ». */

// ===== Qui fait quoi =====
function estGalette(pid) { return /^(gal_|brioche_rois)/.test(String(pid || '')); }
function galetteCrue(pid) { return /^gal_.*_cru$/.test(String(pid || '')); }
function galetteSpeciale(pid) { return /^(gal_(?!frangipane)|brioche_rois)/.test(String(pid || '')) && !galetteCrue(pid); }
// v20.447 (Phil, 30/12) — cuite DANS cette boutique, reçue crue : frangipane (Veigné, Tours) ; hollandaise à Veigné, « autonome pour la cuisson ».
// Réglage d'une galette spéciale = sa fiche : « sur place » pour la boutique (+ sa fiche « crue » active, c'est elle que le Local envoie).
function galCuitIci(pid, sh) {
  if ((sh !== 'veigne' && sh !== 'tours') || !estGalette(pid) || galetteCrue(pid)) return false;
  if (!galetteSpeciale(pid)) return true;
  const p = (products || []).find(function(x) { return x.id === pid; });
  return !!p && getProductSupply(p, sh) === 'on_site';
}
// Fait au Local quelle que soit la boutique qui commande (Tours, 26/12 : des bouchées à la reine que le Local n'avait pas vues)
const LOCAL_TOUJOURS = ['bouchee_reine_marche'];
function toujoursLocal(pid, sh) { return LOCAL_TOUJOURS.indexOf(pid) !== -1 || (galetteSpeciale(pid) && !galCuitIci(pid, sh)); }
// Commandé par Veigné / Tours et à FABRIQUER (pas pioché au congélo) : compte dans Prod. Touriers
function galetteAFaire(pid) { return galetteSpeciale(pid) || galetteCrue(pid); }
function galettesOnglet(boutique) { return ['local', 'veigne', 'tours', 'saint-avertin'].indexOf(boutique) !== -1 && (products || []).some(function(p) { return estGalette(p.id); }); }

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
/* v20.445 (Phil, 28/12) — LES TOURIERS GÈRENT, les boutiques ne commandent plus. Trois chiffres à ne jamais mélanger :
   VOULU en magasin (prévis du jour de vente) · CUITES qui restent le soir (Ventes, Reste J-1) · CRUES au froid le soir après cuisson (galettes_crues).
   Tournée du mardi au samedi seulement, donc un envoi couvre tous les jours de vente jusqu'au passage suivant :
   - frangipane crue (Veigné, Tours) : cuite le soir OU le matin même (Phil, 30/12), voulu − restes ; ③ se compte sans celles à cuire, le calcul vaut donc dans les deux cas → jours APRÈS l'envoi, jour du passage suivant compris, − crues au froid ;
   - spéciale cuite : jour de l'envoi et jours sans passage qui suivent, − cuites restées la veille.
   St-Avertin reçoit tout cuit, pour le jour même. */
let galState = null;      // { iso, data }
let galProdLignes = {};   // { product_id: { veigne, tours } } pour Prod. Touriers
const GAL_SHOPS = ['veigne', 'tours', 'saint-avertin'];
const GAL_FAM = ['frangipane', 'etoile', 'hollandaise', 'pomme', 'chataigne', 'brioche_rois'];
const GAL_BY = 'touriers';

function galDow(iso) { return new Date(iso + 'T12:00').getDay(); }
function galJourTxt(iso) { return new Date(iso + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '') + ' ' + (+iso.slice(8)); }
function galOuvert(sh, iso) {
  if (sh === 'tours' && galDow(iso) === 0) return false;
  if (sh === 'saint-avertin' && galDow(iso) === 1) return false;
  return !!boutiqueOuverte(sh, iso).ouvert;
}
function galLivre(iso) { const d = galDow(iso); return d >= 2 && ['01-01', '05-01', '12-25'].indexOf(iso.slice(5)) === -1; }
function galProchain(iso, pas, ok) { let d = addDays(iso, pas); for (let i = 0; i < 9 && !ok(d); i++) d = addDays(d, pas); return d; }
function galVenteSuivante(sh, iso) { return galProchain(iso, 1, function(d) { return galOuvert(sh, d); }); }
function galSoirPrecedent(sh, iso) { return galProchain(iso, -1, function(d) { return galOuvert(sh, d); }); }
// Jours de vente couverts par l'envoi du jour (Veigné, Tours)
function galJoursCouverts(sh, iso, crue) {
  if (!galLivre(iso)) return [];
  const suiv = galProchain(iso, 1, galLivre), out = [];
  for (let d = crue ? addDays(iso, 1) : iso; crue ? d <= suiv : d < suiv; d = addDays(d, 1)) if (galOuvert(sh, d)) out.push(d);
  return out;
}

async function galLire(iso, nj) {
  const deb = addDays(iso, -6), fin = addDays(iso, nj + 4);
  const T = function(t, sel) { return supa.from(t).select(sel).eq('tenant_id', TENANT_ID); };
  const res = await Promise.all([
    oublisFetchAll(function(a, b) { return T('previs', 'boutique_id,product_id,service_date,qty').in('boutique_id', GAL_SHOPS).gte('service_date', iso).lte('service_date', fin).order('service_date').order('boutique_id').order('product_id').range(a, b); }),
    oublisFetchAll(function(a, b) { return T('reappros', 'boutique_id,product_id,service_date,commander,sent_at,livre_at').in('boutique_id', GAL_SHOPS).gte('service_date', iso).lte('service_date', fin).order('service_date').order('boutique_id').order('product_id').range(a, b); }),
    oublisFetchAll(function(a, b) { return T('sales', 'boutique_id,product_id,date,reste_j1,reste_j2').in('boutique_id', GAL_SHOPS).gte('date', deb).lte('date', fin).order('date').order('boutique_id').order('product_id').range(a, b); }),
    T('market_entries', '*').gte('service_date', iso).lte('service_date', fin),
    T('special_orders', '*').gte('pickup_date', iso).lte('pickup_date', fin).neq('status', 'annulee'),
    T('pro_orders', '*, pro_order_items(*)').in('boutique_source', ['local', 'veigne', 'tours']).gte('date_livraison', iso).lte('date_livraison', fin).neq('statut', 'annule'),
    T('galettes_crues', 'boutique_id,product_id,date,qty').gte('date', deb).lte('date', fin)
  ]);
  const bad = res.find(function(r) { return r && r.error; });
  if (bad) { showToast('Galettes : ' + bad.error.message, 'error'); return null; }
  const d = { iso: iso, prev: {}, cmd: {}, livre: {}, reste: {}, crue: {}, mk: {}, cli: {}, cliSh: {}, pro: {}, proSh: {} };
  (res[0].data || []).forEach(function(r) { if (estGalette(r.product_id) && parseQty(r.qty) > 0) d.prev[r.service_date + '|' + r.boutique_id + '|' + r.product_id] = parseQty(r.qty); });
  (res[1].data || []).forEach(function(r) {
    if (!estGalette(r.product_id) || !r.sent_at || !(parseQty(r.commander) > 0)) return;
    const k = r.service_date + '|' + r.boutique_id + '|' + r.product_id;
    d.cmd[k] = parseQty(r.commander); if (r.livre_at) d.livre[k] = true;
  });
  (res[2].data || []).forEach(function(r) {
    if (!estGalette(r.product_id) || (r.reste_j1 == null && r.reste_j2 == null)) return;   // rien de saisi ≠ zéro
    d.reste[r.date + '|' + r.boutique_id + '|' + r.product_id] = (parseQty(r.reste_j1) || 0) + (parseQty(r.reste_j2) || 0);
  });
  (res[3].data || []).forEach(function(r) {
    const q = (+r.marche || 0) + (+r.commande || 0) + (+r.commande_tranchee || 0);
    if (!q || !estGalette(r.product_id)) return;
    const k = r.service_date + '|' + r.product_id;
    (d.mk[k] = d.mk[k] || []).push({ mid: r.market_id, q: q });
  });
  // v20.447 — revenu d'Amboise et gardé pour Beaujardin : à déduire (même règle que Prod. Touriers et la feuille 🧺)
  const bj = {}; (res[3].data || []).forEach(function(r) { if (r.market_id === 'beaujardin' && estGalette(r.product_id)) bj[r.service_date] = 1; });
  await Promise.all(Object.keys(bj).map(async function(j) {
    const rv = (await marcheRetoursVers('beaujardin', j)).map;
    Object.keys(rv).forEach(function(pid) {
      const m = (d.mk[j + '|' + pid] || []).find(function(x) { return x.mid === 'beaujardin'; }); if (!m) return;
      m.ded = Math.min(m.q, rv[pid]); m.q -= m.ded;
    });
  }));
  (res[6].data || []).forEach(function(r) { if (r.qty != null) d.crue[r.date + '|' + r.boutique_id + '|' + r.product_id] = parseQty(r.qty) || 0; });
  const spe = res[4].data || [];
  if (spe.length) {
    const its = await specialItemsDe(spe.map(function(o) { return o.id; }));
    if (its.error) { showToast('Galettes : ' + its.error.message, 'error'); return null; }
    const par = {}; spe.forEach(function(o) { par[o.id] = o; });
    (its.data || []).forEach(function(it) {
      const o = par[it.order_id], q = parseQty(it.qty) || 0; if (!o || !q || !estGalette(it.product_id)) return;
      if (getItemProductionShop(it, o) === 'local') {
        const k = o.pickup_date + '|' + it.product_id;
        (d.cli[k] = d.cli[k] || []).push({ h: o.pickup_time ? String(o.pickup_time).slice(0, 5) : '', nom: o.customer_name || 'client', shop: o.origin_shop, q: q, note: [it.notes, o.notes].filter(Boolean).join(' · '), liv: !!o.livraison });
      } else { const k = o.pickup_date + '|' + o.origin_shop + '|' + it.product_id; d.cliSh[k] = (d.cliSh[k] || 0) + q; }   // cuite par la boutique
    });
  }
  (res[5].data || []).forEach(function(o) {
    const pro = (adminPros || []).find(function(x) { return x.id === o.pro_id; });
    (o.pro_order_items || []).forEach(function(it) {
      const q = Number(it.qty) || 0; if (!q || !estGalette(it.product_id)) return;
      if (o.boutique_source === 'local') { const k = o.date_livraison + '|' + it.product_id; (d.pro[k] = d.pro[k] || []).push({ nom: pro ? pro.nom : o.pro_id, q: q }); }
      else { const k = o.date_livraison + '|' + o.boutique_source + '|' + it.product_id; d.proSh[k] = (d.proSh[k] || 0) + q; }
    });
  });
  return d;
}

// Voulu ce jour-là dans cette boutique : vitrine + ce qu'elle doit servir elle-même (clients et pros)
function galVoulu(D, sh, pid, j) { const k = j + '|' + sh + '|' + pid; return { mag: D.prev[k] || 0, plus: (D.cliSh[k] || 0) + (D.proSh[k] || 0) }; }
function galFiches() {
  const rang = function(p) { const i = GAL_FAM.findIndex(function(f) { return p.id.indexOf(f) !== -1; }); return i === -1 ? 9 : i; };
  return (products || []).filter(function(p) { return estGalette(p.id) && !galetteCrue(p.id); })
    .sort(function(a, b) { return rang(a) - rang(b) || a.name.localeCompare(b.name, 'fr', { numeric: true }); });
}
function galSum(L) { return (L || []).reduce(function(a, x) { return a + x.q; }, 0); }

// Une ligne par galette. cells[shop] = { crue, pidEnvoi, det:[{j,q}], ded, compte, calc, cmd, livre, need }
function galLignes(D, iso) {
  return galFiches().map(function(p) {
    const pid = p.id, frang = !galetteSpeciale(pid), part = pid === 'gal_frangipane_part';
    const r = { p: p, pid: pid, frang: frang, cells: {}, crues: 0, mk: D.mk[iso + '|' + pid] || [], cliDet: D.cli[iso + '|' + pid] || [], proDet: D.pro[iso + '|' + pid] || [] };
    GAL_SHOPS.forEach(function(sh) {
      const sa = sh === 'saint-avertin', crue = galCuitIci(pid, sh);
      const jours = part && !sa ? [] : sa ? [iso] : galJoursCouverts(sh, iso, crue);   // la part se coupe dans une galette de la boutique
      const c = { crue: crue, pidEnvoi: crue ? pid + '_cru' : pid, det: [] };
      jours.forEach(function(j) { const v = galVoulu(D, sh, pid, j); if (v.mag + v.plus) c.det.push({ j: j, q: v.mag + v.plus }); });
      const veille = crue ? galSoirPrecedent(sh, iso) : addDays(iso, -1);
      const reste = (crue ? D.crue : D.reste)[veille + '|' + sh + '|' + pid];
      c.compte = reste !== undefined;
      const voulu = galSum(c.det);
      c.ded = Math.min(reste || 0, voulu);
      c.cuitesVeille = D.reste[addDays(iso, -1) + '|' + sh + '|' + pid];
      c.calc = voulu - c.ded;
      c.cmd = D.cmd[iso + '|' + sh + '|' + c.pidEnvoi] || 0;
      c.livre = !!D.livre[iso + '|' + sh + '|' + c.pidEnvoi];
      c.need = Math.max(c.calc, c.cmd);   // le plus grand des deux, jamais la somme
      r.cells[sh] = c;
      if (crue) r.crues += c.need;
    });
    r.cli = galSum(r.cliDet); r.pro = galSum(r.proDet); r.mkQ = galSum(r.mk);
    r.total = GAL_SHOPS.reduce(function(a, sh) { return a + r.cells[sh].need; }, 0) + r.mkQ + r.cli + r.pro;
    r.cuites = r.total - r.crues;
    return r;
  });
}
// { product_id à envoyer: { veigne, tours } } — même source pour Prod. Touriers, 🗓️ Semaine et ✏️ Récap
function galVT(D, iso) {
  const out = {};
  if (D) galLignes(D, iso).forEach(function(r) {
    const v = r.cells.veigne, t = r.cells.tours;
    // v20.447 — la même galette peut partir crue à Veigné et cuite à Tours (hollandaise) : une ligne par fiche envoyée
    [['veigne', v], ['tours', t]].forEach(function(x) { if (x[1].need) (out[x[1].pidEnvoi] = out[x[1].pidEnvoi] || { veigne: 0, tours: 0 })[x[0]] = x[1].need; });
  });
  return out;
}
function galEnVente() { return (products || []).some(function(p) { return estGalette(p.id); }); }
async function galPourProduction(iso) {
  galProdLignes = {};
  if (!galEnVente()) return;
  galProdLignes = galVT(await galLire(iso, 1), iso);
}
function galRappelHtml(pid) {
  const g = galProdLignes[pid]; if (!g) return '';
  return '<div class="gal-rap">👑 ' + [g.veigne ? 'Veigné ' + formatQty(g.veigne) : '', g.tours ? 'Tours ' + formatQty(g.tours) : ''].filter(Boolean).join(' · ')
    + (galetteCrue(pid) ? ' · à envoyer crues' : ' · à envoyer cuites') + '</div>';
}

async function openGalettes() {
  const loc = currentBoutique === 'local';
  if (!adminPros.length) { try { await loadAdminPros(); } catch (e) {} }
  await galCharger((galState && galState.site === currentBoutique && galState.iso) || (loc && currentReapproDate) || todayISO());
}
async function galCharger(iso) {
  const s = galState = { iso: iso, data: null, site: currentBoutique };
  renderGalettes();
  const D = await galLire(iso, 7);
  if (galState !== s) return;
  s.data = D; s.erreur = !D;
  if (D && s.site === 'local') { await galStkCharger(s); if (galState !== s) return; }   // v20.448 — 🧊 stock de crues
  if (currentVue === 'galettes') renderGalettes();
}
function galJour(n) { if (galState) galCharger(addDays(galState.iso, n)); }
function galNom(p) { return p.name.replace(/^Galette /, ''); }
function galFamNom(p) { return galNom(p).replace(/ \d+ parts$/, ''); }   // « hollandaise 4 parts » → « hollandaise »

function galCellTxt(c, sh) {
  const t = [];
  if (c.det.length && (c.det.length > 1 || c.crue)) t.push(c.det.map(function(x) { return galJourTxt(x.j) + ' : ' + formatQty(x.q); }).join(' · '));
  else if (c.ded) t.push('voulu ' + formatQty(c.det[0].q));
  if (c.ded) t.push('− ' + formatQty(c.ded) + (c.crue ? ' au froid' : ' de reste'));
  return t.map(function(x) { return '<small>' + x + '</small>'; }).join('') + (c.livre ? '<small class="gal-ok">✓ livré ' + formatQty(c.cmd) + '</small>' : c.cmd ? '<small class="gal-ok">✓ envoyé ' + formatQty(c.cmd) + '</small>' : '');
}
function galTableHtml(D, iso, papier) {
  const L = galLignes(D, iso), mids = [];
  L.forEach(function(r) { r.mk.forEach(function(m) { if (mids.indexOf(m.mid) === -1) mids.push(m.mid); }); });
  const th = function(sh, cl, nom) { return '<th class="' + cl + '">' + nom + (!papier && sh !== 'saint-avertin' && galLivre(iso) ? '<br><button type="button" class="gal-env" onclick="galEnvoiOuvrir(\'' + sh + '\')">📦 Envoyer</button>' : '') + '</th>'; };
  const z = '<span class="ps-zero">0</span>';
  let h = '<table class="pw-grid gal-t"><thead><tr><th>Galette</th><th>À faire</th>' + th('veigne', 'cc-ve', 'Veigné') + th('tours', 'cc-to', 'Tours') + th('saint-avertin', 'cc-sa', 'St-Av.')
    + mids.map(function(m) { return '<th class="cc-mk">🧺 ' + escapeHtml(MARKET_LABELS_SHORT[m] || m) + '</th>'; }).join('') + '<th class="cc-cmd">⭐ Clients</th><th class="cc-pro">💼 Pros</th></tr></thead><tbody>';
  const nc = 7 + mids.length;
  let tot = 0;
  const veCru = L.filter(function(r) { return !r.frang && r.cells.veigne.crue; }).map(function(r) { return galFamNom(r.p); }).filter(function(x, i, a) { return a.indexOf(x) === i; });
  [['🥐 FRANGIPANE — CRUES pour Veigné et Tours, cuites pour le reste', true], ['🏭 SPÉCIALES — faites au Local, envoyées cuites' + (veCru.length ? ' · sauf ' + escapeHtml(veCru.join(', ')) + ' : CRUE à Veigné' : ''), false]].forEach(function(g) {
    const R = L.filter(function(r) { return r.frang === g[1]; }); if (!R.length) return;
    h += '<tr class="pw-site"><td colspan="' + nc + '">' + g[0] + '</td></tr>';
    R.forEach(function(r) {
      tot += r.total;
      h += '<tr data-g="' + r.pid + '"' + (r.total ? '' : ' class="gal-0"') + '><td class="pw-name">' + escapeHtml(galNom(r.p)) + '</td>'
        + '<td class="pw-tot">' + (r.total ? formatQty(r.total) : z) + (r.crues && r.cuites ? '<small>' + formatQty(r.crues) + ' crues + ' + formatQty(r.cuites) + ' cuites</small>' : '') + '</td>';
      GAL_SHOPS.forEach(function(sh) {
        const c = r.cells[sh];
        h += '<td data-s="' + sh + '" class="' + (c.need ? 'has' : '') + '"><b>' + (c.need ? formatQty(c.need) + (c.crue ? ' <i>crue' + (c.need > 1 ? 's' : '') + '</i>' : '') : z) + '</b>' + galCellTxt(c, sh) + '</td>';
      });
      mids.forEach(function(m) { const x = r.mk.find(function(y) { return y.mid === m; }); h += '<td class="' + (x ? 'has' : '') + '"><b>' + (x ? formatQty(x.q) : z) + '</b>' + (x && x.ded ? '<small>− ' + formatQty(x.ded) + ' revenue' + (x.ded > 1 ? 's' : '') + ' d\'Amboise</small>' : '') + '</td>'; });
      h += '<td class="' + (r.cli ? 'has' : '') + '"><b>' + (r.cli ? formatQty(r.cli) : z) + '</b>'
        + r.cliDet.map(function(x) { return '<small>' + escapeHtml([x.h, x.nom].filter(Boolean).join(' ') + ' · ' + (x.liv ? 'à livrer' : (BOUTIQUE_NAMES[x.shop] || x.shop)) + (r.cliDet.length > 1 ? ' ×' + formatQty(x.q) : '') + (x.note ? ' · ' + x.note : '')) + '</small>'; }).join('') + '</td>'
        + '<td class="' + (r.pro ? 'has' : '') + '"><b>' + (r.pro ? formatQty(r.pro) : z) + '</b>' + r.proDet.map(function(x) { return '<small>' + escapeHtml(x.nom) + (r.proDet.length > 1 ? ' ×' + formatQty(x.q) : '') + '</small>'; }).join('') + '</td></tr>';
    });
  });
  return { html: h + '</tbody></table>', total: tot };
}
// Ce que les boutiques ont compté la veille au soir : cuites et crues séparées
function galResteHtml(D, iso) {
  const F = galFiches();
  const liste = function(o, sh, j) {
    const L = F.filter(function(p) { return o[j + '|' + sh + '|' + p.id] !== undefined; });
    if (!L.length) return '<em>pas compté</em>';
    const pl = L.filter(function(p) { return o[j + '|' + sh + '|' + p.id] > 0; });
    return pl.length ? pl.map(function(p) { return escapeHtml(galNom(p).replace(/ parts$/, ' p.')) + ' ×' + formatQty(o[j + '|' + sh + '|' + p.id]); }).join(' · ') : 'rien';
  };
  return '<div class="gal-restes"><strong>Ce qui restait en boutique</strong>' + GAL_SHOPS.map(function(sh) {
    const j = galSoirPrecedent(sh, iso);
    return '<div class="gr-' + sh + '"><b>' + (BOUTIQUE_NAMES[sh] || sh) + '</b> (' + galJourTxt(j) + ' au soir) · cuites : ' + liste(D.reste, sh, j) + (sh === 'saint-avertin' ? '' : ' · crues au froid : ' + liste(D.crue, sh, j)) + '</div>';
  }).join('') + '</div>';
}
function galSemaineHtml(D) {
  const js = []; for (let i = 0; i < 7; i++) js.push(addDays(D.iso, i));
  const par = js.map(function(j) { const m = {}; galLignes(D, j).forEach(function(r) { m[r.pid] = r; }); return m; });
  let h = '<h3 class="gal-h">À faire les 7 prochains jours</h3><div class="pw-grid-scroll"><table class="pw-grid gal-s"><thead><tr><th>Galette</th><th>Total</th>'
    + js.map(function(j) { return '<th>' + galJourTxt(j) + '</th>'; }).join('') + '</tr></thead><tbody>';
  galFiches().forEach(function(p) {
    let t = 0;
    const c = par.map(function(m) { const q = m[p.id].total; t += q; return '<td>' + (q ? '<b>' + formatQty(q) + '</b>' : '<span class="ps-zero">·</span>') + '</td>'; }).join('');
    if (t) h += '<tr><td class="pw-name">' + escapeHtml(galNom(p)) + '</td><td class="pw-tot">' + formatQty(t) + '</td>' + c + '</tr>';
  });
  return h + '</tbody></table></div>';
}
// v20.447 (Phil, 30/12) — au Local : ce que chaque magasin vend ce jour-là et ce qu'il cuit la veille au soir, modifiable ici.
// La case = le « Voulu » de la boutique (son prévis du jour) ; clients et restes s'ajoutent / se déduisent à côté, jamais dedans.
function galEnvoiPour(sh, S, crue) { if (sh === 'saint-avertin' || (!crue && galLivre(S))) return S; return galProchain(S, -1, galLivre); }
function galMagasinsHtml(D) {
  const S = D.iso;
  let h = '<h3 class="gal-h">🏪 Dans chaque magasin · ventes du ' + galJourTxt(S) + '</h3><div class="gal-aide">Touche un chiffre pour le changer : la boutique le voit, et ce qu\'il faut faire se recalcule. 🔥 = cuit dans la boutique, restes déduits.</div>'
    + '<div class="pw-grid-scroll"><table class="pw-grid gal-b gal-v"><thead><tr><th>Galette</th><th class="cc-ve">Veigné</th><th class="cc-to">Tours</th><th class="cc-sa">St-Av.</th></tr></thead><tbody>';
  galFiches().forEach(function(p) {
    h += '<tr data-g="' + p.id + '"><td class="pw-name">' + escapeHtml(galNom(p)) + '</td>' + GAL_SHOPS.map(function(sh) {
      if (!galOuvert(sh, S)) return '<td data-s="' + sh + '"><small>fermé</small></td>';
      const v = galVoulu(D, sh, p.id, S), soir = galSoirPrecedent(sh, S), t = [];
      if (v.plus) t.push('⭐ + ' + formatQty(v.plus) + ' client' + (v.plus > 1 ? 's' : ''));
      if (galCuitIci(p.id, sh) && p.id !== 'gal_frangipane_part') {
        const re = D.reste[soir + '|' + sh + '|' + p.id], tot = v.mag + v.plus;
        if (tot) t.push('<b class="gal-feu">🔥 cuire ' + formatQty(Math.max(0, tot - (re || 0))) + '</b>' + (re ? ' (− ' + formatQty(re) + ' de reste)' : ''));
      }
      return '<td data-s="' + sh + '"><input type="text" inputmode="numeric" class="gal-in' + (v.mag ? ' has' : '') + '" data-k="magasin" data-s="' + sh + '" data-p="' + p.id + '" value="' + (v.mag ? escapeHtml(formatQty(v.mag)) : '') + '" placeholder="—" onfocus="this.select()" onchange="galMagasinSaisir(\'' + sh + '\',\'' + p.id + '\',this.value)">'
        + t.map(function(x) { return '<small>' + x + '</small>'; }).join('') + '</td>';
    }).join('') + '</tr>';
  });
  return h + '</tbody></table></div>';
}
async function galMagasinSaisir(sh, pid, raw) {
  const s = galState, txt = String(raw || '').trim(); if (!s || !s.data) return;
  const n = txt === '' ? 0 : parseQty(txt), S = s.iso, k = S + '|' + sh + '|' + pid;
  if (n == null || isNaN(n) || n < 0) { showToast('Mets un nombre', 'error'); renderGalettes(); return; }
  setSyncStatus('syncing');
  const r = await supa.from('previs').upsert({ tenant_id: TENANT_ID, boutique_id: sh, product_id: pid, service_date: S, qty: n, updated_by: 'chef_tour', updated_at: new Date().toISOString() }, { onConflict: 'tenant_id,boutique_id,product_id,service_date' });
  if (r.error) { setSyncStatus('error'); showToast('Pas enregistré : ' + r.error.message, 'error'); if (galState === s) renderGalettes(); return; }
  setSyncStatus('ok');
  if (n) s.data.prev[k] = n; else delete s.data.prev[k];
  const env = galEnvoiPour(sh, S, galCuitIci(pid, sh));
  if (env < todayISO()) showToast('⚠️ L\'envoi pour ce jour-là est déjà parti (' + galJourTxt(env) + ') : appelle ' + (BOUTIQUE_NAMES[sh] || sh), 'error');
  if (s.stk) await galStkCharger(s);   // « à fabriquer » suit
  if (galState === s && currentVue === 'galettes') galRendreGarderCase();
}
// Re-rendu sans perdre la case où l'on est en train de taper
function galRendreGarderCase() {
  const f = document.activeElement, on = f && f.classList.contains('gal-in');
  const sel = on ? '.gal-in[data-k="' + f.dataset.k + '"][data-p="' + f.dataset.p + '"]' + (f.dataset.s ? '[data-s="' + f.dataset.s + '"]' : '') : null, brut = on ? f.value : null;
  renderGalettes();
  const n = sel && document.querySelector(sel); if (n) { n.value = brut; n.focus(); }
}
function galEntete(titre, sous) {
  const s = galState;
  return '<div class="date-bar"><button class="date-nav" onclick="galJour(-1)">←</button><div class="date-title">👑 ' + titre + ' <strong>' + escapeHtml(formatDateFr(s.iso)) + '</strong>'
    + (s.iso === todayISO() ? ' <span class="date-today">(aujourd\'hui)</span>' : '') + '<div class="date-sub">' + sous + '</div></div><button class="date-nav" onclick="galJour(1)">→</button></div>';
}
function renderGalettes() {
  const s = galState, mc = document.getElementById('main-content'); if (!s || !mc) return;
  const loc = currentBoutique === 'local';
  let h = loc ? galEntete('Galettes du', 'Tout ce que les touriers ont à faire et à envoyer') : galEntete('Galettes ·', 'À compter ce soir, à la fermeture');
  if (!s.data) { mc.innerHTML = h + '<div class="empty-state">' + (s.erreur ? 'Pas pu lire les galettes. <button class="btn-gold-sm" onclick="galCharger(galState.iso)">🔄 Réessayer</button>' : 'Chargement…') + '</div>'; return; }
  if (!loc) { mc.innerHTML = h + galBoutiqueHtml(); return; }
  const t = galTableHtml(s.data, s.iso);
  h += '<div class="gal-bar"><div class="gal-kpi"><b>' + formatQty(t.total) + '</b> galette' + (t.total > 1 ? 's' : '') + ' à faire</div>'
    + '<button type="button" class="btn-gold-sm" onclick="galCharger(galState.iso)">🔄 Actualiser</button><button type="button" class="btn-gold-sm" onclick="galImprimer()">🖨 Imprimer A4</button></div>'
    + (galLivre(s.iso) ? '' : '<div class="info-banner">Pas de tournée ce jour-là : Veigné et Tours ont été servis à la tournée d\'avant.</div>')
    + galResteHtml(s.data, s.iso) + '<div class="pw-grid-scroll">' + t.html + '</div>'
    + '<div class="gal-aide">Crues : pour les ventes du lendemain (le samedi : dimanche, lundi et mardi), moins les crues déjà au froid. Cuites : pour les ventes du jour, moins les cuites restées la veille. Clients et pros du Local en plus.</div>'
    + galStkHtml(s) + galMagasinsHtml(s.data) + galSemaineHtml(s.data);
  mc.innerHTML = h;
}
function galImprimer() {
  const s = galState; if (!s || !s.data) return;
  _printDocument('<style>body{font-family:Georgia,serif;color:#222}h1{font-size:19px;margin:0 0 6px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #999;padding:4px 5px;text-align:center;vertical-align:top}'
    + 'td.pw-name{text-align:left;font-weight:700}td small{display:block;font-size:9.5px;color:#444}td b{font-size:14px}td.pw-tot{font-size:16px;font-weight:700;background:#FFF4CF}tr.pw-site td{background:#EEE;text-align:left;font-weight:700}.ps-zero{color:#BBB}'
    + 'tr.gal-0{display:none}.gal-restes{margin:0 0 8px;font-size:12px}</style><h1>👑 Galettes · ' + escapeHtml(formatDateFr(s.iso)) + '</h1>' + galResteHtml(s.data, s.iso) + galTableHtml(s.data, s.iso, true).html,
    '@page { size: A4 landscape; margin: 10mm; }');
}

// ----- 📦 Envoyer (touriers) : pose l'envoi du jour, le livreur le voit dans sa tournée -----
let galEnvoi = null;   // { sh, iso, L:[{ pid, nom, q }] }
function galEnvoiOuvrir(sh) {
  const s = galState; if (!s || !s.data) return;
  const L = galLignes(s.data, s.iso).map(function(r) { const c = r.cells[sh]; return { pid: c.pidEnvoi, nom: galNom(r.p) + (c.crue ? ' · CRUE' : ''), q: c.cmd || c.calc, avant: c.cmd, livre: c.livre, part: r.pid === 'gal_frangipane_part' }; })
    .filter(function(x) { return !x.part && products.some(function(p) { return p.id === x.pid; }); });
  if (L.some(function(x) { return x.livre; })) { showToast('Déjà livré par le livreur : l\'envoi ne se change plus ici', 'error'); return; }
  galEnvoi = { sh: sh, iso: s.iso, L: L };
  galEnvoiRendre();
}
function galEnvoiRendre() {
  const e = galEnvoi; let el = document.getElementById('gal-modal');
  if (!e) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'gal-modal'; el.className = 'modal-overlay show'; document.body.appendChild(el); }
  el.innerHTML = '<div class="modal"><div class="modal-title">📦 Envoi à ' + escapeHtml(BOUTIQUE_NAMES[e.sh] || e.sh) + ' · ' + escapeHtml(formatDateFr(e.iso)) + '</div>'
    + e.L.map(function(x, i) { return '<div class="gal-el"><span>' + escapeHtml(x.nom) + '</span><button type="button" onclick="galEnvoiQ(' + i + ',-1)">−</button><input type="text" inputmode="numeric" value="' + escapeHtml(formatQty(x.q)) + '" onfocus="this.select()" onchange="galEnvoiQ(' + i + ',0,this.value)"><button type="button" onclick="galEnvoiQ(' + i + ',1)">＋</button></div>'; }).join('')
    + '<div class="gal-ea"><button type="button" class="metro-btn" onclick="galEnvoi=null;galEnvoiRendre()">Annuler</button><button type="button" class="btn-gold" id="gal-env-ok" onclick="galEnvoiValider()">✓ Envoyé</button></div></div>';
}
function galEnvoiQ(i, d, v) { const x = galEnvoi.L[i]; x.q = Math.max(0, v === undefined ? x.q + d : Math.round(parseQty(v) || 0)); galEnvoiRendre(); }
async function galEnvoiValider() {
  const e = galEnvoi; if (!e || e.enCours) return;
  const L = e.L.filter(function(x) { return x.q > 0 || x.avant; });
  if (!L.length) { showToast('Rien à envoyer', 'error'); return; }
  e.enCours = true; const b = document.getElementById('gal-env-ok'); if (b) { b.disabled = true; b.textContent = '⏳ Enregistrement…'; }
  const now = new Date().toISOString();
  const { error } = await supa.from('reappros').upsert(L.map(function(x) { return { tenant_id: TENANT_ID, boutique_id: e.sh, product_id: x.pid, service_date: e.iso, commander: String(x.q), supplier: 'local', sent_at: now, updated_by: GAL_BY, updated_at: now }; }),
    { onConflict: 'tenant_id,boutique_id,product_id,service_date' });
  if (error) { e.enCours = false; showToast('Pas enregistré : ' + error.message, 'error'); galEnvoiRendre(); return; }
  await galStkEnvoi(e);   // v20.448 — les crues envoyées sortent du stock du Local
  galEnvoi = null; galEnvoiRendre();
  showToast('Envoi à ' + (BOUTIQUE_NAMES[e.sh] || e.sh) + ' noté', 'sync');
  galCharger(e.iso);
}

// ----- Écran du soir des boutiques -----
function galBoutiqueLignes() {
  const s = galState, D = s.data, sh = currentBoutique, S = galVenteSuivante(sh, s.iso), avant = galSoirPrecedent(sh, s.iso);
  return galFiches().filter(function(p) { return p.id !== 'gal_frangipane_part'; }).map(function(p) {
    const k = '|' + sh + '|' + p.id, v = galVoulu(D, sh, p.id, S), cuit = galCuitIci(p.id, sh);
    const r = { p: p, v: v, cuit: cuit, reste: D.reste[s.iso + k], crue: D.crue[s.iso + k], recu: D.cmd[s.iso + k + (cuit ? '_cru' : '')] || 0 };
    r.aCuire = cuit ? Math.max(0, v.mag + v.plus - (r.reste || 0)) : 0;
    const av = D.crue[avant + k];
    if (cuit && (av !== undefined || r.recu)) { r.dispo = (av || 0) + r.recu; r.theo = Math.max(0, r.dispo - r.aCuire); }   // ce qui devrait rester au froid
    return r;
  });
}
function galBoutiqueHtml() {
  const s = galState, sh = currentBoutique, S = galVenteSuivante(sh, s.iso), sa = sh === 'saint-avertin';
  if (!galOuvert(sh, s.iso)) return '<div class="info-banner">Boutique fermée ce jour-là : rien à compter.</div>';
  const inp = function(kind, r, v, ph) { return '<input type="text" inputmode="numeric" class="gal-in' + (v === undefined || v === 0 && kind === 'voulu' ? '' : ' has') + '" data-k="' + kind + '" data-p="' + r.p.id + '" value="' + (v === undefined || (kind === 'voulu' && !v) ? '' : escapeHtml(formatQty(v))) + '" placeholder="' + (ph === undefined ? '—' : ph) + '" onfocus="this.select()" onchange="galSaisir(\'' + kind + '\',\'' + r.p.id + '\',this.value)">'; };
  const L = galBoutiqueLignes(), jS = galJourTxt(S), ici = L.filter(function(r) { return r.cuit; });
  const iciNoms = ici.map(function(r) { return galFamNom(r.p); }).filter(function(x, i, a) { return a.indexOf(x) === i; }).join(' et ');
  const groupe = function(titre, R) {
    if (!R.length) return '';
    const cuit = R[0].cuit;
    return '<h3 class="gal-h">' + titre + '</h3><div class="pw-grid-scroll"><table class="pw-grid gal-b"><thead><tr><th>Galette</th><th>① Cuites qui restent<br><span>ce soir</span></th>' + (cuit ? '<th>② À cuire<br><span>pour ' + jS + '</span></th><th>③ Crues au froid<br><span>sans celles à cuire (②)</span></th>' : '')
      + '<th>Voulu ' + jS + '<br><span>en vitrine</span></th></tr></thead><tbody>'
      + R.map(function(r) {
        return '<tr data-g="' + r.p.id + '"><td class="pw-name">' + escapeHtml(galNom(r.p)) + (r.recu ? '<small>reçu ce matin : ' + formatQty(r.recu) + '</small>' : '') + '</td><td>' + inp('reste', r, r.reste) + '</td>'
          + (cuit ? '<td class="gal-cuire"><b>' + formatQty(r.aCuire) + '</b>' + (r.reste === undefined && r.aCuire ? '<small>compte d\'abord ①</small>' : '') + (r.dispo !== undefined && r.aCuire > r.dispo ? '<small class="gal-manque">⚠️ il n\'y en a que ' + formatQty(r.dispo) + ' au froid</small>' : '') + '</td><td>' + inp('crue', r, r.crue, r.theo === undefined ? '—' : formatQty(r.theo) + ' ?') + '</td>' : '')
          + '<td>' + inp('voulu', r, r.v.mag) + (r.v.plus ? '<small>⭐ + ' + formatQty(r.v.plus) + ' client' + (r.v.plus > 1 ? 's' : '') + '</small>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  };
  return '<div class="gal-restes"><strong>Le soir, compte ce qui reste.</strong> ' + (sa ? 'Les touriers s\'occupent du reste : tout arrive cuit.' : 'Les touriers s\'occupent des envois : <strong>plus rien à commander</strong>. ' + escapeHtml(iciNoms.charAt(0).toUpperCase() + iciNoms.slice(1)) + ' : elles arrivent crues, tu cuis seulement ce qui manque (②), le soir ou le matin. Les autres arrivent cuites.')
    + '<br>Besoin de plus ou de moins demain ? Change « Voulu ».</div>'
    + (sa ? groupe('👑 Toutes les galettes', L) : groupe('🥐 À cuire ici · ' + escapeHtml(iciNoms), ici) + groupe('🏭 Spéciales · arrivent cuites', L.filter(function(r) { return !r.cuit; })));
}
async function galSaisir(kind, pid, raw) {
  const s = galState, sh = currentBoutique, txt = String(raw || '').trim(), q = txt === '' ? null : Math.max(0, parseQty(txt) || 0);
  if (!s || !s.data) return;
  const S = galVenteSuivante(sh, s.iso), now = new Date().toISOString(), base = { tenant_id: TENANT_ID, boutique_id: sh, product_id: pid, updated_by: DEVICE_ID, updated_at: now };
  let r;
  setSyncStatus('syncing');
  if (kind === 'reste') r = await supa.from('sales').upsert(Object.assign({ date: s.iso, reste_j1: q }, base), { onConflict: 'tenant_id,boutique_id,product_id,date' });   // même case que Ventes → Reste J-1
  else if (kind === 'crue') r = await supa.from('galettes_crues').upsert(Object.assign({ date: s.iso, qty: q }, base), { onConflict: 'tenant_id,boutique_id,product_id,date' });
  else r = await supa.from('previs').upsert(Object.assign({ service_date: S, qty: q || 0 }, base), { onConflict: 'tenant_id,boutique_id,product_id,service_date' });
  if (r.error) { setSyncStatus('error'); showToast('Pas enregistré : ' + r.error.message, 'error'); if (galState === s) renderGalettes(); return; }
  setSyncStatus('ok');
  const o = kind === 'reste' ? s.data.reste : kind === 'crue' ? s.data.crue : s.data.prev, k = (kind === 'voulu' ? S : s.iso) + '|' + sh + '|' + pid;
  if (q === null) delete o[k]; else o[k] = q;
  if (galState !== s || currentVue !== 'galettes') return;
  galRendreGarderCase();   // la case suivante garde la main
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
