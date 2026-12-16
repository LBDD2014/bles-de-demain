/* v20.406 — Fiche produit unique (16/12/2026, maquette fiche-produit-mockup.html validée par Phil).
   Une seule fiche pour créer / modifier un produit, enregistrée partout en un appui :
   products (nom, catégorie, type, actif, saison, où vendu / qui fait, marchés, prix, TVA, caisse),
   ft_compositions (recette ou matière + grammes par pièce ; produit acheté = la matière en pièces),
   ft_produits (étiquette, allergènes déclarés, procédé), fab_ingredients + ft_prix_achat (produit acheté).
   Chargé par fiches.html : utilise ses données (mats, recs, lignes, compos, ftProd, pa, tvaF, ic*…) et FTC. */

const FP_CATS = [['pains','Pains'],['viennoiserie','Viennoiserie'],['brioches_special','Brioches'],['patisserie_petits','Petits gâteaux'],
  ['patisserie_gros','Gros gâteaux'],['gateaux_secs','Gâteaux secs'],['traiteur','Traiteur'],['sec_traiteur','Sec & traiteur'],
  ['boissons','Boissons'],['revente','Épicerie / revente'],['bases_patisserie','Bases pâtisserie'],['ingredients','Ingrédients']];
const FP_CAT_ACHETE = ['boissons', 'revente'];
// v20.406 — qui voit les prix : BackOffice / maître / community manager ; les boulangers et pâtissiers (recettes, chefs) jamais
const FP_SANS_PRIX = ['recettes', 'veigne-pat-chef', 'local-tour-chef']; // noms de compte = boutique_id, « _ » → « - »
function ftPrix() { return FP_SANS_PRIX.indexOf(compte) === -1; }
const FP_SITES = [['veigne','Veigné'],['tours','Tours'],['saint-avertin','St-Avertin']];
const FP_FAIT = [['on_site','Sur place'],['local','Le Local'],['veigne','Veigné']];
const FP_MARCHES = [['amboise','Amboise'],['beaujardin','Beaujardin']];
const FP_MOIS = ['Janv.','Févr.','Mars','Avr.','Mai','Juin','Juil.','Août','Sept.','Oct.','Nov.','Déc.'];
const FP_TVAS = [[5.5,'5,5 % (à emporter)'],[10,'10 % (sur place)'],[20,'20 % (alcool, confiserie…)']];
let fpe = null; // fiche en cours

