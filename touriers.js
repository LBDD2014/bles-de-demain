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
// v20.451 (Phil, 30/12) — les crues se commandent EN CARTONS par la boutique (Cmd Local), elle se gère ; jours d'exception : tout est cuit au Local.
const GAL_TOUT_LOCAL = ['2026-12-31'];
function galToutLocal(iso) { return GAL_TOUT_LOCAL.indexOf(iso) !== -1; }
function galGeree(pid) { return estGalette(pid) && !galetteCrue(pid); }   // rien à commander : les touriers s'en occupent
function galCuitIci(pid, sh, iso) {
  if ((sh !== 'veigne' && sh !== 'tours') || !estGalette(pid) || galetteCrue(pid) || galToutLocal(iso)) return false;
  if (!galetteSpeciale(pid)) return true;
  const p = (products || []).find(function(x) { return x.id === pid; });
  return !!p && getProductSupply(p, sh) === 'on_site';
}
function galParCarton(pid) { const p = (products || []).find(function(x) { return x.id === pid + '_cru'; }); return (p && Number(p.conditioning_qty)) || 1; }
// Fait au Local quelle que soit la boutique qui commande (Tours, 26/12 : des bouchées à la reine que le Local n'avait pas vues)
const LOCAL_TOUJOURS = ['bouchee_reine_marche'];
function toujoursLocal(pid, sh, iso) { return LOCAL_TOUJOURS.indexOf(pid) !== -1 || (galetteSpeciale(pid) && !galCuitIci(pid, sh, iso)) || (estGalette(pid) && galToutLocal(iso)); }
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
/* v20.445 → v20.451 — deux circuits à ne jamais mélanger :
   - CRUES (frangipane à Veigné et Tours, hollandaise à Veigné) : la boutique commande ses CARTONS dans Cmd Local et se gère ;
     elle cuit voulu − cuites restantes, le soir ou le matin ;
   - CUITES au Local (spéciales, tout St-Avertin, et tout le 31/12) : calculées par les touriers, voulu − cuites restées la veille.
     Tournée du mardi au samedi : un envoi cuit couvre le jour même et les jours sans passage qui suivent. */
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
// Jours de vente couverts par l'envoi cuit du jour (Veigné, Tours)
function galJoursCouverts(sh, iso) {
  if (!galLivre(iso)) return [];
  const suiv = galProchain(iso, 1, galLivre), out = [];
  for (let d = iso; d < suiv; d = addDays(d, 1)) if (galOuvert(sh, d)) out.push(d);
  return out;
}

// v20.456 (Phil, 30/12) — dimanche / lundi : cuites et parties avec la tournée d'avant (Veigné, Tours). Renvoie ce jour d'envoi, sinon null.
function galEnvoiAvant(pid, sh, iso) {
  return (sh === 'veigne' || sh === 'tours') && !galLivre(iso) && !galCuitIci(pid, sh, iso) ? galProchain(iso, -1, galLivre) : null;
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
    T('pro_orders', '*, pro_order_items(*)').in('boutique_source', ['local', 'veigne', 'tours']).gte('date_livraison', iso).lte('date_livraison', fin).neq('statut', 'annule')
  ]);
  const bad = res.find(function(r) { return r && r.error; });
  if (bad) { showToast('Galettes : ' + bad.error.message, 'error'); return null; }
  const d = { iso: iso, prev: {}, cmd: {}, livre: {}, reste: {}, mk: {}, cli: {}, cliSh: {}, pro: {}, proSh: {} };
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
// À la vente ce jour-là dans la boutique : + ses clients dont la galette est cuite au Local (galVoulu ne les a pas : le Local les compte à part)
function galVente(D, sh, pid, j) {
  const v = galVoulu(D, sh, pid, j), k = j + '|' + pid;
  return { mag: v.mag, plus: v.plus + galSum((D.cli[k] || []).filter(function(x) { return x.shop === sh && !x.liv; })) };
}
function galFiches() {
  const rang = function(p) { const i = GAL_FAM.findIndex(function(f) { return p.id.indexOf(f) !== -1; }); return i === -1 ? 9 : i; };
  return (products || []).filter(function(p) { return estGalette(p.id) && !galetteCrue(p.id); })
    .sort(function(a, b) { return rang(a) - rang(b) || a.name.localeCompare(b.name, 'fr', { numeric: true }); });
}
function galSum(L) { return (L || []).reduce(function(a, x) { return a + x.q; }, 0); }

