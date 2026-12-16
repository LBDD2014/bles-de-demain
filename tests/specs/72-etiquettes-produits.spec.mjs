/* ============================================================
   v20.375 — Fiches techniques, étape 3 (Phil, 12/12/2026) : un produit vendu = sa composition (recettes / matières
   + grammes par pièce) → ingrédients du plus lourd au plus léger, allergènes en gras, étiquette Brother 62 mm
   imprimée par la boutique (bloquée si une matière n'a pas ses allergènes), affiche A4 produits × 14 allergènes.
   La boutique utilise SA version d'une recette quand elle en a une.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;

function db() {
  const d = makeDB();
  d.boutique_codes = [{ tenant_id: T, boutique_id: 'backoffice', code: '908172' }];
  d.products.push(
    { id: 'vp_pb', tenant_id: T, name: 'Paris-Brest', category: 'Petits gâteaux', unit: 'pièce', usage: 'ventes', actif: true, supply_by_boutique: { veigne: 'on_site', tours: 'veigne' } },
    { id: 'vp_tarte', tenant_id: T, name: 'Tarte pommes', category: 'Petits gâteaux', unit: 'pièce', usage: 'ventes', actif: true, supply_by_boutique: { veigne: 'on_site' } },
    { id: 'vp_rien', tenant_id: T, name: 'Éclair', category: 'Petits gâteaux', unit: 'pièce', usage: 'ventes', actif: true, supply_by_boutique: { veigne: 'on_site' } });
  d.fab_ingredients = [
    { id: 'ing_farine', nom: 'Farine de blé T65', categorie: 'farine', unite: 'kg', actif: true, allergenes: ['gluten'] },
    { id: 'ing_oeuf', nom: 'Œufs entiers', categorie: 'oeuf', unite: 'kg', actif: true, allergenes: ['oeufs'] },
    { id: 'ing_beurre', nom: 'Beurre doux', categorie: 'beurre', unite: 'kg', actif: true, allergenes: ['lait'] },
    { id: 'ing_noisette', nom: 'Praliné', categorie: 'autre', unite: 'kg', actif: true, allergenes: ['fruits_coque'] },
    { id: 'ing_pomme', nom: 'Pommes', categorie: 'fruits', unite: 'kg', actif: true, allergenes: null },
  ];
  d.ft_recettes = [
    { id: 'r_choux', nom: 'Pâte à choux', famille: 'patisserie', rendement: 1, unite: 'kg', site: null, parent_id: null, actif: true },
    { id: 'r_choux_v', nom: 'Pâte à choux', famille: 'patisserie', rendement: 1, unite: 'kg', site: 'veigne', parent_id: 'r_choux', actif: true },
    { id: 'r_creme', nom: 'Crème pralinée', famille: 'patisserie', rendement: 1, unite: 'kg', site: null, parent_id: null, actif: true },
  ];
  d.ft_lignes = [
    { id: 'a1', recette_id: 'r_choux', ingredient_id: 'ing_farine', quantite: 0.5, unite: 'kg' },
    { id: 'a2', recette_id: 'r_choux', ingredient_id: 'ing_oeuf', quantite: 0.5, unite: 'kg' },
    { id: 'b1', recette_id: 'r_choux_v', ingredient_id: 'ing_farine', quantite: 0.4, unite: 'kg' },   // version Veigné : plus d'œufs
    { id: 'b2', recette_id: 'r_choux_v', ingredient_id: 'ing_oeuf', quantite: 0.6, unite: 'kg' },
    { id: 'c1', recette_id: 'r_creme', ingredient_id: 'ing_beurre', quantite: 600, unite: 'g' },
    { id: 'c2', recette_id: 'r_creme', ingredient_id: 'ing_noisette', quantite: 400, unite: 'g' },
  ];
  d.ft_compositions = [
    { id: 'k1', product_id: 'vp_pb', recette_id: 'r_choux', grammes: 40, position: 1 },
    { id: 'k2', product_id: 'vp_pb', recette_id: 'r_creme', grammes: 60, position: 2 },
    { id: 'k3', product_id: 'vp_tarte', ingredient_id: 'ing_pomme', grammes: 100, position: 1 },
  ];
  d.ft_produits = [{ product_id: 'vp_pb', denomination: 'Paris-Brest individuel', poids_net_g: 100, dlc_jours: 2, conservation: 'À conserver au frais (0 à 4 °C)' }];
  d.ft_sites = [];
  return d;
}

export const tests = [
  {
    name: 'Étiquettes — Veigné : ingrédients du plus lourd au plus léger avec SA version de la pâte à choux, allergènes, poids, DLC, adresse ; N étiquettes',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      await page.evaluate(async () => { await openEtiqProduits(); });
      await page.waitForSelector('#etiq-liste');
      const liste = await page.locator('#etiq-liste').innerText();
      assert(liste.includes('Paris-Brest') && liste.includes('Tarte pommes') && !liste.includes('Éclair'), liste);
      assert(liste.includes('fiche incomplète'), 'tarte : pommes sans allergènes');
      await page.evaluate(() => { etiqP.pid = 'vp_pb'; etiqP.fab = '2026-12-12'; etiqP.n = 3; renderEtiqProduits(); });
      const lab = await page.evaluate(() => document.querySelector('#etiq-prod-modal .lb-ft').innerText);
      // Veigné : choux 40 g = farine 16 + œufs 24 ; crème 60 g = beurre 36 + praliné 24 → Beurre 36, Œufs 24, Praliné 24, Farine 16
      const ordre = ['Beurre doux', 'Œufs entiers', 'Praliné', 'Farine de blé T65'].map((n) => lab.indexOf(n));
      assert(ordre.every((x, i) => x !== -1 && (i === 0 || x > ordre[i - 1])), 'ordre des ingrédients : ' + lab);
      assert(lab.includes('Paris-Brest individuel') && lab.includes('Gluten, Œufs, Lait, Fruits à coque'), lab);
      assert(lab.includes('Poids net : 100 g') && lab.includes('14/12/2026') && lab.includes('Veigné'), lab);
      // v20.414 — sans composition ou avec une matière inconnue : « à compléter », jamais « aucun »
      const vide = await page.evaluate(() => [FTC.etiquetteHtml({ nom: 'X' }, { ingredients: [], allergenes: [], inconnus: [] }), FTC.etiquetteHtml({ nom: 'Y' }, { ingredients: [{ nom: 'Eau', g: 1 }], allergenes: [], inconnus: ['Sel'] }), FTC.etiquetteHtml({ nom: 'Z' }, { ingredients: [{ nom: 'Eau', g: 1 }], allergenes: [], inconnus: [] })]);
      assert(vide[0].includes('à compléter') && vide[1].includes('à compléter') && vide[2].includes('aucun des 14'), vide.join('\n'));
      const html = await page.evaluate(() => { let got = null; window.printLabels = (h) => { got = h; }; etiqImprimer(); return got; });
      assert(html && (html.match(/class="lb lb-ft"/g) || []).length === 3, '3 étiquettes envoyées');
      assert(html.includes('<b>Praliné</b> (<b>fruits à coque</b>)'), 'allergène ajouté quand le nom ne le dit pas');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Étiquettes — fiche incomplète : pas d\'impression ; affiche A4 : produits vendus par la boutique × 14 allergènes, * si incomplet',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      await page.evaluate(async () => { await openEtiqProduits(); etiqP.pid = 'vp_tarte'; renderEtiqProduits(); });
      const txt = await page.locator('#etiq-prod-modal').innerText();
      assert(txt.includes('Fiche incomplète') && txt.includes('Pommes') && !txt.includes('Imprimer'), txt);
      const aff = await page.evaluate(() => { let got = null; window._printDocument = (h, r) => { got = { h, r }; }; etiqAffiche(); return got; });
      assert(aff && aff.r.includes('A4'), 'feuille A4');
      assert(aff.h.includes('Paris-Brest') && aff.h.includes('Tarte pommes *') && !aff.h.includes('Éclair'), 'lignes de l\'affiche');
      assert((aff.h.match(/class="x"/g) || []).length === 4, 'Paris-Brest : 4 allergènes cochés');
      await page.close();
    },
  },
  {
    name: 'Étiquettes — BackOffice → Fiches → Produits vendus : composition enregistrée, aperçu de l\'étiquette',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await page.goto('http://127.0.0.1:8787/fiches.html');
      await page.waitForSelector('#code');
      await page.fill('#code', '908172');
      await page.evaluate(() => ftLoginGo());
      await page.waitForFunction(() => !!document.getElementById('recList'));
      await page.evaluate(() => { ftTab('pv'); });
      const l = await page.locator('#pvList').innerText();
      assert(l.includes('Paris-Brest') && l.includes('Éclair') && l.includes('pas de composition'), l);
      await page.evaluate(async () => {
        pvOpen('vp_rien'); // v20.406 — ouvre la fiche produit unique
        fpe.c.push({ id: 'n1', product_id: 'vp_rien', recette_id: 'r_choux', grammes: 50 });
        fpe.f.dlc_jours = 1; fpRender();
      });
      const ap = await page.locator('#pvApercu').innerText();
      assert(ap.includes('Farine de blé T65') && ap.includes('Gluten, Œufs'), ap);
      await page.evaluate(async () => { await fpEnregistrer(); });
      const r = await page.evaluate(() => ({ c: window.__mockDB.ft_compositions.filter((c) => c.product_id === 'vp_rien').length, f: window.__mockDB.ft_produits.find((x) => x.product_id === 'vp_rien') }));
      assert(r.c === 1 && r.f && r.f.dlc_jours === 1, JSON.stringify(r));
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
];