function fpCatLbl(c) { const x = FP_CATS.find(a => a[0] === c); return x ? x[1] : (c || ''); }
function fpTicketNom(n) { return String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/gi, 'OE').toUpperCase().replace(/[^A-Z0-9 %\-\/]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 20); }
function fpNewPid(name) {
  const s = norm(name).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24) || 'prod';
  return s + '_' + Date.now().toString(36).slice(-4) + Math.floor(Math.random() * 1296).toString(36);
}
function fpAuj() { const d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function fpEnSaison(s, jour) { // la saison dit-elle « actif » à cette date ? (null = pas d'avis)
  jour = jour || fpAuj();
  if (!s || !s.mode) return null;
  if (s.mode === 'mois') return Array.isArray(s.mois) && s.mois.indexOf(+jour.slice(5, 7)) !== -1;
  if (s.mode === 'dates') return !!(s.du && s.au && jour >= s.du && jour <= s.au);
  return null;
}

// ---------- ouverture ----------
function fpOpen(pid) {
  const p = pid ? (prodsAll.find(x => x.id === pid) || null) : null;
  const f = (pid && ftProd[pid]) || {};
  const cs = pid ? composDe(pid).map(x => Object.assign({}, x)) : [];
  const d = p ? JSON.parse(JSON.stringify(p)) : { id: null, name: '', category: '', actif: true, usage: 'both', type_produit: 'fabrique', saison: null,
    supply_by_boutique: {}, marches: [], prix_vente: null, prix_vente_unite: 'piece', tva_pct: null, code_caisse: null, nom_ticket: '', famille_caisse: null, ean: '', prix_cession: null };
  d.supply_by_boutique = Object.assign({}, d.supply_by_boutique || {});
  d.marches = (d.marches || []).slice();
  if (!d.type_produit) d.type_produit = 'fabrique';
  fpe = { neuf: !p, p: d, c: cs, f: { denomination: f.denomination || '', poids_net_g: f.poids_net_g == null ? null : +f.poids_net_g, dlc_jours: f.dlc_jours == null ? null : +f.dlc_jours,
    conservation: f.conservation || '', allergenes: Array.isArray(f.allergenes) ? f.allergenes.slice() : null, allergenes_source: f.allergenes_source || null, procede: f.procede || '' },
    achat: fpAchatDe(d, cs), cible: 25, declModif: false, nomTicketTouche: !!d.nom_ticket };
  fpRender();
  window.scrollTo(0, 0);
}
function fpAchatDe(d, cs) { // produit acheté : la matière (comptée en pièces) et son prix en cours
  const c = cs.find(x => x.ingredient_id && x.pieces != null) || (d.type_produit === 'achete' ? cs.find(x => x.ingredient_id) : null);
  const m = c ? matById(c.ingredient_id) : null;
  const soc = 'societe_1';
  const pr = m ? FTC.prixCourant(pa, soc, m.id) : null;
  return { ingredient_id: m ? m.id : null, ref: m ? (m.code_fournisseur || '') : '', fournisseur: pr ? (pr.fournisseur || '') : '',
    colis: pr ? +pr.qte || 1 : 1, prix: pr ? +pr.prix : null, prixInit: pr ? +pr.prix : null, colisInit: pr ? +pr.qte || 1 : 1, societe: soc,
    allergenes: m ? (Array.isArray(m.allergenes) ? m.allergenes.slice() : null) : null };
}

// ---------- calculs ----------
function fpCompos() { // composition telle qu'elle sera enregistrée
  const e = fpe;
  if (e.p.type_produit === 'achete') return [{ product_id: e.p.id, ingredient_id: fpAchatId(), recette_id: null, grammes: null, pieces: 1, position: 1 }];
  return e.c.filter(c => c.recette_id || c.ingredient_id);
}
function fpCalc(site) { return FTC.produit({ compos: fpCompos(), recs: recs, lignes: lignes, mats: fpMatsAvecAchat(), site: site == null ? ftSite : site }); }
function fpAchatId() { return fpe.achat.ingredient_id || '__fp_neuf'; } // matière pas encore créée : provisoire
function fpMatsAvecAchat() { // la matière du produit acheté avec les allergènes tapés dans la fiche
  const e = fpe; if (e.p.type_produit !== 'achete') return mats;
  if (!e.achat.ingredient_id) return mats.concat([{ id: '__fp_neuf', nom: e.p.name || 'Produit acheté', unite: 'pièce', allergenes: e.achat.allergenes }]);
  return mats.map(m => m.id === e.achat.ingredient_id ? Object.assign({}, m, { allergenes: e.achat.allergenes }) : m);
}
function fpPrixAvecAchat() { // prix en cours + le prix tapé dans la fiche (pas encore enregistré)
  const e = fpe, a = e.achat;
  if (e.p.type_produit !== 'achete' || a.prix == null) return pa;
  return pa.concat([{ id: 9e15, societe: a.societe, ingredient_id: fpAchatId(), prix: a.prix, qte: a.colis || 1, unite: 'pièce', date_effet: '9999-12-31', saisi_le: '9999' }]);
}
function fpTva() { const p = fpe.p; return p.tva_pct != null ? +p.tva_pct : (tvaF[p.category] != null ? +tvaF[p.category] : 5.5); }
function fpPoidsPiece() { const e = fpe; if (e.f.poids_net_g) return +e.f.poids_net_g; const r = fpCalc(''); return r.poids || null; }
function fpPvPiece() { // prix de vente TTC d'une pièce
  const p = fpe.p; if (p.prix_vente == null) return null; const u = p.prix_vente_unite || 'piece';
  if (u === 'piece') return +p.prix_vente; const g = fpPoidsPiece(); if (!g) return null;
  return u === 'kg' ? +p.prix_vente * g / 1000 : +p.prix_vente * g / 100;
}
function fpCout(site) { // coût d'une pièce pour la boutique (sa société ; Tours livré par une autre société = prix du relevé 🤝)
  const e = fpe, p = e.p, sup = site ? (p.supply_by_boutique || {})[site] : null;
  const o = { cout: null, source: 'matiere', note: '', sansPrix: [] };
  if (site && (sup === 'local' || sup === 'veigne') && socDe(sup) !== socDe(site)) {
    o.source = 'releve';
    const cli = icCli.find(c => c.site === site && c.actif !== false);
    if (!cli) { o.note = 'pas de client 🤝 pour cette boutique'; return o; }
    const main = p.id ? icPrixT.find(x => x.client_id === cli.id && x.product_id === p.id) : null, fam = icFamT.find(x => x.client_id === cli.id && x.famille === p.category);
    const tvaR = fam ? +fam.tva_pct : 5.5, rem = fam ? +fam.remise_pct : 0;
    const pttc = main ? +main.prix : (p.prix_vente != null && (p.prix_vente_unite || 'piece') === 'piece' ? +p.prix_vente * (1 - rem / 100) : null);
    if (pttc == null) { o.note = 'pas de prix de relevé'; return o; }
    o.cout = pttc / (1 + tvaR / 100); o.note = main ? 'prix « entre nous »' : 'prix de vente − ' + fe(rem, 0) + ' %';
    return o;
  }
  const cs = fpCompos(); if (!cs.length) { o.note = e.p.type_produit === 'achete' ? 'pas de prix d\'achat' : 'pas de recette'; return o; }
  const r = FTC.produitCout({ mats: fpMatsAvecAchat(), prix: fpPrixAvecAchat(), societe: socDe(site || 'veigne'), recs: recs, lignes: lignes, site: site || '', compos: cs });
  o.cout = r.cout; o.sansPrix = r.sansPrix; if (r.sansPrix.length) o.note = 'prix d\'achat manquant : ' + r.sansPrix.join(', ');
  return o;
}
function fpCoul(pct) { return pct == null ? 'var(--grey-light)' : pct <= 25 ? 'var(--green)' : pct <= 40 ? 'var(--orange)' : 'var(--red)'; }

// ---------- affichage ----------
function fpSeg(opts, cur, onclick) {
  return '<span class="fp-seg">' + opts.map(o => '<button class="' + (o[0] === cur ? 'on' : '') + '" onclick="' + onclick.replace('$', esc(JSON.stringify(o[0])).replace(/"/g, '&quot;')) + '">' + esc(o[1]) + '</button>').join('') + '</span>';
}
function fpRender() {
  const e = fpe, p = e.p, ach = p.type_produit === 'achete';
  let h = '<div class="bar"><button class="b" onclick="fpFermer()">← Produits</button><h2 style="margin:0;flex:1">' + (e.neuf ? 'Nouveau produit' : esc(p.name)) + '</h2>'
    + (p.code_caisse ? '<span class="badge f">' + esc(p.code_caisse) + '</span>' : '') + '</div>';
  // 1 · le produit
  h += '<div class="card fp-c"><h3><span class="fp-n">1</span> Le produit</h3>'
    + '<div class="bar"><b>Type :</b>' + fpSeg([['fabrique', '🥖 Fabriqué par nous'], ['achete', '🛒 Acheté (revente, boissons)']], p.type_produit, 'fpSetType($)') + '</div>'
    + '<div class="grid2"><div><label>Nom (sur les tablettes)</label><input id="fpNom" value="' + esc(p.name) + '" oninput="fpSetNom(this.value)" placeholder="ex : Tartelette citron"></div>'
    + '<div><label>Catégorie</label><select onchange="fpSetCat(this.value)"><option value="">— choisir —</option>'
    + FP_CATS.map(c => '<option value="' + c[0] + '"' + (p.category === c[0] ? ' selected' : '') + '>' + esc(c[1]) + '</option>').join('')
    + (p.category && !FP_CATS.some(c => c[0] === p.category) ? '<option selected value="' + esc(p.category) + '">' + esc(p.category) + '</option>' : '') + '</select></div></div>'
    + '<div class="bar" style="margin-top:10px"><span class="fp-sw' + (p.actif ? '' : ' off') + '" onclick="fpSetActif(!fpe.p.actif)"><i></i><b>' + (p.actif ? 'Actif' : 'Inactif (caché partout)') + '</b></span>'
    + fpSeg([['annee', 'Toute l\'année'], ['mois', 'Une partie de l\'année'], ['dates', 'Éphémère (dates)']], p.saison && p.saison.mode || 'annee', 'fpSetSaison($)') + '</div>';
  if (p.saison && p.saison.mode === 'mois') {
    h += '<div class="muted" style="margin-top:6px">Mois où il est fait : il se réveille le 1<sup>er</sup> de ses mois et s\'endort le 1<sup>er</sup> du mois suivant, chaque année.</div><div class="fp-mois">'
      + FP_MOIS.map((m, i) => '<button class="' + ((p.saison.mois || []).indexOf(i + 1) !== -1 ? 'on' : '') + '" onclick="fpMois(' + (i + 1) + ')">' + m + '</button>').join('') + '</div>';
  } else if (p.saison && p.saison.mode === 'dates') {
    h += '<div class="bar" style="margin-top:6px"><label class="muted">Du <input type="date" value="' + esc(p.saison.du || '') + '" onchange="fpDates(\'du\',this.value)"></label>'
      + '<label class="muted">Au <input type="date" value="' + esc(p.saison.au || '') + '" onchange="fpDates(\'au\',this.value)"></label><span class="muted">s\'active le premier jour, se coupe le lendemain du dernier</span></div>';
  }
  h += '<div class="muted" style="margin-top:6px">Inactif = absent des Ventes, des réassorts, des commandes et de la caisse ; la fiche et ses chiffres restent.</div></div>';
  // 2 · recette ou achat
  h += ach ? fpAchatHtml() : fpRecetteHtml();
  // 3 · où
  h += fpOuHtml();
  // 4 · prix et marge
  if (ftPrix()) h += '<div class="card fp-c" id="fpPrixCard"></div>';
  else h += '<div class="card fp-c"><h3><span class="fp-n">4</span> Prix et marge</h3><div class="muted">Réglés par le BackOffice.</div></div>';
  // 5 · caisse
  h += '<div class="card fp-c"><h3><span class="fp-n">5</span> Caisse <span class="muted" style="font-weight:normal">(pour n\'importe quelle caisse)</span></h3><div class="grid2">'
    + '<div><label>Code article (fixe, jamais réutilisé)</label><input value="' + esc(p.code_caisse || 'donné à l\'enregistrement') + '" readonly style="background:#F2EEE6"></div>'
    + '<div><label>Nom court sur le ticket (20 lettres)</label><input maxlength="20" value="' + esc(p.nom_ticket || fpTicketNom(p.name)) + '" oninput="fpe.p.nom_ticket=this.value;fpe.nomTicketTouche=true"></div>'
    + '<div><label>Famille caisse</label><input value="' + esc(p.famille_caisse || '') + '" placeholder="' + esc(fpCatLbl(p.category) || 'd\'après la catégorie') + '" oninput="fpe.p.famille_caisse=this.value"></div>'
    + '<div><label>Code-barres (EAN)</label><input inputmode="numeric" value="' + esc(p.ean || '') + '" placeholder="' + (ach ? 'celui imprimé sur le produit' : 'pas besoin') + '" oninput="fpe.p.ean=this.value.replace(/\\s/g,\'\')"></div></div></div>';
  h += fpVentesHtml();
  h += '<div class="fp-bar"><span id="fpEtat"></span><span style="flex:1"></span><button class="b" onclick="fpFermer()">Annuler</button><button class="b gold" onclick="fpEnregistrer()">✓ Enregistrer partout</button></div>';
  document.getElementById('main').innerHTML = h;
  fpMaj();
  if (!fpe.neuf) { if (fpV.jours && fpV.pid === fpe.p.id) fpVentesRender(); else fpVentesCharger(); }
}
function fpRecetteHtml() {
  const e = fpe;
  let h = '<div class="card fp-c"><h3><span class="fp-n">2</span> La recette → allergènes et coût calculés tout seuls</h3>'
    + '<table class="l"><tr><th>Composant d\'une pièce (recette ou matière)</th><th style="text-align:right">Grammes</th><th class="fp-cout" style="text-align:right">Coût</th><th>Allergènes</th><th></th></tr>';
  const cm = FTC.coutMatieres({ mats: mats, prix: pa, societe: socDe(ftSite || 'veigne') });
  e.c.forEach((c, i) => {
    const r = c.recette_id ? recById(c.recette_id) : null, m = c.ingredient_id ? matById(c.ingredient_id) : null;
    const one = FTC.produit({ compos: [Object.assign({}, c, { grammes: c.grammes || 1 })], recs: recs, lignes: lignes, mats: mats, site: ftSite });
    const co = FTC.produitCout({ mats: mats, prix: pa, societe: socDe(ftSite || 'veigne'), recs: recs, lignes: lignes, site: ftSite, compos: [c] });
    const enPc = c.pieces != null;
    h += '<tr><td><button class="pick' + (r ? ' sr' : '') + '" onclick="' + (r || m ? 'fpTuiles(' + i + ')' : 'fpPick(' + i + ')') + '">' + esc(r ? '📒 ' + r.nom : m ? m.nom : '— choisir —') + (r || m ? ' <span class="muted">⇄</span>' : '') + '</button></td>'
      + '<td class="num"><input class="qte" inputmode="decimal" value="' + esc(fq(enPc ? c.pieces : c.grammes)) + '" onchange="fpQte(' + i + ',this.value)"> '
      + '<select onchange="fpUnite(' + i + ',this.value)"><option value="g"' + (enPc ? '' : ' selected') + '>g</option>' + (m ? '<option value="pc"' + (enPc ? ' selected' : '') + '>pièce</option>' : '') + '</select></td>'
      + '<td class="num fp-cout">' + ((c.grammes || c.pieces) && (r || m) ? (co.sansPrix.length ? '<span class="muted">?</span>' : fe(co.cout) + ' €') : '') + '</td>'
      + '<td>' + (r || m ? alChips(one.allergenes, one.inconnus.length) : '') + '</td>'
      + '<td><button class="b sm" onclick="fpe.c.splice(' + i + ',1);fpRender()">✕</button></td></tr>';
  });
  h += '</table><div class="bar" style="margin-top:6px"><button class="b sm" onclick="fpe.c.push({id:nid(\'fc\'),recette_id:null,ingredient_id:null,grammes:null});fpPick(fpe.c.length-1)">+ composant</button>'
    + '<span class="muted">⇄ = changer la couche (pâte sucrée, sablé breton, fond acheté…)</span><span style="flex:1"></span>'
    + '<button class="b sm" onclick="fpFicheRecette()">🖨 Fiche recette (quantités à produire)</button></div>';
  // procédé : celui des recettes utilisées + celui du produit (montage, finition)
  const procs = e.c.map(c => c.recette_id ? recById(c.recette_id) : null).filter(r => r && r.procede);
  h += '<div style="margin-top:12px"><b>📝 Procédé</b>'
    + (procs.length ? procs.map(r => '<div class="muted" style="margin-top:4px"><b>' + esc(r.nom) + '</b> : ' + esc(r.procede).replace(/\n/g, '<br>') + '</div>').join('') : '')
    + '<textarea rows="4" style="width:100%;margin-top:6px" placeholder="Montage, finition, cuisson du produit… une étape par ligne" oninput="fpe.f.procede=this.value">' + esc(e.f.procede) + '</textarea></div>';
  // étiquette
  h += '<div class="grid2" style="margin-top:10px"><div><label>Nom sur l\'étiquette</label><input placeholder="' + esc(e.p.name) + '" value="' + esc(e.f.denomination) + '" oninput="fpe.f.denomination=this.value"></div>'
    + '<div><label>Poids net (g)</label><input inputmode="decimal" value="' + esc(fq(e.f.poids_net_g)) + '" placeholder="vide = poids de la composition" onchange="fpe.f.poids_net_g=num(this.value);fpMaj()"></div>'
    + '<div><label>À consommer dans (jours)</label><input inputmode="numeric" value="' + esc(e.f.dlc_jours == null ? '' : e.f.dlc_jours) + '" oninput="fpe.f.dlc_jours=num(this.value)"></div>'
    + '<div><label>Conservation</label><input list="pvcons" value="' + esc(e.f.conservation) + '" oninput="fpe.f.conservation=this.value"><datalist id="pvcons">' + PV_CONSERV.map(c => '<option value="' + esc(c) + '">').join('') + '</datalist></div></div>';
  h += '<div id="fpAll" style="margin-top:10px"></div>' + fpDeclHtml()
    + '<div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:12px;align-items:flex-start"><div><label class="muted">Aperçu de l\'étiquette (62 mm)</label><div id="pvApercu" style="background:#fff;border:1px solid #ddd;padding:4px;margin-top:4px"></div></div>'
    + '<div style="flex:1;min-width:220px" id="pvAlerte"></div></div></div>';
  return h;
}
// allergènes déclarés (catalogue, Élodie, BackOffice) : servent à l'affiche tant que la composition n'est pas complète
function fpDeclHtml() {
  const e = fpe, al = e.f.allergenes;
  return '<div class="card" style="padding:10px;margin-top:10px;box-shadow:none;border:1px solid #eee3c8" id="fpDecl"><b>Allergènes déclarés</b>'
    + (al == null ? ' — <b style="color:var(--orange)">pas renseignés</b>' : e.f.allergenes_source === 'catalogue' ? ' <span class="muted">(repris du catalogue Excel)</span>' : e.f.allergenes_source === 'page_allergenes' ? ' <span class="muted">(par Élodie, page Allergènes)</span>' : '')
    + '<div class="muted" style="margin:4px 0 6px">Utilisés par l\'affiche A4 des boutiques tant que la composition n\'est pas complète.</div>'
    + '<div>' + FT_ALL.map(a => '<span class="chip' + (al && al.indexOf(a[0]) !== -1 ? ' on' : '') + '" onclick="fpDeclToggle(\'' + a[0] + '\')">' + esc(a[1]) + '</span>').join(' ') + '</div>'
    + '<div style="margin-top:6px"><button class="b sm" onclick="fpDeclSet([])">Aucun allergène (vérifié)</button> <button class="b sm" onclick="fpDeclSet(null)">Je ne sais pas encore</button></div></div>';
}
function fpDeclToggle(k) { const a = fpe.f.allergenes ? fpe.f.allergenes.slice() : []; const i = a.indexOf(k); if (i === -1) a.push(k); else a.splice(i, 1); fpDeclSet(a); }
function fpDeclSet(a) { fpe.f.allergenes = a; fpe.f.allergenes_source = a == null ? null : 'backoffice'; fpe.declModif = true; const el = document.getElementById('fpDecl'); if (el) el.outerHTML = fpDeclHtml(); fpMaj(); }
function fpApercu() { // étiquette 62 mm + ce qui manque
  const e = fpe, el = document.getElementById('pvApercu'); if (!el) return;
  const cs = fpCompos(), res = fpCalc(ftSite);
  if (!document.getElementById('ftcCss')) { const st = document.createElement('style'); st.id = 'ftcCss'; st.textContent = '.lb{width:62mm;font-family:Arial,Helvetica,sans-serif;color:#000;padding:2mm 2.5mm 3mm;line-height:1.15}' + FTC.CSS; document.head.appendChild(st); }
  el.innerHTML = FTC.etiquetteHtml({ nom: e.f.denomination || e.p.name, poids_net_g: e.f.poids_net_g, dlc_jours: e.f.dlc_jours, conservation: e.f.conservation, adresse: '(adresse de la boutique qui imprime)' }, res);
  const w = [];
  if (!cs.length) w.push('Pas encore de composition : la boutique ne pourra pas imprimer l\'étiquette.');
  if (res.inconnus.length) w.push('Allergènes pas renseignés : ' + res.inconnus.map(esc).join(', ') + ' → onglet Matières. Tant qu\'il en manque, les boutiques ne peuvent pas imprimer.');
  if (res.sansPoids.length) w.push('Poids inconnu (en pièces), rangé en dernier : ' + res.sansPoids.map(esc).join(', '));
  if (res.vide.length) w.push('Recette sans ingrédients : ' + res.vide.map(esc).join(', '));
  if (e.c.some(c => (c.recette_id || c.ingredient_id) && !c.grammes && c.pieces == null)) w.push('Un composant n\'a pas de poids.');
  const ec = FTC.ecartDeclare(cs.length ? res : null, { allergenes: e.f.allergenes });
  if (ec) w.push('<b>La composition ne donne pas les mêmes allergènes que ceux déclarés</b>' + (ec.enPlus.length ? ' · en plus : ' + esc(FTC.allergenesTexte(ec.enPlus)) : '') + (ec.enMoins.length ? ' · déclarés mais absents de la composition : ' + esc(FTC.allergenesTexte(ec.enMoins)) : '') + '. L\'affiche prend la composition.');
  document.getElementById('pvAlerte').innerHTML = w.length ? '<div class="banner warn">' + w.join('<br>') + '</div>' : '<div class="banner ref">✓ Étiquette complète.</div>';
}
function fpAchatHtml() {
  const e = fpe, a = e.achat, m = a.ingredient_id ? matById(a.ingredient_id) : null;
  const four = (typeof facFour !== 'undefined' && Array.isArray(facFour) ? facFour : []).filter(f => f.actif !== false).map(f => f.nom);
  let h = '<div class="card fp-c"><h3><span class="fp-n">2</span> L\'achat → prix de revient calculé tout seul</h3><div class="grid2">'
    + '<div><label>Fournisseur</label><input list="fpFour" value="' + esc(a.fournisseur) + '" oninput="fpe.achat.fournisseur=this.value"><datalist id="fpFour">' + four.map(n => '<option value="' + esc(n) + '">').join('') + '</datalist></div>'
    + '<div><label>Réf. chez le fournisseur</label><input value="' + esc(a.ref) + '" oninput="fpe.achat.ref=this.value"></div>'
    + '<div><label>Pièces par colis</label><input inputmode="numeric" value="' + esc(a.colis || 1) + '" onchange="fpe.achat.colis=num(this.value)||1;fpMaj()"></div>'
    + '<div><label>Prix d\'achat HT du colis</label><input inputmode="decimal" value="' + esc(a.prix == null ? '' : fq(a.prix)) + '" onchange="fpe.achat.prix=num(this.value);fpMaj()"></div></div>'
    + '<div class="muted" id="fpAchatPiece" style="margin-top:6px"></div>'
    + (m ? '<div class="muted">Matière liée : ' + esc(m.nom) + ' — le prix se met à jour tout seul à chaque facture lue (🧾 Factures).</div>' : '<div class="muted">Une matière « ' + esc(e.p.name || 'du même nom') + ' » sera créée pour suivre le prix (factures, marges).</div>')
    + '<div style="margin-top:10px"><b>Allergènes</b> <span class="muted">(lus sur l\'étiquette du produit)</span><div>'
    + FT_ALL.map(x => '<span class="chip' + (a.allergenes && a.allergenes.indexOf(x[0]) !== -1 ? ' on' : '') + '" onclick="fpAchatAl(\'' + x[0] + '\')">' + esc(x[1]) + '</span>').join(' ')
    + '</div><div style="margin-top:6px"><button class="b sm" onclick="fpe.achat.allergenes=[];fpRender()">Aucun allergène (vérifié)</button> '
    + (a.allergenes == null ? '<b style="color:var(--orange)">pas encore renseignés</b>' : '') + '</div></div></div>';
  return h;
}
function fpOuHtml() {
  const e = fpe, p = e.p, sb = p.supply_by_boutique, ach = p.type_produit === 'achete';
  let h = '<div class="card fp-c"><h3><span class="fp-n">3</span> Où il est vendu' + (ach ? '' : ', fait et envoyé') + '</h3><table class="l"><tr><th>Boutique</th><th>Vendu ici ?</th>' + (ach ? '' : '<th>Fait par</th>') + '<th>Ce que ça déclenche</th></tr>';
  FP_SITES.forEach(s => {
    const v = sb[s[0]] && sb[s[0]] !== 'none';
    h += '<tr><td><b>' + s[1] + '</b></td><td>' + fpSeg([[true, 'Oui'], [false, 'Non']], v, 'fpVendu(\'' + s[0] + '\',$)') + '</td>'
      + (ach ? '' : '<td>' + (v ? fpSeg(FP_FAIT.filter(f => !(s[0] === 'veigne' && f[0] === 'veigne')), sb[s[0]], 'fpFait(\'' + s[0] + '\',$)') : '') + '</td>')
      + '<td class="muted">' + fpDeclenche(s[0], sb[s[0]]) + '</td></tr>';
  });
  h += '<tr><td><b>Marchés</b></td><td colspan="' + (ach ? 2 : 3) + '">' + FP_MARCHES.map(m => '<span class="chip' + (p.marches.indexOf(m[0]) !== -1 ? ' on' : '') + '" onclick="fpMarche(\'' + m[0] + '\')">' + m[1] + '</span>').join(' ')
    + ' <span class="muted">case sur le Tableau marché</span></td></tr></table>'
    + '<div class="bar" style="margin-top:8px"><label class="muted">Sert à <select onchange="fpe.p.usage=this.value">'
    + [['both', 'Ventes + réassorts'], ['ventes', 'Ventes seulement'], ['reappro', 'Réassorts seulement']].map(u => '<option value="' + u[0] + '"' + (p.usage === u[0] ? ' selected' : '') + '>' + u[1] + '</option>').join('')
    + '</select></label><label class="muted fp-cout">Prix de cession aux pros <input inputmode="decimal" style="width:90px" value="' + esc(p.prix_cession == null ? '' : fq(p.prix_cession)) + '" onchange="fpe.p.prix_cession=num(this.value)"> €</label></div></div>';
  return h;
}
function fpDeclenche(site, sup) {
  if (!sup || sup === 'none') return '—';
  const nom = { veigne: 'Veigné', tours: 'Tours', 'saint-avertin': 'St-Avertin' }[site];
  if (fpe.p.type_produit === 'achete') return 'Ventes de ' + nom;
  if (sup === 'on_site') return '« À produire » et Ventes de ' + nom;
  if (sup === 'local') return 'Réassort ' + nom + ' → fait au Local' + (socDe('local') !== socDe(site) ? ' · relevé 🤝' : '');
  if (sup === 'veigne') return 'Cmd Veigné Pât. de ' + nom + ' → fait à Veigné' + (socDe('veigne') !== socDe(site) ? ' · relevé 🤝' : '');
  return '';
}
function fpMaj() { // parties qui bougent sans tout redessiner : allergènes, prix, marge, état
  const e = fpe, p = e.p, ach = p.type_produit === 'achete';
  const res = fpCalc(ftSite);
  const al = document.getElementById('fpAll');
  if (al) {
    const fp = { allergenes: e.f.allergenes }, ec = FTC.ecartDeclare(fpCompos().length ? res : null, fp);
    al.innerHTML = '<b>Allergènes du produit :</b> ' + (fpCompos().length ? alChips(res.allergenes, res.inconnus.length) : '<span class="muted">ajoute la recette</span>')
      + (res.inconnus.length ? '<div class="muted">À renseigner dans 🥕 Matières : ' + res.inconnus.map(esc).join(', ') + '</div>' : '')

      + (fpCompos().length ? '<div class="muted">Poids d\'une pièce (composition) : ' + fq(Math.round(res.poids)) + ' g</div>' : '');
  }
  fpApercu();
  const ap = document.getElementById('fpAchatPiece');
  if (ap) ap.innerHTML = e.achat.prix != null ? '= <b>' + fe(e.achat.prix / (e.achat.colis || 1), 3) + ' € HT</b> la pièce' : 'Tape le prix du colis pour avoir le prix de revient.';
  // 4 · prix et marge
  const tva = fpTva(), ttc = fpPvPiece(), ht = ttc != null ? ttc / (1 + tva / 100) : null;
  const ventes = FP_SITES.filter(s => p.supply_by_boutique[s[0]] && p.supply_by_boutique[s[0]] !== 'none');
  const c0 = fpCout(ventes.length ? ventes[0][0] : 'veigne');
  const conseil = c0.cout != null && e.cible ? c0.cout / (e.cible / 100) * (1 + tva / 100) : null;
  let h = '<h3><span class="fp-n">4</span> Prix et marge</h3><div class="bar">'
    + '<label class="muted">Prix de vente TTC <input inputmode="decimal" style="width:100px" value="' + esc(p.prix_vente == null ? '' : fq(p.prix_vente)) + '" onchange="fpe.p.prix_vente=num(this.value);fpMaj()"></label>'
    + '<label class="muted">Vendu <select onchange="fpe.p.prix_vente_unite=this.value;fpMaj()">' + [['piece', 'à la pièce'], ['kg', 'au kg'], ['100g', 'aux 100 g']].map(u => '<option value="' + u[0] + '"' + ((p.prix_vente_unite || 'piece') === u[0] ? ' selected' : '') + '>' + u[1] + '</option>').join('') + '</select></label>'
    + '<label class="muted">TVA <select onchange="fpe.p.tva_pct=this.value===\'\'?null:+this.value;fpMaj()"><option value="">famille (' + fe(tvaF[p.category] != null ? tvaF[p.category] : 5.5, 1) + ' %)</option>'
    + FP_TVAS.map(t => '<option value="' + t[0] + '"' + (p.tva_pct != null && +p.tva_pct === t[0] ? ' selected' : '') + '>' + t[1] + '</option>').join('') + '</select></label>'
    + '<label class="muted">Je vise un coût de <select onchange="fpe.cible=+this.value;fpMaj()">' + [20, 25, 30, 35, 40].map(v => '<option' + (e.cible === v ? ' selected' : '') + ' value="' + v + '">' + v + ' %</option>').join('') + '</select></label>'
    + (conseil != null ? '<span class="muted">→ prix conseillé <b>' + fe(conseil) + ' €</b> <button class="b sm" onclick="fpe.p.prix_vente=Math.round(' + conseil + '*20)/20;fpe.p.prix_vente_unite=\'piece\';fpMaj()">prendre</button></span>' : '') + '</div>';
  if (!ventes.length) h += '<div class="muted">Coche au moins une boutique (bloc 3) pour voir la marge.</div>';
  else {
    h += '<table class="l" style="margin-top:8px"><tr><th>Boutique</th><th style="text-align:right">Prix HT</th><th style="text-align:right">Son coût</th><th style="text-align:right">Marge</th><th style="text-align:right">Coût %</th></tr>';
    ventes.forEach(s => {
      const c = fpCout(s[0]), pct = ht && c.cout != null ? c.cout / ht * 100 : null;
      h += '<tr><td>' + s[1] + (c.note ? '<div class="muted">' + esc(c.note) + '</div>' : '') + '</td><td class="num">' + (ht != null ? fe(ht) + ' €' : '—') + '</td><td class="num">' + (c.cout != null ? fe(c.cout) + ' €' : '—') + '</td>'
        + '<td class="num" style="color:' + fpCoul(pct) + ';font-weight:700">' + (ht != null && c.cout != null ? fe(ht - c.cout) + ' €' : '—') + '</td>'
        + '<td class="num" style="color:' + fpCoul(pct) + ';font-weight:700">' + (pct != null ? fe(pct, 0) + ' %' : '—') + '</td></tr>';
    });
    h += '</table><div class="muted">Coût = matières seules (prix d\'achat de la société de la boutique). Vert ≤ 25 %, orange de 25 à 40 %, rouge au-delà = pas rentable.</div>';
  }
  const pc = document.getElementById('fpPrixCard'); if (pc) pc.innerHTML = h;
  // état
  const manque = [];
  if (!String(p.name || '').trim()) manque.push('le nom');
  if (!p.category) manque.push('la catégorie');
  const et = document.getElementById('fpEtat');
  if (et) et.innerHTML = manque.length ? 'Il manque ' + manque.join(' et ') : (res.inconnus.length ? '✓ Prêt · ' + res.inconnus.length + ' matière(s) sans allergènes' : '✓ Tout est prêt');
}

// ---------- saisie ----------
function fpSetType(t) { if (t === 'achete' && !ftPrix()) { toast('Les produits achetés (revente, boissons) se créent depuis le BackOffice'); return; } fpe.p.type_produit = t; fpRender(); }
function fpSetNom(v) {
  fpe.p.name = v; if (!fpe.nomTicketTouche) fpe.p.nom_ticket = fpTicketNom(v);
  const tn = document.querySelectorAll('.fp-c input[maxlength="20"]')[0]; if (tn && !fpe.nomTicketTouche) tn.value = fpe.p.nom_ticket;
  fpMaj();
}
function fpSetCat(c) {
  if (FP_CAT_ACHETE.indexOf(c) !== -1 && !ftPrix()) { toast('Les produits achetés (revente, boissons) se créent depuis le BackOffice'); fpRender(); return; }
  fpe.p.category = c;
  if (FP_CAT_ACHETE.indexOf(c) !== -1) fpe.p.type_produit = 'achete';
  if (c === 'boissons' && fpe.p.tva_pct == null) fpe.p.tva_pct = 5.5;
  fpRender();
}
function fpSetActif(v) { fpe.p.actif = v; fpRender(); }
function fpSetSaison(m) {
  const p = fpe.p;
  if (m === 'annee') p.saison = null;
  else if (m === 'mois') p.saison = { mode: 'mois', mois: (p.saison && p.saison.mois) || [] };
  else p.saison = { mode: 'dates', du: (p.saison && p.saison.du) || fpAuj(), au: (p.saison && p.saison.au) || fpAuj() };
  const s = fpEnSaison(p.saison); if (s != null) p.actif = s;
  fpRender();
}
function fpMois(n) { const a = fpe.p.saison.mois, i = a.indexOf(n); if (i === -1) a.push(n); else a.splice(i, 1); a.sort((x, y) => x - y); const s = fpEnSaison(fpe.p.saison); if (s != null) fpe.p.actif = s; fpRender(); }
function fpDates(k, v) { fpe.p.saison[k] = v; const s = fpEnSaison(fpe.p.saison); if (s != null) fpe.p.actif = s; fpRender(); }
function fpVendu(site, v) {
  const sb = fpe.p.supply_by_boutique;
  if (!v) sb[site] = 'none';
  else if (!sb[site] || sb[site] === 'none') sb[site] = fpe.p.type_produit === 'achete' ? 'on_site' : (site === 'saint-avertin' ? 'local' : 'on_site');
  fpRender();
}
function fpFait(site, v) { fpe.p.supply_by_boutique[site] = v; fpRender(); }
function fpMarche(m) { const a = fpe.p.marches, i = a.indexOf(m); if (i === -1) a.push(m); else a.splice(i, 1); fpRender(); }
function fpAchatAl(k) { const a = fpe.achat.allergenes ? fpe.achat.allergenes.slice() : []; const i = a.indexOf(k); if (i === -1) a.push(k); else a.splice(i, 1); fpe.achat.allergenes = a; fpRender(); }
function fpQte(i, v) { const c = fpe.c[i]; if (c.pieces != null) c.pieces = num(v); else c.grammes = num(v); fpRender(); }
function fpUnite(i, u) { const c = fpe.c[i]; if (u === 'pc') { c.pieces = c.pieces || 1; c.grammes = null; } else { c.grammes = c.grammes || null; c.pieces = null; } fpRender(); }
function fpPick(i) { pickIdx = i; pickExclu = null; pickCb = function (t, id) { const c = fpe.c[pickIdx]; if (t === 'm') { c.ingredient_id = id; c.recette_id = null; } else { c.recette_id = id; c.ingredient_id = null; } fpRender(); }; pickOuvrir(); }
function fpFermer() { fpe = null; try { history.replaceState(null, '', 'fiches.html?onglet=pv'); } catch (e) {} renderPv(); }

// ---------- enregistrement : tout, en une fois ----------
async function fpEnregistrer() {
  const e = fpe, p = e.p, ach = p.type_produit === 'achete';
  if (!String(p.name || '').trim()) { toast('Il faut un nom'); return; }
  if (!p.category) { toast('Il faut une catégorie'); return; }
  const autre = prodsAll.find(x => x.id !== p.id && norm(x.name) === norm(p.name) && x.actif !== false);
  if (autre && !confirm('« ' + autre.name + ' » existe déjà. Créer quand même un deuxième produit du même nom ?')) return;
  if (p.saison && p.saison.mode === 'mois' && !(p.saison.mois || []).length) { toast('Choisis au moins un mois, ou « Toute l\'année »'); return; }
  try {
    // 1) produit acheté : sa matière (allergènes, réf.) et son prix
    if (ach) {
      const a = e.achat;
      if (!a.ingredient_id) {
        const row = { id: matNewId(p.name), nom: p.name.trim(), categorie: p.category === 'boissons' ? 'boissons' : 'revente', unite: 'pièce', bio: false, actif: true, fiches_seul: true,
          allergenes: a.allergenes, code_fournisseur: a.ref || null };
        const r = await supa.from('fab_ingredients').insert(row); if (r.error) throw r.error;
        mats.push(row); a.ingredient_id = row.id;
      } else {
        const patch = { allergenes: a.allergenes, code_fournisseur: a.ref || null };
        const r = await supa.from('fab_ingredients').update(patch).eq('id', a.ingredient_id); if (r.error) throw r.error;
        Object.assign(matById(a.ingredient_id) || {}, patch);
      }
      if (a.prix != null && (a.prix !== a.prixInit || (a.colis || 1) !== a.colisInit)) {
        const row = { societe: a.societe, ingredient_id: a.ingredient_id, prix: a.prix, qte: a.colis || 1, unite: 'pièce', fournisseur: a.fournisseur || null, date_effet: fpAuj(), saisi_par: compte + ' · fiche produit' };
        const r = await supa.from('ft_prix_achat').insert(row).select(); if (r.error) throw r.error;
        pa = pa.concat(r.data || [row]); a.prixInit = a.prix; a.colisInit = a.colis || 1;
      }
    }
    // 2) la fiche produit
    const row = { name: p.name.trim(), category: p.category, actif: !!p.actif, usage: p.usage || 'both', type_produit: p.type_produit, saison: p.saison || null,
      supply_by_boutique: p.supply_by_boutique, marches: p.marches, prix_vente: p.prix_vente, prix_vente_unite: p.prix_vente_unite || 'piece', tva_pct: p.tva_pct,
      nom_ticket: String(p.nom_ticket || fpTicketNom(p.name)).slice(0, 20) || null, famille_caisse: String(p.famille_caisse || '').trim() || null, ean: String(p.ean || '').trim() || null,
      prix_cession: p.prix_cession };
    let r;
    if (e.neuf) { row.id = fpNewPid(p.name); row.tenant_id = TENANT; r = await supa.from('products').insert(row).select(); }
    else r = await supa.from('products').update(row).eq('id', p.id).select();
    if (r.error) throw r.error;
    if (!r.data || !r.data.length) throw new Error('enregistrement refusé par la base');
    const saved = r.data[0]; p.id = saved.id; p.code_caisse = saved.code_caisse;
    // 3) composition
    const rows = fpCompos().map((c, i) => ({ id: nid('fc'), product_id: p.id, recette_id: c.recette_id || null, ingredient_id: c.ingredient_id || null,
      grammes: c.grammes == null ? null : +c.grammes, pieces: c.pieces == null ? null : +c.pieces, position: i + 1 }));
    r = await supa.from('ft_compositions').delete().eq('product_id', p.id); if (r.error) throw r.error;
    if (rows.length) { r = await supa.from('ft_compositions').insert(rows); if (r.error) throw r.error; }
    // 4) étiquette, allergènes déclarés, procédé
    const fp = { product_id: p.id, denomination: String(e.f.denomination || '').trim() || null, poids_net_g: e.f.poids_net_g, dlc_jours: e.f.dlc_jours == null ? null : Math.round(e.f.dlc_jours),
      conservation: String(e.f.conservation || '').trim() || null, procede: String(e.f.procede || '').trim() || null, maj_le: new Date().toISOString(), maj_par: compte };
    if (ach) { fp.allergenes = e.achat.allergenes == null ? null : FT_ALL.map(a => a[0]).filter(k => e.achat.allergenes.indexOf(k) !== -1); fp.allergenes_source = e.achat.allergenes == null ? null : 'backoffice'; }
    else if (e.declModif) { fp.allergenes = e.f.allergenes == null ? null : FT_ALL.map(a => a[0]).filter(k => e.f.allergenes.indexOf(k) !== -1); fp.allergenes_source = e.f.allergenes == null ? null : 'backoffice'; }
    else { const o = ftProd[p.id] || {}; if ('allergenes' in o) { fp.allergenes = Array.isArray(o.allergenes) ? o.allergenes : null; fp.allergenes_source = o.allergenes_source || null; } }
    r = await supa.from('ft_produits').upsert(fp, { onConflict: 'product_id' }); if (r.error) throw r.error;
    // mémoire locale
    const i = prodsAll.findIndex(x => x.id === p.id); if (i === -1) prodsAll.push(saved); else prodsAll[i] = saved;
    fpMajProds(); compos = compos.filter(c => c.product_id !== p.id).concat(rows); ftProd[p.id] = fp;
    toast(e.neuf ? 'Produit créé · ' + (saved.code_caisse || '') : 'Enregistré partout');
    fpOpen(p.id);
  } catch (err) {
    const m = String(err && err.message || err);
    toast('Pas enregistré : ' + (/column|does not exist/.test(m) ? 'le fichier SQL v20.406 n\'est pas encore lancé' : m));
  }
}

/* ================= v20.406 — étape 2 : déclinaisons, assemblage en tuiles, fiche recette à imprimer ================= */

// ---------- déclinaisons de recettes (Ciabatta olives = pâte Ciabatta + garniture) ----------
function recDeclinaisons(id) { return recs.filter(r => r.declinaison_de === id && !r.site && r.actif !== false); }
function recBaseKg(l) { // poids de pâte de base dans la déclinaison (1re ligne = la recette de base)
  const b = l.find(x => x.sous_recette_id && ed && x.sous_recette_id === ed.r.declinaison_de);
  return b ? FTC.enKg(b.quantite, b.unite) : null;
}
function recDecliner() { // nouvelle déclinaison : 1re ligne = la recette de base, à compléter (olives, comté…)
  const base = ed.ref;
  const u = norm(base.unite || '');
  const r = { id: nid('ft'), nom: base.nom + ' ', famille: base.famille, sous_cat: base.sous_cat || '', rendement: 1, unite: u.indexOf('farine') !== -1 || base.famille === 'boulangerie' ? 'bac' : (base.unite || 'kg'),
    procede: '', site: null, parent_id: null, actif: true, declinaison_de: base.id };
  ed = { ref: r, r: r, l: [{ id: nid('fl'), recette_id: r.id, ingredient_id: null, sous_recette_id: base.id, quantite: base.famille === 'boulangerie' ? 2.5 : 1, unite: 'kg', note: 'pâte de base' }], neuve: true };
  ftScale = null; renderEd();
  toast('Donne un nom, le poids de pâte, puis ajoute la garniture');
}
function recDeclHtml() { // bandeau « famille » dans l'éditeur de recette
  if (!ed) return '';
  const r = ed.r;
  if (r.declinaison_de) {
    const b = recById(r.declinaison_de);
    return '<div class="banner var">🧬 Déclinaison de <b>' + esc(b ? b.nom : '?') + '</b> : la pâte est prise sur la recette de base (sa farine n\'est pas comptée deux fois), on ajoute la garniture.'
      + ' Une garniture peut se compter <b>en % de la pâte</b> (colonne %).</div>';
  }
  if (ed.neuve || r.site) return '';
  const ds = recDeclinaisons(r.id);
  return '<div class="banner ref">🧬 <b>Déclinaisons</b> : ' + (ds.length ? ds.map(d => '<span class="chip" onclick="recOpen(\'' + esc(d.id) + '\')">↳ ' + esc(d.nom) + '</span>').join(' ') : '<span class="muted">aucune</span>')
    + ' <button class="b sm gold" onclick="recDecliner()">+ déclinaison</button></div>';
}
function recPctSet(i, v) { // garniture en % de la pâte → quantité en kg
  const l = ed.l[i]; l.pct_base = num(v);
  const kg = recBaseKg(ed.l);
  if (l.pct_base != null && kg != null) { l.quantite = Math.round(kg * l.pct_base / 100 * 1000) / 1000; l.unite = 'kg'; }
  renderEdLines();
}
function recPctRecalc() { // le poids de pâte a changé : les garnitures en % suivent
  const kg = recBaseKg(ed.l); if (kg == null) return;
  ed.l.forEach(l => { if (l.pct_base != null) { l.quantite = Math.round(kg * l.pct_base / 100 * 1000) / 1000; l.unite = 'kg'; } });
}

// ---------- fiche recette à imprimer (quantités à produire) ----------
function recPoidsKg(id) { return lignesDe(id).reduce((s, l) => s + (FTC.enKg(l.quantite, l.unite) || 0), 0); }
function recEchelleDepuisPieces(n, g) { // pain : N pièces de g grammes → facteur sur la recette (2 % de pertes au façonnage)
  const tot = (ed.l || []).reduce((s, l) => s + (FTC.enKg(l.quantite, l.unite) || 0), 0);
  if (!tot || !n || !g || !ed.r.rendement) return;
  ftScale = Math.round(n * g / 1000 / 0.98 / tot * ed.r.rendement * 1000) / 1000;
  renderEd();
}
function fpPrintHtml(titre, sous, blocs, procede, allergenes) {
  const css = '@page{size:A4;margin:14mm}body{font-family:Georgia,serif;color:#222}h1{font-size:24px;margin:0 0 4px}.s{color:#666;margin-bottom:12px}'
    + 'h2{font-size:16px;margin:16px 0 4px;border-bottom:2px solid #CEAB52;padding-bottom:3px}table{width:100%;border-collapse:collapse;font-size:15px}'
    + 'td{padding:5px 6px;border-bottom:1px solid #ddd}td.q{text-align:right;font-weight:700;white-space:nowrap}td.c{width:28px;text-align:center;font-size:18px}'
    + 'ol{font-size:15px;line-height:1.45}.p{margin-top:18px;font-size:13px;color:#444}';
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(titre) + '</title><style>' + css + '</style></head><body><h1>' + esc(titre) + '</h1><div class="s">' + sous + '</div>'
    + blocs.map(b => '<h2>' + esc(b.titre) + '</h2><table>' + b.lignes.map(l => '<tr><td>' + esc(l[0]) + '</td><td class="q">' + esc(l[1]) + '</td><td class="c">☐</td></tr>').join('') + '</table>').join('')
    + (procede && procede.length ? '<h2>Procédé</h2><ol>' + procede.map(x => '<li>' + esc(x) + '</li>').join('') + '</ol>' : '')
    + '<div class="p">Allergènes : ' + esc(allergenes || '—') + '<br><br>Fait par : ____________________ &nbsp; Le : ____ / ____ &nbsp; Lot : ____________</div></body></html>';
}
function fpImprimer(html) {
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(f);
  const d = f.contentWindow.document; d.open(); d.write(html); d.close();
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) {} setTimeout(() => f.remove(), 60000); }, 300);
}
function fqU(q, u) { // 1234 g → « 1,23 kg »
  const k = FTC.enKg(q, u); if (k == null) return fq(q) + ' ' + (u || '');
  if (u === 'L' || u === 'cl') return k >= 1 ? fe(k, 2) + ' L' : Math.round(k * 1000) + ' ml';
  return k >= 1 ? fe(k, 2) + ' kg' : (Math.round(k * 1000 * 10) / 10 + ' g').replace('.', ',');
}
function recLignesTxt(id, f) { return lignesDe(id).map(l => { const m = l.ingredient_id ? matById(l.ingredient_id) : null, sr = l.sous_recette_id ? recById(l.sous_recette_id) : null;
  return [(sr ? '📒 ' + sr.nom : m ? m.nom : '?') + (l.note ? ' (' + l.note + ')' : ''), fqU((+l.quantite || 0) * f, l.unite || 'kg')]; }); }
function recImprimer() { // depuis l'éditeur : la recette telle qu'affichée (« Pour faire » compris)
  const r = ed.r, f = ftScale != null && r.rendement ? ftScale / r.rendement : 1;
  const blocs = [{ titre: 'Ingrédients', lignes: ed.l.map(l => { const m = l.ingredient_id ? matById(l.ingredient_id) : null, sr = l.sous_recette_id ? recById(l.sous_recette_id) : null;
    return [(sr ? '📒 ' + sr.nom : m ? m.nom : '?') + (l.note ? ' (' + l.note + ')' : ''), fqU((+l.quantite || 0) * f, l.unite || 'kg')]; }) }];
  ed.l.filter(l => l.sous_recette_id).forEach(l => { const sr = recById(l.sous_recette_id); if (!sr) return; const e = effective(sr, ftSite), T = recPoidsKg(e.id), k = FTC.enKg((+l.quantite || 0) * f, l.unite || 'kg');
    if (T && k) blocs.push({ titre: '📒 ' + e.nom + ' (pour ' + fqU(k, 'kg') + ')', lignes: recLignesTxt(e.id, k / T) }); });
  const A = recAllergenes(ed.neuve ? null : r, ftSite);
  fpImprimer(fpPrintHtml(r.nom, 'Pour <b>' + fq(ftScale != null ? ftScale : r.rendement) + ' ' + esc(r.unite || '') + '</b>' + (ftSite ? ' · ' + esc(siteNom(ftSite)) : '') + ' · imprimée le ' + FTC.dateFr(new Date()),
    blocs, String(r.procede || '').split('\n').map(x => x.trim()).filter(Boolean), FTC.allergenesTexte([...A.al])));
}
function fpFicheRecette() { // depuis la fiche produit : N pièces → chaque composant au gramme près, recettes détaillées
  const e = fpe; if (!e || !fpCompos().length) { toast('Ajoute d\'abord la recette'); return; }
  const n = num(prompt('Combien de « ' + (e.p.name || 'pièces') + ' » à produire ?', '12'));
  if (!n) return;
  const blocs = [{ titre: 'Composants pour ' + fq(n) + ' pièces', lignes: [] }];
  fpCompos().forEach(c => {
    const r = c.recette_id ? recById(c.recette_id) : null, m = c.ingredient_id ? matById(c.ingredient_id) : null;
    if (c.pieces != null) { blocs[0].lignes.push([(m ? m.nom : '?'), fq(c.pieces * n) + ' pièce(s)']); return; }
    const kg = (+c.grammes || 0) * n / 1000;
    blocs[0].lignes.push([(r ? '📒 ' + r.nom : m ? m.nom : '?'), fqU(kg, 'kg')]);
    if (r) { const ef = effective(r, ftSite), T = recPoidsKg(ef.id); if (T) blocs.push({ titre: '📒 ' + ef.nom + ' (pour ' + fqU(kg, 'kg') + ')', lignes: recLignesTxt(ef.id, kg / T) }); }
  });
  const procs = [];
  fpCompos().forEach(c => { const r = c.recette_id ? recById(c.recette_id) : null; if (r && r.procede) procs.push(r.nom + ' : ' + String(r.procede).replace(/\n+/g, ' ')); });
  String(e.f.procede || '').split('\n').map(x => x.trim()).filter(Boolean).forEach(x => procs.push(x));
  const res = fpCalc(ftSite);
  fpImprimer(fpPrintHtml(e.p.name, 'Pour <b>' + fq(n) + ' pièces</b>' + (ftSite ? ' · ' + esc(siteNom(ftSite)) : '') + ' · imprimée le ' + FTC.dateFr(new Date()), blocs, procs, FTC.allergenesTexte(res.allergenes)));
}

// ---------- assemblage d'une pâtisserie : choisir une couche en tuiles ----------
function fpTuiles(i) {
  const c = fpe.c[i], cur = c.recette_id ? recById(c.recette_id) : null, curM = c.ingredient_id ? matById(c.ingredient_id) : null;
  const sc = cur ? cur.sous_cat : null, fam = cur ? cur.famille : (fpe.p.category === 'pains' ? 'boulangerie' : 'patisserie');
  let rs = refs().filter(r => r.actif !== false && (sc ? r.sous_cat === sc : r.famille === fam));
  let ms = curM ? mats.filter(m => m.actif !== false && m.categorie === curM.categorie) : [];
  const cm = FTC.coutMatieres({ mats: mats, prix: pa, societe: socDe(ftSite || 'veigne') });
  const tuile = (t, id, nom, sous, on, al, cout) => '<div class="fp-tuile' + (on ? ' on' : '') + '" onclick="fpTuileSet(' + i + ',\'' + t + '\',\'' + esc(id) + '\')"><b>' + esc(nom) + '</b>'
    + '<div class="muted">' + sous + (cout != null && ftPrix() ? ' · ' + fe(cout, 2) + ' €/kg' : '') + '</div><div>' + al + '</div></div>';
  let h = '<div class="bar"><h3 style="margin:0;flex:1">Choisir ' + (sc ? '« ' + esc(sc) + ' »' : 'la couche') + '</h3><button class="b" onclick="ftClose()">✕</button></div>'
    + '<div class="muted" style="margin-bottom:8px">Un appui = je prends. 📒 = notre recette · 🛒 = produit acheté (allergènes et prix de sa fiche d\'achat).</div><div class="fp-tuiles">';
  rs.slice(0, 40).forEach(r => { const ef = effective(r, ftSite), A = recAllergenes(ef, ftSite), co = FTC.recetteCout({ mats: mats, prix: pa, societe: socDe(ftSite || 'veigne'), recs: recs, lignes: lignes, site: ftSite }, r);
    h += tuile('r', r.id, r.nom, '📒 notre recette', cur && cur.id === r.id, alChips([...A.al], A.inconnus.length), co.sansPrix.length ? null : co.parKg); });
  ms.slice(0, 30).forEach(m => { h += tuile('m', m.id, m.nom, '🛒 ' + esc(m.categorie || 'matière'), curM && curM.id === m.id, alChips(m.allergenes, 0), cm.kg(m.id)); });
  h += '</div><div class="bar" style="margin-top:10px"><button class="b" onclick="ftClose();fpPick(' + i + ')">🔍 Chercher ailleurs</button></div>';
  ftOpen(h); document.getElementById('ovb').style.maxWidth = '980px';
}
function fpTuileSet(i, t, id) { const c = fpe.c[i]; if (t === 'm') { c.ingredient_id = id; c.recette_id = null; } else { c.recette_id = id; c.ingredient_id = null; } ftClose(); fpRender(); }

/* ================= v20.406 — étape 3 : ses ventes (jour / semaine / mois / année) + camemberts ================= */
const FP_CAT_COUL = { pains: '#CEAB52', viennoiserie: '#D4701A', brioches_special: '#E8A33C', patisserie_petits: '#B83232', patisserie_gros: '#6B4226',
  gateaux_secs: '#8B6914', traiteur: '#4A7C59', sec_traiteur: '#7FA58A', boissons: '#2C5F8A', revente: '#5A5C66' };
const FP_BOUT = { veigne: 'Veigné', tours: 'Tours', 'saint-avertin': 'St-Avertin', local: 'Le Local' };
let fpV = { per: 'm', unite: 'p', site: '', jours: null, cats: {}, pid: null, charge: false, erreur: null };
function fpIso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function fpJ(iso, n) { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return fpIso(d); }
function fpLundi(iso) { const d = new Date(iso + 'T12:00:00'), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return fpIso(d); }
function fpPeriodes(per) { // période en cours (jusqu'à hier, la journée du jour n'est pas validée) + la précédente comparable
  const hier = fpJ(fpAuj(), -1);
  if (per === 'j') return { lib: 'hier', d0: hier, d1: hier, p0: fpJ(hier, -7), p1: fpJ(hier, -7), cmp: 'le même jour la semaine d\'avant' };
  if (per === 's') { const l = fpLundi(hier), n = (new Date(hier + 'T12:00:00') - new Date(l + 'T12:00:00')) / 864e5; return { lib: 'cette semaine', d0: l, d1: hier, p0: fpJ(l, -7), p1: fpJ(l, -7 + n), cmp: 'la semaine d\'avant (mêmes jours)' }; }
  if (per === 'm') { const d0 = hier.slice(0, 8) + '01', p = new Date(d0 + 'T12:00:00'); p.setMonth(p.getMonth() - 1); const p0 = fpIso(p), j = +hier.slice(8, 10);
    const fin = new Date(p.getFullYear(), p.getMonth() + 1, 0).getDate(); return { lib: 'ce mois-ci', d0: d0, d1: hier, p0: p0, p1: p0.slice(0, 8) + ('0' + Math.min(j, fin)).slice(-2), cmp: 'le mois d\'avant (mêmes jours)' }; }
  const y = +hier.slice(0, 4); return { lib: 'en ' + y, d0: y + '-01-01', d1: hier, p0: (y - 1) + '-01-01', p1: (y - 1) + hier.slice(4), cmp: (y - 1) + ' à la même date' };
}
async function fpVentesCharger() {
  const pid = fpe && fpe.p.id; if (!pid) return;
  if (fpV.pid !== pid) { fpV.jours = null; fpV.cats = {}; fpV.pid = pid; fpV.erreur = null; }
  const el = document.getElementById('fpVentes'); if (!el) return;
  try {
    if (!fpV.jours) { el.innerHTML = '<div class="muted">Lecture des ventes…</div>';
      const y = +fpAuj().slice(0, 4), r = await supa.rpc('lbdd_ventes_produit', { p_pid: pid, p_d0: (y - 2) + '-01-01', p_d1: fpAuj() });
      if (r.error) throw r.error; fpV.jours = (r.data || []).map(x => ({ d: x[0], s: x[1], v: +x[2] || 0, ok: x[3] !== false })); }
    const P = fpPeriodes(fpV.per), k = P.d0 + '|' + P.d1;
    if (!fpV.cats[k]) { const r = await supa.rpc('lbdd_ventes_periode', { p_d0: P.d0, p_d1: P.d1 }); if (r.error) throw r.error;
      fpV.cats[k] = (r.data || []).map(x => ({ p: x[0], c: x[1], s: x[2], v: +x[3] || 0 })); }
    if (fpe && fpe.p.id === pid) fpVentesRender();
  } catch (e) {
    const m = String(e && e.message || e);
    el.innerHTML = '<div class="banner warn">' + (/does not exist|function/.test(m) ? 'Les ventes s\'afficheront quand le fichier SQL v20.406 sera lancé.' : 'Ventes illisibles : ' + esc(m)) + '</div>';
  }
}
function fpVentesHtml() {
  if (!fpe || fpe.neuf) return '';
  return '<div class="card fp-c"><h3><span class="fp-n">6</span> Ses ventes</h3><div class="bar">'
    + fpSeg([['j', 'Jour'], ['s', 'Semaine'], ['m', 'Mois'], ['a', 'Année']], fpV.per, 'fpV.per=$;fpVentesCharger()')
    + (ftPrix() ? fpSeg([['p', 'Pièces'], ['e', '€ TTC']], fpV.unite, 'fpV.unite=$;fpVentesRender()') : '')
    + '<label class="muted">Où <select onchange="fpV.site=this.value;fpVentesRender()"><option value="">Toutes les boutiques</option>'
    + Object.keys(FP_BOUT).map(s => '<option value="' + s + '"' + (fpV.site === s ? ' selected' : '') + '>' + FP_BOUT[s] + '</option>').join('') + '</select></label></div>'
    + '<div id="fpVentes"></div></div>';
}
function fpPie(parts) { // camembert (conic-gradient) ; parts = [[nom, valeur, couleur]]
  const tot = parts.reduce((s, p) => s + p[1], 0) || 1; let a = 0;
  return 'conic-gradient(' + parts.map(p => { const d = p[1] / tot * 360, r = p[2] + ' ' + a + 'deg ' + (a + d) + 'deg'; a += d; return r; }).join(',') + ')';
}
function fpVentesRender() {
  const el = document.getElementById('fpVentes'); if (!el || !fpV.jours || !fpe) return;
  // les boutons de période / unité sont dans le bloc : on les redessine
  const blk = el.parentNode; const seg = blk.querySelectorAll('.fp-seg');
  if (seg[0]) seg[0].querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', ['j', 's', 'm', 'a'][i] === fpV.per));
  if (seg[1]) seg[1].querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', ['p', 'e'][i] === fpV.unite));
  const p = fpe.p, prix = p.prix_vente != null && (p.prix_vente_unite || 'piece') === 'piece' ? +p.prix_vente : null;
  const euro = fpV.unite === 'e' && prix != null && ftPrix();
  const fN = x => euro ? fe(x * prix, 0) + ' €' : fq(Math.round(x));
  const P = fpPeriodes(fpV.per), J = fpV.jours.filter(j => !fpV.site || j.s === fpV.site);
  const som = (d0, d1) => J.filter(j => j.ok && j.d >= d0 && j.d <= d1).reduce((s, j) => s + j.v, 0);
  const n = som(P.d0, P.d1), pr = som(P.p0, P.p1), evo = pr ? Math.round((n - pr) / pr * 100) : null;
  const jv = new Set(J.filter(j => j.ok && j.v > 0 && j.d >= P.d0 && j.d <= P.d1).map(j => j.d)).size;
  const nonVal = new Set(J.filter(j => !j.ok && j.d >= P.d0 && j.d <= P.d1).map(j => j.d + j.s)).size;
  const cats = (fpV.cats[P.d0 + '|' + P.d1] || []).filter(c => !fpV.site || c.s === fpV.site);
  const parProd = {}; cats.filter(c => c.c === p.category).forEach(c => { parProd[c.p] = (parProd[c.p] || 0) + c.v; });
  const classement = Object.keys(parProd).sort((a, b) => parProd[b] - parProd[a]), rang = classement.indexOf(p.id) + 1;
  let h = (prix == null && fpV.unite === 'e' ? '<div class="muted">Pas de prix à la pièce : affiché en pièces.</div>' : '')
    + '<div class="fp-kpi"><div><small>Vendu ' + P.lib + '</small><b>' + fN(n) + '</b></div>'
    + '<div><small>Par jour de vente</small><b>' + (jv ? fN(n / jv) : '—') + '</b></div>'
    + '<div><small>Comparé à ' + esc(P.cmp) + '</small><b style="color:' + (evo == null ? 'inherit' : evo >= 0 ? 'var(--green)' : 'var(--red)') + '">' + (evo == null ? (n ? 'nouveau' : '—') : (evo >= 0 ? '▲ +' : '▼ ') + evo + ' %') + '</b></div>'
    + '<div><small>Rang dans ' + esc(fpCatLbl(p.category)) + '</small><b>' + (rang ? rang + '<sup>e</sup>' : '—') + '</b><small>sur ' + classement.length + '</small></div></div>';
  if (nonVal) h += '<div style="color:var(--orange);font-size:13.5px;margin-top:4px">⚠️ ' + nonVal + ' journée(s) de vente pas validée(s) sur la période : pas comptées.</div>';
  // barres
  const bars = [];
  if (fpV.per === 'j') for (let i = 6; i >= 0; i--) { const d = fpJ(P.d1, -i); bars.push([['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'][new Date(d + 'T12:00:00').getDay()], som(d, d), d === P.d1]); }
  else if (fpV.per === 's') for (let i = 7; i >= 0; i--) { const l = fpJ(P.d0, -7 * i); bars.push([l.slice(8, 10) + '/' + l.slice(5, 7), som(l, fpJ(l, 6)), i === 0]); }
  else if (fpV.per === 'm') for (let i = 11; i >= 0; i--) { const d = new Date(P.d0 + 'T12:00:00'); d.setMonth(d.getMonth() - i); const a = fpIso(d).slice(0, 8);
    bars.push([FP_MOIS[d.getMonth()].replace('.', ''), som(a + '01', a + '31'), i === 0]); }
  else for (let i = 2; i >= 0; i--) { const y = +P.d1.slice(0, 4) - i; bars.push([String(y), som(y + '-01-01', y + '-12-31'), i === 0]); }
  const mx = Math.max(1, ...bars.map(b => b[1]));
  h += '<div class="grid2" style="margin-top:12px"><div><div class="muted">' + { j: 'Les 7 derniers jours', s: 'Les 8 dernières semaines', m: 'Les 12 derniers mois', a: 'Année par année' }[fpV.per] + '</div>'
    + '<div class="fp-bars">' + bars.map(b => '<div class="' + (b[2] ? 'hl' : '') + '" style="height:' + Math.max(1, b[1] / mx * 100) + '%" title="' + esc(fN(b[1])) + '"><span>' + esc(b[0]) + '</span></div>').join('') + '</div></div>';
  // par boutique
  const parS = {}; J.filter(j => j.ok && j.d >= P.d0 && j.d <= P.d1).forEach(j => { parS[j.s] = (parS[j.s] || 0) + j.v; });
  h += '<div><div class="muted">Par boutique</div><table class="l">' + (Object.keys(parS).length ? Object.keys(parS).sort((a, b) => parS[b] - parS[a]).map(s => '<tr><td>' + esc(FP_BOUT[s] || s) + '</td><td class="num"><b>' + fN(parS[s]) + '</b></td><td class="num muted">' + (n ? Math.round(parS[s] / n * 100) : 0) + ' %</td></tr>').join('') : '<tr><td class="muted">Aucune vente validée sur la période.</td></tr>') + '</table></div></div>';
  // camemberts
  const parC = {}; cats.forEach(c => { parC[c.c] = (parC[c.c] || 0) + c.v; });
  const pc = Object.keys(parC).sort((a, b) => parC[b] - parC[a]).map(c => [fpCatLbl(c), parC[c], FP_CAT_COUL[c] || '#999', c === p.category]);
  const totC = pc.reduce((s, x) => s + x[1], 0);
  const top = classement.filter(x => x !== p.id).slice(0, 3), totCat = parC[p.category] || 0;
  const base = FP_CAT_COUL[p.category] || '#B83232';
  const pp = [[p.name, parProd[p.id] || 0, base, true]].concat(top.map((x, i) => [((prodsAll.find(z => z.id === x) || {}).name || x), parProd[x], ['#555', '#888', '#BBB'][i], false]));
  const autres = totCat - pp.reduce((s, x) => s + x[1], 0); if (autres > 0) pp.push(['Les ' + (classement.length - pp.length) + ' autres', autres, '#E5DCC8', false]);
  const leg = (arr, tot) => arr.map(x => '<div' + (x[3] ? ' style="font-weight:700"' : '') + '><i style="background:' + x[2] + '"></i>' + esc(x[0]) + ' · ' + (tot ? Math.round(x[1] / tot * 100) : 0) + ' %</div>').join('');
  h += '<div class="grid2" style="margin-top:14px">'
    + '<div class="fp-pie-w"><div class="fp-pie" style="background:' + fpPie(pc) + '"><b>Toutes<br>les ventes</b></div><div class="fp-leg"><div style="font-weight:700;margin-bottom:4px">Ventes par catégorie</div>' + (pc.length ? leg(pc, totC) : '<span class="muted">—</span>') + '</div></div>'
    + '<div class="fp-pie-w"><div class="fp-pie" style="background:' + fpPie(pp) + '"><b>' + esc(fpCatLbl(p.category)) + '</b></div><div class="fp-leg"><div style="font-weight:700;margin-bottom:4px">Sa part dans ' + esc(fpCatLbl(p.category)) + '</div>' + (totCat ? leg(pp, totCat) : '<span class="muted">—</span>') + '</div></div></div>'
    + '<div class="muted" style="margin-top:8px">Ventes des boutiques (onglet Ventes, journées validées). Les camemberts sont en pièces. Marchés, commandes clients et pros : pas encore comptés ici.</div>';
  el.innerHTML = h;
}

/* ================= v20.406 — étape 4 : import Excel des produits + export caisse ================= */
// Un seul format (feuille « Produits ») pour l'aller et le retour : on exporte, on corrige dans Excel, on réimporte.
// Colonnes reconnues par leur titre ; une colonne absente = on ne touche pas ; une case vide = on ne touche pas.
const PX_COLS = [ // [clé, titre, autres titres reconnus]
  ['code', 'Code caisse', ['code article', 'code']], ['id', 'Identifiant', ['id', 'product_id']], ['nom', 'Produit', ['nom', 'designation', 'désignation', 'libelle', 'libellé']],
  ['cat', 'Catégorie', ['categorie', 'famille produit']], ['type', 'Type', ['fabrique / achete', 'fabriqué / acheté']],
  ['prix', 'Prix TTC', ['prix de vente', 'prix', 'pv ttc']], ['unite', 'Unité de prix', ['unite', 'unité', 'vendu au']], ['tva', 'TVA %', ['tva']],
  ['actif', 'Actif', ['active', 'en vente']], ['ticket', 'Nom ticket', ['nom caisse', 'libelle caisse', 'libellé caisse']], ['fam', 'Famille caisse', ['famille', 'rayon']],
  ['ean', 'EAN', ['code barre', 'code-barre', 'gencod']], ['cession', 'Prix de cession pros', ['prix cession', 'prix pros']],
  ['veigne', 'Veigné', []], ['tours', 'Tours', []], ['saint-avertin', 'St-Avertin', ['saint-avertin', 'st avertin']],
  ['al', 'Allergènes', ['allergenes']], ['poids', 'Poids net (g)', ['poids net', 'poids']], ['dlc', 'DLC (jours)', ['dlc', 'a consommer']], ['cons', 'Conservation', []]];
const PX_SUPPLY = { 'sur place': 'on_site', on_site: 'on_site', oui: 'on_site', x: 'on_site', 'le local': 'local', local: 'local', 'livre par le local': 'local',
  veigne: 'veigne', 'livre par veigne': 'veigne', non: 'none', none: 'none', '-': 'none', 'pas vendu': 'none' };
let pxPlan = null;
function pxSupplyTxt(v) { return { on_site: 'Sur place', local: 'Le Local', veigne: 'Veigné' }[v] || 'Non'; }
function pxLignes(liste) { // produits → lignes Excel (format de l'import)
  return [PX_COLS.map(c => c[1])].concat(liste.map(p => {
    const sb = p.supply_by_boutique || {}, f = ftProd[p.id] || {};
    return [p.code_caisse || '', p.id, p.name, fpCatLbl(p.category), p.type_produit === 'achete' ? 'Acheté' : 'Fabriqué', p.prix_vente == null ? '' : +p.prix_vente,
      { kg: 'kg', '100g': '100 g' }[p.prix_vente_unite] || 'pièce', p.tva_pct != null ? +p.tva_pct : (tvaF[p.category] != null ? +tvaF[p.category] : 5.5), p.actif === false ? 'non' : 'oui',
      p.nom_ticket || fpTicketNom(p.name), p.famille_caisse || fpCatLbl(p.category), p.ean || '', p.prix_cession == null ? '' : +p.prix_cession,
      pxSupplyTxt(sb.veigne), pxSupplyTxt(sb.tours), pxSupplyTxt(sb['saint-avertin']),
      f.allergenes == null ? '' : (f.allergenes.length ? FTC.allergenesTexte(f.allergenes) : 'aucun'), f.poids_net_g || '', f.dlc_jours || '', f.conservation || ''];
  }));
}
function pxExportProduits() {
  const liste = prodsAll.filter(p => p.usage === 'ventes' || p.usage === 'both').sort((a, b) => String(a.code_caisse || 'z').localeCompare(String(b.code_caisse || 'z')) || a.name.localeCompare(b.name, 'fr'));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(pxLignes(liste)), 'Produits');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Comment remplir'], ['Une ligne par produit. Code caisse ou Identifiant = produit existant (modifié) ; sans code = produit nouveau (trouvé par son nom s\'il existe).'],
    ['Une case vide ne change rien. Catégorie : ' + FP_CATS.map(c => c[1]).join(', ')], ['Type : Fabriqué ou Acheté. Unité de prix : pièce, kg ou 100 g. Actif : oui / non.'],
    ['Boutiques (Veigné, Tours, St-Avertin) : Sur place, Le Local, Veigné ou Non.'], ['Allergènes : séparés par des virgules, « aucun » si vérifié sans.']]), 'Aide');
  XLSX.writeFile(wb, 'produits-' + fpAuj() + '.xlsx');
}
async function pxImpFichier(inp) {
  const f = inp.files && inp.files[0]; if (!f) return;
  try { const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    const k = wb.SheetNames.find(s => norm(s).indexOf('produit') === 0) || wb.SheetNames[0];
    pxPlan = pxAnalyse(XLSX.utils.sheet_to_json(wb.Sheets[k], { header: 1, defval: '' })); pxRenderPlan();
  } catch (e) { toast('Fichier illisible : ' + (e.message || e)); }
  inp.value = '';
}
function pxAnalyse(rows) {
  const H = rows[0] || [], col = {};
  PX_COLS.forEach(c => { col[c[0]] = xlsCol(H, [c[1]].concat(c[2])); });
  // « Code » seul ne doit pas avaler « Code caisse » / « Code barre » : on a déjà cherché les titres longs d'abord
  const plan = { nouveaux: [], modifs: [], erreurs: [], inchanges: 0, colonnes: PX_COLS.filter(c => col[c[0]] !== -1).map(c => c[1]) };
  if (col.nom === -1 && col.code === -1 && col.id === -1) { plan.erreurs.push('Il faut au moins une colonne « Produit » (ou « Code caisse »).'); return plan; }
  const val = (r, k) => col[k] === -1 ? '' : String(r[col[k]] == null ? '' : r[col[k]]).trim();
  const vus = {};
  rows.slice(1).forEach((r, i) => {
    const L = 'Ligne ' + (i + 2), code = val(r, 'code'), id = val(r, 'id'), nom = val(r, 'nom');
    if (!code && !id && !nom) return;
    let p = (code && prodsAll.find(x => x.code_caisse === code)) || (id && prodsAll.find(x => x.id === id)) || (!code && !id && nom && prodsAll.find(x => norm(x.name) === norm(nom))) || null;
    if ((code || id) && !p) { plan.erreurs.push(L + ' : code « ' + (code || id) + ' » inconnu (laisse la case vide pour un produit nouveau)'); return; }
    if (p && vus[p.id]) { plan.erreurs.push(L + ' : « ' + p.name + ' » est déjà plus haut dans le fichier'); return; }
    const ch = {}, fch = {}, err = [];
    if (nom && (!p || nom !== p.name)) ch.name = nom;
    const c = val(r, 'cat');
    if (c) { const k = FP_CATS.find(x => norm(x[1]) === norm(c) || x[0] === c || norm(x[1]).replace(/s$/, '') === norm(c).replace(/s$/, '')); if (!k) err.push('catégorie « ' + c + ' » inconnue'); else if (!p || k[0] !== p.category) ch.category = k[0]; }
    const t = norm(val(r, 'type')); if (t) { const v = t.indexOf('achet') === 0 ? 'achete' : t.indexOf('fabri') === 0 ? 'fabrique' : null; if (!v) err.push('type « ' + val(r, 'type') + ' » (Fabriqué ou Acheté)'); else if (!p || v !== (p.type_produit || 'fabrique')) ch.type_produit = v; }
    const pr = val(r, 'prix'); if (pr) { const n = num(pr); if (n == null || n < 0) err.push('prix « ' + pr + ' »'); else if (!p || p.prix_vente == null || Math.abs(+p.prix_vente - n) > 0.001) ch.prix_vente = n; }
    const u = norm(val(r, 'unite')).replace(/\s/g, ''); if (u) { const v = u.indexOf('100') === 0 ? '100g' : u === 'kg' ? 'kg' : u.indexOf('pi') === 0 || u === 'u' || u === 'unite' ? 'piece' : null; if (!v) err.push('unité « ' + val(r, 'unite') + ' »'); else if (!p || v !== (p.prix_vente_unite || 'piece')) ch.prix_vente_unite = v; }
    const tv = val(r, 'tva'); if (tv) { const n = num(String(tv).replace('%', '')); const n2 = n != null && n < 1 ? Math.round(n * 1000) / 10 : n; if (n2 == null || FP_TVAS.every(x => x[0] !== n2)) err.push('TVA « ' + tv + ' » (5,5 / 10 / 20)'); else if (!p || +p.tva_pct !== n2) ch.tva_pct = n2; }
    const a = norm(val(r, 'actif')); if (a) { const v = ['oui', 'o', 'x', '1', 'actif', 'vrai', 'true'].indexOf(a) !== -1 ? true : ['non', 'n', '0', 'inactif', 'faux', 'false'].indexOf(a) !== -1 ? false : null; if (v == null) err.push('Actif « ' + val(r, 'actif') + ' » (oui / non)'); else if (!p || v !== (p.actif !== false)) ch.actif = v; }
    const tk = val(r, 'ticket'); if (tk && (!p || tk.slice(0, 20) !== p.nom_ticket)) ch.nom_ticket = tk.slice(0, 20);
    const fm = val(r, 'fam'); if (fm && (!p || fm !== p.famille_caisse)) ch.famille_caisse = fm;
    const ean = val(r, 'ean').replace(/\s/g, ''); if (ean) { if (!/^\d{8}$|^\d{12,14}$/.test(ean)) err.push('EAN « ' + ean + ' » (8 ou 13 chiffres)'); else if (!p || ean !== p.ean) ch.ean = ean; }
    const ce = val(r, 'cession'); if (ce) { const n = num(ce); if (n == null) err.push('prix de cession « ' + ce + ' »'); else if (!p || p.prix_cession == null || Math.abs(+p.prix_cession - n) > 0.001) ch.prix_cession = n; }
    const sb = Object.assign({}, (p && p.supply_by_boutique) || {}); let sbCh = false;
    FP_SITES.forEach(s => { const v = norm(val(r, s[0])); if (!v) return; const k = PX_SUPPLY[v]; if (!k) { err.push(s[1] + ' « ' + val(r, s[0]) + ' »'); return; } if ((sb[s[0]] || 'none') !== k) { sb[s[0]] = k; sbCh = true; } });
    if (sbCh) ch.supply_by_boutique = sb;
    const f = (p && ftProd[p.id]) || {};
    const al = val(r, 'al'); if (al) { const pa1 = parseAllergenes(al);
      if (pa1 && !Array.isArray(pa1) && pa1.bad.length) err.push('allergène inconnu « ' + pa1.bad.join(', ') + ' »');
      else if (pa1 !== undefined) { const v = Array.isArray(pa1) ? [] : FT_ALL.map(x => x[0]).filter(k => pa1.al.indexOf(k) !== -1); if (JSON.stringify(v) !== JSON.stringify(f.allergenes == null ? null : f.allergenes)) fch.allergenes = v; } }
    const po = val(r, 'poids'); if (po) { const n = num(po); if (n == null) err.push('poids « ' + po + ' »'); else if (n !== +f.poids_net_g) fch.poids_net_g = n; }
    const dl = val(r, 'dlc'); if (dl) { const n = num(dl); if (n == null) err.push('DLC « ' + dl + ' »'); else if (Math.round(n) !== +f.dlc_jours) fch.dlc_jours = Math.round(n); }
    const co = val(r, 'cons'); if (co && co !== f.conservation) fch.conservation = co;
    if (err.length) { plan.erreurs.push(L + ' (' + (nom || (p && p.name) || '?') + ') : ' + err.join(', ')); return; }
    if (!p) {
      if (!nom) { plan.erreurs.push(L + ' : nom du produit manquant'); return; }
      if (!ch.category) { plan.erreurs.push(L + ' (' + nom + ') : catégorie obligatoire pour un produit nouveau'); return; }
      plan.nouveaux.push({ ch: ch, fch: fch, nom: nom }); return;
    }
    vus[p.id] = 1;
    if (!Object.keys(ch).length && !Object.keys(fch).length) { plan.inchanges++; return; }
    plan.modifs.push({ p: p, ch: ch, fch: fch });
  });
  return plan;
}
const PX_LBL = { name: 'nom', category: 'catégorie', type_produit: 'type', prix_vente: 'prix', prix_vente_unite: 'unité', tva_pct: 'TVA', actif: 'actif', nom_ticket: 'nom ticket',
  famille_caisse: 'famille caisse', ean: 'EAN', prix_cession: 'prix pros', supply_by_boutique: 'boutiques', allergenes: 'allergènes', poids_net_g: 'poids', dlc_jours: 'DLC', conservation: 'conservation' };