// Une ligne par galette. cells[shop] = { crue, pidEnvoi, det:[{j,q}], ded, compte, calc, ctn, cmd, livre, need (pièces) }
function galLignes(D, iso) {
  return galFiches().map(function(p) {
    const pid = p.id, part = pid === 'gal_frangipane_part';
    const r = { p: p, pid: pid, cells: {}, crues: 0, mk: D.mk[iso + '|' + pid] || [], cliDet: (D.cli[iso + '|' + pid] || []).filter(function(x) { return part || x.liv || !galEnvoiAvant(pid, x.shop, iso); }), proDet: D.pro[iso + '|' + pid] || [] };
    GAL_SHOPS.forEach(function(sh) {
      const sa = sh === 'saint-avertin', crue = galCuitIci(pid, sh, iso), c = { crue: crue, pidEnvoi: crue ? pid + '_cru' : pid, det: [], ded: 0, calc: 0, ctn: 0 };
      c.cmd = D.cmd[iso + '|' + sh + '|' + c.pidEnvoi] || 0;
      c.livre = !!D.livre[iso + '|' + sh + '|' + c.pidEnvoi];
      if (crue) { c.ctn = c.cmd; c.need = c.ctn * galParCarton(pid); r.crues += c.need; }   // ce que la boutique a commandé, rien d'autre
      else {
        const jours = part && !sa ? [] : sa ? [iso] : galJoursCouverts(sh, iso).filter(function(j) { return !galCuitIci(pid, sh, j); });   // la part se coupe dans une galette de la boutique
        jours.forEach(function(j) { const v = (j === iso ? galVoulu : galVente)(D, sh, pid, j); if (v.mag + v.plus) c.det.push({ j: j, q: v.mag + v.plus }); });
        const reste = D.reste[addDays(iso, -1) + '|' + sh + '|' + pid], voulu = galSum(c.det);
        c.compte = reste !== undefined;
        c.ded = Math.min(reste || 0, voulu);
        c.calc = voulu - c.ded;
        c.need = Math.max(c.calc, c.cmd);   // le plus grand des deux, jamais la somme
      }
      c.cli = galSum(r.cliDet.filter(function(x) { return x.shop === sh && !x.liv; }));   // clients servis dans cette boutique, cuites au Local
      r.cells[sh] = c;
    });
    r.cli = galSum(r.cliDet); r.pro = galSum(r.proDet); r.mkQ = galSum(r.mk);
    r.autres = r.cli + r.pro - GAL_SHOPS.reduce(function(a, sh) { return a + r.cells[sh].cli; }, 0);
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

// ----- v20.455 : plus d'onglet « À faire » (Phil : « de trop »), Magasins est la page principale ; galFaireHtml ne sert plus qu'à la feuille A4. -----
let galOnglet = 'magasins', galDetail = null;
function galOngletVoir(o) { galOnglet = o; galDetail = null; renderGalettes(); }
function galDetailVoir(pid) { galDetail = galDetail === pid ? null : pid; renderGalettes(); }
function galDetailTxt(r) {
  const t = [];
  GAL_SHOPS.forEach(function(sh) {
    const c = r.cells[sh]; if (c.crue || !c.det.length) return;
    t.push('<b>' + (BOUTIQUE_NAMES[sh] || sh) + '</b> · ' + c.det.map(function(x) { return (c.det.length > 1 ? galJourTxt(x.j) + ' : ' : 'vitrine ') + formatQty(x.q); }).join(' · ')
      + (c.ded ? ' − ' + formatQty(c.ded) + ' de reste' : c.compte ? '' : ' (restes pas comptés)') + (c.livre ? ' · ✓ livré ' + formatQty(c.cmd) : c.cmd ? ' · ✓ envoyé ' + formatQty(c.cmd) : ''));
  });
  r.mk.forEach(function(m) { if (m.ded) t.push('<b>🧺 ' + escapeHtml(MARKET_LABELS_SHORT[m.mid] || m.mid) + '</b> · − ' + formatQty(m.ded) + ' revenue' + (m.ded > 1 ? 's' : '') + ' d\'Amboise'); });
  r.cliDet.forEach(function(x) { t.push('⭐ ' + escapeHtml([x.h, x.nom].filter(Boolean).join(' ') + ' ×' + formatQty(x.q) + ' · ' + (x.liv ? 'à livrer' : (BOUTIQUE_NAMES[x.shop] || x.shop)) + (x.note ? ' · ' + x.note : ''))); });
  r.proDet.forEach(function(x) { t.push('💼 ' + escapeHtml(x.nom) + ' ×' + formatQty(x.q)); });
  return t.map(function(x) { return '<div>' + x + '</div>'; }).join('') || 'Rien de plus à savoir.';
}
function galNb(q) { return '<br><b class="gal-nb">' + formatQty(q) + '</b>'; }   // total sous le titre d'une colonne (galColNom ne lit que le texte du titre)
function galPuce(q, txt, cl) { return q ? '<span class="gal-pu ' + cl + '">' + formatQty(q) + ' ' + txt + '</span>' : ''; }
function galFaireHtml(D, iso) {
  const C = galLignes(D, iso).filter(function(r) { return r.cuites > 0; }), mids = [];
  C.forEach(function(r) { r.mk.forEach(function(m) { if (m.q && mids.indexOf(m.mid) === -1) mids.push(m.mid); }); });
  const autres = C.some(function(r) { return r.autres; }), z = '<span class="ps-zero">·</span>', tot = C.reduce(function(a, r) { return a + r.cuites; }, 0);
  const qSh = function(r, sh) { const c = r.cells[sh]; return (c.crue ? 0 : c.need) + c.cli; }, qMk = function(r, m) { const x = r.mk.find(function(y) { return y.mid === m; }); return x ? x.q : 0; };
  const som = function(f) { return galNb(C.reduce(function(a, r) { return a + f(r); }, 0)); };
  let h = '<div class="gal-tit"><h3 class="gal-h">🔥 À cuire et envoyer</h3></div>';
  if (!C.length) h += '<div class="info-banner">Rien à cuire au Local pour ce jour.</div>';
  else {
    h += '<table class="pw-grid gal-t"><thead><tr><th>Galette</th><th>Total' + galNb(tot) + '</th>'
      + [['veigne', 'cc-ve', 'Veigné'], ['tours', 'cc-to', 'Tours'], ['saint-avertin', 'cc-sa', 'St-Av.']].map(function(x) { return '<th class="' + x[1] + '">' + x[2] + som(function(r) { return qSh(r, x[0]); }) + '</th>'; }).join('')
      + mids.map(function(m) { return '<th class="cc-mk">' + escapeHtml(MARKET_LABELS_SHORT[m] || m) + som(function(r) { return qMk(r, m); }) + '</th>'; }).join('') + (autres ? '<th>Autres' + som(function(r) { return r.autres; }) + '</th>' : '') + '</tr></thead><tbody>';
    C.forEach(function(r) {
      h += '<tr data-g="' + r.pid + '"><td class="pw-name">' + escapeHtml(galCourt(r.p)) + '</td><td class="pw-tot">' + formatQty(r.cuites) + '</td>'
        + GAL_SHOPS.map(function(sh) { const q = qSh(r, sh); return '<td data-s="' + sh + '">' + (q ? formatQty(q) : z) + '</td>'; }).join('')
        + mids.map(function(m) { const q = qMk(r, m); return '<td data-m="' + m + '">' + (q ? formatQty(q) : z) + '</td>'; }).join('')
        + (autres ? '<td data-s="autres">' + (r.autres ? formatQty(r.autres) : z) + '</td>' : '') + '</tr>';
    });
    h += '</tbody></table>';
  }
  return h + galCartonsHtml(D, iso);
}
function galCartonsHtml(D, iso) {
  const K = galLignes(D, iso).filter(function(r) { return r.crues > 0; }), z = '<span class="ps-zero">·</span>';
  let h = '';
  if (!galLivre(iso)) return '<div class="info-banner">Pas de tournée ce jour-là.</div>';
  h += '<div class="gal-tit"><h3 class="gal-h">📦 Cartons de crues à préparer</h3></div>';
  if (!K.length) h += '<div class="info-banner">Aucun carton commandé par Veigné ou Tours pour ce jour.</div>';
  else h += '<table class="pw-grid gal-c"><thead><tr><th>Galette</th><th class="cc-ve">Veigné</th><th class="cc-to">Tours</th></tr></thead><tbody>'
    + K.map(function(r) { return '<tr data-g="' + r.pid + '"><td class="pw-name">' + escapeHtml(galCourt(r.p)) + '<small>carton de ' + galParCarton(r.pid) + '</small></td>'
      + ['veigne', 'tours'].map(function(sh) { const c = r.cells[sh]; return '<td data-s="' + sh + '">' + (c.ctn ? formatQty(c.ctn) + '<small>' + formatQty(c.need) + ' galettes</small>' : z) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
  return h;
}
function galCourt(p) { return galNom(p).replace(/ parts$/, '').replace(/^./, function(x) { return x.toUpperCase(); }); }   // « Frangipane 4 »
function galResteHtml(D, iso) {
  const F = galFiches();
  return '<div class="gal-restes"><strong>Cuites qui restaient</strong>' + GAL_SHOPS.map(function(sh) {
    const j = galSoirPrecedent(sh, iso), L = F.filter(function(p) { return D.reste[j + '|' + sh + '|' + p.id] !== undefined; }), pl = L.filter(function(p) { return D.reste[j + '|' + sh + '|' + p.id] > 0; });
    return '<div class="gr-' + sh + '"><b>' + (BOUTIQUE_NAMES[sh] || sh) + '</b> (' + galJourTxt(j) + ' au soir) : ' + (!L.length ? '<em>pas compté</em>' : pl.length ? pl.map(function(p) { return escapeHtml(galCourt(p)) + ' ×' + formatQty(D.reste[j + '|' + sh + '|' + p.id]); }).join(' · ') : 'rien') + '</div>';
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
function galEnvoiPour(sh, S) { return sh === 'saint-avertin' || galLivre(S) ? S : galProchain(S, -1, galLivre); }
function galMagasinsHtml(D) {
  const S = D.iso;
  const LL = galLignes(D, S), par = {}, ou = { local: 0, veigne: 0, tours: 0, avant: 0 }, parSh = {}, mids = [], z = '<span class="ps-zero">·</span>';
  LL.forEach(function(r) { par[r.pid] = r; r.mk.forEach(function(m) { if (m.q && mids.indexOf(m.mid) === -1) mids.push(m.mid); }); });
  const qMk = function(r, m) { const x = r.mk.find(function(y) { return y.mid === m; }); return x ? x.q : 0; }, som = function(f) { return LL.reduce(function(a, r) { return a + f(r); }, 0); };
  const autres = som(function(r) { return r.autres; }), nc = 5 + mids.length + (autres ? 1 : 0);   // autres = pros et livraisons
  const parti = function(sh) { return sh !== 'saint-avertin' && LL.some(function(r) { return r.cells[sh].cmd; }) ? ' ✓' : ''; };
  GAL_SHOPS.forEach(function(sh) {   // à la vente ce jour-là, clients compris ; la part se coupe dans une galette : pas comptée
    parSh[sh] = 0; if (!galOuvert(sh, S)) return;
    galFiches().forEach(function(p) { if (p.id === 'gal_frangipane_part') return; const v = galVente(D, sh, p.id, S), q = v.mag + v.plus; parSh[sh] += q; ou[galCuitIci(p.id, sh, S) ? sh : galEnvoiAvant(p.id, sh, S) ? 'avant' : 'local'] += q; });
  });
  ou.local += autres + som(function(r) { return r.mkQ; });
  const tot = ou.local + ou.veigne + ou.tours + ou.avant, jAv = galLivre(S) ? '' : galJourTxt(galProchain(S, -1, galLivre));
  let h = '<h3 class="gal-h">🏪 Dans chaque magasin · ventes du ' + galJourTxt(S) + '</h3>'
    + (tot ? '<div class="gal-resume"><b>' + formatQty(tot) + ' galette' + (tot > 1 ? 's' : '') + '</b>' + galPuce(ou.local, 'cuites au Local', 'cu-local') + galPuce(ou.veigne, 'cuites à Veigné', 'cu-veigne') + galPuce(ou.tours, 'cuites à Tours', 'cu-tours') + galPuce(ou.avant, 'dans l\'envoi de ' + jAv, 'cu-la') + '</div>' : '')
    + (ou.avant ? '<div class="gal-stop">✋ <strong>Veigné et Tours : ne rien refaire.</strong> Leurs galettes cuites au Local sont dans l\'envoi de ' + jAv + '.' + (ou.local ? '' : ' Rien à cuire au Local ce jour-là.') + '</div>' : '')
    + '<div class="gal-aide">Touche un chiffre pour le changer : la boutique le voit. 🔥 = à cuire, restes déduits. Touche un chiffre 🔥 Local pour le détail.</div>'
    + '<div class="pw-grid-scroll"><table class="pw-grid gal-b gal-v"><thead><tr><th>Galette</th><th>🔥 Local' + galNb(som(function(r) { return r.cuites; })) + '</th>' + [['veigne', 'cc-ve', 'Veigné'], ['tours', 'cc-to', 'Tours'], ['saint-avertin', 'cc-sa', 'St-Av.']].map(function(x) { return '<th class="' + x[1] + '">' + x[2] + parti(x[0]) + galNb(parSh[x[0]]) + '</th>'; }).join('')
      + mids.map(function(m) { return '<th class="cc-mk">' + escapeHtml(MARKET_LABELS_SHORT[m] || m) + galNb(som(function(r) { return qMk(r, m); })) + '</th>'; }).join('') + (autres ? '<th>Autres' + galNb(autres) + '</th>' : '') + '</tr></thead><tbody>';
  galFiches().forEach(function(p) {
    const r = par[p.id], jr = [];   // un envoi du samedi couvre aussi les jours sans tournée
    GAL_SHOPS.forEach(function(sh) { const c = r.cells[sh]; if (!c.crue) c.det.forEach(function(x) { if (x.j !== S && jr.indexOf(x.j) === -1) jr.push(x.j); }); });
    h += '<tr data-g="' + p.id + '"><td class="pw-name">' + escapeHtml(galCourt(p)) + '</td><td data-s="local" class="gal-loc" onclick="galDetailVoir(\'' + p.id + '\')">' + (r.cuites ? '<b>' + formatQty(r.cuites) + '</b>' + (jr.length ? '<small>avec ' + jr.sort().map(galJourTxt).join(', ') + '</small>' : '') : z) + '</td>' + GAL_SHOPS.map(function(sh) {
      if (!galOuvert(sh, S)) return '<td data-s="' + sh + '"><small>fermé</small></td>';
      const v = galVente(D, sh, p.id, S), soir = galSoirPrecedent(sh, S), t = [];
      if (v.plus) t.push('⭐ + ' + formatQty(v.plus) + ' client' + (v.plus > 1 ? 's' : ''));
      if (galCuitIci(p.id, sh, S) && p.id !== 'gal_frangipane_part') {
        const re = D.reste[soir + '|' + sh + '|' + p.id], tot = v.mag + v.plus;
        if (tot) t.push('<b class="gal-feu">🔥 cuire ' + formatQty(Math.max(0, tot - (re || 0))) + '</b>' + (re ? ' (− ' + formatQty(re) + ' de reste)' : ''));
      }
      const q = p.id !== 'gal_frangipane_part' && v.mag + v.plus, av = q && galEnvoiAvant(p.id, sh, S);
      if (av) t.push('✓ envoi de ' + galJourTxt(av));
      const cu = q ? ' class="cu-' + (galCuitIci(p.id, sh, S) ? sh : av ? 'la' : 'local') + '"' : '';
      return '<td data-s="' + sh + '"' + cu + '><input type="text" inputmode="numeric" class="gal-in' + (v.mag ? ' has' : '') + '" data-k="magasin" data-s="' + sh + '" data-p="' + p.id + '" value="' + (v.mag ? escapeHtml(formatQty(v.mag)) : '') + '" placeholder="—" onfocus="this.select()" onchange="galMagasinSaisir(\'' + sh + '\',\'' + p.id + '\',this.value)">'
        + t.map(function(x) { return '<small>' + x + '</small>'; }).join('') + '</td>';
    }).join('')
      + mids.map(function(m) { const q = qMk(r, m); return '<td data-m="' + m + '"' + (q ? ' class="cu-local"' : '') + '>' + (q ? '<b>' + formatQty(q) + '</b>' : z) + '</td>'; }).join('')
      + (autres ? '<td data-s="autres"' + (r.autres ? ' class="cu-local"' : '') + '>' + (r.autres ? '<b>' + formatQty(r.autres) + '</b>' : z) + '</td>' : '') + '</tr>';
    if (galDetail === p.id) h += '<tr class="gal-det"><td colspan="' + nc + '">' + galDetailTxt(r) + '</td></tr>';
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
  const env = galEnvoiPour(sh, S);
  if (!galCuitIci(pid, sh, S) && env < todayISO()) showToast('⚠️ L\'envoi pour ce jour-là est déjà parti (' + galJourTxt(env) + ') : appelle ' + (BOUTIQUE_NAMES[sh] || sh), 'error');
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
  let h = loc ? galEntete('Galettes du', '') : galEntete('Galettes ·', 'À compter ce soir, à la fermeture');
  if (!s.data) { mc.innerHTML = h + '<div class="empty-state">' + (s.erreur ? 'Pas pu lire les galettes. <button class="btn-gold-sm" onclick="galCharger(galState.iso)">🔄 Réessayer</button>' : 'Chargement…') + '</div>'; return; }
  if (!loc) { mc.innerHTML = h + galBoutiqueHtml(); galColsAppliquer(mc); return; }
  h += '<div class="gal-ong">' + [['magasins', 'Magasins'], ['stock', 'Stock cru']].map(function(o) { return '<button type="button" class="' + (galOnglet === o[0] ? 'on' : '') + '" onclick="galOngletVoir(\'' + o[0] + '\')">' + o[1] + '</button>'; }).join('') + '</div>';
  if (galOnglet === 'stock') h += galStkHtml(s) + galSemaineHtml(s.data);
  else {
    h += galResteHtml(s.data, s.iso) + galMagasinsHtml(s.data) + galCartonsHtml(s.data, s.iso)
      + '<div class="gal-pied">' + (galLivre(s.iso) ? '<button type="button" class="btn-gold" onclick="galEnvoiOuvrir(\'veigne\')">📦 Envoyer à Veigné</button><button type="button" class="btn-gold" onclick="galEnvoiOuvrir(\'tours\')">📦 Envoyer à Tours</button>' : '')
      + '<button type="button" class="metro-btn" onclick="galImprimer()">🖨 A4</button><button type="button" class="metro-btn" onclick="galCharger(galState.iso)">🔄</button></div>';
  }
  mc.innerHTML = h;
  galColsAppliquer(mc);
}
// v20.452-453 (Phil, 30/12) — appui long sur le titre d'une colonne, puis glisser : elle se décale. Relâcher sans glisser : la cacher. Retenu par site, sur la tablette.
function galColsTable(t) { return ['gal-c', 'gal-k', 'gal-v', 'gal-b'].find(function(c) { return t.classList.contains(c); }) || null; }   // les 7 jours (gal-s) ne bougent pas
function galColsLire(id) { let o = null; try { o = JSON.parse(localStorage.getItem('lbdd_gal_cols_' + currentBoutique + '_' + id)); } catch (e) {} return { ordre: (o && o.ordre) || [], cache: (o && o.cache) || [] }; }
function galColsEcrire(id, o) { try { localStorage.setItem('lbdd_gal_cols_' + currentBoutique + '_' + id, JSON.stringify(o)); } catch (e) {} }
function galColNom(th) { return Array.from(th.childNodes).filter(function(n) { return n.nodeType === 3; }).map(function(n) { return n.textContent; }).join('').replace(/✓/g, '').replace(/ (dim|lun|mar|mer|jeu|ven|sam)\.? \d+$/, '').trim(); }   // « Voulu dim 3 » → « Voulu » : le réglage tient d'un jour à l'autre
function galColsAppliquer(mc) {
  mc.querySelectorAll('table.pw-grid').forEach(function(t) {
    const id = galColsTable(t); if (!id) return;
    const o = galColsLire(id), ths = Array.from(t.tHead.rows[0].cells), noms = ths.map(galColNom), n = ths.length;
    const rang = function(i) { const k = o.ordre.indexOf(noms[i]); return i === 0 ? -1 : k === -1 ? 99 : k; };   // « Galette » reste toujours à gauche
    const idx = noms.map(function(x, i) { return i; }).sort(function(a, b) { return rang(a) - rang(b) || a - b; });
    let caches = noms.filter(function(x, i) { return i && o.cache.indexOf(x) !== -1; });
    if (caches.length >= n - 1) caches = [];   // jamais un tableau vide
    ths.forEach(function(th, i) { if (i) { th.setAttribute('data-galcol', noms[i]); th.setAttribute('data-galtab', id); th.addEventListener('touchmove', function(e) { if (galColDrag) e.preventDefault(); }, { passive: false }); } });
    if (!caches.length && !o.ordre.length) return;
    Array.from(t.rows).forEach(function(r) {
      const c = Array.from(r.cells);
      if (c.length !== n) { if (c.length === 1) c[0].colSpan = n - caches.length; return; }
      idx.forEach(function(i) { r.appendChild(c[i]); c[i].style.display = caches.indexOf(noms[i]) !== -1 ? 'none' : ''; });
    });
    if (caches.length) t.insertAdjacentHTML('afterend', '<button type="button" class="gal-ann gal-cachees" onclick="galColsTout(\'' + id + '\')">👁 Caché : ' + escapeHtml(caches.join(', ')) + ' · réafficher</button>');
  });
}
function galColsTout(id) { const o = galColsLire(id); o.cache = []; galColsEcrire(id, o); renderGalettes(); }
function galColsFermer() { const el = document.getElementById('gal-cols-modal'); if (el) el.remove(); }
function galColsChoix(quoi) {
  const el = document.getElementById('gal-cols-modal'); if (!el) return;
  const id = el.dataset.tab, nom = el.dataset.col, o = galColsLire(id), sans = function(L) { return L.filter(function(x) { return x !== nom; }); };
  if (quoi === 'cacher') o.cache = sans(o.cache).concat(nom);
  else { o.ordre = []; o.cache = []; }
  galColsEcrire(id, o); galColsFermer(); renderGalettes();
}
function galColsMenu(th) {
  galColsFermer();
  const visibles = Array.from(th.parentNode.cells).filter(function(x) { return x.style.display !== 'none'; }).length - 1, o = galColsLire(th.dataset.galtab);
  const el = document.createElement('div'); el.id = 'gal-cols-modal'; el.className = 'modal-overlay show'; el.dataset.tab = th.dataset.galtab; el.dataset.col = th.dataset.galcol;
  el.innerHTML = '<div class="modal gal-cm"><div class="modal-title">Colonne « ' + escapeHtml(th.dataset.galcol) + ' »</div>'
    + '<div class="modal-sub">Pour la décaler : garde le doigt appuyé, puis glisse.</div>'
    + (visibles > 1 ? '<button type="button" class="metro-btn" onclick="galColsChoix(\'cacher\')">Cacher</button>' : '')
    + (o.ordre.length || o.cache.length ? '<button type="button" class="metro-btn" onclick="galColsChoix(\'tout\')">Remettre comme au départ</button>' : '')
    + '<button type="button" class="metro-btn" onclick="galColsFermer()">Annuler</button></div>';
  document.body.appendChild(el);
}
let galColDrag = null;   // { th, bouge }
function galColGlisser(x) {   // les voisines passent de l'autre côté dès que le doigt dépasse leur milieu ; la colonne tenue ne quitte jamais la page
  const d = galColDrag, vis = function() { return Array.from(d.th.parentNode.cells).filter(function(c, i) { return i && c.style.display !== 'none'; }); };
  for (let n = 0; n < 20; n++) {
    const L = vis(), i = L.indexOf(d.th), mil = function(c) { const r = c.getBoundingClientRect(); return r.left + r.width / 2; };
    const dr = L[i + 1] && x > mil(L[i + 1]), ga = L[i - 1] && x < mil(L[i - 1]); if (!dr && !ga) return;
    const a = d.th.cellIndex, b = (dr ? L[i + 1] : L[i - 1]).cellIndex, nb = d.th.parentNode.cells.length;
    Array.from(d.th.closest('table').rows).forEach(function(r) {
      if (r.cells.length !== nb) return;
      if (dr) r.insertBefore(r.cells[b], r.cells[a]); else r.insertBefore(r.cells[b], r.cells[a].nextSibling);
    });
    d.bouge = true;
  }
}
function galColPoser() {
  const d = galColDrag; galColDrag = null; if (!d) return;
  d.th.closest('table').classList.remove('gal-glisse'); d.th.classList.remove('gal-tenue');
  if (!d.bouge) { galColsMenu(d.th); return; }
  const id = d.th.dataset.galtab, o = galColsLire(id), noms = Array.from(d.th.parentNode.cells).slice(1).map(galColNom);
  o.ordre = noms.concat(o.ordre.filter(function(x) { return noms.indexOf(x) === -1; }));   // une colonne absente ce jour-là (marché) garde un rang
  galColsEcrire(id, o); renderGalettes();
}
(function() {
  let t = null, x0 = 0, y0 = 0;
  const stop = function() { if (t) { clearTimeout(t); t = null; } };
  const th = function(e) { return e.target && e.target.closest ? e.target.closest('th[data-galcol]') : null; };
  document.addEventListener('pointerdown', function(e) {
    stop(); const c = th(e); if (!c) return; x0 = e.clientX; y0 = e.clientY;
    t = setTimeout(function() { t = null; if (!c.isConnected) return; galColDrag = { th: c, bouge: false }; c.classList.add('gal-tenue'); c.closest('table').classList.add('gal-glisse'); if (navigator.vibrate) navigator.vibrate(20); }, 450);
  });
  document.addEventListener('pointermove', function(e) {
    if (galColDrag) { if (galColDrag.th.isConnected) galColGlisser(e.clientX); else galColDrag = null; return; }
    if (t && Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) > 12) stop();
  });
  document.addEventListener('scroll', stop, true);
  ['pointerup', 'pointercancel'].forEach(function(n) { document.addEventListener(n, function() { stop(); if (galColDrag && !galColDrag.th.isConnected) galColDrag = null; galColPoser(); }, true); });
  document.addEventListener('contextmenu', function(e) { if (th(e)) e.preventDefault(); });
})();
function galImprimer() {
  const s = galState; if (!s || !s.data) return;
  _printDocument('<style>body{font-family:Georgia,serif;color:#222}h1{font-size:19px;margin:0 0 6px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #999;padding:4px 5px;text-align:center;vertical-align:top}'
    + 'td.pw-name{text-align:left;font-weight:700}td small{display:block;font-size:9.5px;color:#444}td b{font-size:14px}td.pw-tot{font-size:16px;font-weight:700;background:#FFF4CF}tr.pw-site td{background:#EEE;text-align:left;font-weight:700}.ps-zero{color:#BBB}'
    + 'tr.gal-0{display:none}.gal-restes{margin:0 0 8px;font-size:12px}</style><h1>👑 Galettes · ' + escapeHtml(formatDateFr(s.iso)) + '</h1>' + galFaireHtml(s.data, s.iso),
    '@page { size: A4 landscape; margin: 10mm; }');
}

// ----- 📦 Envoyer (touriers) : pose l'envoi du jour, le livreur le voit dans sa tournée -----
let galEnvoi = null;   // { sh, iso, L:[{ pid, nom, q }] }
function galEnvoiOuvrir(sh) {
  const s = galState; if (!s || !s.data) return;
  const L = [];
  galLignes(s.data, s.iso).forEach(function(r) {
    const c = r.cells[sh]; if (r.pid === 'gal_frangipane_part' || (c.crue && !c.ctn)) return;   // crue pas commandée : la boutique se gère
    L.push({ pid: c.pidEnvoi, nom: galCourt(r.p) + (c.crue ? ' · cartons de ' + galParCarton(r.pid) : ''), q: c.crue ? c.ctn : c.cmd || c.calc, avant: c.cmd, livre: c.livre, mult: c.crue ? galParCarton(r.pid) : 0 });
  });
  galEnvoi = { sh: sh, iso: s.iso, L: L, tout: !L.some(function(x) { return x.q > 0; }) };
  galEnvoiRendre();
}
function galEnvoiRendre() {
  const e = galEnvoi; let el = document.getElementById('gal-modal');
  if (!e) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'gal-modal'; el.className = 'modal-overlay show'; document.body.appendChild(el); }
  el.innerHTML = '<div class="modal"><div class="modal-title">📦 Envoi à ' + escapeHtml(BOUTIQUE_NAMES[e.sh] || e.sh) + ' · ' + escapeHtml(formatDateFr(e.iso)) + '</div>'
    + e.L.map(function(x, i) { if (!x.q && !x.avant && !x.vu && !e.tout) return ''; x.vu = 1; if (x.livre) return '<div class="gal-el"><span>' + escapeHtml(x.nom) + '</span><b class="gal-ok">✓ livré ' + formatQty(x.q) + '</b></div>'; return '<div class="gal-el"><span>' + escapeHtml(x.nom) + '</span><button type="button" onclick="galEnvoiQ(' + i + ',-1)">−</button><input type="text" inputmode="numeric" value="' + escapeHtml(formatQty(x.q)) + '" onfocus="this.select()" onchange="galEnvoiQ(' + i + ',0,this.value)"><button type="button" onclick="galEnvoiQ(' + i + ',1)">＋</button></div>'; }).join('')
    + (e.tout ? '' : '<button type="button" class="gal-ann" onclick="galEnvoi.tout=true;galEnvoiRendre()">＋ autre galette</button>')
    + '<div class="gal-ea"><button type="button" class="metro-btn" onclick="galEnvoi=null;galEnvoiRendre()">Annuler</button><button type="button" class="btn-gold" id="gal-env-ok" onclick="galEnvoiValider()">✓ Envoyé</button></div></div>';
}
function galEnvoiQ(i, d, v) { const x = galEnvoi.L[i]; x.q = Math.max(0, v === undefined ? x.q + d : Math.round(parseQty(v) || 0)); galEnvoiRendre(); }
async function galEnvoiValider() {
  const e = galEnvoi; if (!e || e.enCours) return;
  const L = e.L.filter(function(x) { return x.q > 0 || x.avant; });
  if (!L.length) { showToast('Rien à envoyer', 'error'); return; }
  e.enCours = true; const b = document.getElementById('gal-env-ok'); if (b) { b.disabled = true; b.textContent = '⏳ Enregistrement…'; }
  const now = new Date().toISOString();
  const M = L.filter(function(x) { return !x.livre; });   // déjà livré : la ligne du livreur ne bouge plus, seul le stock suit
  const { error } = !M.length ? {} : await supa.from('reappros').upsert(M.map(function(x) { return { tenant_id: TENANT_ID, boutique_id: e.sh, product_id: x.pid, service_date: e.iso, commander: String(x.q), supplier: 'local', sent_at: now, updated_by: GAL_BY, updated_at: now }; }),
    { onConflict: 'tenant_id,boutique_id,product_id,service_date' });
  if (error) { e.enCours = false; showToast('Pas enregistré : ' + error.message, 'error'); galEnvoiRendre(); return; }
  await galStkEnvoi(e);   // v20.448 — les crues envoyées sortent du stock du Local
  galEnvoi = null; galEnvoiRendre();
  showToast('Envoi à ' + (BOUTIQUE_NAMES[e.sh] || e.sh) + ' noté', 'sync');
  galCharger(e.iso);
}

// ----- Écran du soir des boutiques -----
function galBoutiqueLignes() {
  const s = galState, D = s.data, sh = currentBoutique, S = galVenteSuivante(sh, s.iso);
  return galFiches().filter(function(p) { return p.id !== 'gal_frangipane_part'; }).map(function(p) {
    const k = '|' + sh + '|' + p.id, v = galVente(D, sh, p.id, S), cuit = galCuitIci(p.id, sh, S);
    const r = { p: p, v: v, cuit: cuit, reste: D.reste[s.iso + k] };
    r.aCuire = cuit ? Math.max(0, v.mag + v.plus - (r.reste || 0)) : 0;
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
    return '<h3 class="gal-h">' + titre + '</h3><div class="pw-grid-scroll"><table class="pw-grid gal-b"><thead><tr><th>Galette</th><th>① Cuites qui restent<br><span>ce soir</span></th>' + (cuit ? '<th>② À cuire<br><span>pour ' + jS + '</span></th>' : '')
      + '<th>Voulu ' + jS + '<br><span>en vitrine</span></th></tr></thead><tbody>'
      + R.map(function(r) {
        return '<tr data-g="' + r.p.id + '"><td class="pw-name">' + escapeHtml(galNom(r.p)) + '</td><td>' + inp('reste', r, r.reste) + '</td>'
          + (cuit ? '<td class="gal-cuire"><b>' + formatQty(r.aCuire) + '</b>' + (r.reste === undefined && r.aCuire ? '<small>compte d\'abord ①</small>' : '') + '</td>' : '')
          + '<td>' + inp('voulu', r, r.v.mag) + (r.v.plus ? '<small>⭐ + ' + formatQty(r.v.plus) + ' client' + (r.v.plus > 1 ? 's' : '') + '</small>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  };
  const cl = 'cu-' + (sh === 'saint-avertin' ? 'local' : sh), T = L.reduce(function(o, r) {
    const q = r.v.mag + r.v.plus, re = Math.min(q, r.reste || 0); o.q += q; o.re += re; if (r.cuit) o.ici += q - re; else o.loc += q - re; return o;
  }, { q: 0, re: 0, ici: 0, loc: 0 });
  const resume = T.q ? '<div class="gal-resume"><b>Pour ' + jS + ' : ' + formatQty(T.q) + ' galette' + (T.q > 1 ? 's' : '') + '</b>' + galPuce(T.ici, 'à cuire ici', cl) + galPuce(T.loc, 'cuites au Local', 'cu-local') + galPuce(T.re, 'déjà en boutique', 'cu-la') + '</div>' : '';
  return resume + '<div class="gal-restes"><strong>Le soir, compte ce qui reste.</strong> ' + (!ici.length ? 'Pour ' + jS + ', tout arrive cuit du Local.' : escapeHtml(iciNoms.charAt(0).toUpperCase() + iciNoms.slice(1)) + ' : tu cuis seulement ce qui manque (②), le soir ou le matin, et <strong>tu commandes tes cartons de crues dans Cmd Local</strong>. Les autres arrivent cuites.')
    + '<br>Besoin de plus ou de moins demain ? Change « Voulu ».</div>'
    + (!ici.length ? groupe('👑 Toutes les galettes', L) : groupe('🥐 À cuire ici · ' + escapeHtml(iciNoms), ici) + groupe('🏭 Spéciales · arrivent cuites', L.filter(function(r) { return !r.cuit; })));
}
async function galSaisir(kind, pid, raw) {
  const s = galState, sh = currentBoutique, txt = String(raw || '').trim(), q = txt === '' ? null : Math.max(0, parseQty(txt) || 0);
  if (!s || !s.data) return;
  const S = galVenteSuivante(sh, s.iso), now = new Date().toISOString(), base = { tenant_id: TENANT_ID, boutique_id: sh, product_id: pid, updated_by: DEVICE_ID, updated_at: now };
  let r;
  setSyncStatus('syncing');
  if (kind === 'reste') r = await supa.from('sales').upsert(Object.assign({ date: s.iso, reste_j1: q }, base), { onConflict: 'tenant_id,boutique_id,product_id,date' });   // même case que Ventes → Reste J-1
  else r = await supa.from('previs').upsert(Object.assign({ service_date: S, qty: q || 0 }, base), { onConflict: 'tenant_id,boutique_id,product_id,service_date' });
  if (r.error) { setSyncStatus('error'); showToast('Pas enregistré : ' + r.error.message, 'error'); if (galState === s) renderGalettes(); return; }
  setSyncStatus('ok');
  const o = kind === 'reste' ? s.data.reste : s.data.prev, k = (kind === 'voulu' ? S : s.iso) + '|' + sh + '|' + pid;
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
