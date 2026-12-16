/* v20.375 — Calcul commun des fiches techniques (page fiches.html ET app des boutiques).
   Un produit vendu = sa composition (recette ou matière + grammes par pièce). On descend dans les recettes
   (et sous-recettes) au prorata des poids pour obtenir la liste des matières, du plus lourd au plus léger
   (poids au moment de la mise en œuvre, règle INCO), et les 14 allergènes. Tout est dans l'objet FTC. */
(function () {
  'use strict';
  var ALL = [['gluten', 'Gluten'], ['crustaces', 'Crustacés'], ['oeufs', 'Œufs'], ['poissons', 'Poissons'], ['arachides', 'Arachides'], ['soja', 'Soja'],
    ['lait', 'Lait'], ['fruits_coque', 'Fruits à coque'], ['celeri', 'Céleri'], ['moutarde', 'Moutarde'], ['sesame', 'Sésame'], ['sulfites', 'Sulfites'],
    ['lupin', 'Lupin'], ['mollusques', 'Mollusques']];
  var ALL_LBL = {}; ALL.forEach(function (a) { ALL_LBL[a[0]] = a[1]; });
  // mots qui trahissent un allergène dans un nom (suggestions, et « le nom le dit déjà » sur l'étiquette)
  var MOTS = {
    gluten: ['farine', 'ble', 'seigle', 'epeautre', 'orge', 'avoine', 'kamut', 'khorasan', 'levain', 'malt', 'chapelure', 'gluten', 'semoule', 'engrain', 'amidonnier', 'meule', 'tradition', 'pain '],
    lait: ['beurre', 'lait', 'creme', 'fromage', 'comte', 'mozzarella', 'mascarpone', 'yaourt', 'emmental', 'chevre', 'parmesan', 'ricotta', 'lactose', 'cheddar'],
    oeufs: ['oeuf', 'jaune d', 'blanc d'],
    fruits_coque: ['amande', 'noisette', 'noix', 'pistache', 'cajou', 'pecan', 'praline', 'macadamia', 'gianduja'],
    sesame: ['sesame'], soja: ['soja', 'lecithine'], arachides: ['arachide', 'cacahuete'], moutarde: ['moutarde'], celeri: ['celeri'],
    sulfites: [' vin', 'vin ', 'sulfite'], poissons: ['thon', 'saumon', 'anchois', 'poisson', 'sardine'], crustaces: ['crevette', 'crabe', 'homard', 'langoustine'],
    mollusques: ['moule', 'huitre', 'calamar', 'seiche', 'poulpe'], lupin: ['lupin']
  };
  var SANS_GLUTEN = ['riz', 'mais', 'sarrasin', 'chataigne', 'pois chiche', 'coco', 'sans gluten', 'fecule', 'tapioca'];

  function norm(s) { return String(s || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, "'").trim(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // sur l'étiquette, le nom doit nommer l'allergène lui-même (la céréale, le fruit à coque…) ; sinon on l'ajoute entre parenthèses
  var DIT = { gluten: ['ble', 'seigle', 'orge', 'avoine', 'epeautre', 'kamut', 'khorasan', 'engrain', 'amidonnier', 'gluten'],
    lait: ['lait', 'beurre', 'creme', 'fromage', 'comte', 'mozzarella', 'mascarpone', 'yaourt', 'emmental', 'chevre', 'parmesan', 'ricotta', 'cheddar'],
    oeufs: ['oeuf'], fruits_coque: ['amande', 'noisette', 'noix', 'pistache', 'cajou', 'pecan', 'macadamia'] };
  function nomDitEtiquette(nom, k) { var n = ' ' + norm(nom) + ' '; return (DIT[k] || MOTS[k] || []).some(function (w) { return n.indexOf(w) !== -1; }); }
  function nomDit(nom, k) { var n = ' ' + norm(nom) + ' '; return (MOTS[k] || []).some(function (w) { return n.indexOf(w) !== -1; }); }
  function suggest(nom) {
    var n = ' ' + norm(nom) + ' ', out = [];
    Object.keys(MOTS).forEach(function (k) {
      if (!nomDit(nom, k)) return;
      if (k === 'gluten' && SANS_GLUTEN.some(function (w) { return n.indexOf(w) !== -1; })) return;
      if (k === 'fruits_coque' && n.indexOf('noix de coco') !== -1) return;
      out.push(k);
    });
    return out;
  }
  // quantité d'une ligne en kg (L ≈ kg) ; null = poids inconnu (pièce)
  function enKg(q, unite) {
    var x = +q; if (!isFinite(x)) return null;
    switch (String(unite || 'kg').toLowerCase()) {
      case 'kg': case 'l': case 'kg de farine': return x;
      case 'g': case 'ml': return x / 1000;
      case 'cl': return x / 100;
      default: return null;
    }
  }
  // recette que la boutique utilise : sa version si elle en a une, sinon la référence
  function effective(rec, site, recs) {
    if (!rec || !site) return rec;
    var ref = rec.parent_id ? (recs.find(function (r) { return r.id === rec.parent_id; }) || rec) : rec;
    return recs.find(function (r) { return r.parent_id === ref.id && r.site === site; }) || ref;
  }
  /* d = { compos, recs, lignes, mats, site } → { ingredients:[{id, nom, g, al}], allergenes:[clés], inconnus:[noms],
     sansPoids:[noms], vide:[recettes sans lignes], poids } */
  function produit(d) {
    var recs = d.recs || [], mats = d.mats || [], site = d.site || '';
    var lig = {}; (d.lignes || []).forEach(function (l) { (lig[l.recette_id] = lig[l.recette_id] || []).push(l); });
    var parMat = {}, inconnus = {}, sansPoids = {}, vide = {}, al = {};
    function matOf(id) { return mats.find(function (m) { return m.id === id; }); }
    function addMat(id, g) {
      var m = matOf(id); if (!m) return;
      var e = parMat[id] || (parMat[id] = { id: id, nom: m.nom, g: 0, al: m.allergenes == null ? null : m.allergenes.slice() });
      e.g += g;
      if (m.allergenes == null) inconnus[m.nom] = 1; else m.allergenes.forEach(function (a) { al[a] = 1; });
    }
    function expand(rec, g, prof) {
      if (!rec || prof > 8) return;
      rec = effective(rec, site, recs);
      var ls = lig[rec.id] || [];
      var tot = 0; ls.forEach(function (l) { var k = enKg(l.quantite, l.unite); if (k) tot += k; });
      if (!ls.length) { vide[rec.nom] = 1; return; }
      ls.forEach(function (l) {
        var k = enKg(l.quantite, l.unite), part = (k != null && tot > 0) ? g * k / tot : 0;
        if (k == null) { var mm = l.ingredient_id ? matOf(l.ingredient_id) : null; sansPoids[mm ? mm.nom : 'ligne'] = 1; }
        if (l.sous_recette_id) expand(recs.find(function (r) { return r.id === l.sous_recette_id; }), part, prof + 1);
        else if (l.ingredient_id) addMat(l.ingredient_id, part);
      });
    }
    (d.compos || []).slice().sort(function (a, b) { return (a.position || 0) - (b.position || 0); }).forEach(function (c) {
      var g = +c.grammes || 0;
      if (c.recette_id) expand(recs.find(function (r) { return r.id === c.recette_id; }), g, 0);
      else if (c.ingredient_id) addMat(c.ingredient_id, g);
    });
    var ingredients = Object.keys(parMat).map(function (k) { return parMat[k]; }).sort(function (a, b) { return b.g - a.g; });
    var poids = ingredients.reduce(function (s, i) { return s + i.g; }, 0);
    return {
      ingredients: ingredients, poids: poids,
      allergenes: ALL.map(function (a) { return a[0]; }).filter(function (k) { return al[k]; }),
      inconnus: Object.keys(inconnus), sansPoids: Object.keys(sansPoids), vide: Object.keys(vide)
    };
  }
  // « Farine de blé T80, Beurre, Œufs (œufs)… » : allergènes en gras ; on ajoute l'allergène entre parenthèses si le nom ne le dit pas
  function ingredientsHtml(res) {
    return res.ingredients.map(function (i) {
      if (!i.al || !i.al.length) return esc(i.nom);
      var plus = i.al.filter(function (k) { return !nomDitEtiquette(i.nom, k); }).map(function (k) { return ALL_LBL[k].toLowerCase(); });
      return '<b>' + esc(i.nom) + '</b>' + (plus.length ? ' (<b>' + esc(plus.join(', ')) + '</b>)' : '');
    }).join(', ');
  }
  function allergenesTexte(keys) { return keys.map(function (k) { return ALL_LBL[k] || k; }).join(', '); }
  // Étiquette produit 62 mm (Brother) : même HTML à l'aperçu (fiches) et à l'impression (boutiques, classes .lb)
  function dateFr(d) { return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
  function etiquetteHtml(o, res) {
    var fab = o.fabrique || new Date(), h = '<div class="lb lb-ft">';
    h += '<div class="lb-ft-marque">LES BLÉS DE DEMAIN</div>';
    h += '<div class="lb-ft-nom">' + esc(o.nom) + '</div>';
    h += '<div class="lb-ft-ing"><b>Ingrédients :</b> ' + (res.ingredients.length ? ingredientsHtml(res) : '—') + '.</div>';
    // v20.414 — sans composition, on ne sait rien : « à compléter », jamais « aucun » (aperçu Brookie du 16/12)
    h += '<div class="lb-ft-al">Allergènes : ' + (res.allergenes.length ? esc(allergenesTexte(res.allergenes)) : !res.ingredients.length || (res.inconnus && res.inconnus.length) ? 'à compléter' : 'aucun des 14 allergènes réglementaires') + '</div>';
    if (o.poids_net_g) h += '<div class="lb-ft-l">Poids net : <b>' + esc(String(Math.round(o.poids_net_g)).replace('.', ',')) + ' g</b></div>';
    h += '<div class="lb-ft-l">Fabriqué le <b>' + dateFr(fab) + '</b></div>';
    if (o.dlc_jours != null && o.dlc_jours !== '') {
      var d = new Date(fab.getTime()); d.setDate(d.getDate() + (+o.dlc_jours));
      h += '<div class="lb-ft-dlc">À consommer avant le ' + dateFr(d) + '</div>';
    }
    if (o.conservation) h += '<div class="lb-ft-l">' + esc(o.conservation) + '</div>';
    if (o.adresse) h += '<div class="lb-ft-adr">Les Blés de Demain · ' + esc(o.adresse) + '</div>';
    return h + '</div>';
  }
  var CSS = '.lb-ft .lb-ft-marque{text-align:center;font-size:7.5pt;font-weight:700;letter-spacing:.14em}'
    + '.lb-ft .lb-ft-nom{font-size:17pt;font-weight:800;line-height:1.05;margin:1.2mm 0 1.5mm;text-align:center}'
    + '.lb-ft .lb-ft-ing{font-size:8pt;line-height:1.25;border-top:0.3mm solid #000;padding-top:1mm}'
    + '.lb-ft .lb-ft-al{font-size:9pt;font-weight:800;margin:1.2mm 0;border:0.4mm solid #000;padding:0.8mm 1.2mm}'
    + '.lb-ft .lb-ft-l{font-size:9pt;margin-top:0.6mm}'
    + '.lb-ft .lb-ft-dlc{font-size:11pt;font-weight:800;margin-top:0.8mm}'
    + '.lb-ft .lb-ft-adr{font-size:7pt;text-align:center;margin-top:1.5mm;border-top:0.3mm solid #000;padding-top:0.8mm}'
    + '.ft-aff{font-family:Arial,Helvetica,sans-serif;color:#000}.ft-aff h1{font-size:15pt;margin:0 0 1mm}.ft-aff .sub{font-size:9pt;margin-bottom:3mm}'
    + '.ft-aff table{width:100%;border-collapse:collapse;font-size:8.5pt}.ft-aff th,.ft-aff td{border:0.25mm solid #888;padding:1mm 1.2mm;text-align:center}'
    + '.ft-aff th.v{height:26mm;vertical-align:bottom;white-space:nowrap;font-size:7.5pt}.ft-aff th.v span{display:inline-block;transform:rotate(-65deg);transform-origin:left bottom;width:4mm;margin-left:3mm}'
    + '.ft-aff td.p{text-align:left;font-weight:700}.ft-aff td.x{font-size:11pt;font-weight:800;-webkit-print-color-adjust:exact;print-color-adjust:exact;background:#ffd9b3}'
    + '.ft-aff tr.g td{background:#eee;text-align:left;font-weight:700;font-size:8pt;text-transform:uppercase;-webkit-print-color-adjust:exact;print-color-adjust:exact}'
    + '.ft-aff .pied{font-size:8pt;margin-top:3mm}';
  /* v20.390 — allergènes d'un produit pour l'affiche : la composition quand elle est complète, sinon les allergènes
     déclarés sur la fiche (catalogue Excel de Phil, ft_produits.allergenes), sinon la composition incomplète.
     res = FTC.produit(...) ou null ; fp = ligne ft_produits ou null → { allergenes, inconnus, source } ou null. */
  function allergenesProduit(res, fp) {
    var dec = fp && Array.isArray(fp.allergenes) ? ALL.map(function (a) { return a[0]; }).filter(function (k) { return fp.allergenes.indexOf(k) !== -1; }) : null;
    if (res && !res.inconnus.length) return { allergenes: res.allergenes, inconnus: false, source: 'composition', declares: dec };
    if (dec) return { allergenes: dec, inconnus: false, source: 'declare', declares: dec };
    if (res) return { allergenes: res.allergenes, inconnus: true, source: 'composition', declares: null };
    return null;
  }
  // écart entre composition et allergènes déclarés : { enPlus: [clés calculées pas déclarées], enMoins: [déclarées pas calculées] }
  function ecartDeclare(res, fp) {
    if (!res || res.inconnus.length || !fp || !Array.isArray(fp.allergenes)) return null;
    var p = res.allergenes.filter(function (k) { return fp.allergenes.indexOf(k) === -1; }), m = fp.allergenes.filter(function (k) { return res.allergenes.indexOf(k) === -1; });
    return p.length || m.length ? { enPlus: p, enMoins: m } : null;
  }
  // Affiche A4 : produits × 14 allergènes (lignes = { nom, cat, allergenes, inconnus })
  function afficheHtml(titre, sousTitre, lignes) {
    var h = '<div class="ft-aff"><h1>' + esc(titre) + '</h1><div class="sub">' + esc(sousTitre) + '</div><table><tr><th style="text-align:left">Produit</th>'
      + ALL.map(function (a) { return '<th class="v"><span>' + esc(a[1]) + '</span></th>'; }).join('') + '</tr>';
    var cat = null;
    lignes.forEach(function (l) {
      if (l.cat !== cat) { cat = l.cat; h += '<tr class="g"><td colspan="' + (ALL.length + 1) + '">' + esc(cat || '') + '</td></tr>'; }
      h += '<tr><td class="p">' + esc(l.nom) + (l.inconnus ? ' *' : '') + '</td>' + ALL.map(function (a) {
        return l.allergenes.indexOf(a[0]) !== -1 ? '<td class="x">●</td>' : '<td></td>'; }).join('') + '</tr>';
    });
    return h + '</table><div class="pied">● = contient cet allergène. * = fiche incomplète, demander en boutique. '
      + 'Liste des ingrédients sur demande.</div></div>';
  }
  /* ---------- v20.377 — coût matière (prix d'achat par société) ----------
     Un prix = une ligne datée { prix HT, qte, unite (kg/g/L/cl/pièce), poids_piece_g } ; le prix en cours = la date la plus récente. */
  function prixCourant(rows, societe, matId) {
    var best = null;
    (rows || []).forEach(function (r) {
      if (r.societe !== societe || r.ingredient_id !== matId) return;
      if (!best || String(r.date_effet) > String(best.date_effet) || (String(r.date_effet) === String(best.date_effet)
        && String(r.saisi_le || '') >= String(best.saisi_le || '') && (+r.id || 0) >= (+best.id || 0))) best = r; // même jour : la dernière saisie
    });
    return best;
  }
  // { parKg, parPiece } d'une ligne de prix (L ≈ kg)
  function prixUnitaire(r) {
    if (!r) return null;
    var p = +r.prix, q = +r.qte || 1; if (!isFinite(p)) return null;
    var u = String(r.unite || 'kg').toLowerCase();
    if (u === 'pièce' || u === 'piece' || u === 'pièces') {
      var g = +r.poids_piece_g;
      return { parPiece: p / q, parKg: g > 0 ? p / (q * g / 1000) : null };
    }
    var k = enKg(q, u); return { parKg: k ? p / k : null, parPiece: null };
  }
  /* d = { mats, prix (lignes ft_prix_achat), societe } → fonctions coût d'une matière :
     prix tapé ÷ rendement % ; levain sans prix = sa farine ÷ (1 + eau) ; eau = 0 */
  function coutMatieres(d) {
    var mats = d.mats || [], memo = {};
    // v20.415 — Phil (16/12) : « pour Tours c'est les mêmes prix qu'à Veigné » : une matière sans prix dans la société
    // (Tours = société 2) prend le prix de la société 1 (Veigné, Local) ; un prix propre à la société passe toujours avant.
    function cour(id) { return prixCourant(d.prix, d.societe, id) || (d.societe && d.societe !== 'societe_1' ? prixCourant(d.prix, 'societe_1', id) : null); }
    function matOf(id) { return mats.find(function (m) { return m.id === id; }); }
    function kg(id, prof) {
      if (memo[id] !== undefined) return memo[id];
      var m = matOf(id), v = null;
      if (m) {
        var u = prixUnitaire(cour(id));
        if (u && u.parKg != null) v = u.parKg;
        else if (m.farine_levain_id && (prof || 0) < 4) { var f = kg(m.farine_levain_id, (prof || 0) + 1); if (f != null) v = f / (1 + (+m.eau_ratio || 0)); }
        else if (norm(m.categorie) === 'eau' || norm(m.nom) === 'eau') v = 0;
        if (v != null && +m.rendement_pct > 0 && +m.rendement_pct < 100) v = v / (+m.rendement_pct / 100);
      }
      memo[id] = v; return v;
    }
    function piece(id) { var u = prixUnitaire(cour(id)); return u ? u.parPiece : null; }
    return { kg: kg, piece: piece, matOf: matOf };
  }
  /* coût d'une recette (version de la boutique) : d = { recs, lignes, mats, prix, societe, site } →
     { total, poidsKg, parKg, parPiece, lignes:[{nom, q, unite, eur}], sansPrix:[noms] } */
  function recetteCout(d, rec, prof, cm) {
    cm = cm || coutMatieres(d); prof = prof || 0;
    var recs = d.recs || [], site = d.site || '';
    rec = effective(rec, site, recs);
    var res = { total: 0, poidsKg: 0, parKg: null, parPiece: null, lignes: [], sansPrix: [] };
    if (!rec || prof > 8) return res;
    (d.lignes || []).filter(function (l) { return l.recette_id === rec.id; })
      .sort(function (a, b) { return (a.position || 0) - (b.position || 0); }).forEach(function (l) {
        var k = enKg(l.quantite, l.unite), eur = null, nom = '?';
        if (k != null) res.poidsKg += k;
        if (l.sous_recette_id) {
          var sr = recs.find(function (r) { return r.id === l.sous_recette_id; }), s = recetteCout(d, sr, prof + 1, cm);
          nom = sr ? sr.nom : '?';
          if (k != null && s.parKg != null) eur = k * s.parKg;
          else if (k == null && s.parPiece != null) eur = (+l.quantite || 0) * s.parPiece;
          s.sansPrix.forEach(function (n) { if (res.sansPrix.indexOf(n) === -1) res.sansPrix.push(n); });
          if (eur == null && !s.sansPrix.length) res.sansPrix.push(nom);
        } else if (l.ingredient_id) {
          var m = cm.matOf(l.ingredient_id); nom = m ? m.nom : '?';
          var pk = cm.kg(l.ingredient_id), pp = cm.piece(l.ingredient_id);
          if (k != null && pk != null) eur = k * pk;
          else if (k == null && pp != null) eur = (+l.quantite || 0) * pp;
          if (eur == null && res.sansPrix.indexOf(nom) === -1) res.sansPrix.push(nom);
        }
        if (eur != null) res.total += eur;
        res.lignes.push({ nom: nom, q: l.quantite, unite: l.unite, eur: eur });
      });
    if (res.poidsKg > 0) res.parKg = res.total / res.poidsKg;
    var u = norm(rec.unite);
    if (+rec.rendement > 0 && u.indexOf('piece') === 0) res.parPiece = res.total / +rec.rendement;
    return res;
  }
  /* coût matière d'UNE pièce d'un produit vendu : compos (grammes par pièce) → { cout, lignes:[{nom, g, eur}], sansPrix, vide } */
  function produitCout(d) {
    var cm = coutMatieres(d), recs = d.recs || [];
    var res = { cout: 0, lignes: [], sansPrix: [], vide: !(d.compos || []).length };
    (d.compos || []).slice().sort(function (a, b) { return (a.position || 0) - (b.position || 0); }).forEach(function (c) {
      var g = +c.grammes || 0, eur = null, nom = '?';
      if (c.recette_id) {
        var r = recs.find(function (x) { return x.id === c.recette_id; }), s = recetteCout(d, r, 0, cm);
        nom = r ? r.nom : '?';
        if (s.parKg != null) eur = g / 1000 * s.parKg;
        s.sansPrix.forEach(function (n) { if (res.sansPrix.indexOf(n) === -1) res.sansPrix.push(n); });
        if (eur == null && !s.sansPrix.length) res.sansPrix.push(nom);
      } else if (c.ingredient_id) {
        var m = cm.matOf(c.ingredient_id), pk = cm.kg(c.ingredient_id); nom = m ? m.nom : '?';
        if (c.pieces != null) { // v20.406 — produit acheté : compté en pièces
          var pp = cm.piece(c.ingredient_id);
          if (pp != null) eur = (+c.pieces || 0) * pp; else if (res.sansPrix.indexOf(nom) === -1) res.sansPrix.push(nom);
        } else if (pk != null) eur = g / 1000 * pk; else if (res.sansPrix.indexOf(nom) === -1) res.sansPrix.push(nom);
      }
      if (eur != null) res.cout += eur;
      res.lignes.push({ nom: nom, g: g, eur: eur });
    });
    return res;
  }
  window.FTC = { ALL: ALL, ALL_LBL: ALL_LBL, MOTS: MOTS, norm: norm, esc: esc, suggest: suggest, enKg: enKg, effective: effective,
    produit: produit, allergenesProduit: allergenesProduit, ecartDeclare: ecartDeclare, ingredientsHtml: ingredientsHtml, allergenesTexte: allergenesTexte,
    etiquetteHtml: etiquetteHtml, afficheHtml: afficheHtml, CSS: CSS, dateFr: dateFr,
    prixCourant: prixCourant, prixUnitaire: prixUnitaire, coutMatieres: coutMatieres, recetteCout: recetteCout, produitCout: produitCout };
})();
