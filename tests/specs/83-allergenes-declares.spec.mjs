/* ============================================================
   v20.390 — Allergènes déclarés sur le produit (Phil, 14/12/2026 : catalogue Excel, « fais A »).
   ft_produits.allergenes : sert à l'affiche A4 des boutiques tant que la composition n'est pas complète ;
   composition complète = elle gagne, et Fiches signale un écart avec le déclaré.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;

function db() {
  const d = makeDB();
  d.boutique_codes = [{ tenant_id: T, boutique_id: 'backoffice', code: '908172' }];
  d.products.push(
    { id: 'vp_cro', tenant_id: T, name: 'Croissant test', category: 'viennoiserie', unit: 'pièce', usage: 'ventes', actif: true, supply_by_boutique: { veigne: 'local' } },
    { id: 'vp_cmp', tenant_id: T, name: 'Choux test', category: 'patisserie_petits', unit: 'pièce', usage: 'ventes', actif: true, supply_by_boutique: { veigne: 'on_site' } },
    { id: 'vp_vide', tenant_id: T, name: 'Sans rien', category: 'patisserie_petits', unit: 'pièce', usage: 'ventes', actif: true, supply_by_boutique: { veigne: 'on_site' } },
    { id: 'vp_tours', tenant_id: T, name: 'Pas à Veigné', category: 'pains', unit: 'pièce', usage: 'ventes', actif: true, supply_by_boutique: { tours: 'on_site' } });
  d.fab_ingredients = [
    { id: 'ing_farine', nom: 'Farine', categorie: 'farine', unite: 'kg', actif: true, allergenes: ['gluten'] },
    { id: 'ing_oeuf', nom: 'Œufs', categorie: 'oeuf', unite: 'kg', actif: true, allergenes: ['oeufs'] },
  ];
  d.ft_recettes = [{ id: 'r_choux', nom: 'Pâte à choux', famille: 'patisserie', rendement: 1, unite: 'kg', site: null, parent_id: null, actif: true }];
  d.ft_lignes = [
    { id: 'a1', recette_id: 'r_choux', ingredient_id: 'ing_farine', quantite: 0.5, unite: 'kg' },
    { id: 'a2', recette_id: 'r_choux', ingredient_id: 'ing_oeuf', quantite: 0.5, unite: 'kg' },
  ];
  d.ft_compositions = [{ id: 'k1', product_id: 'vp_cmp', recette_id: 'r_choux', grammes: 40, position: 1 }];
  d.ft_produits = [
    { product_id: 'vp_cro', allergenes: ['lait', 'gluten', 'oeufs'], allergenes_source: 'catalogue' },
    { product_id: 'vp_cmp', allergenes: ['gluten', 'oeufs', 'lait'], allergenes_source: 'catalogue' },   // composition : pas de lait → écart
    { product_id: 'vp_tours', allergenes: ['gluten'], allergenes_source: 'catalogue' },
  ];
  d.ft_sites = [];
  return d;
}

export const tests = [
  {
    name: 'Allergènes déclarés — affiche A4 : produit sans composition pris du catalogue, composition prioritaire, produit sans rien absent',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      await page.evaluate(async () => { await openEtiqProduits(); });
      await page.waitForSelector('#etiq-liste');
      const txt = await page.locator('#etiq-prod-modal').innerText();
      assert(/Affiche allergènes A4 \(2 produits\)/.test(txt), txt);
      const aff = await page.evaluate(() => { let got = null; window._printDocument = (h, r) => { got = { h, r }; }; etiqAffiche(); return got; });
      assert(aff.h.includes('Croissant test') && aff.h.includes('Choux test') && !aff.h.includes('Sans rien') && !aff.h.includes('Pas à Veigné'), 'lignes');
      assert(!aff.h.includes('Croissant test *'), 'pas d\'astérisque pour un produit déclaré');
      // croissant 3 (déclarés) + choux 2 (composition, sans le lait déclaré) = 5
      assert((aff.h.match(/class="x"/g) || []).length === 5, 'cases cochées : ' + (aff.h.match(/class="x"/g) || []).length);
      // les étiquettes restent réservées aux produits avec composition
      const liste = await page.locator('#etiq-liste').innerText();
      assert(liste.includes('Choux test') && !liste.includes('Croissant test'), liste);
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Allergènes déclarés — Fiches → Produits vendus : affichés, écart signalé, modifiables et enregistrés',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await page.goto('http://127.0.0.1:8787/fiches.html');
      await page.waitForSelector('#code');
      await page.fill('#code', '908172');
      await page.evaluate(() => ftLoginGo());
      await page.waitForFunction(() => !!document.getElementById('recList'));
      await page.evaluate(() => { ftTab('pv'); });
      const l = await page.locator('#pvList').innerText();
      assert(/Croissant test[\s\S]*allergènes du catalogue/.test(l) && /≠ allergènes déclarés/.test(l), l);
      await page.evaluate(() => { pvFiltre = 'noal'; renderPv(); });
      const nl = await page.locator('#pvList').innerText();
      assert(nl.includes('Sans rien') && !nl.includes('Croissant test') && !nl.includes('Choux test'), nl);
      await page.evaluate(() => { pvFiltre = ''; renderPv(); });
      await page.evaluate(() => { pvOpen('vp_cmp'); });
      const al = await page.locator('#pvAlerte').innerText();
      assert(al.includes('pas les mêmes allergènes') && al.includes('Lait'), al);
      // Sans rien : on déclare Gluten puis on enregistre
      await page.evaluate(async () => { ftClose(); pvOpen('vp_vide'); fpDeclToggle('gluten'); await fpEnregistrer(); });
      const f = await page.evaluate(() => window.__mockDB.ft_produits.find((x) => x.product_id === 'vp_vide'));
      assert(f && JSON.stringify(f.allergenes) === '["gluten"]' && f.allergenes_source === 'backoffice', JSON.stringify(f));
      // le croissant réenregistré sans toucher aux allergènes les garde
      await page.evaluate(async () => { pvOpen('vp_cro'); fpe.f.dlc_jours = 1; await fpEnregistrer(); });
      const c = await page.evaluate(() => window.__mockDB.ft_produits.find((x) => x.product_id === 'vp_cro'));
      assert(c.allergenes.length === 3 && c.allergenes_source === 'catalogue' && c.dlc_jours === 1, JSON.stringify(c));
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
];