function pxAvAp(p, k, v) {
  const f = p ? (ftProd[p.id] || {}) : {}, av = p ? (k in PX_LBL && ['allergenes', 'poids_net_g', 'dlc_jours', 'conservation'].indexOf(k) !== -1 ? f[k] : p[k]) : null;
  const t = (x, k2) => x == null ? '—' : k2 === 'category' ? fpCatLbl(x) : k2 === 'actif' ? (x ? 'oui' : 'non') : k2 === 'prix_vente' || k2 === 'prix_cession' ? fe(x, 2) + ' €'
    : k2 === 'supply_by_boutique' ? FP_SITES.map(s => s[1] + ' ' + pxSupplyTxt(x[s[0]])).join(' · ') : k2 === 'allergenes' ? (x.length ? FTC.allergenesTexte(x) : 'aucun') : String(x);
  return '<span class="muted">' + PX_LBL[k] + ' :</span> ' + (p ? '<s>' + esc(t(av, k)) + '</s> → ' : '') + '<b>' + esc(t(v, k)) + '</b>';
}
function pxRenderPlan() {
  const p = pxPlan, el = document.getElementById('coRes'); if (!el || !p) return;
  let h = '<div class="card"><h3 style="margin-top:0">Aperçu de l\'import — rien n\'est encore enregistré</h3><div class="muted">Colonnes lues : ' + esc(p.colonnes.join(', ')) + '</div>';
  if (p.nouveaux.length) h += '<b>➕ ' + p.nouveaux.length + ' produit(s) nouveau(x)</b><ul>' + p.nouveaux.map(e => '<li><b>' + esc(e.nom) + '</b> · ' + Object.keys(e.ch).filter(k => k !== 'name').map(k => pxAvAp(null, k, e.ch[k])).join(' · ') + '</li>').join('') + '</ul>';
  if (p.modifs.length) h += '<b style="color:var(--orange)">✏️ ' + p.modifs.length + ' produit(s) modifié(s)</b><ul>' + p.modifs.map(e => '<li><b>' + esc(e.p.name) + '</b> · '
    + Object.keys(e.ch).map(k => pxAvAp(e.p, k, e.ch[k])).concat(Object.keys(e.fch).map(k => pxAvAp(e.p, k, e.fch[k]))).join(' · ') + '</li>').join('') + '</ul>';
  if (p.inchanges) h += '<div class="muted">' + p.inchanges + ' produit(s) identique(s), pas touchés.</div>';
  if (p.erreurs.length) h += '<div class="banner warn"><b>À corriger dans le fichier</b> (ces lignes ne sont pas importées) :<br>' + p.erreurs.map(esc).join('<br>') + '</div>';
  const n = p.nouveaux.length + p.modifs.length;
  h += '<div class="bar" style="justify-content:flex-end"><button class="b" onclick="pxPlan=null;renderPv()">Annuler</button>'
    + (n ? '<button class="b gold" onclick="pxAppliquer()">Importer (' + n + ' produit' + (n > 1 ? 's' : '') + ')</button>' : '<span class="muted">Rien à importer.</span>') + '</div></div>';
  el.innerHTML = h; el.scrollIntoView({ block: 'start' });
}
async function pxAppliquer() {
  const p = pxPlan; if (!p) return; let n = 0;
  const ftEcrire = async (pid, fch) => { if (!Object.keys(fch).length) return;
    const fp = Object.assign({}, ftProd[pid] || { product_id: pid }, fch, { product_id: pid, maj_le: new Date().toISOString(), maj_par: compte });
    if ('allergenes' in fch) fp.allergenes_source = fch.allergenes == null ? null : 'backoffice';
    const r = await supa.from('ft_produits').upsert(fp, { onConflict: 'product_id' }); if (r.error) throw r.error; ftProd[pid] = fp; };
  try {
    for (const e of p.nouveaux) {
      const row = Object.assign({ id: fpNewPid(e.nom), tenant_id: TENANT, actif: true, usage: 'ventes', type_produit: FP_CAT_ACHETE.indexOf(e.ch.category) !== -1 ? 'achete' : 'fabrique',
        supply_by_boutique: {}, prix_vente_unite: 'piece', nom_ticket: fpTicketNom(e.nom) }, e.ch);
      const r = await supa.from('products').insert(row).select(); if (r.error) throw r.error;
      const x = (r.data && r.data[0]) || row; prodsAll.push(x); await ftEcrire(x.id, e.fch); n++;
    }
    for (const e of p.modifs) {
      if (Object.keys(e.ch).length) { const r = await supa.from('products').update(e.ch).eq('id', e.p.id).select(); if (r.error) throw r.error;
        Object.assign(e.p, (r.data && r.data[0]) || e.ch); }
      await ftEcrire(e.p.id, e.fch); n++;
    }
  } catch (e) { const m = String(e.message || e); toast('Import arrêté après ' + n + ' produit(s) : ' + (/column|colonne/.test(m) ? 'le fichier SQL v20.406 n\'est pas encore lancé' : m)); pxPlan = null; fpMajProds(); renderPv(); return; }
  toast(n + ' produit(s) importé(s)'); pxPlan = null; fpMajProds(); renderPv();
}

// ---------- 🧾 Export caisse : n'importe quelle caisse (CSV ou Excel), par boutique ----------
const PX_CAISSE = ['Code article', 'Libellé ticket', 'Libellé complet', 'Famille', 'Prix TTC', 'TVA %', 'Prix HT', 'Unité', 'EAN', 'Actif'];
function pxCaisseLignes(site) {
  return prodsAll.filter(p => (p.usage === 'ventes' || p.usage === 'both') && p.code_caisse && (!site || ((p.supply_by_boutique || {})[site] || 'none') !== 'none'))
    .sort((a, b) => String(a.code_caisse).localeCompare(String(b.code_caisse)))
    .map(p => { const tva = p.tva_pct != null ? +p.tva_pct : (tvaF[p.category] != null ? +tvaF[p.category] : 5.5), pv = p.prix_vente == null ? null : +p.prix_vente;
      return [p.code_caisse, p.nom_ticket || fpTicketNom(p.name), p.name, p.famille_caisse || fpCatLbl(p.category), pv == null ? '' : pv.toFixed(2).replace('.', ','),
        String(tva).replace('.', ','), pv == null ? '' : (pv / (1 + tva / 100)).toFixed(2).replace('.', ','), { kg: 'kg', '100g': '100 g' }[p.prix_vente_unite] || 'pièce', p.ean || '', p.actif === false ? 'non' : 'oui']; });
}
function pxCaisseCle(site) { return 'lbdd_caisse_export_' + (site || 'tous'); }
function pxCaisseOuvrir() {
  const s = localStorage.getItem('lbdd_caisse_site') || 'veigne';
  ftOpen('<div class="bar"><h3 style="margin:0;flex:1">🧾 Export pour la caisse</h3><button class="b" onclick="ftClose()">✕</button></div>'
    + '<div class="muted" style="margin-bottom:10px">Un fichier que n\'importe quelle caisse sait lire (CSV ou Excel). Le <b>code article</b> ne change jamais : la caisse retrouve le produit même s\'il change de nom ou de prix.</div>'
    + '<label>Boutique</label><select id="pxSite" onchange="localStorage.setItem(\'lbdd_caisse_site\',this.value);pxCaisseApercu()">'
    + FP_SITES.map(x => '<option value="' + x[0] + '"' + (x[0] === s ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '<option value=""' + (s === '' ? ' selected' : '') + '>Tous les produits</option></select>'
    + '<label style="display:block;margin-top:8px"><input type="checkbox" id="pxChange" onchange="pxCaisseApercu()"> Seulement ce qui a changé depuis le dernier export (sur cet ordinateur)</label>'
    + '<div id="pxApercu" style="margin-top:10px"></div>'
    + '<div class="bar" style="justify-content:flex-end;margin-top:10px"><button class="b" onclick="pxCaisseTelecharger(\'csv\')">⬇️ CSV</button><button class="b gold" onclick="pxCaisseTelecharger(\'xlsx\')">⬇️ Excel</button></div>');
  pxCaisseApercu();
}
function pxCaisseChoix() {
  const site = document.getElementById('pxSite').value, seul = document.getElementById('pxChange').checked;
  let L = pxCaisseLignes(site); const avant = JSON.parse(localStorage.getItem(pxCaisseCle(site)) || 'null');
  if (seul && avant) L = L.filter(l => avant[l[0]] !== l.join('|'));
  return { site: site, L: L, avant: avant, seul: seul };
}
function pxCaisseApercu() {
  const c = pxCaisseChoix(), el = document.getElementById('pxApercu'); if (!el) return;
  const sansPrix = c.L.filter(l => l[4] === '').length;
  el.innerHTML = '<b>' + c.L.length + ' produit(s)</b>' + (c.seul && !c.avant ? ' <span class="muted">(premier export : tout part)</span>' : '')
    + (sansPrix ? ' · <span style="color:var(--orange)">' + sansPrix + ' sans prix</span>' : '')
    + '<div style="max-height:260px;overflow:auto;margin-top:6px"><table class="l"><tr>' + PX_CAISSE.slice(0, 6).map(t => '<th>' + esc(t) + '</th>').join('') + '</tr>'
    + c.L.slice(0, 60).map(l => '<tr>' + l.slice(0, 6).map(x => '<td>' + esc(x) + '</td>').join('') + '</tr>').join('') + '</table>' + (c.L.length > 60 ? '<div class="muted">… et ' + (c.L.length - 60) + ' autres</div>' : '') + '</div>';
}
function pxCaisseTelecharger(fmt) {
  const c = pxCaisseChoix(); if (!c.L.length) { toast('Rien à exporter'); return; }
  const nom = 'caisse-' + (c.site || 'tous') + '-' + fpAuj() + (c.seul ? '-changements' : '');
  if (fmt === 'csv') {
    const q = x => /[;"\n]/.test(String(x)) ? '"' + String(x).replace(/"/g, '""') + '"' : String(x);
    const txt = '﻿' + [PX_CAISSE].concat(c.L).map(l => l.map(q).join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = nom + '.csv'; document.body.appendChild(a); a.click(); a.remove();
  } else { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([PX_CAISSE].concat(c.L)), 'Caisse'); XLSX.writeFile(wb, nom + '.xlsx'); }
  // mémoire du dernier export complet de cette boutique (pour « seulement ce qui a changé »)
  const m = c.avant || {}; pxCaisseLignes(c.site).forEach(l => { if (!c.seul || c.L.indexOf(l) !== -1 || !(l[0] in m)) m[l[0]] = l.join('|'); });
  if (!c.seul) { const tout = {}; pxCaisseLignes(c.site).forEach(l => { tout[l[0]] = l.join('|'); }); localStorage.setItem(pxCaisseCle(c.site), JSON.stringify(tout)); }
  else { c.L.forEach(l => { m[l[0]] = l.join('|'); }); localStorage.setItem(pxCaisseCle(c.site), JSON.stringify(m)); }
  toast(c.L.length + ' produit(s) exporté(s)');
}
